/* Taboo / Describe it: a team game on the class screen, no phones (teach/taboo.html, #l=<level>&t=<topic> to start
   with those chosen). One player from the team sits in the hot seat with their back to the screen; their team sees the
   word on the screen and describes it without saying it (in Taboo, without the forbidden words either) until the player
   guesses. One point for each word guessed before the time runs out; a forbidden word said loses a point; skipping is
   free (or loses a point, if chosen). Then the next team.
   The words: Taboo cards (word + four forbidden words) written for the vocabulary topics, the words of the site's
   vocabulary sets on the topic at the level chosen (Describe it), or the teacher's own list. teach/taboo-cards.js
   (written by teachpages.py from generator/taboo.json and the vocabulary sets): window.FP_TABOO = {topics: [[slug, name]],
   cards: {slug: [[level, word, [forbidden]]]}, words: {slug: {level: [word]}}}. Kept in this tab (sessionStorage). */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s), $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const stage = $("#tt-stage"), titleEl = $("#tt-title"), countEl = $("#tt-count"), mainBtn = $("#tt-main"), teamsEl = $("#tt-teams");
  const D = window.FP_TABOO || { topics: [], cards: {}, words: {} };
  const H = new URLSearchParams(location.hash.slice(1));
  const LV = ["a1", "a2", "b1", "b2", "c1", "c2"];
  const KEY = "fpe-taboo";
  let G = null, tick = 0;
  /* G: {teams: [{name, score}], mode, seconds, rounds, skipCost, deck: [{w, t: [forbidden]}], next (place in the deck),
         turn (team), round, phase: ready | play | paused | summary | end, endsAt, left (ms, when paused), log: [{w, r: got | skip | taboo}], title} */
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(G)); } catch (e) {} };
  function setMain(label, fn) { mainBtn.hidden = !label; mainBtn.textContent = label || ""; mainBtn.onclick = fn || null; }
  const shuffle = (a) => { for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
  const poss = (name) => esc(name) + (/s$/i.test(name) ? "’" : "’s");
  const topicName = (slug) => (D.topics.find((t) => t[0] === slug) || [, "All topics"])[1];

  /* ---------- the words ---------- */
  const SMALL = new Set("a an the in on at to of up out off down back away over by for with from into about around through since until".split(" "));
  function deck(mode, topic, level) {
    const slugs = topic ? [topic] : D.topics.map((t) => t[0]);
    const li = LV.indexOf(level);
    if (mode === "taboo") {
      const all = [];
      slugs.forEach((s) => (D.cards[s] || []).forEach(([l, w, t]) => all.push({ l: LV.indexOf(l), w, t })));
      let near = all.filter((c) => c.l <= li && c.l >= li - 2);
      if (near.length < 12) near = all.filter((c) => c.l <= li);
      if (near.length < 12) near = all.filter((c) => c.l <= li + 1);        // a few from the next level up
      if (near.length < 8) near = all;
      return shuffle(near.map((c) => ({ w: c.w, t: c.t })));
    }
    const seen = new Set(), out = [];
    const add = (w) => {
      w = String(w || "").trim();
      const k = w.toLowerCase();
      if (!w || w.length < 3 || SMALL.has(k) || SMALL.has(k.split(" ")[0]) || seen.has(k)) return;
      seen.add(k); out.push({ w: /^[A-Z][a-z]/.test(w) && !/^(I|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Christmas|English|TV|CV)\b/.test(w) ? w.toLowerCase() : w, t: [] });
    };
    slugs.forEach((s) => {
      ((D.words[s] || {})[level] || []).forEach(add);
      (D.cards[s] || []).forEach(([l, w]) => { if (LV.indexOf(l) <= li) add(w); });
    });
    return shuffle(out);
  }
  /* "word: forbidden, forbidden" per line (the forbidden words are optional) */
  function ownDeck(text) {
    return shuffle(String(text || "").split(/\n+/).map((line) => {
      const [w, rest] = line.split(/:(.*)/s);
      const word = (w || "").trim().slice(0, 60);
      return word ? { w: word, t: (rest || "").split(/[,;]/).map((x) => x.trim().slice(0, 40)).filter(Boolean).slice(0, 6) } : null;
    }).filter(Boolean));
  }

  /* ---------- setup ---------- */
  function setup() {
    G = null; clearInterval(tick);
    teamsEl.innerHTML = ""; countEl.textContent = ""; titleEl.textContent = "Taboo";
    let prev = {}, po = {};
    try { prev = JSON.parse(localStorage.getItem("fpe-battle-opts") || "{}"); } catch (e) {}
    try { po = JSON.parse(localStorage.getItem("fpe-taboo-opts") || "{}"); } catch (e) {}
    const n = prev.n >= 2 && prev.n <= 6 ? prev.n : 2;
    const lv = LV.includes((H.get("l") || "").toLowerCase()) ? H.get("l").toLowerCase() : po.l || "b1";
    const tp = H.get("t") && D.topics.some((t) => t[0] === H.get("t")) ? H.get("t") : po.t || "";
    const mode = po.mode || "taboo";
    stage.innerHTML = '<form class="lv-setup card" id="tt-form"><h2>Taboo · Describe it</h2><p class="small-note">One player sits with their back to the screen. Their team describes the word on the screen without saying it, and the player guesses as many words as they can before the time runs out.</p>' +
      '<fieldset class="ga-src"><legend class="field-label">Game</legend>' +
      '<label class="lv-check"><input type="radio" name="mode" value="taboo"' + (mode === "taboo" ? " checked" : "") + "> Taboo: the word and four words you can’t say</label>" +
      '<label class="lv-check"><input type="radio" name="mode" value="describe"' + (mode === "describe" ? " checked" : "") + "> Describe it: just the word, from the site’s vocabulary sets</label>" +
      '<label class="lv-check"><input type="radio" name="mode" value="own"' + (mode === "own" ? " checked" : "") + "> My own words</label></fieldset>" +
      '<div class="ga-row" id="tt-pick"><label><span class="field-label">Topic</span><select id="tt-topic"><option value="">All topics</option>' +
      D.topics.map(([s, nm]) => '<option value="' + s + '"' + (s === tp ? " selected" : "") + ">" + esc(nm) + "</option>").join("") + "</select></label>" +
      '<label><span class="field-label">Level</span><select id="tt-level">' + LV.map((l) => '<option value="' + l + '"' + (l === lv ? " selected" : "") + ">" + l.toUpperCase() + "</option>").join("") + "</select></label></div>" +
      '<div id="tt-ownbox"><label class="field-label" for="tt-own">Your words, one per line (forbidden words after a colon, if you like)</label>' +
      '<textarea class="text-in" id="tt-own" rows="5" placeholder="umbrella: rain, wet, open, carry&#10;lighthouse: sea, light, ships, tower">' + esc(po.own || "") + "</textarea></div>" +
      '<div class="ga-row"><label><span class="field-label">Time for each turn</span><select id="tt-sec">' + [[45, "45 seconds"], [60, "1 minute"], [90, "1½ minutes"], [120, "2 minutes"]].map(([v, t]) =>
        '<option value="' + v + '"' + (v === (po.sec || 60) ? " selected" : "") + ">" + t + "</option>").join("") + "</select></label>" +
      '<label><span class="field-label">Turns for each team</span><select id="tt-rounds">' + [1, 2, 3, 4].map((v) => '<option value="' + v + '"' + (v === (po.rounds || 2) ? " selected" : "") + ">" + v + "</option>").join("") + "</select></label></div>" +
      '<label class="field-label" for="tt-tn">Teams</label><select id="tt-tn">' + [2, 3, 4, 5, 6].map((k) => '<option value="' + k + '"' + (k === n ? " selected" : "") + ">" + k + " teams</option>").join("") + "</select>" +
      '<div id="tt-names" class="tb-names"></div>' +
      '<label class="lv-check"><input type="checkbox" id="tt-skipcost"' + (po.skipCost ? " checked" : "") + "> A skipped word loses a point</label>" +
      '<div class="move-actions"><button type="submit">Start the game</button></div><p class="move-msg" id="tt-msg" aria-live="polite"></p></form>';
    const names = () => {
      const k = +$("#tt-tn").value, old = $$("#tt-names input").map((x) => x.value);
      $("#tt-names").innerHTML = Array.from({ length: k }, (_, i) => '<input class="text-in" maxlength="24" aria-label="Team ' + (i + 1) + ' name" value="' +
        esc(old[i] || (prev.names && prev.names[i]) || "Team " + (i + 1)) + '">').join("");
    };
    const modeNow = () => ($$("input[name=mode]").find((r) => r.checked) || {}).value || "taboo";
    const showBoxes = () => { const m = modeNow(); $("#tt-pick").hidden = m === "own"; $("#tt-ownbox").hidden = m !== "own"; };
    names(); showBoxes();
    $("#tt-tn").addEventListener("change", names);
    $$("input[name=mode]").forEach((r) => r.addEventListener("change", showBoxes));
    setMain("");
    $("#tt-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const m = modeNow(), topic = $("#tt-topic").value, level = $("#tt-level").value, own = $("#tt-own").value;
      const teamNames = $$("#tt-names input").map((x, i) => x.value.trim().slice(0, 24) || "Team " + (i + 1));
      const d = m === "own" ? ownDeck(own) : deck(m, topic, level);
      const msg = $("#tt-msg");
      if (d.length < 3) { msg.className = "move-msg bad"; msg.textContent = m === "own" ? "Please type at least 3 words, one per line." : "There aren’t enough words for this topic at this level: choose another."; return; }
      const opts = { mode: m, t: topic, l: level, sec: +$("#tt-sec").value, rounds: +$("#tt-rounds").value, skipCost: $("#tt-skipcost").checked, own };
      try { localStorage.setItem("fpe-taboo-opts", JSON.stringify(opts)); localStorage.setItem("fpe-battle-opts", JSON.stringify(Object.assign(prev, { n: teamNames.length, names: teamNames }))); } catch (err) {}
      G = { teams: teamNames.map((name) => ({ name, score: 0 })), mode: m, seconds: opts.sec, rounds: opts.rounds, skipCost: opts.skipCost, deck: d, next: 0, turn: 0, round: 0,
            phase: "ready", endsAt: 0, left: 0, log: [],
            title: m === "own" ? "My own words" : (m === "taboo" ? "Taboo" : "Describe it") + " · " + topicName(topic) + " · " + level.toUpperCase() };
      save(); draw();
    });
  }

  /* ---------- the game ---------- */
  function drawTeams() {
    teamsEl.innerHTML = G.teams.map((t, i) => '<div class="tb-team' + (G.phase !== "end" && i === G.turn ? " now" : "") + '"><span class="tb-tn">' + esc(t.name) + '</span><span class="tb-ts">' + t.score + "</span></div>").join("");
    titleEl.textContent = G.title;
    countEl.textContent = G.phase === "end" ? "" : "Turn " + (G.round + 1) + " of " + G.rounds;
  }
  const card = () => G.deck[G.next % G.deck.length];
  function draw() {
    drawTeams();
    clearInterval(tick);
    const team = G.teams[G.turn];
    if (G.phase === "end") return drawEnd();
    if (G.phase === "ready") {
      stage.innerHTML = '<div class="lv-center tt-ready"><p class="tb-turn">' + poss(team.name) + ' turn</p><p class="tt-big">One player in the hot seat, with their back to the screen.</p>' +
        '<p class="small-note">Describe the word without saying it' + (G.mode === "taboo" ? ", or any of the words under it" : "") + ". " + G.seconds + " seconds.</p></div>";
      setMain("Start", start);
      return;
    }
    if (G.phase === "summary") {
      const got = G.log.filter((x) => x.r === "got").length, bad = G.log.filter((x) => x.r === "taboo").length, sk = G.log.filter((x) => x.r === "skip").length;
      const pts = got - bad - (G.skipCost ? sk : 0);
      stage.innerHTML = '<div class="lv-center"><p class="tb-turn">Time’s up! ' + esc(team.name) + " " + (pts >= 0 ? "+" : "") + pts + '</p><ul class="tt-log">' +
        G.log.map((x) => '<li class="' + x.r + '"><span>' + (x.r === "got" ? "✓" : x.r === "taboo" ? "✗" : "↷") + "</span>" + esc(x.w) + (x.r === "taboo" ? " <small>(forbidden word)</small>" : x.r === "skip" ? " <small>(skipped)</small>" : "") + "</li>").join("") +
        (G.log.length ? "" : '<li class="skip"><span>–</span>No words this time</li>') + "</ul></div>";
      const last = G.turn === G.teams.length - 1 && G.round === G.rounds - 1;
      setMain(last ? "See the winners" : "Next team", nextTurn);
      return;
    }
    // play or paused: the card and the clock
    const c = card(), paused = G.phase === "paused";
    stage.innerHTML = '<div class="tt-card' + (paused ? " paused" : "") + '"><p class="tt-word">' + (paused ? "Paused" : esc(c.w)) + "</p>" +
      (!paused && c.t && c.t.length ? '<ul class="tt-taboo" aria-label="Words you can’t say">' + c.t.map((t) => "<li>" + esc(t) + "</li>").join("") + "</ul>" : "") + "</div>" +
      '<div class="tt-acts"><div class="lv-clock" id="tt-clock"></div><button type="button" id="tt-got"' + (paused ? " disabled" : "") + '>✓ Got it</button><button type="button" class="secondary" id="tt-skip"' + (paused ? " disabled" : "") + ">↷ Skip</button>" +
      (G.mode !== "describe" && (G.mode === "taboo" || c.t.length) ? '<button type="button" class="secondary tt-bad" id="tt-taboo"' + (paused ? " disabled" : "") + ">✗ Forbidden word</button>" : "") +
      '<button type="button" class="secondary" id="tt-pause">' + (paused ? "Go on" : "Pause") + "</button>" +
      '<span class="tt-score">' + esc(team.name) + ": " + G.log.filter((x) => x.r === "got").length + " this turn</span></div>";
    if (!paused) {
      $("#tt-got").addEventListener("click", () => mark("got"));
      $("#tt-skip").addEventListener("click", () => mark("skip"));
      if ($("#tt-taboo")) $("#tt-taboo").addEventListener("click", () => mark("taboo"));
    }
    $("#tt-pause").addEventListener("click", pause);
    setMain("");
    tick = setInterval(clock, 200); clock();
  }
  function clock() {
    const c = $("#tt-clock");
    if (!c || (G.phase !== "play" && G.phase !== "paused")) { clearInterval(tick); return; }
    const left = G.phase === "paused" ? G.left : Math.max(0, G.endsAt - Date.now());
    c.textContent = Math.ceil(left / 1000);
    c.classList.toggle("low", left < 10000);
    c.style.setProperty("--p", (left / (G.seconds * 1000)).toFixed(3));
    if (G.phase === "play" && left <= 0) { clearInterval(tick); G.phase = "summary"; score(); save(); draw(); }
  }
  function start() { G.phase = "play"; G.log = []; G.endsAt = Date.now() + G.seconds * 1000; save(); draw(); }
  function pause() {
    if (G.phase === "play") { G.left = Math.max(0, G.endsAt - Date.now()); G.phase = "paused"; }
    else if (G.phase === "paused") { G.endsAt = Date.now() + G.left; G.phase = "play"; }
    save(); draw();
  }
  function mark(r) {
    if (G.phase !== "play") return;
    G.log.push({ w: card().w, r });
    G.next++;
    save(); draw();
  }
  function score() {
    const t = G.teams[G.turn];
    G.log.forEach((x) => { t.score += x.r === "got" ? 1 : x.r === "taboo" ? -1 : G.skipCost ? -1 : 0; });
  }
  function nextTurn() {
    if (G.turn === G.teams.length - 1) {
      if (G.round === G.rounds - 1) { G.phase = "end"; save(); draw(); return; }
      G.round++;
    }
    G.turn = (G.turn + 1) % G.teams.length;
    G.phase = "ready"; G.log = [];
    save(); draw();
  }
  function drawEnd() {
    const ranked = G.teams.map((t) => ({ ...t })).sort((a, b) => b.score - a.score);
    const top = ranked[0].score, winners = ranked.filter((t) => t.score === top);
    stage.innerHTML = '<div class="lv-end"><p class="lv-kicker">' + esc(G.title) + "</p><h2>" + (winners.length > 1 ? "It’s a draw: " + winners.map((t) => esc(t.name)).join(" and ") : "🏆 " + esc(winners[0].name) + " wins!") + "</h2>" +
      '<ol class="tb-final">' + ranked.map((t) => '<li class="' + (t.score === top ? "win" : "") + '"><span class="lv-nm">' + esc(t.name) + '</span><span class="lv-sc">' + t.score + "</span></li>").join("") + "</ol>" +
      '<div class="move-actions"><button type="button" class="secondary" id="tt-again">Play again</button><a class="btn secondary" href="./#screen">Teacher area</a></div></div>';
    setMain("");
    $("#tt-again").addEventListener("click", () => { try { sessionStorage.removeItem(KEY); } catch (e) {} setup(); });
  }

  $("#tt-new").addEventListener("click", () => {
    const b = $("#tt-new");
    if (G && G.phase !== "end" && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Start over?"; setTimeout(() => { delete b.dataset.sure; b.textContent = "New game"; }, 5000); return; }
    delete b.dataset.sure; b.textContent = "New game";
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    setup();
  });
  const full = () => { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); };
  $("#tt-full").addEventListener("click", full);
  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, textarea, select")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (G && G.phase === "play") {
      if (k === "Enter" || k === "ArrowRight" || k === "g") { e.preventDefault(); mark("got"); return; }
      if (k === "s") { e.preventDefault(); mark("skip"); return; }
      if (k === "x" && $("#tt-taboo")) { e.preventDefault(); mark("taboo"); return; }
    }
    if (G && (G.phase === "play" || G.phase === "paused") && k === "p") { e.preventDefault(); pause(); return; }
    if (k === " " && e.target.tagName !== "BUTTON") { if (!mainBtn.hidden && mainBtn.onclick) { e.preventDefault(); mainBtn.onclick(); } }
    else if (k === "f") full();
  });
  window.addEventListener("hashchange", () => { try { sessionStorage.removeItem(KEY); } catch (e) {} location.reload(); });

  let old = null;
  try { old = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) {}
  if (old && Array.isArray(old.teams) && Array.isArray(old.deck) && old.deck.length) {
    G = old;
    if (G.phase === "play") { G.left = Math.max(0, G.endsAt - Date.now()); G.phase = G.left > 0 ? "paused" : "summary"; if (G.phase === "summary") score(); }   // a reload pauses the clock
    draw();
  } else setup();
})();
