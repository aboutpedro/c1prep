/* Live quiz: the student's phone (live.html; /live forwards here). A phone that has joined a teacher's class (class.html
   keeps the device's token in localStorage "fpe-class") is in the class's live quiz as soon as it opens this page. It
   asks the API (GET /api/s/live) every 2 seconds while a game is on (every 5 while there is none), shows each question
   with a countdown and the clock, sends the answer once (POST /api/s/live), and shows right or wrong, the points and
   the student's place when the teacher closes the question. Teacher's side: teach/live.js. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const host = $("#live");
  const LETTERS = "ABCDEFGH";
  let C = null;
  try { C = JSON.parse(localStorage.getItem("fpe-class") || "null"); } catch (e) {}
  if (!C || !C.t) {
    host.innerHTML = '<div class="lp-card"><h2>Join your class first</h2><p>The live quiz is for students in a teacher’s class. Open the personal link your teacher sent you, or join with the class code, on this phone. Then come back here.</p>' +
      '<div class="move-actions"><a class="btn" href="class.html">Join with the class code</a></div></div>';
    return;
  }
  let timer = 0, tick = 0, S = null, key = "", shownAt = 0, sent = null, gameId = "";

  const get = () => fetch("/api/s/live", { headers: { "x-fpe-device": C.t }, cache: "no-store" }).then((r) => r.json().then((d) => { d.status = r.status; return d; }));
  const later = (ms) => { clearTimeout(timer); timer = setTimeout(refresh, ms); };

  function refresh() {
    clearTimeout(timer);
    if (document.hidden) return;                 // asked again when the page is back in view
    get().then((d) => {
      if (d.status === 401) {
        host.innerHTML = '<div class="lp-card"><h2>You’re not in a class on this phone</h2><p>Your teacher may have sent you a new link. Open it, or join with the class code.</p><div class="move-actions"><a class="btn" href="class.html">My class</a></div></div>';
        return;
      }
      S = d;
      draw();
    }, () => { status("No connection… trying again."); later(4000); });
  }
  function status(t) { const s = $("#lp-status"); if (s) s.textContent = t; }

  function head() {
    return '<div class="lp-top"><span class="lp-name">' + esc(S.student.name) + '</span><span class="lp-score">' + (S.game && S.playing ? S.score + " pts" : esc(S.class.name)) + "</span></div>";
  }

  function draw() {
    const g = S.game;
    if (!g) {
      key = "none";
      host.innerHTML = head() + '<div class="lp-card lp-wait"><h2>No live quiz right now</h2><p>When your teacher starts one, it opens here by itself. Keep this page open.</p></div><p class="lp-status" id="lp-status" aria-live="polite"></p>';
      later(5000);
      return;
    }
    if (g.id !== gameId) { gameId = g.id; sent = null; }
    if (g.phase === "end") return drawEnd();
    if (!S.playing) {
      host.innerHTML = head() + '<div class="lp-card"><h2>' + esc(g.title) + "</h2><p>This game has finished.</p></div>";
      later(5000);
      return;
    }
    if (g.phase === "lobby") {
      if (key !== "lobby") {
        key = "lobby";
        host.innerHTML = head() + '<div class="lp-card lp-in"><p class="lp-big">✓ You’re in!</p><p>' + esc(g.title) + "</p><p class=\"small-note\">Look at the class screen: the first question is coming.</p></div>";
      }
      later(2000);
      return;
    }
    if (g.phase === "question") return drawQuestion();
    if (g.phase === "reveal") return drawReveal();
  }

  function drawQuestion() {
    const g = S.game, q = S.question;
    const k = g.id + ":" + g.q;
    if (S.mine) sent = { q: g.q, answer: S.mine.answer };
    const done = sent && sent.q === g.q;
    if (key !== k + (done ? ":sent" : "")) {
      key = k + (done ? ":sent" : "");
      if (done) {
        clearInterval(tick);
        const what = q.type === "mc" ? LETTERS[sent.answer] + ". " + (q.options[sent.answer] || "") : sent.answer;
        host.innerHTML = head() + '<div class="lp-card lp-in"><p class="lp-big">Answer sent</p><p class="lp-mine">' + esc(what) + '</p><p class="small-note">Wait for the others…</p></div>';
      } else {
        shownAt = 0;
        const startAt = Date.now() + Math.max(0, g.starts_in || 0), endAt = Date.now() + Math.max(0, g.left);
        host.innerHTML = head() + '<div class="lp-qhead"><span>Question ' + (g.q + 1) + " of " + g.total + '</span><span class="lp-clock" id="lp-clock"></span></div>' +
          '<div class="lp-q" id="lp-q">' + promptHTML(q) + "</div>" + '<div id="lp-act"></div><p class="lp-status" id="lp-status" aria-live="polite"></p>';
        const act = $("#lp-act");
        const open = () => {
          if (shownAt) return;
          shownAt = Date.now();
          if (q.type === "mc") {
            act.innerHTML = '<div class="lp-opts">' + q.options.map((o, n) => '<button type="button" class="lp-opt" data-n="' + n + '"><b>' + LETTERS[n] + "</b><span>" + esc(o) + "</span></button>").join("") + "</div>";
            act.querySelectorAll(".lp-opt").forEach((b) => b.addEventListener("click", () => send(+b.dataset.n)));
          } else {
            act.innerHTML = '<form class="lp-type" id="lp-type"><label class="sr-only" for="lp-in">Your answer</label><input class="text-in" id="lp-in" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200" placeholder="Your answer">' +
              '<button type="submit">Send</button></form>';
            $("#lp-type").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#lp-in").value.trim(); if (v) send(v); });
            $("#lp-in").focus();
          }
        };
        clearInterval(tick);
        const clock = () => {
          const t = Date.now(), c = $("#lp-clock");
          if (!c) { clearInterval(tick); return; }
          if (t < startAt) { c.textContent = "Get ready… " + Math.ceil((startAt - t) / 1000); act.innerHTML = '<p class="lp-ready">Read the question…</p>'; return; }
          open();
          const left = Math.max(0, endAt - t);
          c.textContent = Math.ceil(left / 1000) + "s";
          c.classList.toggle("low", left < 5000);
          if (left <= 0) { clearInterval(tick); act.innerHTML = '<p class="lp-ready">Time’s up!</p>'; }
        };
        tick = setInterval(clock, 200);
        clock();
      }
    }
    later(2000);
  }

  function promptHTML(q) {
    if (q.first) return '<p>' + esc(q.first) + '</p><p><span class="lp-key">' + esc(q.key) + "</span></p><p>" + esc(q.before) + " ______ " + esc(q.after) + "</p>";
    if (q.gap) return '<p class="lp-gap">Gap ' + q.gap + (q.stem ? ' <span class="lp-key">' + esc(q.stem) + "</span>" : "") + '</p><p class="small-note">The text is on the class screen.</p>';
    return "<p>" + esc(q.prompt).replace(/_{3,}/, "<span class=\"lp-blank\">_____</span>").replace(/\n/g, "<br>") + "</p>";
  }

  function send(answer) {
    const g = S.game;
    if (sent && sent.q === g.q) return;
    sent = { q: g.q, answer };
    const act = $("#lp-act");
    act.querySelectorAll("button, input").forEach((b) => { b.disabled = true; });
    fetch("/api/s/live", { method: "POST", headers: { "content-type": "application/json", "x-fpe-device": C.t }, cache: "no-store",
      body: JSON.stringify({ game: g.id, q: g.q, answer, ms: shownAt ? Date.now() - shownAt : null }) })
      .then((r) => r.json().then((d) => ({ r, d })))
      .then(({ r, d }) => {
        if (d.saved || d.error === "already") { draw(); return; }
        sent = null;
        if (d.error === "closed") { act.innerHTML = '<p class="lp-ready">Too late: the question has closed.</p>'; key = ""; later(1500); return; }
        act.querySelectorAll("button, input").forEach((b) => { b.disabled = false; });
        status("That didn’t go through. Please try again.");
      }, () => { sent = null; act.querySelectorAll("button, input").forEach((b) => { b.disabled = false; }); status("No connection. Please try again."); });
  }

  function drawReveal() {
    clearInterval(tick);
    const g = S.game, k = g.id + ":" + g.q + ":r";
    if (key !== k) {
      key = k;
      const m = S.mine, r = S.right, q = S.question;
      const rightText = q.type === "mc" ? LETTERS[r.answer] + ". " + r.text : r.text;
      host.innerHTML = head() + (m ? '<div class="lp-card ' + (m.correct ? "lp-ok" : "lp-bad") + '"><p class="lp-big">' + (m.correct ? "✓ Right!" : "✗ Not this time") + "</p>" +
          (m.correct ? '<p class="lp-pts">+' + m.points + " points" + (S.streak >= 2 ? " · " + S.streak + " in a row" : "") + "</p>" : "<p>The answer: <b>" + esc(rightText) + "</b></p>") + "</div>"
        : '<div class="lp-card lp-bad"><p class="lp-big">No answer</p><p>The answer: <b>' + esc(rightText) + "</b></p></div>") +
        '<p class="lp-place">You’re <b>' + ord(S.rank) + "</b> of " + S.players + " · " + S.score + " points</p>";
    }
    later(2000);
  }

  function drawEnd() {
    clearInterval(tick);
    const k = S.game.id + ":end";
    if (key !== k) {
      key = k;
      const pod = (S.podium || []).map((p, n) => "<li><b>" + ["🥇", "🥈", "🥉"][n] + " " + esc(p.name) + "</b> · " + p.score + "</li>").join("");
      host.innerHTML = head() + '<div class="lp-card"><h2>' + esc(S.game.title) + "</h2>" + (S.playing ? '<p class="lp-big">You came ' + ord(S.rank) + "</p><p>of " + S.players + " · " + S.score + " points</p>" : "<p>The game has finished.</p>") +
        (pod ? '<ol class="lp-podium">' + pod + "</ol>" : "") + '<div class="move-actions"><a class="btn secondary" href="class.html">My class</a></div></div>';
    }
    later(8000);
  }
  const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");

  document.addEventListener("visibilitychange", () => { if (!document.hidden) { key = ""; refresh(); } });
  refresh();
})();
