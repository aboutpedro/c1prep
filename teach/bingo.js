/* Bingo on the class screen (teach/bingo.html): each student has a card of words; the screen calls out clues one at a
   time (a sentence with a gap from a set, a picture, or the teacher's own clue) and the students cross out the word
   that fits. Cards are printed here (numbered, each one different) or, with no printer, the students copy words from
   the list on the screen into their own grid. "Check a card" shows which of a printed card's words have been called.
   What it plays with: #p=<page>&s=<set> (or #p=/custom/<id>): the answers of a set (teach/gameqs.js); #pic=<a1|a2>:
   the picture words of a level (<level>/data/pictures.js, OpenMoji pictures); #kids=<unit>: a kids' unit
   (kids/data/<unit>.js); a topic deck of a level (teach/bingo-words.js, a sentence with a gap for each word); or the
   teacher's own words ("word: clue", or just the word, which is then called out as it is).
   A game has a number (printed on its cards); the same number gives the same cards again, so cards printed earlier
   still work: the games are kept in this browser (localStorage fpe-bingo-games) and #g=<number> opens one. The calling
   is kept in this tab (sessionStorage fpe-bingo). With "riddles", the picture and kids' games give a riddle on the
   screen (bingo-words.js) instead of the picture or the word. */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s), $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const stage = $("#bg-stage"), titleEl = $("#bg-title"), countEl = $("#bg-count"), mainBtn = $("#bg-main"), credit = $("#bg-credit"), printEl = $("#bg-print");
  const H = new URLSearchParams(location.hash.slice(1));
  const ROOT = new URL("../", location.href).href;
  const KEY = "fpe-bingo", GAMES = "fpe-bingo-games";
  const KIDS = [["animals", "Animals"], ["food", "Food"]];
  const SIZES = { 3: 9, 4: 16, 5: 24 };                 // squares to fill (5 × 5 has a free square in the middle)
  let G = null, POOL = [], QS = [], setTitle = "", QSM = {};
  /* opts (a game; the same opts give the same cards): {code, src: set | pic | kids | topic | own, page, set, pic, topic, kids, tl (topic deck's level),
     deck ("" for all the level's decks), riddles, own, size, cards, show: words | pictures}
     POOL: [{word, clue (HTML) | "", pic?}]  ·  G (the calling): {code, order: [pool places], at: how many called, shown: the word is shown} */
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(G)); } catch (e) {} };
  function setMain(label, fn) { mainBtn.hidden = !label; mainBtn.textContent = label || ""; mainBtn.onclick = fn || null; }
  const evalData = (url, name) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.text() : Promise.reject(new Error("load")))).then((src) => { const w = {}; new Function("window", src)(w); return w[name]; });
  const games = () => { try { return JSON.parse(localStorage.getItem(GAMES) || "{}"); } catch (e) { return {}; } };
  function keepGame(o) {
    const all = games(); all[o.code] = Object.assign({}, o, { at: Date.now() });
    const codes = Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(0, 20);
    try { localStorage.setItem(GAMES, JSON.stringify(Object.fromEntries(codes.map((c) => [c, all[c]])))); } catch (e) {}
  }
  // a small random number generator with a seed (mulberry32): the same game number and card number, the same card
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const shuffle = (a, r) => { r = r || Math.random; for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
  // card n of a game: the pool places in its squares, row by row (-1: the free square)
  function card(o, n) {
    const cells = shuffle(POOL.map((_, k) => k), rng(+o.code * 7919 + n * 104729)).slice(0, SIZES[o.size]);
    if (+o.size === 5) cells.splice(12, 0, -1);
    return cells;
  }

  /* ---------- the words ---------- */
  function picTopics(level) {
    return evalData(new URL(level + "/data/pictures.js", ROOT).href, "PICS").then((P) => {
      const dir = new URL(level + "/" + P.dir, ROOT).href;
      return (P.topics || []).map((t) => ({ t: t.t, items: t.w.map(([word, file]) => ({ word, pic: dir + file })) }));
    });
  }
  let WORDS = null;   // teach/bingo-words.js: {decks: {level: [[title, [[word, clue]]]]}, riddles: {word: riddle}}
  const bingoWords = () => (WORDS ? Promise.resolve(WORDS) : evalData(new URL("teach/bingo-words.js", ROOT).href, "FP_BINGO").then((B) => (WORDS = B || { decks: {}, riddles: {} })));
  const gap = (c) => esc(c).replace("___", '<span class="bg-gap">_____</span>');
  // riddles on the screen for picture / kids' words (the words without one keep their picture)
  const withRiddles = (o, list) => (!o.riddles ? Promise.resolve(list) : bingoWords().then((B) => list.map((x) => (B.riddles[x.word] ? Object.assign({}, x, { clue: esc(B.riddles[x.word]) }) : x))));
  function kidsWords(unit) {
    return evalData(new URL("kids/data/" + unit + ".js", ROOT).href, "KIDS").then((K) => (K.words || []).map((w) => ({ word: w, pic: new URL("kids/" + K.img(w), ROOT).href })));
  }
  // a set's questions (kept: QSM["page|set"], with its title)
  function loadOne(page, n) {
    const k = page + "|" + n;
    if (QSM[k]) return Promise.resolve(QSM[k]);
    return window.fpGameQs.load(page, n).then(([S, t]) => { const q = window.fpGameQs.build(S, page, n); q.key = k; q.title = t; QSM[k] = q; return q; });
  }
  function loadSet(page, set) { return loadOne(page, set).then((q) => { QS = q; setTitle = q.title; }); }
  // the chosen set and, with all, the other sets of the same exercise after it (a site page: sets 1, 2, … until there are no more)
  function loadSets(page, set, all) {
    if (!all || page.indexOf("/custom/") === 0) return loadOne(page, set).then((q) => [q]);
    const out = [];
    const step = (n) => (n > 60 ? Promise.resolve(out) : loadOne(page, n).then((q) => { if (n !== set) out.push(q); return step(n + 1); }, () => out));
    return loadOne(page, set).then((q) => { out.push(q); return step(1); });
  }
  // → Promise [pool, title]: one entry per different word (the first clue for a word that comes more than once)
  function makePool(o) {
    let got;
    if (o.src === "set") got = loadSets(o.page, o.set, o.all).then((L) => [L.flatMap((qs) => qs.filter((q) => q.right && q.right.length <= 40).map((q) => ({ word: q.right, clue: "", qk: qs.key, qi: q.i }))),
      L.length > 1 ? L[0].title.replace(/ · Set \d+.*$/, "") + " · " + L.length + " sets" : L[0].title]);
    else if (o.src === "pic") got = picTopics(o.pic).then((t) => [(o.topic === "" || o.topic == null ? t.flatMap((x) => x.items) : (t[+o.topic] || { items: [] }).items),
      "Picture words · " + o.pic.toUpperCase() + (o.topic === "" || o.topic == null || !t[+o.topic] ? "" : " · " + t[+o.topic].t)]);
    else if (o.src === "kids") got = kidsWords(o.kids).then((w) => [w, "Kids · " + (KIDS.find((k) => k[0] === o.kids) || ["", o.kids])[1]]);
    else if (o.src === "topic") got = bingoWords().then((B) => {
      const ds = B.decks[o.tl] || [], one = o.deck === "" || o.deck == null ? null : ds[+o.deck];
      return [(one ? [one] : ds).flatMap(([, w]) => w.map(([word, clue]) => ({ word, clue: gap(clue) }))),
        "Topic words · " + String(o.tl || "").toUpperCase() + (one ? " · " + one[0] : "")];
    });
    else got = Promise.resolve([String(o.own || "").split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => {
      const m = l.match(/^([^:]{1,40}):\s*(.+)$/);
      return m ? { word: m[1].trim(), clue: esc(m[2].trim().slice(0, 300)) } : { word: l.slice(0, 40), clue: "" };
    }), "My words"]);
    if (o.src === "pic" || o.src === "kids") got = got.then(([list, title]) => withRiddles(o, list).then((l) => [l, title + (o.riddles ? " · riddles" : "")]));
    return got.then(([list, title]) => {
      const seen = new Set(), pool = [];
      list.forEach((x) => { const k = x.word.toLowerCase(); if (x.word && !seen.has(k)) { seen.add(k); pool.push(x); } });
      return [pool, title];
    });
  }

  /* ---------- setup ---------- */
  function setup(msgText) {
    G = null; POOL = [];
    countEl.textContent = ""; credit.hidden = true; printEl.innerHTML = "";
    titleEl.textContent = "Bingo";
    let po = {};
    try { po = JSON.parse(localStorage.getItem("fpe-bingo-opts") || "{}"); } catch (e) {}
    const page = H.get("p") || "", setNo = Math.max(1, parseInt(H.get("s"), 10) || 1);
    const want = page && QS.length ? "set" : H.get("kids") ? "kids" : H.get("pic") ? "pic" : H.get("tl") ? "topic" : po.src && po.src !== "set" ? po.src : "pic";
    const LVS = ["a1", "a2", "b1", "b2", "c1", "c2"], tl0 = LVS.indexOf(H.get("tl")) >= 0 ? H.get("tl") : LVS.indexOf(po.tl) >= 0 ? po.tl : "b1";
    const old = games(), recent = Object.keys(old).sort((a, b) => old[b].at - old[a].at).slice(0, 5);
    stage.innerHTML = '<form class="lv-setup card" id="bg-form"><h2>Bingo</h2><p class="small-note">Every student has a card of words. The screen gives a clue (a sentence with a gap, a picture, a riddle, or your own clue) and the students cross out the word that fits. The first to cross out a line, or the whole card, shouts “Bingo!”.</p>' +
      '<fieldset class="ga-src"><legend class="field-label">The words</legend>' +
      (page && QS.length ? '<label class="lv-check"><input type="radio" name="src" value="set"' + (want === "set" ? " checked" : "") + "> The answers of the set: " + esc(setTitle) + "</label>" +
        (page.indexOf("/custom/") === 0 ? "" : '<label class="lv-check bg-sub"><input type="checkbox" id="bg-all"' + (po.all === false ? "" : " checked") + "> and of the other sets of this exercise (more words)</label>") : "") +
      '<label class="lv-check"><input type="radio" name="src" value="pic"' + (want === "pic" ? " checked" : "") + '> Picture words: <select id="bg-pic" aria-label="Level"><option value="a1">A1</option><option value="a2">A2</option></select> <select id="bg-pict" aria-label="Topic"></select></label>' +
      '<label class="lv-check"><input type="radio" name="src" value="kids"' + (want === "kids" ? " checked" : "") + '> Kids: <select id="bg-kids" aria-label="Unit">' + KIDS.map(([v, t]) => '<option value="' + v + '">' + t + "</option>").join("") + "</select></label>" +
      '<label class="lv-check"><input type="radio" name="src" value="topic"' + (want === "topic" ? " checked" : "") + '> Topic words: <select id="bg-tl" aria-label="Level">' +
        LVS.map((l) => '<option value="' + l + '"' + (l === tl0 ? " selected" : "") + ">" + l.toUpperCase() + "</option>").join("") + '</select> <select id="bg-deck" aria-label="Topic"></select></label>' +
      '<label class="lv-check"><input type="radio" name="src" value="own"' + (want === "own" ? " checked" : "") + "> My own words, one per line: “word: clue” (or just the word, to call it out as it is)</label></fieldset>" +
      '<textarea class="text-in" id="bg-own" rows="5" placeholder="umbrella: You open it when it rains.&#10;kettle: You boil water in it.&#10;lighthouse">' + esc(po.own || "") + "</textarea>" +
      '<div class="ga-row"><label><span class="field-label">Card</span><select id="bg-size">' + [[3, "3 × 3 (9 words)"], [4, "4 × 4 (16 words)"], [5, "5 × 5 (24 words and a free square)"]].map(([v, t]) =>
        '<option value="' + v + '"' + (v === (po.size || 4) ? " selected" : "") + ">" + t + "</option>").join("") + "</select></label>" +
      '<label><span class="field-label">Cards to print</span><input class="text-in" type="number" id="bg-cards" min="1" max="60" value="' + (po.cards || 30) + '"></label></div>' +
      '<div id="bg-showbox"><label class="lv-check"><input type="checkbox" id="bg-pics"' + (po.show === "pictures" ? " checked" : "") + "> Pictures on the cards, the word on the screen (for young learners)</label>" +
      '<label class="lv-check"><input type="checkbox" id="bg-riddles"' + (po.riddles ? " checked" : "") + "> Riddles on the screen (“It says moo.”) instead of the picture or the word</label></div>" +
      '<div class="move-actions"><button type="submit">Make the game</button></div><p class="move-msg" id="bg-msg" aria-live="polite">' + esc(msgText || "") + "</p></form>" +
      '<form class="lv-setup card bg-open" id="bg-openform"><h2>Cards printed already?</h2><p class="small-note">Type the game number on the cards to play that game again.</p>' +
      '<div class="teach-row"><input class="text-in" id="bg-code" inputmode="numeric" maxlength="4" aria-label="Game number" placeholder="Game number">' +
      '<button type="submit" class="secondary">Open the game</button></div>' +
      (recent.length ? '<p class="small-note">Your last games: ' + recent.map((c) => '<button type="button" class="linkish" data-code="' + esc(c) + '">' + esc(c) + "</button>").join(", ") + "</p>" : "") +
      '<p class="move-msg" id="bg-openmsg" aria-live="polite"></p></form>';
    if (msgText) $("#bg-msg").className = "move-msg bad";
    if (H.get("pic") === "a2" || (!H.get("pic") && po.pic === "a2")) $("#bg-pic").value = "a2";
    if (H.get("kids") && KIDS.some((k) => k[0] === H.get("kids"))) $("#bg-kids").value = H.get("kids");
    else if (po.kids) $("#bg-kids").value = po.kids;
    const loadTopics = () => picTopics($("#bg-pic").value).then((t) => {
      $("#bg-pict").innerHTML = '<option value="">All topics</option>' + t.map((x, k) => '<option value="' + k + '">' + esc(x.t) + "</option>").join("");
    }, () => { $("#bg-pict").innerHTML = ""; });
    loadTopics();
    const loadDecks = () => bingoWords().then((B) => {
      const ds = B.decks[$("#bg-tl").value] || [], had = $("#bg-deck").value || (po.tl === $("#bg-tl").value && po.deck != null ? String(po.deck) : "");
      $("#bg-deck").innerHTML = '<option value="">All topics</option>' + ds.map((d, k) => '<option value="' + k + '">' + esc(d[0]) + " (" + d[1].length + ")</option>").join("");
      if (had && ds[+had]) $("#bg-deck").value = had;
    }, () => { $("#bg-deck").innerHTML = ""; });
    loadDecks();
    const pickSrc = (v) => { $$("input[name=src]").forEach((r) => { r.checked = r.value === v; }); showBox(); };
    const showBox = () => { const v = ($$("input[name=src]").find((r) => r.checked) || {}).value; $("#bg-showbox").hidden = !(v === "pic" || v === "kids"); };
    $$("input[name=src]").forEach((r) => r.addEventListener("change", showBox)); showBox();
    $("#bg-pic").addEventListener("change", () => { loadTopics(); pickSrc("pic"); }); $("#bg-pict").addEventListener("change", () => pickSrc("pic"));
    $("#bg-kids").addEventListener("change", () => pickSrc("kids"));
    $("#bg-tl").addEventListener("change", () => { $("#bg-deck").value = ""; loadDecks(); pickSrc("topic"); }); $("#bg-deck").addEventListener("change", () => pickSrc("topic")); $("#bg-own").addEventListener("input", () => pickSrc("own"));
    setMain("");
    $("#bg-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const src = ($$("input[name=src]").find((r) => r.checked) || {}).value || "pic", msg = $("#bg-msg");
      const o = { code: String(1000 + Math.floor(Math.random() * 9000)), src, page, set: setNo, pic: $("#bg-pic").value, topic: $("#bg-pict").value, kids: $("#bg-kids").value,
                  tl: $("#bg-tl").value, deck: $("#bg-deck").value, riddles: (src === "pic" || src === "kids") && $("#bg-riddles").checked, own: $("#bg-own").value, all: !!($("#bg-all") && $("#bg-all").checked), size: +$("#bg-size").value, cards: Math.max(1, Math.min(60, parseInt($("#bg-cards").value, 10) || 30)),
                  show: (src === "pic" || src === "kids") && $("#bg-pics").checked ? "pictures" : "words" };
      const all = games(); while (all[o.code]) o.code = String(1000 + Math.floor(Math.random() * 9000));
      try { localStorage.setItem("fpe-bingo-opts", JSON.stringify({ src, all: o.all, pic: o.pic, kids: o.kids, tl: o.tl, deck: o.deck, riddles: o.riddles, own: o.own, size: o.size, cards: o.cards, show: o.show })); } catch (err) {}
      makePool(o).then(([pool, title]) => {
        const need = SIZES[o.size] + 2;
        if (pool.length < need) {
          msg.className = "move-msg bad";
          msg.textContent = "A " + o.size + " × " + o.size + " card needs at least " + need + " different words, and there " + (pool.length === 1 ? "is 1" : "are " + pool.length) + "." + (o.size > 3 ? " Try a smaller card." : "");
          return;
        }
        o.title = title; POOL = pool; keepGame(o); start(o);
      }, () => { msg.className = "move-msg bad"; msg.textContent = "That can’t be loaded (no connection?)."; });
    });
    const open = (code) => {
      const o = games()[code], m = $("#bg-openmsg");
      if (!o) { m.className = "move-msg bad"; m.textContent = "There’s no game " + code + " in this browser. Games are kept on the computer they were made on."; return; }
      openGame(o);
    };
    $("#bg-openform").addEventListener("submit", (e) => { e.preventDefault(); open($("#bg-code").value.trim()); });
    $$("[data-code]").forEach((b) => b.addEventListener("click", () => open(b.dataset.code)));
  }
  function openGame(o, calling) {
    makePool(o).then(([pool]) => {
      if (pool.length < SIZES[o.size] + 2) return setup("Game " + o.code + "’s words can’t be found any more.");
      POOL = pool; keepGame(o);
      if (calling && calling.code === o.code) { G = calling; G.o = o; draw(); } else start(o);
    }, () => setup("Game " + o.code + " can’t be loaded (no connection?)."));
  }
  function start(o) {
    G = { code: o.code, o, order: shuffle(POOL.map((_, k) => k)), at: 0, shown: false, view: "ready" };
    save(); draw();
  }

  /* ---------- printing ---------- */
  function cardHTML(o, n, marks) {
    const cells = card(o, n), size = +o.size, pics = o.show === "pictures";
    return '<div class="bg-card bg-s' + size + '"><div class="bg-head"><b>BINGO</b><span>' + esc(o.title) + "</span><span>Game " + esc(o.code) + " · Card " + n + "</span></div>" +
      '<div class="bg-grid">' + cells.map((k) => {
        if (k < 0) return '<div class="bg-cell bg-free"><span>FREE</span></div>';
        const w = POOL[k], on = marks && marks.has(k);
        return '<div class="bg-cell' + (on ? " on" : "") + (pics && w.pic ? " pic" : "") + '">' + (pics && w.pic ? '<img src="' + esc(w.pic) + '" alt="' + esc(w.word) + '">' : "<span>" + esc(w.word) + "</span>") + "</div>";
      }).join("") + "</div>" + (o.src === "pic" ? '<p class="bg-foot">Pictures: OpenMoji (openmoji.org), CC BY-SA 4.0</p>' : "") + "</div>";
  }
  function printCards() {
    const o = G.o;
    printEl.innerHTML = Array.from({ length: o.cards }, (_, k) => cardHTML(o, k + 1)).join("");
    const imgs = $$("#bg-print img").filter((i) => !i.complete);
    Promise.all(imgs.map((i) => new Promise((r) => { i.onload = i.onerror = r; }))).then(() => window.print());
  }

  /* ---------- the screen ---------- */
  function drawCount() {
    titleEl.textContent = "Bingo · " + G.o.title;
    countEl.textContent = "Game " + G.code + (G.at ? " · " + G.at + " of " + POOL.length + " called" : "");
    credit.hidden = !(G.o.src === "pic");
  }
  function draw() {
    drawCount();
    if (G.view === "words") return drawWords();
    if (G.view === "check") return drawCheck();
    if (G.view === "ready") return drawReady();
    drawCall();
  }
  function drawReady() {
    const o = G.o;
    stage.innerHTML = '<div class="lv-end bg-ready"><p class="lv-kicker">Game ' + esc(o.code) + "</p><h2>" + esc(o.title) + "</h2>" +
      "<p>" + POOL.length + " words · cards " + o.size + " × " + o.size + (o.show === "pictures" ? " with pictures" : "") + "</p>" +
      '<div class="move-actions"><button type="button" class="secondary" id="bg-printbtn">Print ' + o.cards + " cards</button>" +
      '<button type="button" class="secondary" id="bg-wordsbtn">No printer: show the words</button></div>' +
      '<p class="small-note">Each printed card is different and has the game number on it. With no printer, the students draw a ' + o.size + " × " + o.size + " grid and copy " + SIZES[o.size] + " of the words into it" + (+o.size === 5 ? " (the middle square is free)" : "") + ".</p></div>";
    $("#bg-printbtn").addEventListener("click", printCards);
    $("#bg-wordsbtn").addEventListener("click", () => { G.view = "words"; save(); draw(); });
    setMain("Start", () => { G.view = "call"; next(); });
  }
  function drawWords() {
    const words = POOL.map((w) => w.word).sort((a, b) => a.localeCompare(b));
    stage.innerHTML = '<p class="lv-kicker">Copy ' + SIZES[G.o.size] + " of these words into your " + G.o.size + " × " + G.o.size + ' grid</p><ul class="bg-words">' + words.map((w) => "<li>" + esc(w) + "</li>").join("") + "</ul>";
    setMain(G.at ? "Back to the game" : "Start", () => { G.view = "call"; if (!G.at) next(); else { save(); draw(); } });
  }
  function next() {
    if (G.at >= POOL.length) { G.view = "call"; save(); draw(); return; }
    G.at++; const w = POOL[G.order[G.at - 1]]; G.shown = !(G.o.riddles && w.clue) && (G.o.show === "pictures" || !(w.clue || w.pic || w.qk)); G.view = "call"; save(); draw();
  }
  function clueHTML(w, show) {
    if (G.o.riddles && w.clue) return '<p class="bg-clue">' + w.clue + "</p>" + (show ? '<p class="bg-callword">' + esc(w.word) + "</p>" : "");
    if (G.o.show === "pictures") return '<p class="bg-callword">' + esc(w.word) + "</p>";
    if (w.pic) return '<div class="sw-pic"><img src="' + esc(w.pic) + '" alt="' + (show ? esc(w.word) : "Which word is it?") + '"></div>' + (show ? '<p class="bg-callword">' + esc(w.word) + "</p>" : "");
    if (w.qk && QSM[w.qk] && QSM[w.qk][w.qi]) return QSM[w.qk][w.qi].top(show);
    if (w.clue) return '<p class="bg-clue">' + w.clue + "</p>" + (show ? '<p class="bg-callword">' + esc(w.word) + "</p>" : "");
    return '<p class="bg-callword">' + esc(w.word) + "</p>";
  }
  function drawCall() {
    const done = G.at >= POOL.length, w = POOL[G.order[G.at - 1]];
    const called = G.order.slice(0, G.at - (G.shown ? 0 : 1)).map((k) => POOL[k].word);
    stage.innerHTML = '<p class="lv-kicker">' + (G.o.show === "pictures" ? (G.o.riddles && w.clue ? "Which picture is it?" : "Find the picture") : w.clue || w.pic || w.qk ? "Which word is it?" : "Find the word") + " · " + G.at + "</p>" +
      '<div class="lv-q bg-q">' + clueHTML(w, G.shown) + "</div>" +
      '<div class="bg-tools"><button type="button" class="secondary" id="bg-checkbtn">Check a card</button><button type="button" class="secondary" id="bg-listbtn">The words</button></div>' +
      '<details class="bg-called"' + (called.length ? "" : " hidden") + "><summary>Called so far (" + called.length + ")</summary><p>" + called.map(esc).join(" · ") + "</p></details>";
    const now = stage.querySelector(".tg.now");
    if (now) now.scrollIntoView({ block: "center" });
    $("#bg-checkbtn").addEventListener("click", () => { G.view = "check"; save(); draw(); });
    $("#bg-listbtn").addEventListener("click", () => { G.view = "words"; save(); draw(); });
    if (!G.shown) setMain("Show the word", () => { G.shown = true; save(); draw(); });
    else if (done) setMain("");
    else setMain("Next clue", next);
    if (done && G.shown) stage.insertAdjacentHTML("beforeend", '<p class="bg-done">That was the last word.</p>');
  }
  function drawCheck() {
    const o = G.o, size = +o.size;
    stage.innerHTML = '<form class="lv-setup card bg-checkform" id="bg-checkf"><h2>Check a card</h2><div class="teach-row"><input class="text-in" id="bg-cardno" inputmode="numeric" maxlength="2" aria-label="Card number" placeholder="Card number">' +
      '<button type="submit" class="secondary">Check</button></div><p class="small-note">Only for the printed cards of game ' + esc(o.code) + ". For a grid a student copied, read their words against “Called so far”.</p></form>" +
      '<div id="bg-checked"></div>';
    setMain("Back to the game", () => { G.view = "call"; save(); draw(); });
    $("#bg-checkf").addEventListener("submit", (e) => {
      e.preventDefault();
      const n = parseInt($("#bg-cardno").value, 10), out = $("#bg-checked");
      if (!(n >= 1 && n <= o.cards)) { out.innerHTML = '<p class="move-msg bad">The cards go from 1 to ' + o.cards + ".</p>"; return; }
      const called = new Set(G.order.slice(0, G.at - (G.shown ? 0 : 1)));
      const cells = card(o, n), on = cells.map((k) => k < 0 || called.has(k));
      const lines = [];
      for (let r = 0; r < size; r++) lines.push(Array.from({ length: size }, (_, c) => r * size + c));
      for (let c = 0; c < size; c++) lines.push(Array.from({ length: size }, (_, r) => r * size + c));
      lines.push(Array.from({ length: size }, (_, k) => k * size + k), Array.from({ length: size }, (_, k) => k * size + size - 1 - k));
      const full = on.every(Boolean), got = lines.filter((l) => l.every((k) => on[k])).length;
      const marked = cells.filter((k) => k >= 0 && called.has(k)).length;
      out.innerHTML = '<p class="bg-verdict ' + (got ? "ok-v" : "") + '">' + (full ? "Full card: Bingo!" : got ? (got === 1 ? "A line: Bingo!" : got + " lines: Bingo!") : "No line yet") +
        ' <small>(' + marked + " of " + SIZES[size] + " words called)</small></p>" + cardHTML(o, n, called);
    });
    $("#bg-cardno").focus();
  }

  $("#bg-new").addEventListener("click", () => {
    const b = $("#bg-new");
    if (G && G.at && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Start over?"; setTimeout(() => { delete b.dataset.sure; b.textContent = "New game"; }, 5000); return; }
    delete b.dataset.sure; b.textContent = "New game";
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    setup();
  });
  const full = () => { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); };
  $("#bg-full").addEventListener("click", full);
  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, textarea, select, button, a, summary")) return;
    if ((e.key === " " || e.key === "Enter") && !mainBtn.hidden && mainBtn.onclick) { e.preventDefault(); mainBtn.onclick(); }
    else if (e.key === "f" || e.key === "F") full();
  });
  window.addEventListener("hashchange", () => { try { sessionStorage.removeItem(KEY); } catch (e) {} location.reload(); });

  const page = H.get("p") || "";
  const fromSet = page ? loadSet(page, Math.max(1, parseInt(H.get("s"), 10) || 1)).catch(() => { QS = []; }) : Promise.resolve();
  fromSet.then(() => {
    let old = null;
    try { old = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) {}
    const g = H.get("g");
    if (g && games()[g]) return openGame(games()[g], old);
    if (old && old.o && Array.isArray(old.order)) return openGame(old.o, old);
    setup(g ? "There’s no game " + g + " in this browser." : "");
  });
})();
