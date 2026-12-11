/* The games launcher (Dec 2026): "1. Choose what to practise" (any exercise on the site, or the teacher's own sets)
   and "2. Choose how to play it" (a card per game, with a picture of it on the class screen). One launcher for the
   teacher area's Games tab (teach.js) and the public games page (teach/games.html, no account needed).
   window.fpLauncher.mount(host, { own: the teacher's sets as catalogue entries, signedIn, pre: {p: page, s: set} })
   Needs window.FP_CATALOGUE (teach/catalogue.js) loaded first. Games with paid: true are part of the teacher plan:
   their cards say so, and the game itself asks a signed-out visitor to sign in (teach/gate.js). Each card keeps the id
   the tests and older links know (pr-go, pr-battle …). */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // [id, page, picture in teach/img, name, one line, tags, part of the teacher plan]
  const GAMES = [
    ["pr-go", "present.html", "present", "Present", "The set on the board, one question at a time in big type. Space shows the answer and why.", "No phones · any class", false],
    ["pr-battle", "battle.html", "battle", "Team battle", "Teams answer in turns; you click their answer. A wrong answer can be stolen by the next team.", "No phones · 2 to 6 teams", false],
    ["pr-wheel", "wheel.html", "wheel", "Spin the wheel", "The wheel picks a question, a picture word or a name; runners race to write the answer on the board.", "No phones · teams · kids too", false],
    ["pr-bingo", "bingo.html", "bingo", "Bingo", "Cards to print, each one different, or words to copy; the clues one at a time on the screen.", "No phones · whole class", false],
    ["pr-taboo", "taboo.html", "taboo", "Taboo", "A player in the hot seat guesses the word their team describes without the forbidden words.", "No phones · teams · vocabulary", true],
    ["pr-auction", "auction.html", "auction", "Grammar auction", "Teams bid for sentences, right or with a mistake, and find out at the end what they bought.", "No phones · teams · grammar", true],
    ["pr-live", "live.html", "live", "Live quiz", "Students answer on their phones at <b>{host}/live</b>, against the clock, with a podium at the end.", "Phones · students in your class", true]
  ];
  const SHOWABLE = ["sentences", "kwt", "mc-texts", "mc-cloze", "open-cloze", "word-form"];
  const isSpeaking = (page) => /\/speaking-\d+\.html$/.test(page);
  const setHash = (page, set) => "p=" + encodeURIComponent(page) + (page.indexOf("/custom/") === 0 ? "" : "&s=" + (set || 1));
  const presentHref = (page, set) => isSpeaking(page) ? page + "#present" : "present.html#" + setHash(page, set);

  function card([id, href, img, name, line, tags, paid], signedIn) {
    const plan = paid ? '<span class="gc-plan" title="Part of the teacher plan: sign in with Google to play it' + (signedIn ? "" : " (free until 31 January 2027)") + '">Teacher plan</span>'
      : signedIn ? "" : '<span class="gc-free">Free · no account</span>';
    return '<a class="game-card' + (paid ? " paid" : "") + '" id="' + id + '" href="' + href + '" target="_blank" rel="noopener"><img src="img/game-' + img + '.webp?v=1" alt="" width="280" height="140" loading="lazy">' +
      '<span class="gc-body"><span class="gc-name">' + name + plan + '</span><span class="gc-line">' + line.replace("{host}", esc(location.host)) + '</span><span class="gc-tags">' + tags + "</span></span></a>";
  }

  function mount(host, o) {
    o = o || {};
    host.innerHTML =
      '<div class="card teach-card"><h2 class="ch">1. Choose what to practise</h2>' +
      '<p class="small-note">Any exercise from the site' + (o.own && o.own.length ? ", or one of your own sets" : "") + ". Taboo uses the level’s vocabulary topics; the wheel and Bingo can also use pictures (A1, A2) or your own list.</p>" +
      '<div class="teach-row"><select id="pr-level" aria-label="Level"></select><select id="pr-page" aria-label="Exercise"></select><select id="pr-set" aria-label="Set"></select></div></div>' +
      '<h2 class="ch games-h">2. Choose how to play it</h2>' +
      '<div class="game-cards">' + GAMES.map((g) => card(g, !!o.signedIn)).join("") + "</div>";
    const site = (window.FP_CATALOGUE || []).filter((e) => SHOWABLE.includes(e.y) || e.y === "speaking");
    const cat = (o.own || []).concat(site);
    const levels = Array.from(new Set(cat.map((e) => e.l)));
    const $ = (s) => host.querySelector(s);
    const lv = $("#pr-level"), pg = $("#pr-page"), st = $("#pr-set");
    lv.innerHTML = levels.map((l) => "<option>" + esc(l) + "</option>").join("");
    const pages = () => { pg.innerHTML = cat.map((e, k) => (e.l === lv.value ? '<option value="' + k + '">' + esc((e.k && !e.mine ? e.k.replace(/^Reading and Use of English, /, "") + ": " : "") + e.t) + "</option>" : "")).join(""); sets(); };
    const sets = () => {
      const e = cat[+pg.value];
      if (e && !e.s) { st.innerHTML = ""; st.hidden = true; link(); return; }
      st.innerHTML = e ? e.s.map((t, k) => '<option value="' + (k + 1) + '">' + esc(e.mine ? t : "Set " + (k + 1) + (t !== "Set " + (k + 1) ? ": " + t : "")) + "</option>").join("") : "";
      st.hidden = !!(e && e.mine);
      link();
    };
    const link = () => {
      const e = cat[+pg.value], set = +st.value, sp = !e || isSpeaking(e.f);
      const lc = (lv.value.match(/^([ABC][12])\b/) || [, ""])[1].toLowerCase();
      const q = sp ? "" : setHash(e.f, set);
      $("#pr-go").href = e ? presentHref(e.f, set) : "present.html";
      $("#pr-live").hidden = sp; $("#pr-live").href = "live.html" + (q ? "#" + q : "");
      $("#pr-battle").hidden = sp; $("#pr-battle").href = "battle.html" + (q ? "#" + q : "");
      $("#pr-taboo").href = "taboo.html" + (lc ? "#l=" + lc : "");
      const wh = [q, lc === "a1" || lc === "a2" ? "pic=" + lc : ""].filter(Boolean).join("&");
      $("#pr-wheel").href = "wheel.html#" + wh;
      $("#pr-bingo").href = "bingo.html#" + wh;
      $("#pr-auction").href = "auction.html#" + (lc ? "l=" + lc + "&" : "") + q;
    };
    lv.addEventListener("change", pages); pg.addEventListener("change", sets); st.addEventListener("change", link);
    // the last game opened, for the teacher home's Continue (teach.js, "fpe-last-game")
    host.addEventListener("click", (ev) => {
      const a = ev.target.closest(".game-card");
      if (!a) return;
      const e = cat[+pg.value], name = a.querySelector(".gc-name").childNodes[0].textContent.trim();
      const what = a.id === "pr-taboo" ? lv.value + " vocabulary" : e ? (e.mine ? e.t : lv.value + " · " + e.t + (st.hidden ? "" : ", Set " + st.value)) : "";
      const u = new URL(a.getAttribute("href"), location.href);
      try { localStorage.setItem("fpe-last-game", JSON.stringify({ name, what, href: u.pathname + u.hash, at: Date.now() })); } catch (x) {}
    });
    // Opened from an exercise page ("Use in class"): that page and set are already chosen.
    const k = o.pre && o.pre.p ? cat.findIndex((e) => e.f === o.pre.p) : -1;
    if (k >= 0) {
      lv.value = cat[k].l; pages(); pg.value = String(k); sets();
      if (o.pre.s && !st.hidden && st.querySelector('option[value="' + (+o.pre.s) + '"]')) st.value = String(+o.pre.s);
      link();
    } else pages();
    return { cat, link };
  }

  window.fpLauncher = { mount, GAMES, SHOWABLE, presentHref };
})();
