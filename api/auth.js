/* Teacher sign-in with Google (OpenID Connect, authorization code flow with PKCE), sessions and the teacher's account.
   No password ever reaches this site: Google checks it. What the site keeps: Google's ID for the account, the email
   address, a display name, and the SHA-256 of each session token. */
import { json, redirect, b64url, b64urlDecode, randomToken, sha256Bytes, hashToken, sameString,
         readCookies, cookie, clearCookie, fromThisSite, readJson, now, cleanName } from "./lib.js";
import { audit } from "./db.js";
import { deleteTeacherClasses } from "./classes.js";

const GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const SESSION_DAYS = 30;
const OAUTH_COOKIE = "fpe_oauth";       // state, PKCE verifier and nonce, for the 10 minutes of a sign-in
const SESSION_COOKIE = "fpe_session";
const TEACH = "/teach/";

const callbackUrl = (request) => new URL(request.url).origin + "/api/auth/google/callback";
const back = (why, cookies = []) => redirect(TEACH + (why ? "?signin=" + why : ""), cookies);

/* GET /api/auth/google/start: off to Google's sign-in page. */
export async function start(request, env) {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return back("unavailable");
  const state = randomToken(), verifier = randomToken(), nonce = randomToken();
  const challenge = b64url(await sha256Bytes(verifier));
  const u = new URL(GOOGLE_AUTH);
  u.search = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: callbackUrl(request),
    response_type: "code",
    scope: "openid email profile",
    state, nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return redirect(u.toString(), [cookie(OAUTH_COOKIE, `${state}.${verifier}.${nonce}`, 600)], 302);
}

/* The middle part of a JWT, read without checking its signature. That is allowed here because the token came straight
   from Google's token endpoint over HTTPS, in answer to this site's own secret (OpenID Connect Core, 3.1.3.7). */
function jwtPayload(jwt) {
  const parts = String(jwt || "").split(".");
  if (parts.length !== 3) return null;
  try { return JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1]))); } catch (e) { return null; }
}

/* GET /api/auth/google/callback: Google sends the teacher back here. */
export async function callback(request, env) {
  const url = new URL(request.url);
  const gone = clearCookie(OAUTH_COOKIE);
  const saved = (readCookies(request)["__Host-" + OAUTH_COOKIE] || "").split(".");
  if (url.searchParams.get("error")) return back("cancelled", [gone]);
  const code = url.searchParams.get("code"), state = url.searchParams.get("state");
  if (!code || !state || saved.length !== 3 || !sameString(state, saved[0])) return back("expired", [gone]);
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return back("unavailable", [gone]);

  let tokens;
  try {
    const res = await fetch(GOOGLE_TOKEN, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code, grant_type: "authorization_code", redirect_uri: callbackUrl(request),
        client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, code_verifier: saved[1],
      }).toString(),
    });
    tokens = await res.json();
    if (!res.ok) { console.log("google token error", res.status, tokens && tokens.error); return back("failed", [gone]); }
  } catch (err) {
    console.log("google token fetch failed", String(err));
    return back("failed", [gone]);
  }

  const p = jwtPayload(tokens.id_token);
  const t = now();
  const problem = !p ? "no id_token"
    : !GOOGLE_ISSUERS.includes(p.iss) ? "issuer"
    : p.aud !== env.GOOGLE_CLIENT_ID ? "audience"
    : !(p.exp > t - 60) ? "expired"
    : !sameString(String(p.nonce || ""), saved[2]) ? "nonce"
    : !p.sub ? "subject"
    : !(p.email && (p.email_verified === true || p.email_verified === "true")) ? "email not verified"
    : "";
  if (problem) { console.log("id_token rejected:", problem); return back("failed", [gone]); }

  const email = String(p.email).toLowerCase().slice(0, 254);
  const name = cleanName(p.name || p.given_name || "") || email.split("@")[0].slice(0, 60);
  const row = await env.DB.prepare(
    `INSERT INTO teachers (google_sub, email, name, created_at, last_login_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(google_sub) DO UPDATE SET email = excluded.email, last_login_at = excluded.last_login_at
     RETURNING id`).bind(String(p.sub), email, name, t, t).first();

  const token = randomToken();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(t),
    env.DB.prepare("INSERT INTO sessions (token_hash, teacher_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
      .bind(await hashToken(token), row.id, t, t + SESSION_DAYS * 86400),
  ]);
  await audit(env, row.id, "sign_in");
  return back("", [gone, cookie(SESSION_COOKIE, token, SESSION_DAYS * 86400)]);
}

/* The signed-in teacher for this request, or null. */
export async function currentTeacher(request, env) {
  const token = readCookies(request)["__Host-" + SESSION_COOKIE];
  if (!token || token.length > 100) return null;
  const hash = await hashToken(token);
  const row = await env.DB.prepare(
    `SELECT t.id, t.email, t.name, t.plan FROM sessions s JOIN teachers t ON t.id = s.teacher_id
     WHERE s.token_hash = ? AND s.expires_at > ?`).bind(hash, now()).first();
  return row ? { ...row, sessionHash: hash } : null;
}

const publicTeacher = (t) => ({ name: t.name, email: t.email, plan: t.plan });

/* GET /api/me */
export async function me(request, env) {
  const t = await currentTeacher(request, env);
  return json(t ? { signedIn: true, teacher: publicTeacher(t) } : { signedIn: false });
}

/* POST /api/me/name  {name} */
export async function setName(request, env) {
  if (!fromThisSite(request)) return json({ error: "origin" }, 403);
  const t = await currentTeacher(request, env);
  if (!t) return json({ error: "signed_out" }, 401);
  const body = await readJson(request);
  const name = cleanName(body && body.name);
  if (!name) return json({ error: "name" }, 400);
  await env.DB.prepare("UPDATE teachers SET name = ? WHERE id = ?").bind(name, t.id).run();
  return json({ signedIn: true, teacher: publicTeacher({ ...t, name }) });
}

/* POST /api/auth/logout */
export async function logout(request, env) {
  if (!fromThisSite(request)) return json({ error: "origin" }, 403);
  const t = await currentTeacher(request, env);
  if (t) {
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(t.sessionHash).run();
    await audit(env, t.id, "sign_out");
  }
  return json({ signedIn: false }, 200, { "set-cookie": clearCookie(SESSION_COOKIE) });
}

/* POST /api/account/delete  {confirm: "delete"}: the teacher's account and everything kept for it: the classes they
   own (with their students, results and homework) go too; they leave the classes they co-teach. */
export async function deleteAccount(request, env) {
  if (!fromThisSite(request)) return json({ error: "origin" }, 403);
  const t = await currentTeacher(request, env);
  if (!t) return json({ error: "signed_out" }, 401);
  const body = await readJson(request);
  if (!body || body.confirm !== "delete") return json({ error: "confirm" }, 400);
  await deleteTeacherClasses(env, t.id);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE teacher_id = ?").bind(t.id),
    env.DB.prepare("DELETE FROM teachers WHERE id = ?").bind(t.id),
  ]);
  await audit(env, t.id, "account_deleted");
  return json({ signedIn: false, deleted: true }, 200, { "set-cookie": clearCookie(SESSION_COOKIE) });
}
