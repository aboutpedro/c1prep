/* Teacher-plan games (Dec 2026: Taboo, Grammar auction, Live quiz): a signed-out visitor sees what the game is and a
   Sign in button instead of the game. After signing in, the teacher area (teach.js, "fpe-return") brings them back
   here. Teacher tools are free until 31 January 2027, so for now the plan only needs a teacher account.
   <script src="gate.js" data-game="Taboo"> in the game's page, before the game's own script. */
(function () {
  "use strict";
  const me = document.currentScript, name = (me && me.dataset.game) || "This game";
  const css = ".gate{position:fixed;inset:0;z-index:50;display:grid;place-items:center;padding:24px;background:var(--bg)}" +
    ".gate .card{max-width:560px;text-align:left}.gate h1{margin:0 0 .4em;font-size:clamp(24px,3vw,34px)}" +
    ".gate .gate-tag{display:inline-block;margin:0 0 .8em;padding:2px 10px;border-radius:999px;background:var(--primary-soft);color:var(--primary);font-size:13px;font-weight:700}" +
    ".gate .move-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:1em}";
  fetch("/api/me", { credentials: "same-origin", cache: "no-store" }).then((r) => r.json()).then((d) => {
    if (d && d.signedIn) return;
    const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    const g = document.createElement("div");
    g.className = "gate"; g.setAttribute("role", "dialog"); g.setAttribute("aria-modal", "true"); g.setAttribute("aria-labelledby", "gate-h");
    g.innerHTML = '<div class="card"><span class="gate-tag">Teacher plan</span><h1 id="gate-h">' + name + " is part of the teacher plan</h1>" +
      "<p>Sign in with your Google account to play it. Teacher tools are free until 31 January 2027.</p>" +
      '<p class="small-note">Present, Team battle, Spin the wheel and Bingo are free with no account.</p>' +
      '<div class="move-actions"><a class="btn" id="gate-in" href="/api/auth/google/start">Sign in with Google</a>' +
      '<a class="btn secondary" href="games.html">See the free games</a></div></div>';
    document.body.appendChild(g);
    // the game's own keys (Space, letters, F …) stay off while the gate is up
    window.addEventListener("keydown", (e) => { if (!g.contains(e.target)) { e.stopImmediatePropagation(); if (e.key !== "Tab") e.preventDefault(); } }, true);
    document.getElementById("gate-in").addEventListener("click", () => {
      try { sessionStorage.setItem("fpe-return", location.pathname + location.hash); } catch (e) {}
    });
    document.getElementById("gate-in").focus();
  }).catch(() => {});   // offline or no API (a copy of the site): the game stays open
})();
