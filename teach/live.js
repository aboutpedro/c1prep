/* Live quiz: the class screen (teach/live.html#p=<page>&s=<set>, or #p=/custom/<id>; &g=<game> once a game is open, so
   a reload carries on). The teacher chooses the class and the time per question; the students join on their phones at
   /live (live.html, live.js at the site root), in the class they already joined. One question at a time: a few seconds
   to read it, then the clock; the answer and how many chose each option when the time is up (or everyone has
   answered); the top five; the next question; the podium at the end, and the scores as a CSV file.
   The set is read as the class screen reads it (teach/present.html): the site's data file or the teacher's own set. The
   API (api/live.js) keeps the game; this page asks it every 1.5 seconds while players join or a question is open. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const stage = $("#lv-stage"), titleEl = $("#lv-title"), countEl = $("#lv-count"), mainBtn = $("#lv-main"), endBtn = $("#lv-end");
  const H = new URLSearchParams(location.hash.slice(1));
  const page = H.get("p") || "", setNo = Math.max(1, parseInt(H.get("s"), 10) || 1);
  const LETTERS = "ABCDEFGH";
  const POLL = 1500;
  const say = (t, more) => { stage.innerHTML = '<div class="lv-center"><p class="lv-msg">' + esc(t) + "</p>" + (more || "") + "</div>"; mainBtn.hidden = true; };

  function api(path, body) {
    const opt = { credentials: "same-origin", cache: "no-store", headers: {} };
    if (body) { opt.method = "POST"; opt.headers["content-type"] = "application/json"; opt.body = JSON.stringify(body); }
    return fetch(path, opt).then((r) => r.json().catch(() => ({})).then((d) => { d.status = r.status; return d; }));
  }

  let QS = [], setTitle = "";
  const build = (S) => window.fpGameQs.build(S, page, setNo);
  const loadSet = () => window.fpGameQs.load(page, setNo);

  /* ---------- the game ---------- */
  let G = null;            // {id, q, phase, seconds, total, class_name}
  let st = null;           // the last answer from GET /api/live/:id
  let order = [];          // the questions of the game, as QS indexes (the order they're asked in)
  let view = "";           // setup | lobby | question | reveal | board | end
  let timer = 0, tick = 0, prevRank = new Map(), startAt = 0, revealing = false;
  const setHash = () => { const h = new URLSearchParams(location.hash.slice(1)); if (G) h.set("g", G.id); history.replaceState(null, "", "#" + h.toString()); };
  const stopPoll = () => { clearTimeout(timer); timer = 0; };
  const poll = (wait) => { stopPoll(); timer = setTimeout(refresh, wait == null ? POLL : wait); };
  const qOf = (k) => QS[order[k]];
  const joinURL = () => location.origin + "/live";

  function refresh() {
    if (!G) return;
    return api("/api/live/" + G.id).then((d) => {
      if (d.status === 401) { say("Please sign in to the teacher area again.", '<p><a class="btn" href="./">Teacher area</a></p>'); return; }
      if (!d.game) { say("This game can’t be found any more."); return; }
      st = d;
      G = d.game;
      if (G.phase === "lobby") drawLobby();
      else if (G.phase === "question") drawQuestion();
      else if (G.phase === "reveal") { if (view !== "reveal" && view !== "board") drawReveal(); }
      else if (G.phase === "end") drawEnd();
    }, () => poll(3000));
  }

  function bar() {
    countEl.textContent = G && G.q >= 0 && G.phase !== "end" ? "Question " + (G.q + 1) + " of " + G.total : "";
    endBtn.hidden = !G || G.phase === "end";
  }
  function setMain(label, fn) {
    mainBtn.hidden = !label;
    mainBtn.textContent = label || "";
    mainBtn.onclick = fn || null;
  }

  /* setup: which class, how long per question */
  function drawSetup(classes) {
    view = "setup";
    const live = classes.filter((c) => !c.archived);
    const want = H.get("c");
    if (!live.length) { say("Make a class first and add your students: they play on their phones, in the class.", '<p><a class="btn" href="./">Teacher area</a></p>'); return; }
    const mixable = !QS.some((q) => q.text);
    stage.innerHTML = '<form class="lv-setup card" id="lv-form"><h2>' + esc(setTitle) + '</h2><p class="small-note">' + QS.length + " question" + (QS.length === 1 ? "" : "s") +
      ". Students answer on their phones, in the class they joined: they open <b>" + esc(location.host) + "/live</b> or scan the code on the screen.</p>" +
      '<label class="field-label" for="lv-class">Class</label><select id="lv-class">' + live.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === want ? " selected" : "") + ">" + esc(c.name) +
      (c.level ? " · " + esc(c.level) : "") + " (" + c.joined + " joined)</option>").join("") + "</select>" +
      '<label class="field-label" for="lv-sec">Time for each question</label><select id="lv-sec">' + [10, 15, 20, 30, 45, 60, 90].map((s) => '<option value="' + s + '"' + (s === (QS.some((q) => q.phone.type === "type") ? 30 : 20) ? " selected" : "") + ">" + s + " seconds</option>").join("") + "</select>" +
      (mixable ? '<label class="lv-check"><input type="checkbox" id="lv-mix"> Mix the order of the questions</label>' : "") +
      '<div class="move-actions"><button type="submit" id="lv-open">Open the game</button></div><p class="move-msg" id="lv-msg" aria-live="polite"></p></form>';
    setMain("");
    $("#lv-form").addEventListener("submit", (e) => {
      e.preventDefault();
      order = QS.map((_, k) => k);
      if ($("#lv-mix") && $("#lv-mix").checked) for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
      $("#lv-open").disabled = true;
      api("/api/live", { class_id: $("#lv-class").value, title: setTitle, page, set: setNo, seconds: +$("#lv-sec").value, questions: order.map((k) => QS[k].phone) }).then((d) => {
        if (!d.game) { $("#lv-open").disabled = false; $("#lv-msg").className = "move-msg bad"; $("#lv-msg").textContent = d.status === 401 ? "Please sign in to the teacher area again." : "That didn’t work. Please try again."; return; }
        G = { id: d.game.id };
        setHash();
        refresh();
      }, () => { $("#lv-open").disabled = false; $("#lv-msg").className = "move-msg bad"; $("#lv-msg").textContent = "No connection. Please try again."; });
    });
  }

  function drawLobby() {
    bar();
    const ps = st.players;
    if (view !== "lobby") {
      view = "lobby";
      stage.innerHTML = '<div class="lv-lobby"><div class="lv-join"><p class="lv-kicker">Join on your phone</p><p class="lv-url">' + esc(location.host) + "/live</p>" +
        '<div class="lv-qr">' + (window.fpQRsvg ? window.fpQRsvg(joinURL(), 260) : "") + "</div>" +
        '<p class="small-note">Use the phone you joined the class on. Not in the class yet? Join with your personal link or the class code first.</p></div>' +
        '<div class="lv-wait"><h2>' + esc(G.class_name) + ' <span class="lv-n" id="lv-n"></span></h2><ul class="lv-names" id="lv-names"></ul></div></div>';
    }
    $("#lv-n").textContent = ps.length + (ps.length === 1 ? " player" : " players");
    $("#lv-names").innerHTML = ps.length ? ps.map((p) => "<li>" + esc(p.name) + "</li>").join("") : '<li class="lv-none">Waiting for players…</li>';
    setMain("Start", () => go("start"));
    poll(2000);
  }

  function go(action) {
    stopPoll();
    mainBtn.disabled = true;
    const q = action === "reveal" ? G.q : G.q + 1;
    return api("/api/live/" + G.id, { action, q }).then((d) => {
      mainBtn.disabled = false;
      if (d.status === 409 || d.phase) return refresh();
      poll(2000);
    }, () => { mainBtn.disabled = false; poll(2000); });
  }

  function optionsHTML(q, show, counts) {
    if (!q.options) return "";
    const max = counts ? Math.max(1, ...counts) : 1;
    return '<ol class="pr-opts lv-opts' + (q.options.some((o) => o.length > 28) ? " long" : "") + '">' + q.options.map((o, n) =>
      '<li class="' + (show ? (n === q.answer ? "right" : "dim") : "") + '"><b>' + LETTERS[n] + "</b><span>" + esc(o) + "</span>" +
      (counts ? '<span class="lv-bar" style="--w:' + Math.round((counts[n] / max) * 100) + '%"></span><span class="lv-c">' + (n === q.answer ? "✓ " : "") + counts[n] + "</span>" : "") + "</li>").join("") + "</ol>";
  }

  function drawQuestion() {
    bar();
    const q = qOf(G.q);
    const ps = st.players, n = st.answered;
    if (view !== "question" || stage.dataset.q !== String(G.q)) {
      view = "question"; revealing = false;
      stage.dataset.q = String(G.q);
      startAt = Date.now() + (G.starts_in || 0);
      stage.innerHTML = '<div class="lv-q">' + q.top(false) + '<div id="lv-opts">' + optionsHTML(q, false) + "</div>" +
        (q.options ? "" : '<p class="lv-typed">Type the answer on your phone.</p>') + "</div>" +
        '<div class="lv-foot"><div class="lv-clock" id="lv-clock" aria-live="off"></div><div class="lv-ans" id="lv-ans"></div></div>';
      const now = stage.querySelector(".tg.now");
      if (now) now.scrollIntoView({ block: "center" });
      clearInterval(tick);
      tick = setInterval(clock, 200);
    }
    $("#lv-ans").textContent = n + " of " + ps.length + " answered";
    setMain("Show the answer", () => go("reveal"));
    clock();
    if (ps.length && n >= ps.length && Date.now() > startAt) { closeQ(); return; }
    poll();
  }
  function clock() {
    if (view !== "question") { clearInterval(tick); return; }
    const c = $("#lv-clock");
    const t = Date.now();
    if (t < startAt) { c.className = "lv-clock ready"; c.textContent = "Get ready… " + Math.ceil((startAt - t) / 1000); return; }
    const left = Math.max(0, G.seconds * 1000 - (t - startAt));
    c.className = "lv-clock" + (left < 5000 ? " low" : "");
    c.textContent = Math.ceil(left / 1000);
    c.style.setProperty("--p", (left / (G.seconds * 1000)).toFixed(3));
    if (left <= 0 && t - startAt > G.seconds * 1000 + 1200) closeQ();     // a moment for answers already on their way
  }
  function closeQ() { if (revealing) return; revealing = true; clearInterval(tick); go("reveal"); }

  function drawReveal() {
    bar();
    view = "reveal";
    clearInterval(tick); stopPoll();
    const q = qOf(G.q), ps = st.players;
    const typedWrong = st.wrong && st.wrong.length ? '<p class="lv-wrong">Also typed: ' + st.wrong.map((w) => "<s>" + esc(w.text) + "</s> (" + w.n + ")").join(", ") + "</p>" : "";
    stage.innerHTML = '<div class="lv-q">' + q.top(true) + optionsHTML(q, true, st.counts) +
      '<p class="pr-ans"><b>' + esc(q.right) + "</b>" + (q.also && q.also.length ? ' <span class="also">(also: ' + esc(q.also.join(" / ")) + ")</span>" : "") +
      (q.explain ? "<br>" + esc(q.explain) : "") + "</p>" + typedWrong + "</div>" +
      '<div class="lv-foot"><div class="lv-ans">✓ ' + (st.right || 0) + " of " + ps.length + " right</div></div>";
    setMain("Scores", drawBoard);
  }

  function drawBoard() {
    view = "board";
    const ps = st.players.slice().sort((a, b) => b.score - a.score);
    const last = G.q >= G.total - 1;
    stage.innerHTML = '<div class="lv-board"><h2>Scores after question ' + (G.q + 1) + "</h2><ol>" + ps.slice(0, 5).map((p, k) => {
      const was = prevRank.get(p.id);
      const move = was && was > k + 1 ? ' <span class="lv-up" title="Up from ' + was + '">▲ ' + (was - k - 1) + "</span>" : "";
      return "<li><span class=\"lv-rk\">" + (k + 1) + '</span><span class="lv-nm">' + esc(p.name) + move + (p.streak >= 3 && p.correct ? ' <span class="lv-streak">' + p.streak + " in a row</span>" : "") + "</span>" +
        (p.points ? '<span class="lv-plus">+' + p.points + "</span>" : '<span class="lv-plus"></span>') + '<span class="lv-sc">' + p.score + "</span></li>";
    }).join("") + "</ol>" + (ps.length > 5 ? '<p class="small-note">Everyone sees their own place on their phone.</p>' : "") + "</div>";
    prevRank = new Map(ps.map((p, k) => [p.id, k + 1]));
    setMain(last ? "See the winners" : "Next question", () => go("next"));
  }

  function drawEnd() {
    bar();
    if (view === "end") return;
    view = "end";
    stopPoll(); clearInterval(tick);
    const ps = st.players.slice().sort((a, b) => b.score - a.score);
    const pod = [1, 0, 2].map((k) => ps[k] ? '<div class="lv-pod p' + (k + 1) + '"><span class="lv-nm">' + esc(ps[k].name) + '</span><span class="lv-sc">' + ps[k].score + '</span><div class="lv-step">' + (k + 1) + "</div></div>" : "").join("");
    stage.innerHTML = '<div class="lv-end"><h2>' + esc(G.title) + "</h2>" + (ps.length ? '<div class="lv-podium">' + pod + "</div>" : '<p class="lv-msg">Nobody played this time.</p>') +
      (ps.length > 3 ? '<details class="lv-all"><summary>Everyone’s score</summary><ol>' + ps.map((p) => "<li>" + esc(p.name) + " · " + p.score + " · " + (p.right || 0) + "/" + G.total + " right</li>").join("") + "</ol></details>" : "") +
      '<div class="move-actions">' + (ps.length ? '<button type="button" class="secondary" id="lv-csv">Download the scores (CSV)</button>' : "") +
      '<button type="button" class="secondary" id="lv-again">Play again</button><a class="btn secondary" href="./#screen">Teacher area</a></div></div>';
    setMain("");
    const csv = $("#lv-csv");
    if (csv) csv.addEventListener("click", () => {
      const cell = (v) => { const s = String(v == null ? "" : v); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
      const rows = [["Place", "Student", "Points", "Right answers", "Questions"]].concat(ps.map((p, k) => [k + 1, p.name, p.score, p.right || 0, G.total]));
      const blob = new Blob(["﻿" + rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "live-quiz-" + (G.class_name || "class").replace(/[^\w-]+/g, "-").toLowerCase() + ".csv";
      document.body.appendChild(a); a.click(); a.remove();
    });
    $("#lv-again").addEventListener("click", () => { const h = new URLSearchParams(location.hash.slice(1)); h.delete("g"); h.set("c", G.class_id); location.hash = h.toString(); });
  }

  endBtn.addEventListener("click", () => {
    if (!G) return;
    if (!endBtn.dataset.sure) { endBtn.dataset.sure = "1"; endBtn.textContent = "End it now?"; setTimeout(() => { delete endBtn.dataset.sure; endBtn.textContent = "End game"; }, 5000); return; }
    stopPoll();
    api("/api/live/" + G.id, { action: "end" }).then(refresh, refresh);
  });
  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, textarea, select, button, a")) return;
    if ((e.key === " " || e.key === "Enter") && !mainBtn.hidden && !mainBtn.disabled && mainBtn.onclick) { e.preventDefault(); mainBtn.onclick(); }
    else if (e.key === "f" || e.key === "F") full();
  });
  const full = () => { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); };
  $("#lv-full").addEventListener("click", full);
  window.addEventListener("hashchange", () => location.reload());     // another set (or a new game) in the same tab
  document.addEventListener("visibilitychange", () => { if (!document.hidden && G && ["lobby", "question"].includes(view)) refresh(); });

  /* start */
  const errors = { signin: "Please sign in to the teacher area first.", gone: "This set can’t be found.", kind: "This kind of exercise can’t be played as a live quiz. Choose a set of sentences, key word transformations, short texts or a text with gaps.",
                   none: "Choose a set in the teacher area (Class screen → Live quiz)." };
  loadSet().then(([S, title]) => {
    QS = build(S);
    setTitle = title;
    titleEl.textContent = title;
    document.title = title + " · Live quiz · Future Perfect English";
    if (!QS.length) throw new Error("kind");
    const g = H.get("g");
    if (g && /^[0-9A-Za-z]{12}$/.test(g)) {
      G = { id: g };
      return api("/api/live/" + g).then((d) => {
        if (!d.game) { G = null; throw new Error("nogame"); }
        order = d.questions.map((x) => (x.i >= 0 && x.i < QS.length ? x.i : 0));
        st = d; G = d.game;
        refresh();
      });
    }
    return api("/api/classes").then((d) => {
      if (d.status === 401) throw new Error("signin");
      drawSetup(d.classes || []);
    });
  }).catch((e) => {
    if (e && e.message === "nogame") { const h = new URLSearchParams(location.hash.slice(1)); h.delete("g"); history.replaceState(null, "", "#" + h); location.reload(); return; }
    say(errors[e && e.message] || "The set can’t be loaded (no connection?).", e && e.message === "signin" ? '<p><a class="btn" href="./">Teacher area</a></p>' : "");
  });
})();
