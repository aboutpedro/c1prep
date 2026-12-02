/* The teacher area's API: every address under /api/. worker.js hands these requests here; the rest of the site is
   served as plain files and never reaches this code. */
import { json } from "./lib.js";
import { ensureSchema } from "./db.js";
import * as auth from "./auth.js";

const ROUTES = {
  "GET /api/auth/google/start": auth.start,
  "GET /api/auth/google/callback": auth.callback,
  "POST /api/auth/logout": auth.logout,
  "GET /api/me": auth.me,
  "POST /api/me/name": auth.setName,
  "POST /api/account/delete": auth.deleteAccount,
};

export async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  const route = ROUTES[`${request.method} ${url.pathname}`];
  if (!route) {
    const known = Object.keys(ROUTES).some((k) => k.endsWith(" " + url.pathname));
    return json({ error: known ? "method" : "not_found" }, known ? 405 : 404);
  }
  if (!env.DB) return json({ error: "unavailable" }, 503);
  try {
    await ensureSchema(env);
    return await route(request, env, ctx);
  } catch (err) {
    console.error("api error", url.pathname, err && err.stack || String(err));
    return json({ error: "server" }, 500);
  }
}
