/* Spin the wheel / board race: a random question picker on the class screen, no phones (teach/wheel.html). The wheel
   holds the questions not asked yet; Spin picks one, which opens with a clock: a runner from each team races to the board
   to write the answer, and the teacher gives the point to the first team that got it right. Then back to the wheel.
   Without teams it is just a picker (e.g. to choose who answers, with "My own list").
   What is on the wheel: #p=<page>&s=<set> (or #p=/custom/<id>): a set's questions, as on the class screen
   (teach/gameqs.js; any level A1–C2); #pic=<a1|a2>: the picture words of a level (<level>/data/pictures.js, OpenMoji
   pictures); #kids=<unit>: a unit of the kids' section (kids/data/<unit>.js: animals, food); or the teacher's own list,
   one item per line. The game is kept in this tab (sessionStorage). */
(function () {
  "use strict";
  const $ = (s) => document.querySelector(s), $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const stage = $("#sw-stage"), titleEl = $("#sw-title"), countEl = $("#sw-count"), mainBtn = $("#sw-main"), teamsEl = $("#sw-teams"), credit = $("#sw-credit");
  const H = new URLSearchParams(location.hash.slice(1));
  const page = H.get("p") || "", setNo = Math.max(1, parseInt(H.get("s"), 10) || 1);
  const ROOT = new URL("../", location.href).href;
  const KEY = "fpe-wheel", MAXSEG = 24, LETTERS = "ABCDEFGH";
  const KIDS = [["animals", "Animals"], ["food", "Food"]];
  let QS = [], srcTitle = "", G = null, tick = 0;
  /* G: {src: set | pic | kids | own, items: [{label, html?, pic?, answer?, k (QS index)}], left: [item places not asked], teams: [{name, score}],
         seconds, remove, rot (the wheel's turn, degrees), cur (item place) | -1, phase: wheel | spinning | question | answer | end, endsAt, title, pics} */
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(G)); } catch (e) {} };
  function setMain(label, fn) { mainBtn.hidden = !label; mainBtn.textContent = label || ""; mainBtn.onclick = fn || null; }
  const shuffle = (a) => { for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
  const evalData = (url, name) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.text() : Promise.reject(new Error("load")))).then((src) => { const w = {}; new Function("window", src)(w); return w[name]; });

  /* ---------- what goes on the wheel ---------- */
  function picItems(level) {
    return evalData(new URL(level + "/data/pictures.js", ROOT).href, "PICS").then((P) => {
      const dir = new URL(level + "/" + P.dir, ROOT).href;
      return (P.topics || []).map((t) => ({ t: t.t, items: t.w.map(([word, file]) => ({ label: word, pic: dir + file, answer: word })) }));
    });
  }
  function kidsItems(unit) {
    return evalData(new URL("kids/data/" + unit + ".js", ROOT).href, "KIDS").then((K) => (K.words || []).map((w) => ({ label: w, pic: new URL("kids/" + K.img(w), ROOT).href, answer: w })));
  }

  /* ---------- setup ---------- */
  function setup() {
    G = null; clearInterval(tick);
    teamsEl.innerHTML = ""; countEl.textContent = ""; credit.hidden = true;
    titleEl.textContent = "Spin the wheel";
    let prev = {}, po = {};
    try { prev = JSON.parse(localStorage.getItem("fpe-battle-opts") || "{}"); } catch (e) {}
    try { po = JSON.parse(localStorage.getItem("fpe-wheel-opts") || "{}"); } catch (e) {}
    const want = page && QS.length ? "set" : H.get("kids") ? "kids" : H.get("pic") ? "pic" : po.src && po.src !== "set" ? po.src : "pic";
    const n = prev.n >= 2 && prev.n <= 6 ? prev.n : 2;
    stage.innerHTML = '<form class="lv-setup card" id="sw-form"><h2>Spin the wheel · Board race</h2><p class="small-note">Spin to pick a question. A runner from each team races to the board to write the answer; the first team with it right gets the point.</p>' +
      '<fieldset class="ga-src"><legend class="field-label">On the wheel</legend>' +
      (page && QS.length ? '<label class="lv-check"><input type="radio" name="src" value="set"' + (want === "set" ? " checked" : "") + "> The set: " + esc(srcTitle) + " (" + QS.length + " questions)</label>" : "") +
      '<label class="lv-check"><input type="radio" name="src" value="pic"' + (want === "pic" ? " checked" : "") + '> Picture words: <select id="sw-pic" aria-label="Level"><option value="a1">A1</option><option value="a2">A2</option></select> <select id="sw-pict" aria-label="Topic"></select></label>' +
      '<label class="lv-check"><input type="radio" name="src" value="kids"' + (want === "kids" ? " checked" : "") + '> Kids: <select id="sw-kids" aria-label="Unit">' + KIDS.map(([v, t]) => '<option value="' + v + '">' + t + "</option>").join("") + "</select></label>" +
      '<label class="lv-check"><input type="radio" name="src" value="own"' + (want === "own" ? " checked" : "") + "> My own list (questions, words or names), one per line</label></fieldset>" +
      '<textarea class="text-in" id="sw-own" rows="5" placeholder="What did you do last weekend?&#10;Name three things in your bag.&#10;Ana&#10;Bruno">' + esc(po.own || "") + "</textarea>" +
      '<div class="ga-row"><label><span class="field-label">Teams</span><select id="sw-tn"><option value="0">No teams: just pick</option>' + [2, 3, 4, 5, 6].map((k) => '<option value="' + k + '"' + (k === (po.tn == null ? n : po.tn) ? " selected" : "") + ">" + k + " teams</option>").join("") + "</select></label>" +
      '<label><span class="field-label">Clock</span><select id="sw-sec">' + [[0, "No clock"], [10, "10 seconds"], [20, "20 seconds"], [30, "30 seconds"], [60, "1 minute"]].map(([v, t]) =>
        '<option value="' + v + '"' + (v === (po.sec == null ? 20 : po.sec) ? " selected" : "") + ">" + t + "</option>").join("") + "</select></label></div>" +
      '<div id="sw-names" class="tb-names"></div>' +
      '<label class="lv-check"><input type="checkbox" id="sw-remove"' + (po.remove === false ? "" : " checked") + "> Take each question off the wheel once it’s picked</label>" +
      '<div class="move-actions"><button type="submit">Make the wheel</button></div><p class="move-msg" id="sw-msg" aria-live="polite"></p></form>';
    if (H.get("pic") === "a2" || (!H.get("pic") && po.pic === "a2")) $("#sw-pic").value = "a2";
    if (H.get("kids") && KIDS.some((k) => k[0] === H.get("kids"))) $("#sw-kids").value = H.get("kids");
    else if (po.kids) $("#sw-kids").value = po.kids;
    let topics = [];
    const loadTopics = () => picItems($("#sw-pic").value).then((t) => {
      topics = t;
      $("#sw-pict").innerHTML = '<option value="">All topics</option>' + t.map((x, k) => '<option value="' + k + '">' + esc(x.t) + "</option>").join("");
    }, () => { $("#sw-pict").innerHTML = ""; });
    loadTopics();
    $("#sw-pic").addEventListener("change", loadTopics);
    const names = () => {
      const k = +$("#sw-tn").value, old = $$("#sw-names input").map((x) => x.value);
      $("#sw-names").innerHTML = Array.from({ length: k }, (_, i) => '<input class="text-in" maxlength="24" aria-label="Team ' + (i + 1) + ' name" value="' +
        esc(old[i] || (prev.names && prev.names[i]) || "Team " + (i + 1)) + '">').join("");
    };
    names();
    $("#sw-tn").addEventListener("change", names);
    const pickSrc = (v) => $$("input[name=src]").forEach((r) => { r.checked = r.value === v; });
    $("#sw-pic").addEventListener("change", () => pickSrc("pic")); $("#sw-pict").addEventListener("change", () => pickSrc("pic"));
    $("#sw-kids").addEventListener("change", () => pickSrc("kids")); $("#sw-own").addEventListener("input", () => pickSrc("own"));
    setMain("");
    $("#sw-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const src = ($$("input[name=src]").find((r) => r.checked) || {}).value || "pic", msg = $("#sw-msg");
      const tn = +$("#sw-tn").value, teamNames = $$("#sw-names input").map((x, i) => x.value.trim().slice(0, 24) || "Team " + (i + 1));
      const opts = { src, pic: $("#sw-pic").value, kids: $("#sw-kids").value, own: $("#sw-own").value, tn, sec: +$("#sw-sec").value, remove: $("#sw-remove").checked };
      try {
        localStorage.setItem("fpe-wheel-opts", JSON.stringify(opts));
        if (tn) localStorage.setItem("fpe-battle-opts", JSON.stringify(Object.assign(prev, { n: tn, names: teamNames })));
      } catch (err) {}
      let got;
      if (src === "set") got = Promise.resolve({ items: QS.map((q, k) => ({ label: String(k + 1), k })), title: srcTitle });
      else if (src === "pic") {
        const t = $("#sw-pict").value;
        got = Promise.resolve({ items: (t === "" ? topics.flatMap((x) => x.items) : (topics[+t] || { items: [] }).items).map((x) => ({ ...x })),
                                title: "Picture words · " + opts.pic.toUpperCase() + (t === "" ? "" : " · " + topics[+t].t), pics: true });
      } else if (src === "kids") got = kidsItems(opts.kids).then((items) => ({ items, title: "Kids · " + KIDS.find((k) => k[0] === opts.kids)[1], pics: false }));
      else got = Promise.resolve({ items: opts.own.split(/\n+/).map((x) => x.trim().slice(0, 200)).filter(Boolean).map((x) => ({ label: x, text: x })), title: "My list" });
      got.then(({ items, title, pics }) => {
        if (items.length < 2) { msg.className = "move-msg bad"; msg.textContent = src === "own" ? "Please type at least 2 lines." : "There’s nothing to put on the wheel."; return; }
        G = { src, items, left: items.map((_, k) => k), teams: teamNames.slice(0, tn).map((name) => ({ name, score: 0 })), seconds: opts.sec, remove: opts.remove,
              rot: 0, cur: -1, phase: "wheel", endsAt: 0, title, pics: !!pics, shown: shuffle(items.map((_, k) => k)).slice(0, MAXSEG) };
        save(); draw();
      }, () => { msg.className = "move-msg bad"; msg.textContent = "That can’t be loaded (no connection?)."; });
    });
  }

  /* ---------- the wheel ---------- */
  const COLORS = ["var(--primary)", "var(--sw-2)", "var(--sw-3)", "var(--sw-4)"];
  function wheelSVG(rot) {
    const segs = G.shown, n = segs.length, a = 360 / n, r = 200;
    const pt = (deg, rad) => { const t = (deg - 90) * Math.PI / 180; return [(r + 10 + rad * Math.cos(t)).toFixed(2), (r + 10 + rad * Math.sin(t)).toFixed(2)]; };
    let out = '<svg class="sw-wheel" id="sw-wheel" viewBox="0 0 ' + (2 * r + 20) + " " + (2 * r + 20) + '" role="img" aria-label="The wheel, ' + n + ' items"><g id="sw-rot" style="transform: rotate(' + (rot == null ? G.rot : rot) + 'deg)">';
    segs.forEach((idx, i) => {
      const [x1, y1] = pt(i * a, r), [x2, y2] = pt((i + 1) * a, r);
      let ci = i % 4;
      if (i === n - 1 && n > 1 && ci === 0) ci = 2; // the last segment meets the first: don't give them the same colour
      const fill = COLORS[ci];
      out += n === 1 ? '<circle cx="' + (r + 10) + '" cy="' + (r + 10) + '" r="' + r + '" fill="' + COLORS[0] + '"/>'
        : '<path d="M' + (r + 10) + " " + (r + 10) + " L" + x1 + " " + y1 + " A" + r + " " + r + " 0 " + (a > 180 ? 1 : 0) + " 1 " + x2 + " " + y2 + ' Z" fill="' + fill + '" stroke="var(--surface)" stroke-width="2"/>';
      const mid = i * a + a / 2, [tx, ty] = pt(mid, r * 0.62);
      const it = G.items[idx];
      const label = G.src === "set" ? it.label : it.label.length > 14 ? it.label.slice(0, 13) + "…" : it.label;
      out += '<text x="' + tx + '" y="' + ty + '" transform="rotate(' + (mid > 180 ? mid + 90 : mid - 90) + " " + tx + " " + ty + ')" class="sw-lab' + (ci === 0 ? " on-dark" : "") + '" font-size="' +
        Math.max(11, Math.min(30, 300 / n, 220 / Math.max(3, label.length))).toFixed(1) + '">' + esc(label) + "</text>";
    });
    out += '</g><circle cx="' + (r + 10) + '" cy="' + (r + 10) + '" r="26" class="sw-hub"/><path d="M' + (r - 6) + " 0 L" + (r + 26) + " 0 L" + (r + 10) + ' 40 Z" class="sw-pointer"/></svg>';
    return out;
  }
  function drawTeams() {
    teamsEl.innerHTML = G.teams.map((t, i) => '<div class="tb-team"><span class="tb-tn">' + esc(t.name) + '</span><span class="tb-ts">' + t.score + "</span>" +
      '<span class="tb-adj"><button type="button" class="linkish" data-adj="' + i + '" data-d="-1" aria-label="' + esc(t.name) + ': a point less">−</button>' +
      '<button type="button" class="linkish" data-adj="' + i + '" data-d="1" aria-label="' + esc(t.name) + ': a point more">+</button></span></div>').join("");
    $$("[data-adj]").forEach((b) => b.addEventListener("click", () => { G.teams[+b.dataset.adj].score += +b.dataset.d; save(); drawTeams(); }));
    titleEl.textContent = G.title;
    countEl.textContent = G.phase === "end" ? "" : G.left.length + " left";
    credit.hidden = !G.pics;
  }
  function draw() {
    drawTeams();
    clearInterval(tick);
    if (G.phase === "end") return drawEnd();
    if (G.phase === "question" || G.phase === "answer") return drawQuestion();
    fillShown();
    stage.innerHTML = '<div class="sw-wrap">' + wheelSVG() + "</div>";
    window.scrollTo(0, 0);
    if (!G.left.length) { setMain("See the winners", () => { G.phase = "end"; save(); draw(); }); return; }
    setMain("Spin", spin);
  }
  // what the wheel shows: the items left, at most MAXSEG of them (topped up as items come off)
  function fillShown() {
    G.shown = (G.shown || []).filter((k) => G.left.includes(k));
    if (G.shown.length < MAXSEG) G.shown = G.shown.concat(shuffle(G.left.filter((k) => !G.shown.includes(k))).slice(0, MAXSEG - G.shown.length));
  }
  function spin() {
    if (G.phase !== "wheel" || !G.left.length) return;
    fillShown();
    const n = G.shown.length, a = 360 / n, i = Math.floor(Math.random() * n);
    const centre = i * a + a / 2 + (Math.random() - 0.5) * a * 0.6;   // where in the chosen segment the pointer stops
    const from = G.rot;
    G.rot = from + 360 * 5 + ((((-centre - from) % 360) + 360) % 360);  // ends with that point under the pointer (at the top)
    G.cur = G.shown[i]; G.phase = "spinning";
    save();
    stage.innerHTML = '<div class="sw-wrap">' + wheelSVG(from) + "</div>";
    setMain("");
    const g = $("#sw-rot"), reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      g.style.transition = reduce ? "none" : "transform 3.6s cubic-bezier(.12,.6,.12,1)";
      g.style.transform = "rotate(" + G.rot + "deg)";
    }));
    setTimeout(() => {
      if (G.phase !== "spinning") return;
      G.phase = "question"; G.rot %= 360; G.endsAt = G.seconds ? Date.now() + G.seconds * 1000 : 0;
      if (G.remove) G.left = G.left.filter((k) => k !== G.cur);
      save(); draw();
    }, reduce ? 300 : 3900);
  }
  function drawQuestion() {
    const it = G.items[G.cur], show = G.phase === "answer";
    let body = "";
    if (G.src === "set") {
      const q = QS[it.k];
      body = q.top(show) + (q.options ? '<ol class="pr-opts' + (q.options.some((o) => o.length > 28) ? " long" : "") + '">' + q.options.map((o, n) =>
        '<li class="' + (show ? (n === q.answer ? "right" : "dim") : "") + '"><b>' + LETTERS[n] + "</b><span>" + esc(o) + "</span></li>").join("") + "</ol>" : "") +
        (show ? '<p class="pr-ans"><b>' + esc(q.right) + "</b>" + (q.also && q.also.length ? ' <span class="also">(also: ' + esc(q.also.join(" / ")) + ")</span>" : "") + (q.explain ? "<br>" + esc(q.explain) : "") + "</p>" : "");
    } else if (it.pic) {
      body = '<div class="sw-pic"><img src="' + esc(it.pic) + '" alt="' + (show ? esc(it.answer) : "What’s this?") + '"></div><p class="sw-what">' + (show ? '<b class="sw-word">' + esc(it.answer) + "</b>" : G.src === "kids" ? "What’s this?" : "What’s this? Write the word.") + "</p>";
    } else {
      body = '<p class="sw-own">' + esc(it.text) + "</p>";
    }
    const award = G.teams.length ? '<div class="sw-award"><span class="field-label">First right:</span>' + G.teams.map((t, i) => '<button type="button" class="secondary" data-win="' + i + '">+1 ' + esc(t.name) + "</button>").join("") + "</div>" : "";
    stage.innerHTML = '<p class="lv-kicker">' + (G.src === "set" ? "Question " + it.label : G.src === "own" ? "The wheel says" : "Picture") + "</p>" + '<div class="lv-q">' + body + "</div>" +
      '<div class="lv-foot">' + (G.endsAt && !show ? '<div class="lv-clock" id="sw-clock"></div>' : "<span></span>") + award + "</div>";
    $$("[data-win]").forEach((b) => b.addEventListener("click", () => { G.teams[+b.dataset.win].score++; back(); }));
    const now = stage.querySelector(".tg.now");
    if (now) now.scrollIntoView({ block: "center" });
    if (G.src === "own" || show) setMain("Back to the wheel", back);
    else setMain("Show the answer", () => { G.phase = "answer"; save(); draw(); });
    if (G.endsAt && !show) { tick = setInterval(clock, 200); clock(); }
  }
  function clock() {
    const c = $("#sw-clock");
    if (!c || G.phase !== "question") { clearInterval(tick); return; }
    const left = Math.max(0, G.endsAt - Date.now());
    c.textContent = Math.ceil(left / 1000);
    c.classList.toggle("low", left < 5000);
    c.style.setProperty("--p", (left / (G.seconds * 1000)).toFixed(3));
    if (left <= 0) { clearInterval(tick); c.textContent = "0"; c.setAttribute("aria-label", "Time’s up"); }
  }
  function back() { G.phase = "wheel"; G.cur = -1; save(); draw(); }
  function drawEnd() {
    countEl.textContent = "";
    if (!G.teams.length) {
      stage.innerHTML = '<div class="lv-end"><h2>That’s everything on the wheel!</h2><div class="move-actions"><button type="button" class="secondary" id="sw-again">Play again</button><a class="btn secondary" href="./#screen">Teacher area</a></div></div>';
    } else {
      const ranked = G.teams.map((t) => ({ ...t })).sort((a, b) => b.score - a.score);
      const top = ranked[0].score, winners = ranked.filter((t) => t.score === top);
      stage.innerHTML = '<div class="lv-end"><p class="lv-kicker">' + esc(G.title) + "</p><h2>" + (winners.length > 1 ? "It’s a draw: " + winners.map((t) => esc(t.name)).join(" and ") : "🏆 " + esc(winners[0].name) + " wins!") + "</h2>" +
        '<ol class="tb-final">' + ranked.map((t) => '<li class="' + (t.score === top ? "win" : "") + '"><span class="lv-nm">' + esc(t.name) + '</span><span class="lv-sc">' + t.score + "</span></li>").join("") + "</ol>" +
        '<div class="move-actions"><button type="button" class="secondary" id="sw-again">Play again</button><a class="btn secondary" href="./#screen">Teacher area</a></div></div>';
    }
    setMain("");
    $("#sw-again").addEventListener("click", () => { try { sessionStorage.removeItem(KEY); } catch (e) {} setup(); });
  }

  $("#sw-new").addEventListener("click", () => {
    const b = $("#sw-new");
    if (G && G.phase !== "end" && !b.dataset.sure) { b.dataset.sure = "1"; b.textContent = "Start over?"; setTimeout(() => { delete b.dataset.sure; b.textContent = "New game"; }, 5000); return; }
    delete b.dataset.sure; b.textContent = "New game";
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    setup();
  });
  $("#sw-endbtn").addEventListener("click", () => { if (G && G.phase !== "end") { G.phase = "end"; save(); draw(); } });
  const full = () => { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); };
  $("#sw-full").addEventListener("click", full);
  document.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("input, textarea, select, button, a")) return;
    if ((e.key === " " || e.key === "Enter") && !mainBtn.hidden && mainBtn.onclick) { e.preventDefault(); mainBtn.onclick(); }
    else if (e.key === "f" || e.key === "F") full();
    else if (G && (G.phase === "answer" || G.phase === "question")) { const n = parseInt(e.key, 10); if (n >= 1 && n <= G.teams.length) { G.teams[n - 1].score++; back(); } }
  });
  window.addEventListener("hashchange", () => { try { sessionStorage.removeItem(KEY); } catch (e) {} location.reload(); });

  const fromSet = page ? window.fpGameQs.load(page, setNo).then(([S, t]) => { srcTitle = t; QS = window.fpGameQs.build(S, page, setNo); }).catch(() => { QS = []; }) : Promise.resolve();
  fromSet.then(() => {
    let old = null;
    try { old = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) {}
    if (old && Array.isArray(old.items) && old.items.length && (old.src !== "set" || QS.length)) {
      G = old;
      if (G.phase === "spinning") { G.phase = "question"; if (G.remove) G.left = G.left.filter((k) => k !== G.cur); }
      if (G.phase === "question" && G.endsAt) G.endsAt = Date.now() + G.seconds * 1000;
      draw();
    } else setup();
  });
})();
