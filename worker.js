/* Future Perfect English on Cloudflare. Written by generator/moving.py.
   The site's files are served as they are, ".html" included (wrangler.jsonc: html_handling "none"). This script runs
   only for the addresses listed in wrangler.jsonc: /b2/ serves b2/index.html, and /b2 forwards to /b2/.
   Short addresses forward to their page: /class goes to /class.html (the link students use to join the class), /pedro to
   class.html#pedro (Pedro's own class, where his students type their name).
   Everything under /api/ is the teacher area's API (api/index.js), with its database in D1 (binding DB). */
import { handleApi } from "./api/index.js";
const SHORT = {"/class": "/class.html", "/class/": "/class.html", "/pedro": "/class.html#pedro", "/pedro/": "/class.html#pedro", "/live": "/live.html", "/live/": "/live.html"};
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return handleApi(request, env, ctx);
    if (SHORT[url.pathname]) {
      const [to, hash] = SHORT[url.pathname].split("#");
      url.pathname = to;
      url.hash = hash ? "#" + hash : "";
      return Response.redirect(url.toString(), 301);
    }
    if (!url.pathname.endsWith("/")) {
      url.pathname += "/";
      return Response.redirect(url.toString(), 301);
    }
    url.pathname += "index.html";
    return env.ASSETS.fetch(new Request(url.toString(), request));
  },
};
