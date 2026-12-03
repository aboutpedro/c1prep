/* The student's side: joining a class with a personal link, sending results, and their homework. Students have no
   account: a device that joined keeps a random token (header x-fpe-device); the database keeps only its SHA-256. */
import { json, isId, randomToken, hashToken, sameString, fromThisSite, readJson, now, cleanText, cleanCode, allow, overLimit, hmac } from "./lib.js";
import { joinSig } from "./classes.js";

const PAGE_RX = /^\/(?:(?:[a-z0-9]+\/)?[a-z0-9-]+\.html|custom\/[0-9A-Za-z]{12})$/;   // a page of the site, or a teacher's own set
const SEEN_EVERY = 3600;   // last_seen is written at most once an hour per device (fewer database writes)

/* "id.signature" from the link → the student and their class, if the signature is right for the current link. */
async function fromLink(env, s) {
  if (!env.LINK_KEY || typeof s !== "string") return null;
  const [id, sig] = s.split(".");
  if (!isId(id) || !sig) return null;
  const st = await env.DB.prepare(
    `SELECT s.id, s.name, s.link_version, s.joined_at, c.id AS class_id, c.name AS class_name, c.level, c.join_locked, c.archived
     FROM students s JOIN classes c ON c.id = s.class_id WHERE s.id = ?`).bind(id).first();
  if (!st || !sameString(sig, await joinSig(env, st.id, st.link_version))) return null;
  return st;
}

async function teacherNames(env, classId) {
  const r = await env.DB.prepare(
    `SELECT t.name FROM class_teachers ct JOIN teachers t ON t.id = ct.teacher_id WHERE ct.class_id = ? ORDER BY ct.role DESC, ct.added_at`)
    .bind(classId).all();
  return r.results.map((x) => x.name);
}

/* The device's student, from the x-fpe-device header (or null). */
export async function device(request, env) {
  const token = request.headers.get("x-fpe-device") || "";
  if (!token || token.length > 100) return null;
  const hash = await hashToken(token);
  const d = await env.DB.prepare(
    `SELECT d.token_hash, d.last_seen_at, s.id, s.name, c.id AS class_id, c.name AS class_name, c.level, c.archived
     FROM devices d JOIN students s ON s.id = d.student_id JOIN classes c ON c.id = s.class_id WHERE d.token_hash = ?`).bind(hash).first();
  if (!d) return null;
  const t = now();
  if (t - d.last_seen_at > SEEN_EVERY) {
    await env.DB.batch([
      env.DB.prepare("UPDATE devices SET last_seen_at = ? WHERE token_hash = ?").bind(t, hash),
      env.DB.prepare("UPDATE students SET last_seen_at = ? WHERE id = ?").bind(t, d.id),
    ]);
  }
  return d;
}

/* POST /api/s/join-info  {s} — what the link is for, before the student confirms. */
export async function joinInfo(request, env) {
  if (!fromThisSite(request)) return json({ error: "origin" }, 403);
  if (!env.LINK_KEY) return json({ error: "unavailable" }, 503);
  const body = await readJson(request);
  const st = await fromLink(env, body && body.s);
  if (!st) return json({ error: "link" }, 404);
  return json({ student: { name: st.name }, class: { name: st.class_name, level: st.level }, teachers: await teacherNames(env, st.class_id),
                locked: !!st.join_locked || !!st.archived });
}

/* A new device token for the student (the database keeps only its hash). */
async function newDevice(env, st) {
  const token = randomToken(), t = now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO devices (token_hash, student_id, created_at, last_seen_at) VALUES (?, ?, ?, ?)").bind(await hashToken(token), st.id, t, t),
    env.DB.prepare("UPDATE students SET joined_at = COALESCE(joined_at, ?), last_seen_at = ? WHERE id = ?").bind(t, t, st.id),
  ]);
  return json({ token, student: { name: st.name }, class: { id: st.class_id, name: st.class_name, level: st.level }, teachers: await teacherNames(env, st.class_id) });
}

/* POST /api/s/join  {s} — this device joins with a personal link: it gets its own token. */
export async function join(request, env) {
  if (!fromThisSite(request)) return json({ error: "origin" }, 403);
  if (!env.LINK_KEY) return json({ error: "unavailable" }, 503);
  const body = await readJson(request);
  const st = await fromLink(env, body && body.s);
  if (!st) return json({ error: "link" }, 404);
  if (st.join_locked || st.archived) return json({ error: "locked" }, 403);
  return newDevice(env, st);
}

/* ---------- joining with the class code and a PIN ---------- */
const PIN_FAILS = 5, PIN_LOCK = 15 * 60;

async function classFromCode(env, code) {
  const c = cleanCode(code);
  if (!c) return null;
  return env.DB.prepare(
    `SELECT c.id, c.name, c.level, c.join_locked, c.archived FROM class_codes k JOIN classes c ON c.id = k.class_id WHERE k.code_hash = ?`)
    .bind(await hashToken(c)).first();
}
const ip = (request) => request.headers.get("cf-connecting-ip") || "local";
const pinHash = (env, sid, pin) => hmac(env.LINK_KEY, `pin:${sid}:${pin}`);

/* Only wrong codes and wrong PINs count towards the limit of 30 per 10 minutes per IP address. A whole school shares one
   address (and mobile networks share them too), so counting every try would turn away the 31st student who joins. */
const TRIES = 30, TRY_WINDOW = 600;
const tooMany = (request, env, what) => overLimit(env, what + ":" + ip(request), TRIES);
const missed = (request, env, what) => allow(env, what + ":" + ip(request), Infinity, TRY_WINDOW);

/* POST /api/s/code  {code} — the class and its students' names, so the student can pick theirs. */
export async function codeInfo(request, env) {
  if (!fromThisSite(request)) return json({ error: "origin" }, 403);
  if (!env.LINK_KEY) return json({ error: "unavailable" }, 503);
  if (await tooMany(request, env, "code")) return json({ error: "slow" }, 429);
  const body = await readJson(request);
  const c = await classFromCode(env, body && body.code);
  if (!c) { await missed(request, env, "code"); return json({ error: "code" }, 404); }
  if (c.join_locked || c.archived) return json({ error: "locked", class: { name: c.name } }, 403);
  const st = (await env.DB.prepare(
    `SELECT s.id, s.name, EXISTS (SELECT 1 FROM pins x WHERE x.student_id = s.id) AS pin FROM students s WHERE s.class_id = ? ORDER BY s.name COLLATE NOCASE`)
    .bind(c.id).all()).results;
  return json({ class: { name: c.name, level: c.level }, teachers: await teacherNames(env, c.id),
                students: st.map((s) => ({ id: s.id, name: s.name, pin: !!s.pin })) });
}

/* POST /api/s/code-join  {code, student, pin} — the first time, the PIN is set; after that it must match. */
export async function codeJoin(request, env) {
  if (!fromThisSite(request)) return json({ error: "origin" }, 403);
  if (!env.LINK_KEY) return json({ error: "unavailable" }, 503);
  if (await tooMany(request, env, "pin")) return json({ error: "slow" }, 429);
  const body = (await readJson(request)) || {};
  const pin = String(body.pin || "");
  if (!/^[0-9]{4}$/.test(pin)) return json({ error: "pin_format" }, 400);
  const c = await classFromCode(env, body.code);
  if (!c) { await missed(request, env, "pin"); return json({ error: "code" }, 404); }
  if (c.join_locked || c.archived) return json({ error: "locked" }, 403);
  if (!isId(body.student)) return json({ error: "student" }, 400);
  const st = await env.DB.prepare(
    `SELECT s.id, s.name, c.id AS class_id, c.name AS class_name, c.level FROM students s JOIN classes c ON c.id = s.class_id
     WHERE s.id = ? AND s.class_id = ?`).bind(body.student, c.id).first();
  if (!st) return json({ error: "student" }, 404);
  const t = now();
  const p = await env.DB.prepare("SELECT * FROM pins WHERE student_id = ?").bind(st.id).first();
  const h = await pinHash(env, st.id, pin);
  if (!p) {
    // first time: this PIN becomes theirs (INSERT OR IGNORE, so two devices racing can't both set one)
    const r = await env.DB.prepare("INSERT OR IGNORE INTO pins (student_id, pin_hash, fails, locked_until) VALUES (?, ?, 0, 0)").bind(st.id, h).run();
    if (!r.meta || r.meta.changes !== 1) return json({ error: "pin" }, 403);
    const res = await newDevice(env, st);
    return withFlag(res, { pin_set: true });
  }
  if (p.locked_until > t) return json({ error: "pin_locked", minutes: Math.ceil((p.locked_until - t) / 60) }, 429);
  if (!sameString(h, p.pin_hash)) {
    await missed(request, env, "pin");
    const fails = p.fails + 1;
    await env.DB.prepare("UPDATE pins SET fails = ?, locked_until = ? WHERE student_id = ?")
      .bind(fails >= PIN_FAILS ? 0 : fails, fails >= PIN_FAILS ? t + PIN_LOCK : 0, st.id).run();
    return json(fails >= PIN_FAILS ? { error: "pin_locked", minutes: PIN_LOCK / 60 } : { error: "pin", left: PIN_FAILS - fails }, fails >= PIN_FAILS ? 429 : 403);
  }
  if (p.fails) await env.DB.prepare("UPDATE pins SET fails = 0 WHERE student_id = ?").bind(st.id).run();
  return newDevice(env, st);
}

/* A writing's marks out of 20 (null if not marked). */
export function total(marks) {
  let m = null;
  try { m = typeof marks === "string" ? JSON.parse(marks) : marks; } catch (e) {}
  if (!m) return null;
  return ["c", "a", "o", "l"].reduce((n, k) => n + (Number(m[k]) || 0), 0);
}

async function withFlag(res, extra) {
  const data = await res.json();
  return json({ ...data, ...extra });
}

/* GET /api/s/me — the student, their class and their homework (with how far they got). */
export async function me(request, env) {
  const d = await device(request, env);
  if (!d) return json({ error: "device" }, 401);
  const t = now();
  const hw = (await env.DB.prepare(
    `SELECT * FROM assignments WHERE class_id = ? AND (student_id IS NULL OR student_id = ?)
     AND (due_at IS NULL OR due_at > ?) ORDER BY COALESCE(due_at, created_at + 3153600000), created_at`)
    .bind(d.class_id, d.id, t - 21 * 86400).all()).results;
  let done = [], wr = [];
  if (hw.length) {
    const since = Math.min(...hw.map((a) => a.created_at));
    [done, wr] = (await Promise.all([
      env.DB.prepare("SELECT page, set_no, score, max, at FROM results WHERE student_id = ? AND at >= ?").bind(d.id, since).all(),
      env.DB.prepare("SELECT page, task, sent_at, marks, returned_at FROM writings WHERE student_id = ? AND sent_at >= ?").bind(d.id, since).all(),
    ])).map((r) => r.results);
  }
  const homework = hw.map((a) => {
    let items = [];
    try { items = JSON.parse(a.items); } catch (e) {}
    items = items.map((it) => {
      let best = null;
      for (const r of done) {
        if (r.page !== it.page || r.at < a.created_at || (it.set && r.set_no !== it.set)) continue;
        if (!best || r.score / (r.max || 1) > best.score / (best.max || 1)) best = { score: r.score, max: r.max };
      }
      // a writing task: done once sent; its score once the teacher has returned it (best keeps "done" for every page)
      for (const w of wr) {
        if (w.page !== it.page || w.sent_at < a.created_at || (it.set && w.task !== it.set)) continue;
        const sc = w.returned_at ? total(w.marks) : null;
        if (!best || (sc !== null && (best.score == null || sc > best.score))) best = sc === null ? { sent: true } : { score: sc, max: 20, sent: true };
      }
      return { ...it, best };
    });
    const hideKey = !d.archived && (a.answers === "never" || (a.answers === "after_due" && (a.due_at == null || t < a.due_at)));
    return { id: a.id, title: a.title, note: a.note, due_at: a.due_at, answers: a.answers, mine: !!a.student_id, hideKey, items };
  });
  const msg = await env.DB.prepare("SELECT text, by_name, updated_at FROM class_notes WHERE class_id = ?").bind(d.class_id).first();
  return json({ student: { name: d.name }, class: { id: d.class_id, name: d.class_name, level: d.level, archived: !!d.archived },
                teachers: await teacherNames(env, d.class_id), homework, now: t,
                message: msg ? { text: msg.text, by: msg.by_name, at: msg.updated_at } : null });
}

/* POST /api/s/result  {page, set, part, title, score, max, mistakes, seconds, attempt, revealed, answers}
   mistakes: [{n, given, correct, q}] (q: the question, as text). answers: the set's boxes and options as the student left
   them (quiz.js snapshot: 0/1 for an option, the text of a box), kept in result_answers for the teacher. */
export async function result(request, env) {
  if (!fromThisSite(request)) return json({ error: "origin" }, 403);
  const d = await device(request, env);
  if (!d) return json({ error: "device" }, 401);
  if (d.archived) return json({ error: "archived" }, 409);
  const b = await readJson(request, 65536);
  if (!b || typeof b.page !== "string" || !PAGE_RX.test(b.page)) return json({ error: "page" }, 400);
  const int = (v, lo, hi) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
  const set = int(b.set, 0, 1000), score = int(b.score, 0, 1000), max = int(b.max, 0, 1000);
  if (set === null || score === null || max === null || score > max) return json({ error: "score" }, 400);
  const mistakes = (Array.isArray(b.mistakes) ? b.mistakes.slice(0, 120) : []).map((m) => ({
    n: cleanText(String(m && m.n != null ? m.n : ""), 12), given: cleanText(String((m && m.given) || ""), 200), correct: cleanText(String((m && m.correct) || ""), 200),
    q: cleanText(String((m && m.q) || ""), 300) }));
  let answers = null;
  if (Array.isArray(b.answers) && b.answers.length <= 400 &&
      b.answers.every((v) => v === 0 || v === 1 || (typeof v === "string" && v.length <= 200))) {
    answers = JSON.stringify(b.answers);
    if (answers.length > 24000) answers = null;
  }
  const at = int(b.at, now() - 30 * 86400, now() + 300) || now();     // results saved offline keep their own time
  const row = await env.DB.prepare(
    `INSERT INTO results (student_id, class_id, page, set_no, part, title, score, max, mistakes, seconds, attempt, revealed, at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`)
    .bind(d.id, d.class_id, b.page, set, cleanText(b.part, 200), cleanText(b.title, 300), score, max, JSON.stringify(mistakes),
          int(b.seconds, 0, 86400), int(b.attempt, 0, 10000), b.revealed ? 1 : 0, at).first();
  if (answers && row && row.id) await env.DB.prepare("INSERT INTO result_answers (result_id, answers) VALUES (?, ?)").bind(row.id, answers).run();
  return json({ saved: true });
}

/* POST /api/s/leave — this device leaves the class (the student's results stay with the teacher). */
export async function leave(request, env) {
  if (!fromThisSite(request)) return json({ error: "origin" }, 403);
  const d = await device(request, env);
  if (d) await env.DB.prepare("DELETE FROM devices WHERE token_hash = ?").bind(d.token_hash).run();
  return json({ left: true });
}
