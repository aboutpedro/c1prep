/* The teacher's classes: students and their personal links, homework, results and co-teachers. Every route here
   starts from the signed-in teacher (auth.currentTeacher) and checks that the class is theirs (owner or co-teacher)
   before reading or changing anything. */
import { json, newId, isId, hmac, cleanName, cleanText, randomToken, hashToken, fromThisSite, readJson, now, classCode } from "./lib.js";
import { currentTeacher } from "./auth.js";
import { deleteTeacherSetStatements, teacherFiles, deleteTeacherFiles } from "./sets.js";
import { deleteClassLive, deleteStudentLive } from "./live.js";

const LEVELS = ["", "A1", "A2", "B1", "B2", "C1", "C2", "Kids"];
const MAX_CLASSES = 60, MAX_STUDENTS = 100, MAX_ITEMS = 40;
const ANSWERS = ["now", "after_due", "never"];
const PAGE_RX = /^\/(?:(?:[a-z0-9]+\/)?[a-z0-9-]+\.html|custom\/[0-9A-Za-z]{12})$/;   // a page of the site, or a teacher's own set
const INVITE_DAYS = 7;

/* ---------- shared ---------- */

/* The signed-in teacher, or an answer to send back (signed out, or a POST from another site). */
export async function teacherOr(request, env) {
  if (request.method !== "GET" && !fromThisSite(request)) return { res: json({ error: "origin" }, 403) };
  const t = await currentTeacher(request, env);
  return t ? { t } : { res: json({ error: "signed_out" }, 401) };
}

/* The teacher's role in a class ("owner" or "co"), or null when it isn't their class. */
export async function roleIn(env, classId, teacherId) {
  if (!isId(classId)) return null;
  const r = await env.DB.prepare("SELECT role FROM class_teachers WHERE class_id = ? AND teacher_id = ?").bind(classId, teacherId).first();
  return r ? r.role : null;
}

/* For a route on one class: the teacher, their role and the class, or an answer to send back. */
export async function classOr(request, env, classId, ownerOnly) {
  const a = await teacherOr(request, env);
  if (a.res) return a;
  const role = await roleIn(env, classId, a.t.id);
  if (!role) return { res: json({ error: "not_found" }, 404) };
  if (ownerOnly && role !== "owner") return { res: json({ error: "owner_only" }, 403) };
  const c = await env.DB.prepare("SELECT * FROM classes WHERE id = ?").bind(classId).first();
  if (!c) return { res: json({ error: "not_found" }, 404) };
  return { t: a.t, role, c };
}

/* A student's personal link, worked out from their id and link version (null until LINK_KEY is set). */
export async function studentLink(env, origin, s) {
  if (!env.LINK_KEY) return null;
  return `${origin}/class.html#s=${s.id}.${await joinSig(env, s.id, s.link_version)}`;
}
export async function joinSig(env, id, version) {
  return (await hmac(env.LINK_KEY, `join:${id}:${version}`)).slice(0, 22);
}

const publicClass = (c) => ({ id: c.id, name: c.name, level: c.level, join_locked: !!c.join_locked, archived: !!c.archived, created_at: c.created_at });
function parseAssignment(a) {
  let items = [];
  try { items = JSON.parse(a.items); } catch (e) {}
  return { id: a.id, student_id: a.student_id, title: a.title, note: a.note, items, due_at: a.due_at, answers: a.answers, created_at: a.created_at };
}

/* Everything kept for a class, as statements for one batch. */
function deleteClassStatements(env, classId) {
  return [
    env.DB.prepare("DELETE FROM pins WHERE student_id IN (SELECT id FROM students WHERE class_id = ?)").bind(classId),
    env.DB.prepare("DELETE FROM class_codes WHERE class_id = ?").bind(classId),
    env.DB.prepare("DELETE FROM class_notes WHERE class_id = ?").bind(classId),
    ...deleteClassLive(env, classId),
    env.DB.prepare("DELETE FROM devices WHERE student_id IN (SELECT id FROM students WHERE class_id = ?)").bind(classId),
    env.DB.prepare("DELETE FROM result_answers WHERE result_id IN (SELECT id FROM results WHERE class_id = ?)").bind(classId),
    env.DB.prepare("DELETE FROM results WHERE class_id = ?").bind(classId),
    env.DB.prepare("DELETE FROM writings WHERE class_id = ?").bind(classId),
    env.DB.prepare("DELETE FROM students WHERE class_id = ?").bind(classId),
    env.DB.prepare("DELETE FROM assignments WHERE class_id = ?").bind(classId),
    env.DB.prepare("DELETE FROM invites WHERE class_id = ?").bind(classId),
    env.DB.prepare("DELETE FROM class_teachers WHERE class_id = ?").bind(classId),
    env.DB.prepare("DELETE FROM classes WHERE id = ?").bind(classId),
  ];
}

/* When a teacher deletes their account: the classes they own go with it; they leave the ones they co-teach. */
export async function deleteTeacherClasses(env, teacherId) {
  const owned = (await env.DB.prepare("SELECT class_id FROM class_teachers WHERE teacher_id = ? AND role = 'owner'").bind(teacherId).all()).results;
  const st = [];
  for (const r of owned) st.push(...deleteClassStatements(env, r.class_id));
  st.push(env.DB.prepare("DELETE FROM class_teachers WHERE teacher_id = ?").bind(teacherId));
  st.push(env.DB.prepare("DELETE FROM invites WHERE created_by = ?").bind(teacherId));
  st.push(...deleteTeacherSetStatements(env, teacherId));
  const files = await teacherFiles(env, teacherId);
  await env.DB.batch(st);
  await deleteTeacherFiles(env, files);
  return owned.length;
}

/* ---------- classes ---------- */

/* GET /api/classes */
export async function list(request, env) {
  const a = await teacherOr(request, env);
  if (a.res) return a.res;
  const rows = (await env.DB.prepare(
    `SELECT c.*, ct.role,
       (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS students,
       (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.joined_at IS NOT NULL) AS joined,
       (SELECT COUNT(*) FROM writings w WHERE w.class_id = c.id AND w.returned_at IS NULL) AS tomark,
       (SELECT a.due_at || '|' || a.title FROM assignments a WHERE a.class_id = c.id AND a.due_at >= ? ORDER BY a.due_at LIMIT 1) AS next_hw
     FROM class_teachers ct JOIN classes c ON c.id = ct.class_id
     WHERE ct.teacher_id = ? ORDER BY c.archived, c.created_at DESC`).bind(now() - 86400, a.t.id).all()).results;
  // for the teacher home's Continue (Dec 2026): texts waiting to be marked, and the next homework due (from yesterday on)
  const next = (v) => { if (!v) return null; const i = String(v).indexOf("|"); return { due_at: Number(String(v).slice(0, i)), title: String(v).slice(i + 1) }; };
  return json({ classes: rows.map((c) => ({ ...publicClass(c), role: c.role, students: c.students, joined: c.joined, tomark: c.tomark, next_hw: next(c.next_hw) })) });
}

/* POST /api/classes  {name, level} */
export async function create(request, env) {
  const a = await teacherOr(request, env);
  if (a.res) return a.res;
  const body = await readJson(request);
  const name = cleanText(body && body.name, 80), level = body && LEVELS.includes(body.level) ? body.level : "";
  if (!name) return json({ error: "name" }, 400);
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM class_teachers WHERE teacher_id = ? AND role = 'owner'").bind(a.t.id).first();
  if (n.n >= MAX_CLASSES) return json({ error: "too_many" }, 400);
  const id = newId(), t = now();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO classes (id, owner_id, name, level, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, a.t.id, name, level, t),
    env.DB.prepare("INSERT INTO class_teachers (class_id, teacher_id, role, added_at) VALUES (?, ?, 'owner', ?)").bind(id, a.t.id, t),
  ]);
  return json({ class: { id, name, level, join_locked: false, archived: false, created_at: t, role: "owner", students: 0, joined: 0 } });
}

/* GET /api/classes/:id */
export async function get(request, env, p) {
  const a = await classOr(request, env, p.id);
  if (a.res) return a.res;
  const origin = new URL(request.url).origin;
  const [teachers, students, assignments, code, msg] = await Promise.all([
    env.DB.prepare(`SELECT t.id, t.name, t.email, ct.role FROM class_teachers ct JOIN teachers t ON t.id = ct.teacher_id
                    WHERE ct.class_id = ? ORDER BY ct.role DESC, ct.added_at`).bind(p.id).all(),
    env.DB.prepare(`SELECT s.*, (SELECT COUNT(*) FROM devices d WHERE d.student_id = s.id) AS devices,
                    EXISTS (SELECT 1 FROM pins x WHERE x.student_id = s.id) AS pin
                    FROM students s WHERE s.class_id = ? ORDER BY s.name COLLATE NOCASE`).bind(p.id).all(),
    env.DB.prepare("SELECT * FROM assignments WHERE class_id = ? ORDER BY created_at DESC").bind(p.id).all(),
    env.DB.prepare("SELECT version FROM class_codes WHERE class_id = ?").bind(p.id).first(),
    env.DB.prepare("SELECT text, by_name, updated_at FROM class_notes WHERE class_id = ?").bind(p.id).first(),
  ]);
  const studs = [];
  for (const s of students.results) {
    studs.push({ id: s.id, name: s.name, joined_at: s.joined_at, last_seen_at: s.last_seen_at, devices: s.devices, pin: !!s.pin, link: await studentLink(env, origin, s) });
  }
  return json({
    class: publicClass(a.c), role: a.role, linksReady: !!env.LINK_KEY,
    code: code && env.LINK_KEY ? await classCode(env.LINK_KEY, p.id, code.version) : null,
    teachers: teachers.results.map((x) => ({ id: x.id, name: x.name, email: x.email, role: x.role, me: x.id === a.t.id })),
    students: studs,
    assignments: assignments.results.map(parseAssignment),
    message: msg ? { text: msg.text, by: msg.by_name, at: msg.updated_at } : null,
  });
}

/* POST /api/classes/:id/message  {text} — the message at the top of the students' My class (empty text: no message). */
export async function message(request, env, p) {
  const a = await classOr(request, env, p.id);
  if (a.res) return a.res;
  const body = (await readJson(request)) || {};
  const text = typeof body.text === "string" ? body.text.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, 1000) : "";
  if (!text) {
    await env.DB.prepare("DELETE FROM class_notes WHERE class_id = ?").bind(p.id).run();
    return json({ message: null });
  }
  const t = now();
  await env.DB.prepare("INSERT OR REPLACE INTO class_notes (class_id, text, by_name, updated_at) VALUES (?, ?, ?, ?)").bind(p.id, text, a.t.name, t).run();
  return json({ message: { text, by: a.t.name, at: t } });
}

/* POST /api/classes/:id  {name?, level?, join_locked?, archived?} */
export async function update(request, env, p) {
  const a = await classOr(request, env, p.id);
  if (a.res) return a.res;
  const body = (await readJson(request)) || {};
  const c = { ...a.c };
  if ("name" in body) { const n = cleanText(body.name, 80); if (!n) return json({ error: "name" }, 400); c.name = n; }
  if ("level" in body) { if (!LEVELS.includes(body.level)) return json({ error: "level" }, 400); c.level = body.level; }
  if ("join_locked" in body) c.join_locked = body.join_locked ? 1 : 0;
  if ("archived" in body) c.archived = body.archived ? 1 : 0;
  await env.DB.prepare("UPDATE classes SET name = ?, level = ?, join_locked = ?, archived = ? WHERE id = ?")
    .bind(c.name, c.level, c.join_locked, c.archived, c.id).run();
  return json({ class: publicClass(c) });
}

/* POST /api/classes/:id/delete  {confirm: "delete"} — owner only */
export async function remove(request, env, p) {
  const a = await classOr(request, env, p.id, true);
  if (a.res) return a.res;
  const body = await readJson(request);
  if (!body || body.confirm !== "delete") return json({ error: "confirm" }, 400);
  await env.DB.batch(deleteClassStatements(env, p.id));
  return json({ deleted: true });
}

/* ---------- students ---------- */

/* POST /api/classes/:id/students  {names: [...]} */
export async function addStudents(request, env, p) {
  const a = await classOr(request, env, p.id);
  if (a.res) return a.res;
  const body = await readJson(request, 32768);
  const names = Array.isArray(body && body.names) ? body.names.map(cleanName).filter(Boolean) : [];
  if (!names.length) return json({ error: "names" }, 400);
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM students WHERE class_id = ?").bind(p.id).first();
  if (n.n + names.length > MAX_STUDENTS) return json({ error: "too_many", max: MAX_STUDENTS }, 400);
  const t = now();
  await env.DB.batch(names.map((name) =>
    env.DB.prepare("INSERT INTO students (id, class_id, name, created_at) VALUES (?, ?, ?, ?)").bind(newId(), p.id, name, t)));
  return json({ added: names.length });
}

/* A student of one of the teacher's classes, or an answer to send back. */
async function studentOr(request, env, sid) {
  const a = await teacherOr(request, env);
  if (a.res) return a;
  if (!isId(sid)) return { res: json({ error: "not_found" }, 404) };
  const s = await env.DB.prepare("SELECT * FROM students WHERE id = ?").bind(sid).first();
  if (!s || !(await roleIn(env, s.class_id, a.t.id))) return { res: json({ error: "not_found" }, 404) };
  return { t: a.t, s };
}

/* POST /api/students/:sid  {name} */
export async function renameStudent(request, env, p) {
  const a = await studentOr(request, env, p.sid);
  if (a.res) return a.res;
  const body = await readJson(request);
  const name = cleanName(body && body.name);
  if (!name) return json({ error: "name" }, 400);
  await env.DB.prepare("UPDATE students SET name = ? WHERE id = ?").bind(name, a.s.id).run();
  return json({ ok: true });
}

/* POST /api/students/:sid/new-link — the old link stops working, and so do the devices that joined with it. */
export async function newLink(request, env, p) {
  const a = await studentOr(request, env, p.sid);
  if (a.res) return a.res;
  await env.DB.batch([
    env.DB.prepare("UPDATE students SET link_version = link_version + 1, joined_at = NULL WHERE id = ?").bind(a.s.id),
    env.DB.prepare("DELETE FROM devices WHERE student_id = ?").bind(a.s.id),
  ]);
  const s = { ...a.s, link_version: a.s.link_version + 1 };
  return json({ link: await studentLink(env, new URL(request.url).origin, s) });
}

/* POST /api/students/:sid/reset-pin — the student chooses a new PIN the next time they join with the class code. */
export async function resetPin(request, env, p) {
  const a = await studentOr(request, env, p.sid);
  if (a.res) return a.res;
  await env.DB.prepare("DELETE FROM pins WHERE student_id = ?").bind(a.s.id).run();
  return json({ ok: true });
}

/* POST /api/students/:sid/delete — the student, their devices, their results, their writing and their own homework. */
export async function removeStudent(request, env, p) {
  const a = await studentOr(request, env, p.sid);
  if (a.res) return a.res;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM devices WHERE student_id = ?").bind(a.s.id),
    env.DB.prepare("DELETE FROM pins WHERE student_id = ?").bind(a.s.id),
    ...deleteStudentLive(env, a.s.id),
    env.DB.prepare("DELETE FROM result_answers WHERE result_id IN (SELECT id FROM results WHERE student_id = ?)").bind(a.s.id),
    env.DB.prepare("DELETE FROM results WHERE student_id = ?").bind(a.s.id),
    env.DB.prepare("DELETE FROM writings WHERE student_id = ?").bind(a.s.id),
    env.DB.prepare("DELETE FROM assignments WHERE student_id = ?").bind(a.s.id),
    env.DB.prepare("DELETE FROM students WHERE id = ?").bind(a.s.id),
  ]);
  return json({ deleted: true });
}

/* POST /api/classes/:id/code  {action: "on" | "new" | "off"} — the class code for joining with a PIN. */
export async function code(request, env, p) {
  const a = await classOr(request, env, p.id);
  if (a.res) return a.res;
  if (!env.LINK_KEY) return json({ error: "unavailable" }, 503);
  const body = (await readJson(request)) || {};
  if (body.action === "off") {
    await env.DB.prepare("DELETE FROM class_codes WHERE class_id = ?").bind(p.id).run();
    return json({ code: null });
  }
  if (body.action !== "on" && body.action !== "new") return json({ error: "action" }, 400);
  const cur = await env.DB.prepare("SELECT version FROM class_codes WHERE class_id = ?").bind(p.id).first();
  if (cur && body.action === "on") return json({ code: await classCode(env.LINK_KEY, p.id, cur.version) });
  // a new code (a clash with another class's code is very unlikely; try the next version then)
  for (let v = (cur ? cur.version : 0) + 1, tries = 0; tries < 5; v++, tries++) {
    const c = await classCode(env.LINK_KEY, p.id, v);
    const clash = await env.DB.prepare("SELECT class_id FROM class_codes WHERE code_hash = ? AND class_id != ?").bind(await hashToken(c), p.id).first();
    if (clash) continue;
    await env.DB.prepare("INSERT OR REPLACE INTO class_codes (class_id, code_hash, version) VALUES (?, ?, ?)").bind(p.id, await hashToken(c), v).run();
    return json({ code: c });
  }
  return json({ error: "server" }, 500);
}

/* ---------- results ---------- */

/* GET /api/classes/:id/results — the last 400 days, newest first. */
export async function results(request, env, p) {
  const a = await classOr(request, env, p.id);
  if (a.res) return a.res;
  const rows = (await env.DB.prepare(
    `SELECT id, student_id, page, set_no, part, title, score, max, mistakes, seconds, attempt, revealed, at,
            EXISTS (SELECT 1 FROM result_answers WHERE result_id = results.id) AS has_answers
     FROM results WHERE class_id = ? AND at > ? ORDER BY at DESC LIMIT 20000`).bind(p.id, now() - 400 * 86400).all()).results;
  return json({ results: rows.map((r) => { let m = []; try { m = JSON.parse(r.mistakes); } catch (e) {}
    return { ...r, mistakes: m, revealed: !!r.revealed, has_answers: !!r.has_answers }; }) });
}

/* GET /api/classes/:id/results/:rid/answers — the answers a student gave in one checked set, so the teacher can open
   the set as the student left it. */
export async function resultAnswers(request, env, p) {
  const a = await classOr(request, env, p.id);
  if (a.res) return a.res;
  const rid = Number(p.rid);
  if (!Number.isInteger(rid) || rid < 1) return json({ error: "not_found" }, 404);
  const r = await env.DB.prepare(
    "SELECT ra.answers FROM result_answers ra JOIN results r ON r.id = ra.result_id WHERE r.id = ? AND r.class_id = ?").bind(rid, p.id).first();
  if (!r) return json({ error: "not_found" }, 404);
  let v = null;
  try { v = JSON.parse(r.answers); } catch (e) {}
  return json({ answers: Array.isArray(v) ? v : null });
}

/* ---------- homework ---------- */

function cleanItems(list) {
  if (!Array.isArray(list) || !list.length || list.length > MAX_ITEMS) return null;
  const out = [];
  for (const it of list) {
    if (!it || typeof it.page !== "string" || !PAGE_RX.test(it.page)) return null;
    const set = Number(it.set);
    if (!Number.isInteger(set) || set < 0 || set > 200) return null;
    out.push({ page: it.page, set, label: cleanText(it.label, 200) });
  }
  return out;
}

/* POST /api/classes/:id/assignments  {title, note, items, due_at, answers, student_id} */
export async function addAssignment(request, env, p) {
  const a = await classOr(request, env, p.id);
  if (a.res) return a.res;
  const body = await readJson(request, 32768);
  if (!body) return json({ error: "body" }, 400);
  const items = cleanItems(body.items);
  if (!items) return json({ error: "items" }, 400);
  const title = cleanText(body.title, 120) || items[0].label.slice(0, 120) || "Homework";
  const note = cleanText(body.note, 1000);
  const answers = ANSWERS.includes(body.answers) ? body.answers : "now";
  let due = body.due_at == null || body.due_at === "" ? null : Number(body.due_at);
  if (due !== null && (!Number.isInteger(due) || due < now() - 86400 || due > now() + 2 * 366 * 86400)) return json({ error: "due" }, 400);
  if (answers === "after_due" && due === null) return json({ error: "due_needed" }, 400);
  let sid = null;
  if (body.student_id) {
    const s = isId(body.student_id) && await env.DB.prepare("SELECT id FROM students WHERE id = ? AND class_id = ?").bind(body.student_id, p.id).first();
    if (!s) return json({ error: "student" }, 400);
    sid = s.id;
  }
  const row = { id: newId(), class_id: p.id, student_id: sid, title, note, items: JSON.stringify(items), due_at: due, answers, created_by: a.t.id, created_at: now() };
  await env.DB.prepare(`INSERT INTO assignments (id, class_id, student_id, title, note, items, due_at, answers, created_by, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(row.id, row.class_id, row.student_id, row.title, row.note, row.items, row.due_at, row.answers, row.created_by, row.created_at).run();
  return json({ assignment: parseAssignment(row) });
}

/* The due date as sent (null for none), or false when it isn't a date the homework can have. */
function dueOf(v) {
  if (v == null || v === "") return null;
  const due = Number(v);
  return Number.isInteger(due) && due >= now() - 86400 && due <= now() + 2 * 366 * 86400 ? due : false;
}

/* POST /api/assignments/:aid  {title?, note?, due_at?, answers?} — change homework already set (its exercises stay). */
export async function updateAssignment(request, env, p) {
  const a = await teacherOr(request, env);
  if (a.res) return a.res;
  const row = isId(p.aid) && await env.DB.prepare("SELECT * FROM assignments WHERE id = ?").bind(p.aid).first();
  if (!row || !(await roleIn(env, row.class_id, a.t.id))) return json({ error: "not_found" }, 404);
  const body = (await readJson(request)) || {};
  const r = { ...row };
  if ("title" in body) { const t = cleanText(body.title, 120); if (!t) return json({ error: "title" }, 400); r.title = t; }
  if ("note" in body) r.note = cleanText(body.note, 1000);
  if ("due_at" in body) {
    if (body.due_at != null && body.due_at !== "" && Number(body.due_at) === row.due_at) r.due_at = row.due_at;   // unchanged (even if already past)
    else { const d = dueOf(body.due_at); if (d === false) return json({ error: "due" }, 400); r.due_at = d; }
  }
  if ("answers" in body) { if (!ANSWERS.includes(body.answers)) return json({ error: "answers" }, 400); r.answers = body.answers; }
  if (r.answers === "after_due" && r.due_at == null) return json({ error: "due_needed" }, 400);
  await env.DB.prepare("UPDATE assignments SET title = ?, note = ?, due_at = ?, answers = ? WHERE id = ?").bind(r.title, r.note, r.due_at, r.answers, r.id).run();
  return json({ assignment: parseAssignment(r) });
}

/* POST /api/assignments/:aid/copy  {class_id, due_at?} — the same homework for another of the teacher's classes (for the
   whole class there). */
export async function copyAssignment(request, env, p) {
  const a = await teacherOr(request, env);
  if (a.res) return a.res;
  const row = isId(p.aid) && await env.DB.prepare("SELECT * FROM assignments WHERE id = ?").bind(p.aid).first();
  if (!row || !(await roleIn(env, row.class_id, a.t.id))) return json({ error: "not_found" }, 404);
  const body = (await readJson(request)) || {};
  if (!(await roleIn(env, body.class_id, a.t.id))) return json({ error: "class" }, 404);
  const due = "due_at" in body ? dueOf(body.due_at) : (row.due_at && row.due_at > now() ? row.due_at : null);
  if (due === false) return json({ error: "due" }, 400);
  const answers = row.answers === "after_due" && due == null ? "now" : row.answers;
  const r = { id: newId(), class_id: body.class_id, student_id: null, title: row.title, note: row.note, items: row.items, due_at: due, answers, created_by: a.t.id, created_at: now() };
  await env.DB.prepare(`INSERT INTO assignments (id, class_id, student_id, title, note, items, due_at, answers, created_by, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(r.id, r.class_id, r.student_id, r.title, r.note, r.items, r.due_at, r.answers, r.created_by, r.created_at).run();
  return json({ assignment: parseAssignment(r) });
}

/* POST /api/assignments/:aid/delete */
export async function removeAssignment(request, env, p) {
  const a = await teacherOr(request, env);
  if (a.res) return a.res;
  const row = isId(p.aid) && await env.DB.prepare("SELECT class_id FROM assignments WHERE id = ?").bind(p.aid).first();
  if (!row || !(await roleIn(env, row.class_id, a.t.id))) return json({ error: "not_found" }, 404);
  await env.DB.prepare("DELETE FROM assignments WHERE id = ?").bind(p.aid).run();
  return json({ deleted: true });
}

/* ---------- co-teachers ---------- */

/* POST /api/classes/:id/invites — owner only. The link is shown once; only its SHA-256 is kept, for 7 days. */
export async function invite(request, env, p) {
  const a = await classOr(request, env, p.id, true);
  if (a.res) return a.res;
  const token = randomToken(), t = now();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM invites WHERE expires_at < ?").bind(t),
    env.DB.prepare("INSERT INTO invites (token_hash, class_id, created_by, expires_at) VALUES (?, ?, ?, ?)")
      .bind(await hashToken(token), p.id, a.t.id, t + INVITE_DAYS * 86400),
  ]);
  return json({ link: `${new URL(request.url).origin}/teach/#invite=${token}`, expires_at: t + INVITE_DAYS * 86400 });
}

/* POST /api/invites/accept  {token} — the signed-in teacher joins the class as a co-teacher (each link works once). */
export async function acceptInvite(request, env) {
  const a = await teacherOr(request, env);
  if (a.res) return a.res;
  const body = await readJson(request);
  const token = body && typeof body.token === "string" && body.token.length < 100 ? body.token : "";
  if (!token) return json({ error: "invite" }, 400);
  const hash = await hashToken(token);
  const inv = await env.DB.prepare("SELECT * FROM invites WHERE token_hash = ? AND expires_at > ?").bind(hash, now()).first();
  if (!inv) return json({ error: "invite" }, 404);
  const c = await env.DB.prepare("SELECT id, name FROM classes WHERE id = ?").bind(inv.class_id).first();
  if (!c) return json({ error: "invite" }, 404);
  await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO class_teachers (class_id, teacher_id, role, added_at) VALUES (?, ?, 'co', ?)").bind(c.id, a.t.id, now()),
    env.DB.prepare("DELETE FROM invites WHERE token_hash = ?").bind(hash),
  ]);
  return json({ class: { id: c.id, name: c.name } });
}

/* POST /api/classes/:id/teachers/remove  {teacher_id} — the owner removes a co-teacher, or a co-teacher leaves. */
export async function removeTeacher(request, env, p) {
  const a = await classOr(request, env, p.id);
  if (a.res) return a.res;
  const body = await readJson(request);
  const tid = Number(body && body.teacher_id);
  if (!Number.isInteger(tid)) return json({ error: "teacher" }, 400);
  if (tid !== a.t.id && a.role !== "owner") return json({ error: "owner_only" }, 403);
  const r = await roleIn(env, p.id, tid);
  if (!r) return json({ error: "not_found" }, 404);
  if (r === "owner") return json({ error: "owner" }, 400);
  await env.DB.prepare("DELETE FROM class_teachers WHERE class_id = ? AND teacher_id = ?").bind(p.id, tid).run();
  return json({ removed: true });
}
