/* Small helpers for the teacher area's API (api/). No outside packages: everything uses the Web Crypto and fetch
   that Cloudflare Workers provide. */

const enc = new TextEncoder();

/* A JSON answer that is never cached (by the browser, the offline helper or Cloudflare). */
export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });
}

/* A redirect that may also set cookies (Response.redirect can't take headers). */
export function redirect(location, cookies = [], status = 303) {
  const h = new Headers({ location, "cache-control": "no-store" });
  for (const c of cookies) h.append("set-cookie", c);
  return new Response(null, { status, headers: h });
}

export function b64url(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function b64urlDecode(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "===".slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* A random value that can't be guessed: 32 bytes = 256 bits, written as 43 URL-safe characters. */
export function randomToken(bytes = 32) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function sha256Bytes(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

/* What the database keeps instead of a token: its SHA-256, as hex. The token itself can't be worked out from it. */
export async function hashToken(token) {
  const b = await sha256Bytes(token);
  let h = "";
  for (const x of b) h += x.toString(16).padStart(2, "0");
  return h;
}

/* Compares two strings in constant time (no early exit that would hint how many characters matched). */
export function sameString(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

export function readCookies(request) {
  const out = {};
  const raw = request.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    if (k && !(k in out)) out[k] = part.slice(i + 1).trim();
  }
  return out;
}

/* Cookies are "__Host-": only ever sent back to this exact site, over HTTPS, for every path. HttpOnly keeps them away
   from the page's scripts; SameSite=Lax keeps other sites from sending them along with their own forms. */
export function cookie(name, value, maxAge) {
  return `__Host-${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}
export const clearCookie = (name) => cookie(name, "", 0);

/* Anything that changes data must come from a page of this site: the browser says where a request comes from in
   Origin, and other sites can't fake it. */
export function fromThisSite(request) {
  const origin = request.headers.get("origin");
  return !!origin && origin === new URL(request.url).origin;
}

/* The body of a POST as JSON, at most 16 KB (null if it isn't valid JSON). */
export async function readJson(request, limit = 16384) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > limit) return null;
  const text = await request.text();
  if (text.length > limit) return null;
  try { return JSON.parse(text || "{}"); } catch (e) { return null; }
}

export const now = () => Math.floor(Date.now() / 1000);

/* A name typed by a person: spaces tidied, control characters removed, 1–60 characters. */
export function cleanName(v) {
  if (typeof v !== "string") return "";
  return v.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
}

/* A short random ID for classes, students and homework (base62, 12 characters = 71 bits): unguessable, URL-safe. */
const B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export function newId(len = 12) {
  const bytes = crypto.getRandomValues(new Uint8Array(len * 2));
  let s = "";
  for (let i = 0; i < bytes.length && s.length < len; i++) if (bytes[i] < 248) s += B62[bytes[i] % 62];
  return s.length === len ? s : newId(len);
}
export const isId = (v) => typeof v === "string" && /^[0-9A-Za-z]{12}$/.test(v);

/* HMAC-SHA256 of a message with a secret key, URL-safe. Used for student links: the link can be shown again at any
   time (it is worked out, not stored), and nobody can make one without the key. */
export async function hmac(key, message) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(message))));
}

/* Short free text typed by a teacher (titles, notes): control characters removed, cut to max. */
export function cleanText(v, max) {
  if (typeof v !== "string") return "";
  return v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/[ \t]+/g, " ").trim().slice(0, max);
}

/* A class code: 6 characters without look-alikes (no 0/O, 1/I/L), worked out from a secret, a class id and a version. */
export const CODE_ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export async function classCode(key, classId, version) {
  const b = b64urlDecode(await hmac(key, `code:${classId}:${version}`));
  let c = "";
  for (let i = 0; i < 6; i++) c += CODE_ABC[b[i] % CODE_ABC.length];
  return c;
}
/* What a student typed as a code → the 6 characters (spaces, dashes and case ignored), or "". */
export function cleanCode(v) {
  const c = String(v || "").toUpperCase().replace(/[\s-]/g, "");
  return c.length === 6 && [...c].every((ch) => CODE_ABC.includes(ch)) ? c : "";
}

/* True when `key` has already been used `max` times in its current window (nothing is counted). */
export async function overLimit(env, key, max) {
  const r = await env.DB.prepare("SELECT count, reset_at FROM limits WHERE key = ?").bind(key).first();
  return !!r && r.reset_at > now() && r.count >= max;
}

/* At most `max` uses of `key` per `seconds`; false once the limit is reached. */
export async function allow(env, key, max, seconds) {
  const t = now();
  const r = await env.DB.prepare("SELECT count, reset_at FROM limits WHERE key = ?").bind(key).first();
  if (!r || r.reset_at <= t) {
    if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM limits WHERE reset_at < ?").bind(t).run();   // tidy old windows now and then
    await env.DB.prepare("INSERT OR REPLACE INTO limits (key, count, reset_at) VALUES (?, 1, ?)").bind(key, t + seconds).run();
    return true;
  }
  if (r.count >= max) return false;
  await env.DB.prepare("UPDATE limits SET count = count + 1 WHERE key = ?").bind(key).run();
  return true;
}
