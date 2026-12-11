/* Teachers' own sets: questions they write, questions copied from the site's exercises, an image and a YouTube video.
   Anyone with a set's link can open it (set.html#<id>; the id can't be guessed), so students need no account; only
   its teacher can change it. Pictures are made smaller in the teacher's browser first (about 800 px, WebP, at most
   150 KB). Since Dec 2026 their bytes go to R2 (binding MEDIA, key media/<id>) and table media keeps only the list
   (b64 empty); D1's free plan caps a database at 500 MB, so pictures must not fill it. Pictures uploaded before that,
   or with no MEDIA binding, are kept in the database as base64 text, not as a BLOB: D1 hands a BLOB back as a plain
   array of numbers, and turning a large one back into bytes costs more processor time than the free plan's 10 ms per
   request; a string is cheap to read. Served images are also kept in Cloudflare's cache, so most requests never
   reach the database or R2. Limits (Dec 2026, to be raised once the site has traction): 20 pictures per set, 100 per
   teacher. */
import { json, newId, isId, cleanText, fromThisSite, readJson, now } from "./lib.js";
import { currentTeacher } from "./auth.js";

const MAX_SETS = 300, MAX_ITEMS = 60;
const MAX_IMAGE = 150 * 1024, MAX_MEDIA = 100, MAX_SET_PICS = 20;   // bytes per image (after resizing), images per teacher, per set
const LEVELS = ["", "A1", "A2", "B1", "B2", "C1", "C2", "Kids"];
const PAGE_RX = /^\/(?:[a-z0-9]+\/)?[a-z0-9-]+\.html$/;

async function teacherOr(request, env) {
  if (request.method !== "GET" && !fromThisSite(request)) return { res: json({ error: "origin" }, 403) };
  const t = await currentTeacher(request, env);
  return t ? { t } : { res: json({ error: "signed_out" }, 401) };
}

const str = (v, max) => cleanText(typeof v === "string" ? v : "", max);
/* A longer text typed by a teacher (paragraphs kept): control characters out, at most max characters. */
const longText = (v, max) => typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max) : "";
/* A multiple-choice question {q, options, answer, explain} (reading parts). */
function mcQuestion(q, qMax) {
  if (!q || typeof q !== "object") return null;
  const o = { q: str(q.q, qMax), options: strList(q.options, 300, 4) };
  const a = Number(q.answer);
  if (!o.q || o.options.length < 2 || !Number.isInteger(a) || a < 0 || a >= o.options.length) return null;
  o.answer = a;
  const e = str(q.explain, 600);
  if (e) o.explain = e;
  return o;
}
const startOf = (v) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 99 ? n : 1; };
const strList = (v, max, n) => (Array.isArray(v) ? v.map((x) => str(x, max)).filter(Boolean).slice(0, n) : []);

/* One question, checked and cleaned. The shapes are the ones quiz.js draws ("mixed" sets):
   mc  {s: "… ___ …", options, answer}       gap {s: "… ___ …", answers}
   kwt {first, key, before, after, answers}   all may have explain and src (where a copied question came from). */
export function cleanItem(it) {
  if (!it || typeof it !== "object") return null;
  const out = { kind: it.kind };
  if (it.kind === "mc" || it.kind === "gap") {
    if (isId(it.image)) out.image = it.image;                      // a picture with the question (Dec 2026)
    out.s = str(it.s, 400);
    if (out.s.split(/_{3,}/).length !== 2) return null;        // exactly one gap (quiz.js)
    if (it.kind === "mc") {
      out.options = strList(it.options, 150, 6);
      const a = Number(it.answer);
      if (out.options.length < 2 || !Number.isInteger(a) || a < 0 || a >= out.options.length) return null;
      out.answer = a;
    } else {
      out.answers = strList(it.answers, 150, 12);
      if (!out.answers.length) return null;
    }
  } else if (it.kind === "kwt") {
    out.first = str(it.first, 300); out.key = str(it.key, 30).toUpperCase();
    out.before = str(it.before, 200); out.after = str(it.after, 200);
    out.answers = strList(it.answers, 150, 12);
    if (!out.first || !out.key || !out.answers.length) return null;
  } else if (it.kind === "write") {
    // a writing task: the task as the students read it, the word range and a checklist; students send their text to
    // their teacher (api/writing.js). A set of its own, like a text with gaps.
    out.task = typeof it.task === "string" ? it.task.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, 4000) : "";
    if (!out.task) return null;
    const n = (v, hi) => { const x = Number(v); return Number.isInteger(x) && x >= 0 && x <= hi ? x : 0; };
    out.min = n(it.min, 2000); out.max = n(it.max, 3000);
    if (out.max && out.max < out.min) return null;
    out.checks = strList(it.checks, 200, 12);
    return out;
  } else if (it.kind === "notice") {
    // a short text (a notice, a message) with one multiple-choice question, as in A2 Key / B1 Preliminary Reading Part 1;
    // a set of these is a set of its own (no other kinds mixed in)
    out.title = str(it.title, 80); out.head = str(it.head, 120); out.text = longText(it.text, 800);
    if (isId(it.image)) out.image = it.image;                      // a picture (e.g. a photo of the sign): then the text may be empty
    out.options = strList(it.options, 200, 4);
    const a = Number(it.answer);
    if ((!out.text && !out.image) || out.options.length < 2 || !Number.isInteger(a) || a < 0 || a >= out.options.length) return null;
    out.answer = a;
    const e = str(it.explain, 600);
    if (e) out.explain = e;
    return out;
  } else if (it.kind === "reading") {
    // a reading text with multiple-choice questions (a set of its own)
    out.title = str(it.title, 120); out.sub = str(it.sub, 300); out.text = longText(it.text, 12000); out.start = startOf(it.start);
    out.questions = (Array.isArray(it.questions) ? it.questions.slice(0, 15) : []).map((q) => mcQuestion(q, 400));
    if (!out.text || !out.questions.length || out.questions.some((q) => !q)) return null;
    return out;
  } else if (it.kind === "matching") {
    // short texts A, B, C … and questions answered with their letters (a set of its own)
    out.title = str(it.title, 120); out.start = startOf(it.start); out.questionsIntro = str(it.questionsIntro, 200);
    const secs = Array.isArray(it.sections) ? it.sections.slice(0, 10) : [];
    out.sections = secs.map((x, i) => {
      const o = { label: "ABCDEFGHIJ"[i], title: str(x && x.title, 120), text: longText(x && x.text, 3000) };
      if (x && isId(x.image)) o.image = x.image;                  // a picture for this text (a person, a place); the text may then be short or empty
      return o;
    });
    if (out.sections.length < 2 || out.sections.some((x) => !x.text && !x.image)) return null;
    const labels = out.sections.map((x) => x.label);
    out.questions = (Array.isArray(it.questions) ? it.questions.slice(0, 20) : []).map((q) => {
      const o = { q: str(q && q.q, 300), answer: str(q && q.answer, 2).toUpperCase() };
      const e = str(q && q.explain, 600);
      if (e) o.explain = e;
      return o.q && labels.includes(o.answer) ? o : null;
    });
    if (!out.questions.length || out.questions.some((q) => !q)) return null;
    return out;
  } else if (it.kind === "gapped") {
    // a text with sentences taken out ([[n]] where each was), the sentences to put back (A, B, C …, with extra ones)
    out.title = str(it.title, 120); out.sub = str(it.sub, 300); out.text = longText(it.text, 12000);
    const marks = (out.text.match(/\[\[(\d+)\]\]/g) || []).map((m) => Number(m.slice(2, -2)));
    if (!marks.length || marks.length > 10 || marks[0] < 1 || marks[0] > 99 || marks.some((n, i) => n !== marks[0] + i)) return null;
    const P = it.paragraphs && typeof it.paragraphs === "object" ? it.paragraphs : {};
    const letters = Object.keys(P).sort();
    if (letters.length < marks.length || letters.length > 12 || letters.some((l, i) => l !== "ABCDEFGHIJKL"[i])) return null;
    out.paragraphs = {};
    for (const l of letters) { out.paragraphs[l] = longText(P[l], 1500); if (!out.paragraphs[l]) return null; }
    out.answers = {}; out.explain = {};
    for (const n of marks) {
      const l = str(it.answers && it.answers[n], 2).toUpperCase();
      if (!out.paragraphs[l]) return null;
      out.answers[n] = l;
      const e = str(it.explain && it.explain[n], 600);
      if (e) out.explain[n] = e;
    }
    if (new Set(Object.values(out.answers)).size !== marks.length) return null;    // each sentence goes back once
    const unused = letters.filter((l) => !Object.values(out.answers).includes(l));
    const xe = str(it.extra && it.extra.explain, 600);
    if (unused.length && xe) out.extra = { label: unused.join(", ").replace(/, ([A-L])$/, " and $1"), explain: xe };
    return out;
  } else if (it.kind === "text") {
    // a whole text with gaps, as in Use of English Parts 1–3: text has [1] … [n]; gaps = {n: …} in the shape of
    // that part (mc-cloze {options, answer}, open-cloze {answers}, word-form {answers, stem}), each with an explanation
    if (!["open-cloze", "mc-cloze", "word-form"].includes(it.type)) return null;
    out.type = it.type;
    out.title = str(it.title, 120);
    out.text = longText(it.text, 8000);
    const marks = (out.text.match(/\[(\d+)\]/g) || []).map((m) => Number(m.slice(1, -1)));
    // [1], [2] … in order, once each; or numbered from another number (as in the exam: [9] … [16]), with an example [0] first
    const asked = marks[0] === 0 ? marks.slice(1) : marks;
    if (!asked.length || marks.length > 61 || asked[0] < 1 || asked[0] > 99 || asked.some((n, i) => n !== asked[0] + i)) return null;
    if (/\[(?!\d+\])/.test(out.text.replace(/\[\d+\]/g, ""))) return null;                    // no other brackets
    out.gaps = {};
    for (const n of marks) {
      const g = it.gaps && it.gaps[n];
      if (!g) return null;
      const o = {};
      if (it.type === "mc-cloze") {
        o.options = strList(g.options, 80, 4);
        const a = Number(g.answer);
        if (o.options.length < 2 || !Number.isInteger(a) || a < 0 || a >= o.options.length) return null;
        o.answer = a;
      } else {
        o.answers = strList(g.answers, 80, 8);
        if (!o.answers.length) return null;
        if (it.type === "word-form") { o.stem = str(g.stem, 40).toUpperCase(); if (!o.stem) return null; }
      }
      const e = str(g.explain, 400);
      if (e) o.explain = e;
      out.gaps[n] = o;
    }
    return out;
  } else return null;
  const ex = str(it.explain, 600);
  if (ex) out.explain = ex;
  if (it.src && typeof it.src === "object" && PAGE_RX.test(it.src.page || "")) {
    const set = Number(it.src.set);
    out.src = { page: it.src.page, set: Number.isInteger(set) && set > 0 && set < 200 ? set : 1, label: str(it.src.label, 160) };
  }
  return out;
}

export function youtubeId(v) {
  if (typeof v !== "string" || !v.trim()) return "";
  const s = v.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  let u;
  try { u = new URL(s); } catch (e) { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, "");
  let id = "";
  if (host === "youtu.be") id = u.pathname.slice(1);
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = u.searchParams.get("v") || (u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/) || [])[1] || "";
  } else return null;
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

function summary(r) {
  let n = 0, kind = "";
  try { const it = JSON.parse(r.items); kind = it[0] && ["text", "write", "notice", "reading", "matching", "gapped"].includes(it[0].kind) ? it[0].kind : "";
        n = kind === "text" ? Object.keys(it[0].gaps).filter((k) => k !== "0").length : kind === "reading" || kind === "matching" ? it[0].questions.length
          : kind === "gapped" ? Object.keys(it[0].answers).length : it.length; } catch (e) {}   // a text: its gaps; a writing task: 1
  return { id: r.id, title: r.title, level: r.level, items: n, kind, image: r.image || null, youtube: r.youtube || null, updated_at: r.updated_at };
}

/* GET /api/sets — the teacher's sets */
export async function list(request, env) {
  const a = await teacherOr(request, env);
  if (a.res) return a.res;
  const rows = (await env.DB.prepare("SELECT id, title, level, items, image, youtube, updated_at FROM sets WHERE teacher_id = ? ORDER BY updated_at DESC").bind(a.t.id).all()).results;
  return json({ sets: rows.map(summary) });
}

/* POST /api/sets  {title, level?, copy?: id} — a new, empty set (or a copy of one of the teacher's sets) */
export async function create(request, env) {
  const a = await teacherOr(request, env);
  if (a.res) return a.res;
  const body = (await readJson(request)) || {};
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM sets WHERE teacher_id = ?").bind(a.t.id).first();
  if (n.n >= MAX_SETS) return json({ error: "too_many" }, 400);
  let base = { title: str(body.title, 120) || "New set", level: LEVELS.includes(body.level) ? body.level : "", intro: "", youtube: "", image: null, items: "[]" };
  if (isId(body.copy)) {
    const src = await env.DB.prepare("SELECT * FROM sets WHERE id = ? AND teacher_id = ?").bind(body.copy, a.t.id).first();
    if (!src) return json({ error: "not_found" }, 404);
    base = { title: (src.title + " (copy)").slice(0, 120), level: src.level, intro: src.intro, youtube: src.youtube, image: src.image, items: src.items };
  }
  const id = newId(), t = now();
  await env.DB.prepare(`INSERT INTO sets (id, teacher_id, title, level, intro, youtube, image, items, created_at, updated_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, a.t.id, base.title, base.level, base.intro, base.youtube, base.image, base.items, t, t).run();
  return json({ set: { id, title: base.title } });
}

/* GET /api/sets/:id — anyone with the link. mine: true when the signed-in teacher owns it. */
export async function get(request, env, p) {
  if (!isId(p.id)) return json({ error: "not_found" }, 404);
  const r = await env.DB.prepare(`SELECT s.*, t.name AS teacher FROM sets s JOIN teachers t ON t.id = s.teacher_id WHERE s.id = ?`).bind(p.id).first();
  if (!r) return json({ error: "not_found" }, 404);
  const me = await currentTeacher(request, env);
  let items = [];
  try { items = JSON.parse(r.items); } catch (e) {}
  const mine = !!me && me.id === r.teacher_id;
  return json({ set: { id: r.id, title: r.title, level: r.level, intro: r.intro, youtube: r.youtube || null, image: r.image || null,
                       items, teacher: r.teacher, updated_at: r.updated_at }, mine,
                ...(mine ? { pictures: { used: await mediaCount(env, me.id), max: MAX_MEDIA, perSet: MAX_SET_PICS } } : {}) });
}

/* POST /api/sets/:id  {title, level, intro, youtube, image, items} — the whole set, saved at once */
export async function save(request, env, p) {
  const a = await teacherOr(request, env);
  if (a.res) return a.res;
  if (!isId(p.id)) return json({ error: "not_found" }, 404);
  const r = await env.DB.prepare("SELECT id, image, items FROM sets WHERE id = ? AND teacher_id = ?").bind(p.id, a.t.id).first();
  if (!r) return json({ error: "not_found" }, 404);
  const body = await readJson(request, 160 * 1024);
  if (!body) return json({ error: "body" }, 400);
  const title = str(body.title, 120);
  if (!title) return json({ error: "title" }, 400);
  if (!Array.isArray(body.items) || body.items.length > MAX_ITEMS) return json({ error: "items" }, 400);
  const items = [];
  for (let i = 0; i < body.items.length; i++) {
    const it = cleanItem(body.items[i]);
    if (!it) return json({ error: "item", index: i }, 400);
    items.push(it);
  }
  if (items.some((x) => x.kind === "text") && items.length > 1) return json({ error: "text_alone" }, 400);   // a text is a set of its own
  if (items.some((x) => x.kind === "write") && items.length > 1) return json({ error: "write_alone" }, 400); // so is a writing task
  if (items.some((x) => ["reading", "matching", "gapped"].includes(x.kind)) && items.length > 1) return json({ error: "text_alone" }, 400);
  if (items.some((x) => x.kind === "notice") && items.some((x) => x.kind !== "notice")) return json({ error: "notices_alone" }, 400);
  const pics = itemImages(items);
  let before = [];
  try { before = itemImages(JSON.parse(r.items)); } catch (e) {}
  // at most 20 pictures in a set (its own picture included); a set saved before this limit may keep what it has
  const nPics = new Set([body.image, ...pics].filter(Boolean)).size, nBefore = new Set([r.image, ...before].filter(Boolean)).size;
  if (nPics > MAX_SET_PICS && nPics > nBefore) return json({ error: "images", max: MAX_SET_PICS }, 400);
  if (pics.length) {
    const own = (await env.DB.prepare(`SELECT id FROM media WHERE teacher_id = ? AND id IN (${pics.map(() => "?").join(",")})`).bind(a.t.id, ...pics).all()).results;
    if (own.length !== pics.length) return json({ error: "image" }, 400);
  }
  const yt = youtubeId(body.youtube);
  if (yt === null) return json({ error: "youtube" }, 400);
  let image = null;
  if (body.image) {
    if (!isId(body.image)) return json({ error: "image" }, 400);
    const m = await env.DB.prepare("SELECT id FROM media WHERE id = ? AND teacher_id = ?").bind(body.image, a.t.id).first();
    if (!m) return json({ error: "image" }, 400);
    image = m.id;
  }
  const st = [env.DB.prepare(`UPDATE sets SET title = ?, level = ?, intro = ?, youtube = ?, image = ?, items = ?, updated_at = ? WHERE id = ?`)
    .bind(title, LEVELS.includes(body.level) ? body.level : "", str(body.intro, 1500), yt, image, JSON.stringify(items), now(), r.id)];
  const keep = new Set([image, ...pics].filter(Boolean));
  const gone = await unusedMedia(env, [...new Set([r.image, ...before].filter(Boolean))].filter((id) => !keep.has(id)), r.id);
  await env.DB.batch(st.concat(dropStatements(env, gone)));
  await dropFiles(env, gone);
  return json({ saved: true, items: items.length, pictures: await mediaCount(env, a.t.id) });
}

/* The pictures used inside a set's questions (short texts, matching texts), each once. */
export function itemImages(items) {
  const ids = new Set();
  for (const it of items || []) {
    if (it && isId(it.image)) ids.add(it.image);
    for (const x of (it && Array.isArray(it.sections) ? it.sections : [])) if (x && isId(x.image)) ids.add(x.image);
  }
  return [...ids];
}
/* The pictures that no other set uses (as its picture or inside its questions) once set setId stops using them:
   they are deleted, from the list and from R2. */
async function unusedMedia(env, ids, setId) {
  const out = [];
  for (const id of ids) {
    const used = await env.DB.prepare("SELECT 1 FROM sets WHERE id != ? AND (image = ? OR items LIKE ?) LIMIT 1").bind(setId, id, '%"' + id + '"%').first();
    if (!used) out.push(id);
  }
  return out;
}
const dropStatements = (env, ids) => ids.map((id) => env.DB.prepare("DELETE FROM media WHERE id = ?").bind(id));
const r2Key = (id) => "media/" + id;
async function dropFiles(env, ids) {
  if (!env.MEDIA || !ids.length) return;
  try { await env.MEDIA.delete(ids.map(r2Key)); } catch (e) { console.log("r2 delete failed", ids.length); }
}
/* How many pictures a teacher has, and the limits (the set editor shows "3 of 20 pictures in this set"). */
export async function mediaCount(env, teacherId) {
  return (await env.DB.prepare("SELECT COUNT(*) AS n FROM media WHERE teacher_id = ?").bind(teacherId).first()).n;
}

/* POST /api/sets/:id/delete */
export async function remove(request, env, p) {
  const a = await teacherOr(request, env);
  if (a.res) return a.res;
  const r = isId(p.id) && await env.DB.prepare("SELECT id, image FROM sets WHERE id = ? AND teacher_id = ?").bind(p.id, a.t.id).first();
  if (!r) return json({ error: "not_found" }, 404);
  const full = await env.DB.prepare("SELECT items FROM sets WHERE id = ?").bind(r.id).first();
  let old = [];
  try { old = itemImages(JSON.parse(full.items)); } catch (e) {}
  const gone = await unusedMedia(env, [...new Set([r.image, ...old].filter(Boolean))], r.id);
  await env.DB.batch([env.DB.prepare("DELETE FROM sets WHERE id = ?").bind(r.id)].concat(dropStatements(env, gone)));
  await dropFiles(env, gone);
  return json({ deleted: true });
}

/* Bytes ↔ base64, with the built-in converters where the runtime has them. */
function toBase64(u8) {
  if (typeof u8.toBase64 === "function") return u8.toBase64();
  let s = "";
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromBase64(b64) {
  if (typeof Uint8Array.fromBase64 === "function") return Uint8Array.fromBase64(b64);
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* POST /api/media — an image (the request body is the file: JPEG, PNG or WebP, at most 150 KB) → {id, used, max} */
const SNIFF = [["image/jpeg", [0xff, 0xd8, 0xff]], ["image/png", [0x89, 0x50, 0x4e, 0x47]], ["image/webp", null]];
export async function upload(request, env) {
  const a = await teacherOr(request, env);
  if (a.res) return a.res;
  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_IMAGE) return json({ error: "too_big", max: MAX_IMAGE }, 413);
  const buf = new Uint8Array(await request.arrayBuffer());
  if (!buf.length || buf.length > MAX_IMAGE) return json({ error: "too_big", max: MAX_IMAGE }, 413);
  const isWebp = buf.length > 12 && String.fromCharCode(...buf.slice(0, 4)) === "RIFF" && String.fromCharCode(...buf.slice(8, 12)) === "WEBP";
  const type = isWebp ? "image/webp" : (SNIFF.find(([, sig]) => sig && sig.every((b, i) => buf[i] === b)) || [])[0];
  if (!type) return json({ error: "type" }, 415);
  let n = await mediaCount(env, a.t.id);
  if (n >= MAX_MEDIA) {
    // pictures uploaded more than an hour ago and never used in a set (a form closed without saving) are deleted first
    const stale = (await env.DB.prepare(`SELECT id FROM media WHERE teacher_id = ? AND created_at < ? AND NOT EXISTS
      (SELECT 1 FROM sets WHERE sets.teacher_id = media.teacher_id AND (sets.image = media.id OR sets.items LIKE '%"' || media.id || '"%'))`).bind(a.t.id, now() - 3600).all()).results.map((x) => x.id);
    if (stale.length) { await env.DB.batch(dropStatements(env, stale)); await dropFiles(env, stale); }
    n = await mediaCount(env, a.t.id);
  }
  if (n >= MAX_MEDIA) return json({ error: "too_many", max: MAX_MEDIA }, 400);
  const id = newId();
  if (env.MEDIA) await env.MEDIA.put(r2Key(id), buf, { httpMetadata: { contentType: type } });
  await env.DB.prepare("INSERT INTO media (id, teacher_id, type, b64, size, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, a.t.id, type, env.MEDIA ? "" : toBase64(buf), buf.length, now()).run();
  return json({ id, type, size: buf.length, used: n + 1, max: MAX_MEDIA, perSet: MAX_SET_PICS });
}

/* GET /api/media/:id — the image, cached by browsers for a year (an image never changes: a new one gets a new id) and
   by Cloudflare (caches.default, at each data centre), so a class opening the same set reads the database once. */
export async function media(request, env, p, ctx) {
  if (!isId(p.id)) return json({ error: "not_found" }, 404);
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  if (cache) { const hit = await cache.match(request); if (hit) return hit; }
  const m = await env.DB.prepare("SELECT type, b64 FROM media WHERE id = ?").bind(p.id).first();
  if (!m) return json({ error: "not_found" }, 404);
  let bytes;
  if (m.b64) bytes = fromBase64(m.b64);
  else {
    const o = env.MEDIA ? await env.MEDIA.get(r2Key(p.id)) : null;
    if (!o) return json({ error: "not_found" }, 404);
    bytes = new Uint8Array(await o.arrayBuffer());
  }
  const res = new Response(bytes, { headers: {
    "content-type": m.type, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'", "cross-origin-resource-policy": "same-origin" } });
  if (cache) { const put = cache.put(request, res.clone()); if (ctx && ctx.waitUntil) ctx.waitUntil(put); else await put; }
  return res;
}

/* When a teacher deletes their account: the list of their pictures' files in R2 (read before the account goes), then the files. */
export async function teacherFiles(env, teacherId) {
  return env.MEDIA ? (await env.DB.prepare("SELECT id FROM media WHERE teacher_id = ? AND b64 = ''").bind(teacherId).all()).results.map((x) => x.id) : [];
}
export async function deleteTeacherFiles(env, ids) {
  for (let i = 0; i < ids.length; i += 500) await dropFiles(env, ids.slice(i, i + 500));
}
export function deleteTeacherSetStatements(env, teacherId) {
  return [env.DB.prepare("DELETE FROM sets WHERE teacher_id = ?").bind(teacherId), env.DB.prepare("DELETE FROM media WHERE teacher_id = ?").bind(teacherId)];
}
