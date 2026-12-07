/* Team battle: a set on the class screen as a game for teams, no phones (teach/battle.html#p=<page>&s=<set>, or
   #p=/custom/<id>). Teams take turns: the question goes to one team, with a clock; the teacher clicks the option the team
   says (or the letter key), or for a typed answer Right / Wrong. Right: 100 points. Wrong, or time up: the next team may
   steal it for 50 (one try; it can be switched off). Then the answer and its explanation, and the next question goes to
   the next team. +/− on each team's score for the teacher's own points. The game is kept in this tab (sessionStorage),
   so a reload carries on. Questions: teach/gameqs.js, as for the live quiz. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s), $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const stage = $("#tb-stage"), titleEl = $("#tb-title"), countEl = $("#tb-count"), mainBtn = $("#tb-main"), teamsEl = $("#tb-teams");
  const H = new URLSearchParams(location.hash.slice(1));
  const page = H.get("p") || "", setNo = Math.max(1, parseInt(H.get("s"), 10) || 1);
  const LETTERS = "ABCDEFGH", RIGHT = 100, STEAL = 50, ADJ = 50;
  const KEY = "fpe-battle:" + page + "|" + setNo;
  let QS = [], title = "", G = null, tick = 0;
  /* G: {teams: [{name, score}], seconds, steal, order, k (question), turn (team asked first), phase: ask | steal | reveal | end,
         who (team answering now), wrong: [option places tried], typedWrong, endsAt, got: {team, pts} | null} */
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(G)); } catch (e) {} };
  const say = (t) => { stage.innerHTML = '<div class="lv-center"><p class="lv-msg">' + esc(t) + "</p></div>"; mainBtn.hidden = true; };
  const q = () => QS[G.order[G.k]];
  const poss = (name) => esc(name) + (/s$/i.test(name) ? "’" : "’s");          // Lions’ turn, Team 1’s turn
  function setMain(label, fn) { mainBtn.hidden = !label; mainBtn.textContent = label || ""; mainBtn.onclick = fn || null; }

  /* ---------- setup ---------- */
  function setup() {
    G = null;
    teamsEl.innerHTML = ""; countEl.textContent = "";
    const mixable = !QS.some((x) => x.text);
    let prev = {};
    try { prev = JSON.parse(localStorage.getItem("fpe-battle-opts") || "{}"); } catch (e) {}
    const n = prev.n >= 2 && prev.n <= 6 ? prev.n : 2;
    stage.innerHTML = '<form class="lv-setup card" id="tb-form"><h2>' + esc(title) + '</h2><p class="small-note">' + QS.length + " question" + (QS.length === 1 ? "" : "s") +
      ". Teams take turns on one screen: no phones. You click the answer each team gives.</p>" +
      '<label class="field-label" for="tb-n">Teams</label><select id="tb-n">' + [2, 3, 4, 5, 6].map((k) => '<option value="' + k + '"' + (k === n ? " selected" : "") + ">" + k + " teams</option>").join("") + "</select>" +
      '<div id="tb-names" class="tb-names"></div>' +
      '<label class="field-label" for="tb-sec">Time for each turn</label><select id="tb-sec">' + [[0, "No clock"], [15, "15 seconds"], [20, "20 seconds"], [30, "30 seconds"], [45, "45 seconds"], [60, "1 minute"]]
        .map(([v, l]) => '<option value="' + v + '"' + (v === (prev.sec == null ? 30 : prev.sec) ? " selected" : "") + ">" + l + "</option>").join("") + "</select>" +
      '<label class="lv-check"><input type="checkbox" id="tb-steal"' + (prev.steal === false ? "" : " checked") + "> Steals: a wrong answer passes the question to the next team, for " + STEAL + " points</label>" +
      (mixable ? '<label class="lv-check"><input type="checkbox" id="tb-mix"> Mix the order of the questions</label>' : "") +
      '<div class="move-actions"><button type="submit">Start the battle</button></div></form>';
    const names = () => {
      const k = +$("#tb-n").value, old = $$("#tb-names input").map((x) => x.value);
      $("#tb-names").innerHTML = Array.from({ length: k }, (_, i) => '<input class="text-in" maxlength="24" aria-label="Team ' + (i + 1) + ' name" value="' +
        esc(old[i] || (prev.names && prev.names[i]) || "Team " + (i + 1)) + '">').join("");
    };
    names();
    $("#tb-n").addEventListener("change", names);
    setMain("");
    $("#tb-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const teamNames = $$("#tb-names input").map((x, i) => x.value.trim().slice(0, 24) || "Team " + (i + 1));
      const order = QS.map((_, k) => k);
      if ($("#tb-mix") && $("#tb-mix").checked) for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
      G = { teams: teamNames.map((name) => ({ name, score: 0 })), seconds: +$("#tb-sec").value, steal: $("#tb-steal").checked, order, k: 0, turn: 0, phase: "ask", who: 0, wrong: [], typedWrong: false, endsAt: 0, got: null };
      try { localStorage.setItem("fpe-battle-opts", JSON.stringify({ n: teamNames.length, names: teamNames, sec: G.seconds, steal: G.steal })); } catch (err) {}
      ask(0);
    });
  }

  /* ---------- the game ---------- */
  function drawTeams() {
    teamsEl.innerHTML = G.teams.map((t, i) => '<div class="tb-team' + (G.phase !== "reveal" && G.phase !== "end" && i === G.who ? " now" : "") + (G.got && G.got.team === i && G.phase === "reveal" ? " got" : "") + '">' +
      '<span class="tb-tn">' + esc(t.name) + '</span><span class="tb-ts">' + t.score + "</span>" +
      '<span class="tb-adj"><button type="button" class="linkish" data-adj="' + i + '" data-d="-1" aria-label="' + esc(t.name) + ": " + ADJ + ' points less">−</button>' +
      '<button type="button" class="linkish" data-adj="' + i + '" data-d="1" aria-label="' + esc(t.name) + ": " + ADJ + ' points more">+</button></span></div>').join("");
    $$("[data-adj]").forEach((b) => b.addEventListener("click", () => { G.teams[+b.dataset.adj].score += ADJ * +b.dataset.d; save(); drawTeams(); }));
    countEl.textContent = G.phase === "end" ? "" : "Question " + (G.k + 1) + " of " + G.order.length;
  }

  function ask(k) {
    G.k = k; G.phase = "ask"; G.who = G.turn; G.wrong = []; G.typedWrong = false; G.got = null;
    G.endsAt = G.seconds ? Date.now() + G.seconds * 1000 : 0;
    save(); draw();
  }

  function draw() {
    drawTeams();
    clearInterval(tick);
    if (G.phase === "end") return drawEnd();
    const x = q(), show = G.phase === "reveal";
    const team = G.teams[G.who];
    const banner = G.phase === "ask" ? '<p class="tb-turn">' + poss(team.name) + " turn</p>"
      : G.phase === "steal" ? '<p class="tb-turn steal">Steal! ' + esc(team.name) + " for " + STEAL + "</p>"
      : '<p class="tb-turn ' + (G.got ? "ok" : "none") + '">' + (G.got ? "✓ " + esc(G.teams[G.got.team].name) + " +" + G.got.pts : "No points this time") + "</p>";
    let opts = "";
    if (x.options) {
      opts = '<ol class="pr-opts tb-opts' + (x.options.some((o) => o.length > 28) ? " long" : "") + '">' + x.options.map((o, n) => {
        const cls = show ? (n === x.answer ? "right" : "dim") : G.wrong.includes(n) ? "wrong" : "";
        const off = show || G.wrong.includes(n);
        return '<li class="' + cls + '"><button type="button" data-o="' + n + '"' + (off ? " disabled" : "") + "><b>" + LETTERS[n] + "</b><span>" + esc(o) + "</span>" + (G.wrong.includes(n) && !show ? '<span class="tb-x">✗</span>' : "") + "</button></li>";
      }).join("") + "</ol>";
    } else if (!show) {
      opts = '<div class="tb-judge"><button type="button" id="tb-yes">✓ Right</button><button type="button" class="secondary" id="tb-no">✗ Wrong</button>' +
        (G.typedWrong ? '<span class="small-note">' + esc(G.teams[G.turn].name) + " got it wrong.</span>" : "") + "</div>";
    }
    stage.innerHTML = banner + '<div class="lv-q">' + x.top(show) + opts +
      (show ? '<p class="pr-ans"><b>' + esc(x.right) + "</b>" + (x.also && x.also.length ? ' <span class="also">(also: ' + esc(x.also.join(" / ")) + ")</span>" : "") + (x.explain ? "<br>" + esc(x.explain) : "") + "</p>" : "") +
      "</div>" + (!show && G.endsAt ? '<div class="lv-foot"><div class="lv-clock" id="tb-clock"></div></div>' : "");
    const now = stage.querySelector(".tg.now");
    if (now) now.scrollIntoView({ block: "center" });
    $$("[data-o]").forEach((b) => b.addEventListener("click", () => pick(+b.dataset.o)));
    if ($("#tb-yes")) { $("#tb-yes").addEventListener("click", () => judge(true)); $("#tb-no").addEventListener("click", () => judge(false)); }
    if (show) setMain(G.k < G.order.length - 1 ? "Next question" : "See the winners", next);
    else setMain("Show the answer", () => reveal(null));
    if (!show && G.endsAt) { tick = setInterval(clock, 200); clock(); }
  }
  function clock() {
    const c = $("#tb-clock");
    if (!c || !G || G.phase === "reveal" || G.phase === "end") { clearInterval(tick); return; }
    const total = (G.phase === "steal" ? Math.max(10, Math.round(G.seconds / 2)) : G.seconds) * 1000;
    const left = Math.max(0, G.endsAt - Date.now());
    c.textContent = Math.ceil(left / 1000);
    c.classList.toggle("low", left < 5000);
    c.style.setProperty("--p", (left / total).toFixed(3));
    if (left <= 0) { clearInterval(tick); miss(); }
  }
  /* the team answering now gave option n */
  function pick(n) {
    if (G.phase !== "ask" && G.phase !== "steal") return;
    const x = q();
    if (!x.options || G.wrong.includes(n) || n >= x.options.length) return;
    if (n === x.answer) return score();
    G.wrong.push(n);
    miss();
  }
  function judge(ok) {
    if (G.phase !== "ask" && G.phase !== "steal") return;
    if (ok) return score();
    G.typedWrong = true;
    miss();
  }
  function score() {
    const pts = G.phase === "ask" ? RIGHT : STEAL;
    G.teams[G.who].score += pts;
    reveal({ team: G.who, pts });
  }
  /* wrong, or the time ran out: a steal for the next team (once), or the answer */
  function miss() {
    const x = q();
    const optionsLeft = !x.options || x.options.length - G.wrong.length > 1;
    if (G.phase === "ask" && G.steal && G.teams.length > 1 && optionsLeft) {
      G.phase = "steal";
      G.who = (G.turn + 1) % G.teams.length;
      G.endsAt = G.seconds ? Date.now() + Math.max(10, Math.round(G.seconds / 2)) * 1000 : 0;
      save(); draw();
      return;
    }
    reveal(null);
  }
  function reveal(got) {
    G.phase = "reveal"; G.got = got;
    save(); draw();
  }
  function next() {
    G.turn = (G.turn + 1) % G.teams.length;
    if (G.k + 1 >= G.order.length) { G.phase = "end"; save(); draw(); return; }
    ask(G.k + 1);
  }

  function drawEnd() {
    const ranked = G.teams.map((t, i) => ({ ...t, i })).sort((a, b) => b.score - a.score);
    const top = ranked[0].score, winners = ranked.filter((t) => t.score === top);
    stage.innerHTML = '<div class="lv-end"><p class="lv-kicker">' + esc(title) + "</p><h2>" + (winners.length > 1 ? "It’s a draw: " + winners.map((t) => esc(t.name)).join(" and ") : "🏆 " + esc(winners[0].name) + " wins!") + "</h2>" +
      '<ol class="tb-final">' + ranked.map((t) => '<li class="' + (t.score === top ? "win" : "") + '"><span class="lv-nm">' + esc(t.name) + '</span><span class="lv-sc">' + t.score + "</span></li>").join("") + "</ol>" +
      '<div class="move-actions"><button type="button" class="secondary" id="tb-again">Play again</button><a class="btn secondary" href="./#screen">Teacher area</a></div></div>';
    setMain("");
    $("#tb-again").addEventListener("click", () => { try { sessionStorage.removeItem(KEY); } catch (e) {} setup(); });
  }

  $("#tb-new").addEventListener("click", () => {
    const b = $("#tb-new");
    if (G && G.phase !== "end" && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Start over?"; setTimeout(() => { delete b.dataset.sure; b.textContent = "New game"; }, 5000); return; }
    delete b.dataset.sure; b.textContent = "New game";
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    setup();
  });
  const full = () => { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); };
  $("#tb-full").addEventListener("click", full);
  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, textarea, select")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    if (G && (G.phase === "ask" || G.phase === "steal")) {
      const n = LETTERS.indexOf(k);
      if (n >= 0 && q().options && n < q().options.length) { e.preventDefault(); pick(n); return; }
      if (!q().options && (k === "Y" || k === "N")) { e.preventDefault(); judge(k === "Y"); return; }
    }
    if ((k === " " || k === "Enter") && !(e.target.tagName === "BUTTON")) { if (!mainBtn.hidden && mainBtn.onclick) { e.preventDefault(); mainBtn.onclick(); } }
    else if (k === "F") full();
  });
  window.addEventListener("hashchange", () => location.reload());

  window.fpGameQs.load(page, setNo).then(([S, t]) => {
    QS = window.fpGameQs.build(S, page, setNo);
    title = t;
    titleEl.textContent = t;
    document.title = t + " · Team battle · Future Perfect English";
    if (!QS.length) throw new Error("kind");
    let old = null;
    try { old = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) {}
    if (old && Array.isArray(old.teams) && Array.isArray(old.order) && old.order.every((k) => k >= 0 && k < QS.length)) {
      G = old;
      if (G.phase === "ask" || G.phase === "steal") G.endsAt = G.seconds ? Date.now() + G.seconds * 1000 : 0;    // a fresh clock after a reload
      draw();
    } else setup();
  }).catch((e) => {
    const m = e && e.message;
    say(m === "signin" ? "Please sign in to the teacher area first: this is one of your own sets." : m === "gone" ? "This set can’t be found." : m === "kind" ?
      "This kind of exercise can’t be played as a team battle. Choose a set of sentences, key word transformations, short texts or a text with gaps." :
      m === "none" ? "Choose a set in the teacher area (Class screen → Team battle)." : "The set can’t be loaded (no connection?).");
  });
})();
