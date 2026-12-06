/* Future Perfect English: the search page (search.html).
   The list: every page that matches, best first, from the quick index (quicksearch.js does the matching: synonyms,
   example phrases, Portuguese names, typos). It updates as you type, with level and type filters.
   The exercises, one click further: "Find it in the exercises" loads search-index.js (every grammar, vocabulary, Use
   of English and Reading sentence with its answer between | marks) and lists the sentences that contain the words,
   by page, each linking to its set. It opens by itself when no page matches. The address keeps
   ?q=&level=&kind=&near=&in=ex.
   Sentences: the whole phrase if any sentence has it, otherwise every main word; words of 4 letters or more also
   match longer words (rule out → ruled out). */
(function () {
  "use strict";
  const STOP = new Set(["a", "an", "the", "or", "and", "of", "to", "in", "on", "at", "for", "with", "vs", "versus"]);
  const GROUPS = 15, PER_GROUP = 3, PAGE = 20;

  document.addEventListener("DOMContentLoaded", () => {
    const S = window.FPSearch;
    const form = document.getElementById("search-form");
    const input = document.getElementById("q");
    const status = document.getElementById("search-status");
    const out = document.getElementById("search-results");
    if (!form || !input || !out || !S) return;
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const fold = S.fold, find = S.find, NAMES = S.NAMES;
    const ORDER = ["a1", "a2", "b1", "b2", "c1", "c2"];
    const SUGGEST = ["present perfect", "if I were you", "phrasal verbs", "used to", "make or do", "reported speech", "word formation", "speaking test"];

    const radios = (name) => Array.from(form.querySelectorAll('input[name="' + name + '"]'));
    const val = (name) => { const r = form.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : ""; };
    const params = new URLSearchParams(location.search);
    input.value = params.get("q") || "";
    const near = NAMES[params.get("near")] ? params.get("near") : "";
    let exOpen = params.get("in") === "ex";
    [["level", params.get("level")], ["kind", params.get("kind")]].forEach(([name, v]) => {
      const r = radios(name).find((x) => x.value === (v || ""));
      if (r) r.checked = true;
    });

    function setUrl(q, level, kind) {
      const u = new URLSearchParams();
      if (q) u.set("q", q);
      if (level) u.set("level", level);
      if (kind) u.set("kind", kind);
      if (near) u.set("near", near);
      if (exOpen && q) u.set("in", "ex");
      const s = u.toString();
      history.replaceState(null, "", location.pathname + (s ? "?" + s : ""));
    }

    /* ---------- the exercises (search-index.js, loaded on demand) ---------- */
    let EX = null, exLoading = null;
    function loadExercises() {
      if (EX) return Promise.resolve();
      if (!exLoading) exLoading = new Promise((ok, fail) => {
        const meta = document.querySelector('meta[name="fp-search-index"]');
        const s = document.createElement("script");
        s.src = meta ? meta.content : "search-index.js";
        s.onload = () => {
          EX = (window.SEARCH_INDEX || []).map((p, n) => ({
            n, l: p.l, k: p.k, href: p.f, part: p.p, title: p.t,
            sets: p.s.map((S2) => S2[1].map((raw) => {
              const bits = raw.split("|"), fills = [];
              let plain = "";
              bits.forEach((b, i) => { if (i % 2) fills.push([plain.length, plain.length + b.length]); plain += b; });
              return { plain, f: fold(plain), fills };
            })),
          }));
          ok();
        };
        s.onerror = () => { exLoading = null; fail(new Error("index")); };
        document.head.appendChild(s);
      });
      return exLoading;
    }
    const phraseRe = {};
    function findPhrase(text, toks) {
      const res = [], key = toks.join(" ");
      const re = phraseRe[key] || (phraseRe[key] = new RegExp("(^|[^a-z0-9])(" + toks.map((t, i) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
        (t.length >= 4 ? "[a-z0-9]*" : i === toks.length - 1 ? "(?![a-z0-9])" : "")).join("[\\s,]+") + ")", "g"));
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(text))) {
        const a = m.index + m[1].length;
        res.push([a, a + m[2].length]);
        re.lastIndex = a + Math.max(1, m[2].length);
      }
      return res;
    }
    function sentenceSearch(q, level, kind) {
      const f = fold(q).replace(/\s+/g, " ").trim();
      const all = f.split(/[\s,;:!?()"/]+/).map((t) => t.replace(/^[.\-']+|[.']+$/g, "")).filter(Boolean);
      const main = all.filter((t) => !STOP.has(t));
      const words = main.length ? main : all;
      const pages = EX.filter((p) => (!level || p.l === level) && (!kind || p.k === kind));
      const phraseMode = all.length > 1 && pages.some((p) => p.sets.some((S2) => S2.some((x) => findPhrase(x.f, all).length)));
      const groups = [];
      let total = 0;
      pages.forEach((p) => {
        const hits = [];
        p.sets.forEach((S2, si) => S2.forEach((x) => {
          let marks;
          if (phraseMode) { marks = findPhrase(x.f, all); if (!marks.length) return; }
          else {
            marks = [];
            for (const w of words) { const m = find(x.f, w, w.length >= 4); if (!m.length) return; marks = marks.concat(m); }
          }
          hits.push({ x, set: si + 1, marks });
        }));
        if (hits.length) { groups.push({ p, hits }); total += hits.length; }
      });
      const dist = (l) => (near ? Math.abs(ORDER.indexOf(l) - ORDER.indexOf(near)) : 0);
      if (near) groups.sort((a, b) => dist(a.p.l) - dist(b.p.l) || a.p.n - b.p.n);
      return { groups, total };
    }
    /* A sentence with the answer underlined and the matches marked. */
    function sentence(x, marks) {
      const s = x.plain, flag = new Uint8Array(s.length);
      x.fills.forEach(([a, b]) => { for (let i = a; i < b; i++) flag[i] |= 1; });
      marks.forEach(([a, b]) => { for (let i = a; i < b; i++) flag[i] |= 2; });
      let html = "", i = 0;
      while (i < s.length) {
        let j = i;
        while (j < s.length && flag[j] === flag[i]) j++;
        const t = esc(s.slice(i, j)), fl = flag[i];
        html += fl === 0 ? t : fl === 1 ? '<span class="fill">' + t + "</span>" : fl === 2 ? "<mark>" + t + "</mark>" : '<mark class="fill">' + t + "</mark>";
        i = j;
      }
      return html;
    }
    const icon = (l) => (l === "c1" ? "" : l + "/") + "favicon.svg?v=2";
    function groupCard(g, open) {
      const p = g.p;
      const sec = document.createElement("section");
      sec.className = "card hit-group";
      sec.innerHTML = '<a class="hg-head" href="' + esc(p.href) + '"><img src="' + icon(p.l) + '" alt="" width="28" height="28">' +
        '<span><span class="hit-k">' + esc(p.l.toUpperCase() + " · " + p.part) + '</span><span class="hg-t">' + esc(p.title) + "</span></span></a>";
      const ul = document.createElement("ul");
      ul.className = "hit-list";
      const paint = (all) => {
        ul.innerHTML = g.hits.slice(0, all ? g.hits.length : PER_GROUP).map((h) =>
          '<li><a href="' + esc(p.href) + "#set-" + h.set + '"><span class="hl-s">' + sentence(h.x, h.marks) + '</span><span class="hl-set">Set ' + h.set + "</span></a></li>").join("");
      };
      paint(open);
      sec.appendChild(ul);
      if (g.hits.length > PER_GROUP && !open) {
        const more = document.createElement("button");
        more.type = "button"; more.className = "linkish hg-more";
        more.textContent = "Show all " + g.hits.length + " sentences";
        more.addEventListener("click", () => { paint(true); more.remove(); });
        sec.appendChild(more);
      }
      return sec;
    }
    let exBox = null;
    function showExercises(box, q, level, kind) {
      box.innerHTML = "";
      const h = document.createElement("h2"); h.id = "in-exercises"; h.textContent = "In the exercises"; box.appendChild(h);
      const note = document.createElement("p"); note.className = "search-status ex-status"; note.setAttribute("aria-live", "polite");
      box.appendChild(note);
      if (kind === "o") { note.textContent = "Choose another type to look inside the exercises."; return; }
      const kindEx = kind === "t" ? "g" : kind;
      note.textContent = "Looking inside every exercise…";
      loadExercises().then(() => {
        if (!box.isConnected) return;
        const r = sentenceSearch(q, level, kindEx);
        note.textContent = r.total ? r.total + (r.total === 1 ? " sentence" : " sentences") + " with “" + q + "” on " + r.groups.length + (r.groups.length === 1 ? " page." : " pages.")
          : "No exercise sentence has “" + q + "”" + (level || kind ? " with these filters." : ".");
        if (!r.total) return;
        const list = document.createElement("div"); list.className = "hit-groups";
        box.appendChild(list);
        let shown = 0;
        const more = document.createElement("button");
        more.type = "button"; more.className = "secondary groups-more";
        const step = () => {
          r.groups.slice(shown, shown + GROUPS).forEach((g) => list.appendChild(groupCard(g, r.groups.length === 1)));
          shown = Math.min(r.groups.length, shown + GROUPS);
          if (shown < r.groups.length) more.textContent = "Show more pages (" + (r.groups.length - shown) + " left)";
          else more.remove();
        };
        more.addEventListener("click", step);
        box.appendChild(more);
        step();
      }).catch(() => { note.textContent = "The exercises can’t be searched right now. Please try again later."; });
    }

    /* ---------- the page ---------- */
    function suggestions() {
      const box = document.createElement("div");
      box.className = "search-suggest";
      box.innerHTML = "<p>Try one of these:</p>";
      const list = document.createElement("div");
      list.className = "suggest-list";
      SUGGEST.forEach((s) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "secondary small"; b.textContent = s;
        b.addEventListener("click", () => { input.value = s; lastQ = s; run(); input.focus(); });
        list.appendChild(b);
      });
      box.appendChild(list);
      return box;
    }

    function run() {
      const q = input.value.trim(), level = val("level"), kind = val("kind");
      if (!q) exOpen = false;
      setUrl(q, level, kind);
      out.innerHTML = "";
      if (!q) { status.textContent = ""; out.appendChild(suggestions()); return; }
      const r = S.query(q, { level, kind, near });
      const where = level ? " at " + NAMES[level].split(" ")[0] : near ? ", " + NAMES[near].split(" ")[0] + " first" : "";
      const n = r.items.length;
      if (r.fixed) {
        const p = document.createElement("p");
        p.className = "search-fixed";
        p.innerHTML = "Showing results for <b>" + esc(r.words.join(" ")) + "</b>.";
        out.appendChild(p);
      }
      status.innerHTML = n ? n + (n === 1 ? " page" : " pages") + " for <b>" + esc(q) + "</b>" + esc(where) + "." : "No page matches <b>" + esc(q) + "</b>" + esc(where) + ".";
      if (n) {
        const ul = document.createElement("ul");
        ul.className = "qs-results";
        out.appendChild(ul);
        let shown = 0;
        const seen = new Set();
        const more = document.createElement("button");
        more.type = "button"; more.className = "secondary results-more";
        const step = () => {
          r.items.slice(shown, shown + PAGE).forEach((x) => {
            const li = document.createElement("li");
            li.innerHTML = '<a href="' + esc(S.href(x.e)) + '">' + S.row(x, r.Q, r.words, seen) + "</a>";
            ul.appendChild(li);
          });
          shown = Math.min(n, shown + PAGE);
          if (shown < n) more.textContent = "Show more (" + (n - shown) + " left)"; else more.remove();
        };
        more.addEventListener("click", step);
        out.appendChild(more);
        step();
      } else if (level || kind) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "secondary";
        b.textContent = "Search all levels and types";
        b.addEventListener("click", () => { radios("level")[0].checked = true; radios("kind")[0].checked = true; run(); });
        out.appendChild(b);
      }
      // the exercises: one click further, or open already when no page matches
      exBox = document.createElement("div");
      exBox.className = "ex-box";
      out.appendChild(exBox);
      const qx = r.fixed ? r.words.join(" ") : q;          // the exercises are searched with the typo put right too
      if (exOpen || !n) { showExercises(exBox, qx, level, kind); return; }
      const offer = document.createElement("div");
      offer.className = "card ex-offer";
      offer.innerHTML = "<p>Looking for a word or phrase used inside the exercises?</p>";
      const b = document.createElement("button");
      b.type = "button"; b.className = "secondary";
      b.textContent = "Find “" + qx + "” in the exercises";
      b.addEventListener("click", () => {
        exOpen = true; setUrl(q, level, kind); showExercises(exBox, qx, level, kind);
        const h = exBox.querySelector("h2"); h.tabIndex = -1; h.focus({ preventScroll: true }); h.scrollIntoView({ block: "start" });
      });
      offer.appendChild(b);
      exBox.appendChild(offer);
    }

    let timer = 0, lastQ = input.value.trim();
    input.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (input.value.trim() !== lastQ) { lastQ = input.value.trim(); exOpen = false; } run(); }, 60);
    });
    form.addEventListener("change", (e) => { if (e.target.type === "radio") run(); });
    form.addEventListener("submit", (e) => { e.preventDefault(); clearTimeout(timer); run(); input.blur(); });
    status.textContent = "Loading…";
    S.load().then(run).catch(() => { status.textContent = "The search isn’t available right now. Please try again later."; });
    if (!input.value) input.focus();
  });
})();
