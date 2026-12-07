/* Live quiz (teacher area): the teacher shows a set on the class screen, one question at a time, and the students
   answer on their phones with a timer; points for right answers (more for fast ones), a leaderboard after each
   question and a podium at the end. Only the students of the teacher's class can play: a phone that has joined the
   class (header x-fpe-device, as for homework) opens futureperfectenglish.com/live and is in the game.
   No live connection is kept open: the class screen and the phones ask every couple of seconds (the free plan has no
   WebSockets to spare), and each question starts READY_MS after the teacher presses Next, so every phone has it
   before the clock starts. Games are kept for two days, then deleted (with their players and answers). */
import { json, isId, newId, readJson, cleanText, fromThisSite, now } from "./lib.js";
import { classOr, teacherOr, roleIn } from "./classes.js";
import { device } from "./student.js";

const READY_MS = 3000;           // "Get ready": the question is on the screen this long before the answers open
const GRACE_MS = 1500;           // an answer that left the phone just before the end still counts
const MAX_Q = 60, KEEP_DAYS = 2, STALE_H = 4;
const SECONDS = [5, 10, 15, 20, 30, 45, 60, 90, 120];
const ms = () => Date.now();

/* ---------- the questions, as the teacher's screen sends them ---------- */
const str = (v, max) => cleanText(typeof v === "string" ? v : "", max);
/* A typed answer as it is compared: capitals, curly quotes, spaces and a full stop at the end don't matter. */
export function norm(v) {
  return String(v || "").toLowerCase().replace(/[‘’ʼ`´]/g, "'").replace(/[“”]/g, '"')
    .replace(/\s+/g, " ").trim().replace(/[.!]+$/, "").trim();
}
/* {type: "mc", prompt, options, answer} or {type: "type", prompt, first, key, before, after, stem, answers}, with i (where it
   is in the set, for the screen) and gap (the gap's number in a text). Anything else is dropped. */
export function cleanQuestion(q) {
  if (!q || typeof q !== "object") return null;
  const out = { i: Number.isInteger(q.i) && q.i >= 0 && q.i < 1000 ? q.i : 0, prompt: str(q.prompt, 600) };
  if (Number.isInteger(q.gap) && q.gap > 0 && q.gap < 200) out.gap = q.gap;
  if (q.type === "mc") {
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 8) return null;
    out.type = "mc";
    out.options = q.options.map((o) => str(o, 200));
    if (out.options.some((o) => !o) || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= out.options.length) return null;
    out.answer = q.answer;
    return out;
  }
  if (q.type === "type") {
    if (!Array.isArray(q.answers)) return null;
    out.type = "type";
    out.answers = q.answers.slice(0, 12).map((a) => str(a, 200)).filter(Boolean);
    if (!out.answers.length) return null;
    for (const k of ["first", "key", "before", "after", "stem"]) { const v = str(q[k], k === "first" ? 600 : 300); if (v) out[k] = v; }
    return out;
  }
  return null;
}
/* What a phone sees of a question: never the answer. */
function forPhone(q) {
  const o = { type: q.type, prompt: q.prompt };
  for (const k of ["gap", "first", "key", "before", "after", "stem"]) if (q[k] !== undefined) o[k] = q[k];
  if (q.type === "mc") o.options = q.options;
  return o;
}
const rightOf = (q) => (q.type === "mc" ? { answer: q.answer, text: q.options[q.answer] } : { text: q.answers[0], also: q.answers.slice(1, 4) });
function isRight(q, a) {
  if (q.type === "mc") return Number.isInteger(a) && a === q.answer;
  const n = norm(a);
  return !!n && q.answers.some((x) => norm(x) === n);
}
/* Points: 500 to 1,000 for a right answer (1,000 straight away, 500 at the last second), plus 100 for each right answer
   in a row before it (at most 500). */
export function points(elapsed, limitMs, streak) {
  const t = Math.min(Math.max(elapsed, 0), limitMs);
  return Math.round(1000 - 500 * (t / limitMs)) + Math.min(Math.max(streak - 1, 0), 5) * 100;
}

function parseGame(g) {
  let questions = [];
  try { questions = JSON.parse(g.questions); } catch (e) {}
  return { ...g, questions };
}
async function gameOf(env, id) {
  if (!isId(id)) return null;
  const g = await env.DB.prepare("SELECT * FROM live_games WHERE id = ?").bind(id).first();
  return g ? parseGame(g) : null;
}
/* Games older than KEEP_DAYS go, with their players and answers (a few statements, now and then). */
function purgeStatements(env) {
  const old = now() - KEEP_DAYS * 86400;
  return [
    env.DB.prepare("DELETE FROM live_answers WHERE game_id IN (SELECT id FROM live_games WHERE created_at < ?)").bind(old),
    env.DB.prepare("DELETE FROM live_players WHERE game_id IN (SELECT id FROM live_games WHERE created_at < ?)").bind(old),
    env.DB.prepare("DELETE FROM live_games WHERE created_at < ?").bind(old),
  ];
}
/* Everything kept for one class's games (for deleting a class) or one student (for deleting a student). */
export function deleteClassLive(env, classId) {
  return [
    env.DB.prepare("DELETE FROM live_answers WHERE game_id IN (SELECT id FROM live_games WHERE class_id = ?)").bind(classId),
    env.DB.prepare("DELETE FROM live_players WHERE game_id IN (SELECT id FROM live_games WHERE class_id = ?)").bind(classId),
    env.DB.prepare("DELETE FROM live_games WHERE class_id = ?").bind(classId),
  ];
}
export function deleteStudentLive(env, studentId) {
  return [
    env.DB.prepare("DELETE FROM live_answers WHERE student_id = ?").bind(studentId),
    env.DB.prepare("DELETE FROM live_players WHERE student_id = ?").bind(studentId),
  ];
}

/* ---------- the teacher ---------- */

/* POST /api/live  {class_id, title, seconds, questions} — a new game for the class, in the lobby. Any other game of the
   class still running ends. */
export async function create(request, env) {
  const body = await readJson(request, 131072);
  if (!body) return json({ error: "bad" }, 400);
  const a = await classOr(request, env, body.class_id);
  if (a.res) return a.res;
  if (a.c.archived) return json({ error: "archived" }, 409);
  const qs = (Array.isArray(body.questions) ? body.questions.slice(0, MAX_Q) : []).map(cleanQuestion).filter(Boolean);
  if (!qs.length) return json({ error: "questions" }, 400);
  const seconds = SECONDS.includes(body.seconds) ? body.seconds : 20;
  const id = newId(), t = now();
  await env.DB.batch([
    ...(Math.random() < 0.2 ? purgeStatements(env) : []),
    env.DB.prepare("UPDATE live_games SET phase = 'end', updated_at = ? WHERE class_id = ? AND phase <> 'end'").bind(t, a.c.id),
    env.DB.prepare(`INSERT INTO live_games (id, class_id, teacher_id, title, page, set_no, questions, q, phase, started_ms, seconds, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, -1, 'lobby', 0, ?, ?, ?)`)
      .bind(id, a.c.id, a.t.id, str(body.title, 160) || "Live quiz", str(body.page, 200), Number.isInteger(body.set) ? body.set : 0,
            JSON.stringify(qs), seconds, t, t),
  ]);
  return json({ game: { id, questions: qs.length, seconds } });
}

/* The game for a teacher's route, if the class is theirs. */
async function teacherGame(request, env, id) {
  const a = await teacherOr(request, env);
  if (a.res) return a;
  const g = await gameOf(env, id);
  if (!g || !(await roleIn(env, g.class_id, a.t.id))) return { res: json({ error: "not_found" }, 404) };
  return { t: a.t, g };
}

/* GET /api/live/:id — everything the class screen shows: the players and their scores, who has answered the current
   question, and (once it is over) how many chose each option. */
export async function get(request, env, p) {
  const a = await teacherGame(request, env, p.id);
  if (a.res) return a.res;
  const g = a.g;
  const [players, answers, cls] = await Promise.all([
    env.DB.prepare("SELECT student_id, name, score, streak FROM live_players WHERE game_id = ? ORDER BY score DESC, name COLLATE NOCASE").bind(g.id).all(),
    g.q >= 0 ? env.DB.prepare("SELECT student_id, answer, correct, points, ms FROM live_answers WHERE game_id = ? AND q = ?").bind(g.id, g.q).all() : { results: [] },
    env.DB.prepare("SELECT name FROM classes WHERE id = ?").bind(g.class_id).first(),
  ]);
  const by = new Map(answers.results.map((x) => [x.student_id, x]));
  const rights = g.phase === "end"          // right answers per player, for the end (and its CSV) only: it reads every answer
    ? new Map((await env.DB.prepare("SELECT student_id, SUM(correct) AS n FROM live_answers WHERE game_id = ? GROUP BY student_id").bind(g.id).all()).results.map((x) => [x.student_id, x.n]))
    : null;
  const q = g.questions[g.q];
  const out = {
    game: { id: g.id, title: g.title, page: g.page, set: g.set_no, class_id: g.class_id, class_name: cls ? cls.name : "", q: g.q, phase: g.phase,
            seconds: g.seconds, total: g.questions.length, starts_in: g.phase === "question" ? g.started_ms - ms() : null },
    now: ms(),
    questions: g.questions,
    players: players.results.map((x) => {
      const an = by.get(x.student_id);
      const o = { id: x.student_id, name: x.name, score: x.score, streak: x.streak, answered: !!an, correct: an ? !!an.correct : null, points: an ? an.points : 0 };
      if (rights) o.right = rights.get(x.student_id) || 0;
      return o;
    }),
    answered: answers.results.length,
  };
  if (q && g.phase !== "question") {
    if (q.type === "mc") { out.counts = q.options.map(() => 0); for (const x of answers.results) { const k = Number(x.answer); if (out.counts[k] !== undefined) out.counts[k]++; } }
    out.right = answers.results.filter((x) => x.correct).length;
    if (q.type === "type") {          // the wrong answers typed most often (the teacher may want to talk about them)
      const wrong = new Map();
      for (const x of answers.results) if (!x.correct && x.answer) { const k = norm(x.answer); wrong.set(k, (wrong.get(k) || 0) + 1); }
      out.wrong = [...wrong].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([text, n]) => ({ text, n }));
    }
  }
  return json(out);
}

/* POST /api/live/:id  {action: "start" | "next" | "reveal" | "end", q} — the teacher moves the game on. "next" (and
   "start") opens question q (the one after the current one), READY_MS from now; "reveal" closes it; "end" ends the game.
   q must be the question the screen means, so a double click can't skip one. */
export async function update(request, env, p) {
  const a = await teacherGame(request, env, p.id);
  if (a.res) return a.res;
  const g = a.g, body = (await readJson(request)) || {}, t = now();
  if (g.phase === "end") return json({ error: "ended" }, 409);
  if (body.action === "next" || body.action === "start") {
    const next = g.q + 1;
    if (body.q !== next) return json({ error: "stale", q: g.q, phase: g.phase }, 409);
    if (next >= g.questions.length) {
      await env.DB.prepare("UPDATE live_games SET phase = 'end', updated_at = ? WHERE id = ?").bind(t, g.id).run();
      return json({ phase: "end", q: g.q });
    }
    const start = ms() + READY_MS;
    await env.DB.prepare("UPDATE live_games SET q = ?, phase = 'question', started_ms = ?, updated_at = ? WHERE id = ?").bind(next, start, t, g.id).run();
    return json({ phase: "question", q: next, starts_in: READY_MS });
  }
  if (body.action === "reveal") {
    if (body.q !== g.q || g.phase !== "question") return json({ error: "stale", q: g.q, phase: g.phase }, 409);
    await env.DB.prepare("UPDATE live_games SET phase = 'reveal', updated_at = ? WHERE id = ?").bind(t, g.id).run();
    return json({ phase: "reveal", q: g.q });
  }
  if (body.action === "end") {
    await env.DB.prepare("UPDATE live_games SET phase = 'end', updated_at = ? WHERE id = ?").bind(t, g.id).run();
    return json({ phase: "end", q: g.q });
  }
  return json({ error: "action" }, 400);
}

/* ---------- the student's phone ---------- */

/* The class's game that is running now (or ended in the last ten minutes, for the podium), or null. */
async function currentGame(env, classId) {
  const t = now();
  const g = await env.DB.prepare(
    `SELECT * FROM live_games WHERE class_id = ? AND created_at > ? AND (phase <> 'end' OR updated_at > ?) ORDER BY created_at DESC LIMIT 1`)
    .bind(classId, t - STALE_H * 3600, t - 600).first();
  return g ? parseGame(g) : null;
}

/* GET /api/s/live — the game of the student's class, from the phone's point of view. Opening it puts the student in
   the game (with their name in the class). */
export async function mine(request, env) {
  const d = await device(request, env);
  if (!d) return json({ error: "device" }, 401);
  const g = await currentGame(env, d.class_id);
  if (!g) return json({ game: null, student: { name: d.name }, class: { name: d.class_name } });
  let me = await env.DB.prepare("SELECT score, streak FROM live_players WHERE game_id = ? AND student_id = ?").bind(g.id, d.id).first();
  if (!me && g.phase !== "end") {
    await env.DB.prepare("INSERT OR IGNORE INTO live_players (game_id, student_id, name, score, streak, joined_at) VALUES (?, ?, ?, 0, 0, ?)")
      .bind(g.id, d.id, d.name, now()).run();
    me = { score: 0, streak: 0 };
  }
  const q = g.questions[g.q];
  const out = { game: { id: g.id, title: g.title, q: g.q, total: g.questions.length, phase: g.phase, seconds: g.seconds },
                student: { name: d.name }, class: { name: d.class_name }, playing: !!me, score: me ? me.score : 0, streak: me ? me.streak : 0 };
  if (g.phase === "question" || g.phase === "reveal") {
    out.question = forPhone(q);
    const an = await env.DB.prepare("SELECT answer, correct, points FROM live_answers WHERE game_id = ? AND q = ? AND student_id = ?").bind(g.id, g.q, d.id).first();
    out.mine = an ? { answer: q.type === "mc" ? Number(an.answer) : an.answer } : null;
    if (g.phase === "question") {
      out.game.starts_in = g.started_ms - ms();
      out.game.left = g.started_ms + g.seconds * 1000 - ms();
    } else {
      out.right = rightOf(q);
      if (an) { out.mine.correct = !!an.correct; out.mine.points = an.points; }
    }
  }
  if (me && (g.phase === "reveal" || g.phase === "end")) {
    const r = await env.DB.prepare("SELECT COUNT(*) AS n, SUM(CASE WHEN score > ? THEN 1 ELSE 0 END) AS above FROM live_players WHERE game_id = ?").bind(me.score, g.id).first();
    out.rank = (r.above || 0) + 1;
    out.players = r.n;
  }
  if (g.phase === "end") {
    out.podium = (await env.DB.prepare("SELECT name, score FROM live_players WHERE game_id = ? ORDER BY score DESC, name COLLATE NOCASE LIMIT 3").bind(g.id).all()).results;
  }
  return json(out);
}

/* POST /api/s/live  {game, q, answer, ms} — the student's answer to the open question (once). answer: the option's
   number for multiple choice, or the text typed. ms: how long the phone showed the question before the answer
   (used only when it is a little shorter than the server's own count, which includes the time the request took). */
export async function answer(request, env) {
  if (!fromThisSite(request)) return json({ error: "origin" }, 403);
  const d = await device(request, env);
  if (!d) return json({ error: "device" }, 401);
  const body = (await readJson(request)) || {};
  const g = await gameOf(env, body.game);
  if (!g || g.class_id !== d.class_id) return json({ error: "not_found" }, 404);
  if (g.phase !== "question" || body.q !== g.q) return json({ error: "closed" }, 409);
  const q = g.questions[g.q], limit = g.seconds * 1000, t = ms();
  const server = t - g.started_ms;
  if (server < -500 || server > limit + GRACE_MS) return json({ error: "closed" }, 409);
  const me = await env.DB.prepare("SELECT score, streak FROM live_players WHERE game_id = ? AND student_id = ?").bind(g.id, d.id).first();
  if (!me) return json({ error: "not_playing" }, 409);
  const ans = q.type === "mc" ? (Number.isInteger(body.answer) ? body.answer : -1) : str(body.answer, 200);
  const ok = isRight(q, ans);
  const client = Number.isFinite(body.ms) ? body.ms : server;
  const elapsed = Math.max(server - 2500, Math.min(client, server));
  let streak = 0, pts = 0;
  if (ok) {
    const prev = g.q > 0 ? await env.DB.prepare("SELECT correct FROM live_answers WHERE game_id = ? AND q = ? AND student_id = ?").bind(g.id, g.q - 1, d.id).first() : null;
    streak = (prev && prev.correct ? me.streak : 0) + 1;
    pts = points(elapsed, limit, streak);
  }
  const r = await env.DB.prepare(`INSERT OR IGNORE INTO live_answers (game_id, q, student_id, answer, correct, points, ms, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(g.id, g.q, d.id, String(ans), ok ? 1 : 0, pts, Math.round(Math.max(0, elapsed)), now()).run();
  if (!r.meta || !r.meta.changes) return json({ error: "already" }, 409);
  await env.DB.prepare("UPDATE live_players SET score = score + ?, streak = ? WHERE game_id = ? AND student_id = ?").bind(pts, streak, g.id, d.id).run();
  return json({ saved: true });      // right or wrong is shown when the teacher closes the question
}
