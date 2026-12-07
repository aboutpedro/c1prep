/* Grammar auction: a team game on the class screen, no phones (teach/auction.html). Teams get the same money and bid
   for sentences; some are right and some have a mistake, and only the right ones are worth having. The teacher shows one
   sentence (a "lot") at a time and records who bought it and for how much. At the end (or after each sale, if chosen)
   each sentence is shown right or wrong, with the mistake marked, the correction and why. The team with the most right
   sentences wins; money left breaks a tie.
   The sentences: #l=<level> (a1 … c2) takes them from the level's Spot the error game (data/games.js: GAMES.errors, each a
   sentence with one wrong word, its correction and why), shown as it is or corrected, about half each; #p=<page>&s=<set>
   (or #p=/custom/<id>) takes them from a set's multiple-choice sentences (teach/gameqs.js), filled in with the right
   option or a wrong one. The game is kept in this tab (sessionStorage), so a reload carries on. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s), $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const stage = $("#ga-stage"), titleEl = $("#ga-title"), countEl = $("#ga-count"), mainBtn = $("#ga-main"), teamsEl = $("#ga-teams");
  const H = new URLSearchParams(location.hash.slice(1));
  const page = H.get("p") || "", setNo = Math.max(1, parseInt(H.get("s"), 10) || 1);
  const LEVELS = [["a1", "A1"], ["a2", "A2"], ["b1", "B1"], ["b2", "B2"], ["c1", "C1"], ["c2", "C2"]];
  const lvl0 = (H.get("l") || "").toLowerCase();
  const KEY = "fpe-auction";
  const STEP = 50;
  let G = null, setLots = null, setTitle = "";
  /* G: {teams: [{name, money}], lots: [{text, ok, mark: [start, end] of the wrong/filled part, fix, why}], k, phase: bid | reveal-each | reveal | end,
         sold: [{team, price} | null], src, show: "end" | "each", r (the lot being revealed at the end)} */
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(G)); } catch (e) {} };
  function setMain(label, fn) { mainBtn.hidden = !label; mainBtn.textContent = label || ""; mainBtn.onclick = fn || null; }
  const money = (n) => n.toLocaleString("en-GB") + " coins";
  const shuffle = (a) => { for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };

  /* ---------- the sentences ---------- */
  const split = (t) => { const m = t.match(/^([^\w']*)(.*?)([^\w'’-]*)$/); return m ? [m[1], m[2], m[3]] : ["", t, ""]; };
  /* a Spot the error item → the sentence with its mistake, or corrected; mark = where the changed word is */
  function fromError(e, ok) {
    const ws = e.s.split(" ");
    if (!(e.i >= 0 && e.i < ws.length) || !e.fix) return null;
    const [a, core, b] = split(ws[e.i]);
    const word = ok ? (/^[A-Z]/.test(core) && e.i === 0 ? e.fix[0].toUpperCase() + e.fix.slice(1) : e.fix) : core;
    const before = ws.slice(0, e.i).join(" ") + (e.i ? " " : "") + a;
    return { text: before + word + b + (e.i < ws.length - 1 ? " " + ws.slice(e.i + 1).join(" ") : ""), ok, mark: [before.length, before.length + word.length], fix: e.fix, wrong: ok ? "" : core, why: e.why || "" };
  }
  /* a multiple-choice sentence of a set → filled in with the right option, or a wrong one */
  function fromChoice(q, ok) {
    const others = q.options.filter((_, n) => n !== q.answer);
    const word = ok ? q.right : others[Math.floor(Math.random() * others.length)];
    const s = q.phone.prompt, at = s.search(/_{3,}/), len = s.match(/_{3,}/)[0].length;
    return { text: s.slice(0, at) + word + s.slice(at + len), ok, mark: [at, at + word.length], fix: q.right, wrong: ok ? "" : word, why: q.explain || "" };
  }
  function loadLevel(l) {
    const url = new URL((l === "c1" ? "" : l + "/") + "data/games.js", new URL("../", location.href)).href;
    return fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.text() : Promise.reject(new Error("level")))).then((src) => {
      const w = {};
      new Function("window", src)(w);
      return ((w.GAMES || {}).errors || []).filter((e) => e && e.s && e.fix);
    });
  }
  function makeLots(pool, n, from) {
    const picked = shuffle(pool.slice()).slice(0, n);
    const oks = shuffle(picked.map((_, k) => k < Math.round(picked.length / 2)));
    return picked.map((x, k) => from(x, oks[k])).filter(Boolean);
  }

  /* ---------- setup ---------- */
  function setup() {
    G = null;
    teamsEl.innerHTML = ""; countEl.textContent = "";
    let prev = {};
    try { prev = JSON.parse(localStorage.getItem("fpe-battle-opts") || "{}"); } catch (e) {}
    let pa = {};
    try { pa = JSON.parse(localStorage.getItem("fpe-auction-opts") || "{}"); } catch (e) {}
    const n = prev.n >= 2 && prev.n <= 6 ? prev.n : 2;
    const lv = LEVELS.some((x) => x[0] === lvl0) ? lvl0 : pa.l || "b1";
    const useSet = setLots && setLots.length >= 4;
    stage.innerHTML = '<form class="lv-setup card" id="ga-form"><h2>Grammar auction</h2><p class="small-note">Teams bid for sentences. Some are right and some have a mistake: only the right ones are worth buying. The team with the most right sentences wins.</p>' +
      '<fieldset class="ga-src"><legend class="field-label">Sentences</legend>' +
      (useSet ? '<label class="lv-check"><input type="radio" name="src" value="set" checked> From the set: ' + esc(setTitle) + " (" + setLots.length + " sentences)</label>" : "") +
      '<label class="lv-check"><input type="radio" name="src" value="level"' + (useSet ? "" : " checked") + '> Mixed sentences from a level’s Spot the error game: <select id="ga-level" aria-label="Level">' +
      LEVELS.map(([v, t]) => '<option value="' + v + '"' + (v === lv ? " selected" : "") + ">" + t + "</option>").join("") + "</select></label></fieldset>" +
      (page && !useSet ? '<p class="small-note">The set you chose doesn’t have enough multiple-choice sentences, so the sentences come from a level.</p>' : "") +
      '<div class="ga-row"><label><span class="field-label">Sentences to sell</span><select id="ga-n">' + [6, 8, 10, 12, 16].map((k) => '<option value="' + k + '"' + (k === (pa.n || 10) ? " selected" : "") + ">" + k + "</option>").join("") + "</select></label>" +
      '<label><span class="field-label">Money for each team</span><select id="ga-money">' + [500, 1000, 2000].map((k) => '<option value="' + k + '"' + (k === (pa.m || 1000) ? " selected" : "") + ">" + money(k) + "</option>").join("") + "</select></label></div>" +
      '<label class="field-label" for="ga-tn">Teams</label><select id="ga-tn">' + [2, 3, 4, 5, 6].map((k) => '<option value="' + k + '"' + (k === n ? " selected" : "") + ">" + k + " teams</option>").join("") + "</select>" +
      '<div id="ga-names" class="tb-names"></div>' +
      '<label class="lv-check"><input type="checkbox" id="ga-each"' + (pa.each ? " checked" : "") + "> Show whether each sentence is right as soon as it’s sold (otherwise: all at the end)</label>" +
      '<div class="move-actions"><button type="submit">Start the auction</button></div><p class="move-msg" id="ga-msg" aria-live="polite"></p></form>';
    const names = () => {
      const k = +$("#ga-tn").value, old = $$("#ga-names input").map((x) => x.value);
      $("#ga-names").innerHTML = Array.from({ length: k }, (_, i) => '<input class="text-in" maxlength="24" aria-label="Team ' + (i + 1) + ' name" value="' +
        esc(old[i] || (prev.names && prev.names[i]) || "Team " + (i + 1)) + '">').join("");
    };
    names();
    $("#ga-tn").addEventListener("change", names);
    $("#ga-level").addEventListener("change", () => { $$("input[name=src]").forEach((r) => { r.checked = r.value === "level"; }); });
    setMain("");
    $("#ga-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const teamNames = $$("#ga-names input").map((x, i) => x.value.trim().slice(0, 24) || "Team " + (i + 1));
      const n = +$("#ga-n").value, m = +$("#ga-money").value, each = $("#ga-each").checked;
      const src = ($$("input[name=src]").find((r) => r.checked) || {}).value || "level";
      const l = $("#ga-level").value;
      try {
        localStorage.setItem("fpe-auction-opts", JSON.stringify({ n, m, each, l }));
        localStorage.setItem("fpe-battle-opts", JSON.stringify(Object.assign(prev, { n: teamNames.length, names: teamNames })));
      } catch (err) {}
      const lots = src === "set" ? Promise.resolve({ lots: shuffle(setLots.slice()).slice(0, n), title: setTitle })
        : loadLevel(l).then((pool) => ({ lots: makeLots(pool, n, fromError), title: LEVELS.find((x) => x[0] === l)[1] + " · Spot the error sentences" }));
      lots.then(({ lots, title }) => {
        if (src === "set") {         // the set's questions → half right, half with a wrong option
          const oks = shuffle(lots.map((_, k) => k < Math.round(lots.length / 2)));
          lots = lots.map((q, k) => fromChoice(q, oks[k]));
        }
        if (lots.length < 2) throw new Error("few");
        G = { teams: teamNames.map((name) => ({ name, money: m })), start: m, lots, sold: lots.map(() => null), k: 0, phase: "bid", show: each ? "each" : "end", r: -1, title };
        save(); draw();
      }).catch(() => { $("#ga-msg").className = "move-msg bad"; $("#ga-msg").textContent = "The sentences can’t be loaded (no connection?)."; });
    });
  }

  /* ---------- the auction ---------- */
  const rightCount = (t) => G.sold.reduce((n, s, k) => n + (s && s.team === t && G.lots[k].ok && (G.show === "each" || G.phase === "end" || k <= G.r) ? 1 : 0), 0);
  function drawTeams() {
    teamsEl.innerHTML = G.teams.map((t, i) => {
      const got = G.sold.filter((s) => s && s.team === i).length;
      return '<div class="tb-team"><span class="tb-tn">' + esc(t.name) + '</span><span class="ga-tm"><span class="tb-ts">' + t.money.toLocaleString("en-GB") + '</span><span class="ga-sub">coins · ' +
        got + " bought" + (G.show === "each" || G.phase === "reveal" || G.phase === "end" ? " · ✓ " + rightCount(i) : "") + "</span></span></div>";
    }).join("");
  }
  const sentenceHTML = (lot, show) => {
    if (!show) return esc(lot.text);
    const [a, b] = lot.mark;
    return esc(lot.text.slice(0, a)) + '<mark class="' + (lot.ok ? "ga-ok" : "ga-bad") + '">' + esc(lot.text.slice(a, b)) + "</mark>" + esc(lot.text.slice(b));
  };
  const verdictHTML = (lot, k) => {
    const s = G.sold[k];
    return '<p class="ga-verdict ' + (lot.ok ? "ok-v" : "bad-v") + '">' + (lot.ok ? "✓ Right" : "✗ Wrong: " + esc(lot.wrong) + " → " + esc(lot.fix)) + "</p>" +
      (lot.why ? '<p class="pr-ans">' + esc(lot.why) + "</p>" : "") +
      '<p class="ga-buyer">' + (s ? esc(G.teams[s.team].name) + " bought it for " + money(s.price) + (lot.ok ? ": a good buy!" : ": money lost.") : "Nobody bought it.") + "</p>";
  };
  function draw() {
    drawTeams();
    if (G.phase === "end") return drawEnd();
    if (G.phase === "reveal") return drawRevealEnd();
    const lot = G.lots[G.k], each = G.phase === "reveal-each";
    countEl.textContent = "Sentence " + (G.k + 1) + " of " + G.lots.length;
    titleEl.textContent = G.title;
    if (each) {
      stage.innerHTML = '<p class="lv-kicker">Lot ' + (G.k + 1) + '</p><p class="pr-q ga-s">' + sentenceHTML(lot, true) + "</p>" + verdictHTML(lot, G.k);
      setMain(G.k < G.lots.length - 1 ? "Next sentence" : "See the winners", nextLot);
      return;
    }
    const can = G.teams.map((t) => t.money >= STEP);
    stage.innerHTML = '<p class="lv-kicker">Lot ' + (G.k + 1) + ' · Is this sentence right?</p><p class="pr-q ga-s">' + sentenceHTML(lot, false) + "</p>" +
      '<form class="ga-bid" id="ga-bid"><p class="field-label">Sold to</p><div class="ga-who" role="radiogroup" aria-label="Team">' + G.teams.map((t, i) =>
        '<label class="ga-team-pick"><input type="radio" name="team" value="' + i + '"' + (can[i] ? "" : " disabled") + "><span>" + esc(t.name) + "</span></label>").join("") + "</div>" +
      '<div class="ga-price"><label class="field-label" for="ga-p">for</label><button type="button" class="secondary" id="ga-dn" aria-label="' + STEP + ' less">−</button>' +
      '<input class="text-in" id="ga-p" type="number" inputmode="numeric" min="' + STEP + '" step="' + STEP + '" value="' + (STEP * 2) + '"><button type="button" class="secondary" id="ga-up" aria-label="' + STEP + ' more">+</button><span class="ga-coins">coins</span></div>' +
      '<div class="move-actions"><button type="submit" id="ga-sold">Sold!</button><button type="button" class="secondary" id="ga-none">No sale</button></div>' +
      '<p class="move-msg" id="ga-bmsg" aria-live="polite"></p></form>';
    const p = $("#ga-p");
    $("#ga-up").addEventListener("click", () => { p.value = (+p.value || 0) + STEP; });
    $("#ga-dn").addEventListener("click", () => { p.value = Math.max(STEP, (+p.value || 0) - STEP); });
    $("#ga-bid").addEventListener("submit", (e) => {
      e.preventDefault();
      const r = $$("input[name=team]").find((x) => x.checked), price = Math.round(+p.value || 0), msg = $("#ga-bmsg");
      msg.className = "move-msg bad";
      if (!r) { msg.textContent = "Choose the team that bought it."; return; }
      const t = G.teams[+r.value];
      if (price < STEP) { msg.textContent = "The lowest bid is " + money(STEP) + "."; return; }
      if (price > t.money) { msg.textContent = t.name + " has only " + money(t.money) + "."; return; }
      t.money -= price;
      G.sold[G.k] = { team: +r.value, price };
      afterSale();
    });
    $("#ga-none").addEventListener("click", () => { G.sold[G.k] = null; afterSale(); });
    setMain("");
  }
  function afterSale() {
    if (G.show === "each") { G.phase = "reveal-each"; save(); draw(); return; }
    nextLot();
  }
  function nextLot() {
    if (G.k + 1 >= G.lots.length) { G.phase = G.show === "each" ? "end" : "reveal"; G.r = G.show === "each" ? G.lots.length - 1 : -1; save(); draw(); return; }
    G.k++; G.phase = "bid"; save(); draw();
  }
  /* at the end: the sentences one by one, right or wrong */
  function drawRevealEnd() {
    countEl.textContent = "The answers";
    const rows = G.lots.map((lot, k) => {
      const s = G.sold[k], shown = k <= G.r;
      return '<li class="' + (shown ? (lot.ok ? "ok-r" : "bad-r") : "") + (k === G.r ? " now" : "") + '"><span class="ga-n">' + (k + 1) + '</span><span class="ga-t">' + sentenceHTML(lot, shown) +
        (shown && !lot.ok ? '<span class="ga-fix">→ ' + esc(lot.fix) + "</span>" : "") + (shown && k === G.r && lot.why ? '<span class="ga-why">' + esc(lot.why) + "</span>" : "") + "</span>" +
        '<span class="ga-b">' + (s ? esc(G.teams[s.team].name) + " · " + s.price : "—") + "</span>" + '<span class="ga-v">' + (shown ? (lot.ok ? "✓" : "✗") : "?") + "</span></li>";
    }).join("");
    stage.innerHTML = '<h2 class="ga-h">Which sentences were right?</h2><ol class="ga-list">' + rows + "</ol>";
    const now = stage.querySelector("li.now");
    if (now) now.scrollIntoView({ block: "nearest" });
    setMain(G.r < G.lots.length - 1 ? (G.r < 0 ? "Show the first answer" : "Next answer") : "See the winners", () => {
      if (G.r < G.lots.length - 1) { G.r++; } else { G.phase = "end"; }
      save(); draw();
    });
  }
  function drawEnd() {
    countEl.textContent = "";
    const ranked = G.teams.map((t, i) => ({ ...t, i, right: rightCount(i), wrong: G.sold.filter((s, k) => s && s.team === i && !G.lots[k].ok).length }))
      .sort((a, b) => b.right - a.right || b.money - a.money);
    const best = ranked[0], winners = ranked.filter((t) => t.right === best.right && t.money === best.money);
    stage.innerHTML = '<div class="lv-end"><p class="lv-kicker">' + esc(G.title) + "</p><h2>" + (winners.length > 1 ? "It’s a draw: " + winners.map((t) => esc(t.name)).join(" and ") : "🏆 " + esc(best.name) + " wins!") + "</h2>" +
      '<ol class="tb-final">' + ranked.map((t) => '<li class="' + (t.right === best.right && t.money === best.money ? "win" : "") + '"><span class="lv-nm">' + esc(t.name) + '</span><span class="ga-res">✓ ' + t.right + " right · ✗ " + t.wrong +
        " wrong · " + money(t.money) + " left</span></li>").join("") + "</ol>" +
      '<details class="lv-all"><summary>All the sentences</summary><ol class="ga-list">' + G.lots.map((lot, k) => '<li class="' + (lot.ok ? "ok-r" : "bad-r") + '"><span class="ga-n">' + (k + 1) + '</span><span class="ga-t">' + sentenceHTML(lot, true) +
        (lot.ok ? "" : '<span class="ga-fix">→ ' + esc(lot.fix) + "</span>") + "</span><span class=\"ga-v\">" + (lot.ok ? "✓" : "✗") + "</span></li>").join("") + "</ol></details>" +
      '<div class="move-actions"><button type="button" class="secondary" id="ga-again">Play again</button><a class="btn secondary" href="./#screen">Teacher area</a></div></div>';
    setMain("");
    $("#ga-again").addEventListener("click", () => { try { sessionStorage.removeItem(KEY); } catch (e) {} setup(); });
  }

  $("#ga-new").addEventListener("click", () => {
    const b = $("#ga-new");
    if (G && G.phase !== "end" && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Start over?"; setTimeout(() => { delete b.dataset.sure; b.textContent = "New game"; }, 5000); return; }
    delete b.dataset.sure; b.textContent = "New game";
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    setup();
  });
  const full = () => { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); };
  $("#ga-full").addEventListener("click", full);
  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, textarea, select, button, a, label")) return;
    if ((e.key === " " || e.key === "Enter") && !mainBtn.hidden && mainBtn.onclick) { e.preventDefault(); mainBtn.onclick(); }
    else if (e.key === "f" || e.key === "F") full();
  });
  window.addEventListener("hashchange", () => { try { sessionStorage.removeItem(KEY); } catch (e) {} location.reload(); });

  /* start: the set's sentences if a set was chosen, then the game in this tab or the setup */
  const fromSet = page ? window.fpGameQs.load(page, setNo).then(([S, t]) => {
    setTitle = t;
    setLots = window.fpGameQs.build(S, page, setNo).filter((q) => q.options && !q.text && !q.phone.first && /_{3,}/.test(q.phone.prompt || "") && !/\n/.test(q.phone.prompt));
  }).catch(() => { setLots = null; }) : Promise.resolve();
  fromSet.then(() => {
    let old = null;
    try { old = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) {}
    if (old && Array.isArray(old.teams) && Array.isArray(old.lots) && old.lots.length) { G = old; draw(); }
    else setup();
  });
})();
