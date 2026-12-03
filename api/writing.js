/* Writing that students hand in and teachers mark (Dec 2026). A student in a teacher's class sends the text of a writing
   task (a task on one of the site's writing pages, or a teacher's own writing task, /custom/<id>); the teacher marks it
   with the four criteria of Cambridge's writing assessment (Content, Communicative achievement, Organisation, Language;
   0–5 each, 20 in all), comments on parts of the text and writes a general comment, then returns it. The student sees
   the marks and comments under My class and on the task's page. */
import { json, newId, isId, cleanText, fromThisSite, readJson, now } from "./lib.js";
import { teacherOr, roleIn, classOr } from "./classes.js";
import { device, total } from "./student.js";

const PAGE_RX = /^\/(?:(?:[a-z0-9]+\/)?writing\.html|custom\/[0-9A-Za-z]{12})$/;   // a writing page, or a teacher's own (writing) set
const MAX_TEXT = 15000, MAX_PER_STUDENT = 400, MAX_NOTES = 150;
const KEYS = ["c", "a", "o", "l"];
const words = (t) => (t.trim().match(/\S+/g) || []).length;

/* The student's text as typed: control characters out (line breaks kept), at most MAX_TEXT characters. */
function cleanBody(v) {
  if (typeof v !== "string") return "";
  return v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").replace(/\s+$/, "").slice(0, MAX_TEXT);
}
function parse(v, fallback) { try { const x = JSON.parse(v); return x == null ? fallback : x; } catch (e) { return fallback; } }

/* What a list shows (no text). */
const brief = (w) => ({
  id: w.id, student_id: w.student_id, page: w.page, task: w.task, title: w.title, words: w.words, sent_at: w.sent_at,
  returned_at: w.returned_at || null, seen_at: w.seen_at || null, marks: w.returned_at ? parse(w.marks, null) : null,
  score: w.returned_at ? total(w.marks) : null,
});
/* Everything, for the student once returned (before that, the marks may be a draft) or for the teacher. */
const full = (w, teacher) => ({
  ...brief(w), text: w.text,
  marks: teacher || w.returned_at ? parse(w.marks, null) : null,
  feedback: teacher || w.returned_at ? w.feedback : "",
  notes: teacher || w.returned_at ? parse(w.notes, []) : [],
});

/* ---------- the student ---------- */

/* POST /api/s/writing  {page, task, title, text} — sends (or, before the teacher returns it, replaces) a text. */
export async function send(request, env) {
  if (!fromThisSite(request)) return json({ error: "origin" }, 403);
  const d = await device(request, env);
  if (!d) return json({ error: "device" }, 401);
  if (d.archived) return json({ error: "archived" }, 409);
  const b = await readJson(request, 65536);
  if (!b || typeof b.page !== "string" || !PAGE_RX.test(b.page)) return json({ error: "page" }, 400);
  const task = Number(b.task);
  if (!Number.isInteger(task) || task < 1 || task > 60) return json({ error: "task" }, 400);
  const text = cleanBody(b.text);
  if (!text.trim()) return json({ error: "empty" }, 400);
  const title = cleanText(b.title, 160), n = words(text), t = now();
  const last = await env.DB.prepare(
    "SELECT id, returned_at FROM writings WHERE student_id = ? AND page = ? AND task = ? ORDER BY sent_at DESC LIMIT 1").bind(d.id, b.page, task).first();
  if (last && !last.returned_at) {
    await env.DB.prepare("UPDATE writings SET text = ?, words = ?, title = ?, sent_at = ? WHERE id = ?").bind(text, n, title, t, last.id).run();
    return json({ writing: { id: last.id, page: b.page, task, title, words: n, sent_at: t, returned_at: null, score: null }, replaced: true });
  }
  const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM writings WHERE student_id = ?").bind(d.id).first();
  if (c.n >= MAX_PER_STUDENT) return json({ error: "too_many" }, 400);
  const id = newId();
  await env.DB.prepare(`INSERT INTO writings (id, student_id, class_id, page, task, title, text, words, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, d.id, d.class_id, b.page, task, title, text, n, t).run();
  return json({ writing: { id, page: b.page, task, title, words: n, sent_at: t, returned_at: null, score: null }, replaced: false });
}

/* GET /api/s/writing — the student's writing, newest first (no texts). */
export async function mine(request, env) {
  const d = await device(request, env);
  if (!d) return json({ error: "device" }, 401);
  const rows = (await env.DB.prepare(
    "SELECT id, student_id, page, task, title, words, sent_at, marks, returned_at, seen_at FROM writings WHERE student_id = ? ORDER BY sent_at DESC LIMIT 300")
    .bind(d.id).all()).results;
  return json({ writings: rows.map(brief) });
}

/* GET /api/s/writing/:wid — one of the student's texts, with the marks and comments once returned. */
export async function mineOne(request, env, p) {
  const d = await device(request, env);
  if (!d) return json({ error: "device" }, 401);
  if (!isId(p.wid)) return json({ error: "not_found" }, 404);
  const w = await env.DB.prepare("SELECT * FROM writings WHERE id = ? AND student_id = ?").bind(p.wid, d.id).first();
  if (!w) return json({ error: "not_found" }, 404);
  if (w.returned_at && !w.seen_at) await env.DB.prepare("UPDATE writings SET seen_at = ? WHERE id = ?").bind(now(), w.id).run();
  return json({ writing: full(w, false) });
}

/* ---------- the teacher ---------- */

/* GET /api/classes/:id/writings — every text sent in the class (last 400 days, no texts). */
export async function classList(request, env, p) {
  const a = await classOr(request, env, p.id);
  if (a.res) return a.res;
  const rows = (await env.DB.prepare(
    `SELECT id, student_id, page, task, title, words, sent_at, marks, returned_at, seen_at FROM writings
     WHERE class_id = ? AND sent_at > ? ORDER BY sent_at DESC LIMIT 5000`).bind(p.id, now() - 400 * 86400).all()).results;
  return json({ writings: rows.map(brief) });
}

/* A writing of one of the teacher's classes, or an answer to send back. */
async function writingOr(request, env, wid) {
  const a = await teacherOr(request, env);
  if (a.res) return a;
  if (!isId(wid)) return { res: json({ error: "not_found" }, 404) };
  const w = await env.DB.prepare("SELECT * FROM writings WHERE id = ?").bind(wid).first();
  if (!w || !(await roleIn(env, w.class_id, a.t.id))) return { res: json({ error: "not_found" }, 404) };
  return { t: a.t, w };
}

/* GET /api/writings/:wid — the text, its marks and comments, the student's name and their other texts for the task. */
export async function get(request, env, p) {
  const a = await writingOr(request, env, p.wid);
  if (a.res) return a.res;
  const w = a.w;
  const [st, others, by] = await Promise.all([
    env.DB.prepare("SELECT name FROM students WHERE id = ?").bind(w.student_id).first(),
    env.DB.prepare("SELECT id, sent_at, marks, returned_at, words FROM writings WHERE student_id = ? AND page = ? AND task = ? AND id != ? ORDER BY sent_at DESC")
      .bind(w.student_id, w.page, w.task, w.id).all(),
    w.marked_by ? env.DB.prepare("SELECT name FROM teachers WHERE id = ?").bind(w.marked_by).first() : null,
  ]);
  return json({ writing: { ...full(w, true), student: st ? st.name : "", marked_by: by ? by.name : null },
                others: others.results.map((o) => ({ id: o.id, sent_at: o.sent_at, words: o.words, returned_at: o.returned_at || null, score: o.returned_at ? total(o.marks) : null })) });
}

/* POST /api/writings/:wid  {marks: {c, a, o, l}, feedback, notes: [{s, e, t}], sent_at, return: true|false}
   Saves the marking; with return, the student sees it. sent_at must be the version the teacher opened (the student may
   have sent a new version in the meantime: then 409, and the teacher opens it again). */
export async function mark(request, env, p) {
  const a = await writingOr(request, env, p.wid);
  if (a.res) return a.res;
  const w = a.w;
  const b = await readJson(request, 65536);
  if (!b) return json({ error: "body" }, 400);
  if (Number(b.sent_at) !== w.sent_at) return json({ error: "changed" }, 409);
  let marks = null;
  if (b.marks != null) {
    marks = {};
    for (const k of KEYS) {
      const v = Number(b.marks[k]);
      if (!Number.isInteger(v) || v < 0 || v > 5) return json({ error: "marks" }, 400);
      marks[k] = v;
    }
  }
  if (b.return && !marks) return json({ error: "marks" }, 400);
  const len = w.text.length, notes = [];
  if (Array.isArray(b.notes)) {
    if (b.notes.length > MAX_NOTES) return json({ error: "notes" }, 400);
    for (const n of b.notes) {
      const s = Number(n && n.s), e = Number(n && n.e), t = cleanText(String((n && n.t) || ""), 600);
      if (!Number.isInteger(s) || !Number.isInteger(e) || s < 0 || e > len || e <= s || !t) return json({ error: "notes" }, 400);
      notes.push({ s, e, t });
    }
    notes.sort((x, y) => x.s - y.s || x.e - y.e);
  }
  const feedback = typeof b.feedback === "string" ? b.feedback.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, 4000) : "";
  const back = b.return ? now() : (w.returned_at || null);
  await env.DB.prepare("UPDATE writings SET marks = ?, feedback = ?, notes = ?, marked_by = ?, returned_at = ?, seen_at = CASE WHEN ? THEN NULL ELSE seen_at END WHERE id = ?")
    .bind(marks ? JSON.stringify(marks) : null, feedback, JSON.stringify(notes), a.t.id, back, b.return ? 1 : 0, w.id).run();
  return json({ saved: true, returned_at: back, score: marks && back ? total(marks) : null });
}

/* POST /api/writings/:wid/delete */
export async function remove(request, env, p) {
  const a = await writingOr(request, env, p.wid);
  if (a.res) return a.res;
  await env.DB.prepare("DELETE FROM writings WHERE id = ?").bind(a.w.id).run();
  return json({ deleted: true });
}
