/* The teacher area's API: every address under /api/. worker.js hands these requests here; the rest of the site is
   served as plain files and never reaches this code. Routes may have parts in the address (:id, :sid, :aid, :wid). */
import { json } from "./lib.js";
import { ensureSchema } from "./db.js";
import * as auth from "./auth.js";
import * as classes from "./classes.js";
import * as student from "./student.js";
import * as sets from "./sets.js";
import * as writing from "./writing.js";
import * as live from "./live.js";

const ROUTES = [
  ["GET", "/api/auth/google/start", auth.start],
  ["GET", "/api/auth/google/callback", auth.callback],
  ["POST", "/api/auth/logout", auth.logout],
  ["GET", "/api/me", auth.me],
  ["POST", "/api/me/name", auth.setName],
  ["POST", "/api/account/delete", auth.deleteAccount],

  ["GET", "/api/classes", classes.list],
  ["POST", "/api/classes", classes.create],
  ["GET", "/api/classes/:id", classes.get],
  ["POST", "/api/classes/:id", classes.update],
  ["POST", "/api/classes/:id/delete", classes.remove],
  ["POST", "/api/classes/:id/students", classes.addStudents],
  ["GET", "/api/classes/:id/results", classes.results],
  ["GET", "/api/classes/:id/results/:rid/answers", classes.resultAnswers],
  ["POST", "/api/classes/:id/assignments", classes.addAssignment],
  ["POST", "/api/classes/:id/invites", classes.invite],
  ["POST", "/api/classes/:id/teachers/remove", classes.removeTeacher],
  ["POST", "/api/students/:sid", classes.renameStudent],
  ["POST", "/api/students/:sid/new-link", classes.newLink],
  ["POST", "/api/students/:sid/reset-pin", classes.resetPin],
  ["POST", "/api/classes/:id/code", classes.code],
  ["POST", "/api/classes/:id/message", classes.message],
  ["POST", "/api/students/:sid/delete", classes.removeStudent],
  ["POST", "/api/assignments/:aid/delete", classes.removeAssignment],
  ["POST", "/api/assignments/:aid", classes.updateAssignment],
  ["POST", "/api/assignments/:aid/copy", classes.copyAssignment],
  ["POST", "/api/invites/accept", classes.acceptInvite],
  ["GET", "/api/classes/:id/writings", writing.classList],
  ["GET", "/api/writings/:wid", writing.get],
  ["POST", "/api/writings/:wid", writing.mark],
  ["POST", "/api/writings/:wid/delete", writing.remove],

  ["GET", "/api/sets", sets.list],
  ["POST", "/api/sets", sets.create],
  ["GET", "/api/sets/:id", sets.get],
  ["POST", "/api/sets/:id", sets.save],
  ["POST", "/api/sets/:id/delete", sets.remove],
  ["POST", "/api/media", sets.upload],
  ["GET", "/api/media/:id", sets.media],

  ["POST", "/api/s/join-info", student.joinInfo],
  ["POST", "/api/s/join", student.join],
  ["POST", "/api/s/code", student.codeInfo],
  ["POST", "/api/s/code-join", student.codeJoin],
  ["GET", "/api/s/me", student.me],
  ["POST", "/api/s/result", student.result],
  ["POST", "/api/s/leave", student.leave],
  ["POST", "/api/s/writing", writing.send],
  ["GET", "/api/s/writing", writing.mine],
  ["GET", "/api/s/writing/:wid", writing.mineOne],

  ["POST", "/api/live", live.create],
  ["GET", "/api/live/:id", live.get],
  ["POST", "/api/live/:id", live.update],
  ["GET", "/api/s/live", live.mine],
  ["POST", "/api/s/live", live.answer],
].map(([method, pattern, fn]) => {
  const names = [];
  const rx = new RegExp("^" + pattern.replace(/:([a-z]+)/g, (_, n) => { names.push(n); return "([^/]+)"; }) + "$");
  return { method, rx, names, fn };
});

export async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  let found = null, other = false;
  for (const r of ROUTES) {
    const m = url.pathname.match(r.rx);
    if (!m) continue;
    if (r.method !== request.method) { other = true; continue; }
    const params = {};
    try { r.names.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); }); }
    catch (e) { return json({ error: "not_found" }, 404); }      // a broken %-escape in the address
    found = { fn: r.fn, params };
    break;
  }
  if (!found) return json({ error: other ? "method" : "not_found" }, other ? 405 : 404);
  if (!env.DB) return json({ error: "unavailable" }, 503);
  try {
    await ensureSchema(env);
    return await found.fn(request, env, found.params, ctx);
  } catch (err) {
    console.error("api error", url.pathname, err && err.stack || String(err));
    return json({ error: "server" }, 500);
  }
}
