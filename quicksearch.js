/* Future Perfect English: the quick search. Results while you type, in the header's search panel (every page) and
   under the search boxes of the front page and the level homes; search.html uses the same matching for its list.
   quick-index.js (window.QUICK_INDEX, written by generator/search_index.js) has every page worth finding: titles,
   descriptions, guide headings, set titles, the guides' examples and the other words people search with
   (generator/search_terms.js: synonyms, example phrases, Portuguese names). It has no exercise sentences: those are
   on search.html, one click further ("Find it in the exercises").
   Matching: every main word must be found (prefix match for 4+ letters and for the word being typed; plurals
   folded; one typo forgiven in longer words). Words such as "exercises" or "how" count when found but never hide a
   result. The whole phrase found together scores more. Accents, capitals and curly quotes don't matter.
   Loaded by theme.js when a search box or the search button is first used; search.html loads it itself. */
(function () {
  "use strict";
  if (window.FPSearch) return;
  const ME = document.currentScript ? document.currentScript.src : location.href;
  const SITE = new URL(".", ME);
  const INDEX = "quick-index.js?v=1550a5fe";
  // its styles (search.html has them in its head already)
  const cssReady = new Promise((ok) => {
    if (document.querySelector('link[href*="qs.css"]')) return ok();
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = new URL("qs.css", SITE).href;
    l.onload = l.onerror = () => ok();
    document.head.appendChild(l);
    setTimeout(ok, 1500);
  });
  const PT = /^pt/i.test(document.documentElement.lang || "");
  const T = PT ? {
    all: "Ver todos os resultados para", popular: "Buscas populares", loading: "Carregando…", none: "Nada encontrado para",
    tryAll: "Procurar nas frases dos exercícios", close: "Fechar", label: "Buscar no site", ph: "Um tema, uma palavra ou uma frase",
    hint: "↑ ↓ para escolher · Enter para abrir · Esc para fechar", results: (n) => n + (n === 1 ? " resultado" : " resultados"),
    fixed: "Mostrando resultados para", offline: "A busca não está disponível agora."
  } : {
    all: "All results for", popular: "Popular searches", loading: "Loading…", none: "Nothing found for",
    tryAll: "Look inside the exercise sentences", close: "Close", label: "Search the site", ph: "A topic, a word or a phrase",
    hint: "↑ ↓ to choose · Enter to open · Esc to close", results: (n) => n + (n === 1 ? " result" : " results"),
    fixed: "Showing results for", offline: "The search isn’t available right now."
  };
  const POPULAR = PT ? ["present perfect", "condicionais", "phrasal verbs", "voz passiva", "teste de nível", "simulado"]
    : ["present perfect", "conditionals", "phrasal verbs", "if I were you", "level test", "speaking test"];
  const NAMES = { a1: "A1 Beginner", a2: "A2 Elementary", b1: "B1 Intermediate", b2: "B2 First", c1: "C1 Advanced", c2: "C2 Proficiency" };
  const KINDS = { g: "grammar", v: "vocabulary", u: "use of english", r: "reading", t: "grammar topic all levels", w: "vocabulary topic all levels", o: "" };
  const ALIAS = { a1: "a1 starter iniciante", a2: "a2 key ket basico", b1: "b1 preliminary pet intermediario", b2: "b2 first fce upper intermediate",
    c1: "c1 cae avancado", c2: "c2 cpe proficiente" };
  const ORDER = ["a1", "a2", "b1", "b2", "c1", "c2"];
  const STOP = new Set(["a", "an", "the", "of", "to", "and", "or", "vs", "versus", "de", "do", "da", "e", "o", "os", "as", "um", "uma"]);
  // Words that help when they match but never rule a page out: "phrasal verbs exercises", "how to use the passive".
  const SOFT = new Set(["exercise", "exercises", "exercicio", "exercicios", "practice", "practise", "practicing", "practising",
    "how", "use", "using", "what", "when", "is", "are", "in", "on", "with", "for", "english", "ingles", "grammar", "gramatica",
    "rules", "regra", "regras", "explanation", "explained", "explicacao", "example", "examples", "exemplo", "exemplos",
    "lesson", "online", "free", "gratis", "worksheet", "quiz", "test", "tests", "learn", "about", "para", "com", "em", "no", "na", "my", "me", "i"]);

  /* ---------- text ---------- */
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MAP = { "’": "'", "‘": "'", "`": "'", "“": '"', "”": '"', "–": "-", "—": "-", "…": "." };
  /* Lower case, no accents, straight quotes, and the same length as the original, so matches can be marked in it. */
  function fold(s) {
    let o = "";
    for (const ch of String(s || "")) {
      if (ch.length !== 1) { o += ch; continue; }
      let c = ch.normalize("NFD")[0].toLowerCase();
      if (c.length !== 1) c = ch;
      o += MAP[c] || c;
    }
    return o;
  }
  const isWord = (c) => c !== undefined && /[a-z0-9]/.test(c);
  /* Where a search word starts a word in the text: [start, end of the word] pairs. prefix: also the start of longer words. */
  function find(text, tok, prefix) {
    const out = [];
    let i = text.indexOf(tok);
    while (i !== -1) {
      const j = i + tok.length;
      if (!isWord(text[i - 1]) && (prefix || !isWord(text[j]))) {
        let e = j;
        while (isWord(text[e])) e++;
        out.push([i, e]);
      }
      i = text.indexOf(tok, i + 1);
    }
    return out;
  }
  const rx = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  /* The words in a row (commas, dots and spaces between them), each one also the start of a longer word when it is
     long enough or is the word being typed: "rule out" finds "ruled out", "if i were y" finds "If I were you". */
  function findPhrase(text, toks, open) {
    if (toks.length < 2) return [];
    const re = new RegExp("(^|[^a-z0-9])(" + toks.map((t, i) => rx(t) + (t.length >= 4 || (open && i === toks.length - 1) ? "[a-z0-9]*" : "(?![a-z0-9])"))
      .join("[\\s,.'\\-]+") + ")", "g");
    const out = [];
    let m;
    while ((m = re.exec(text))) {
      const a = m.index + m[1].length;
      out.push([a, a + m[2].length]);
      re.lastIndex = a + Math.max(1, m[2].length);
    }
    return out;
  }
  /* Plurals and -ing/-ed forms of a search word, so "prepositions" finds "preposition" and "clauses" finds "clause". */
  function variants(t) {
    const v = [t];
    if (t.length >= 5 && t.endsWith("ies")) v.push(t.slice(0, -3) + "y");
    if (t.length >= 5 && /(ches|shes|sses|xes)$/.test(t)) v.push(t.slice(0, -2));
    if (t.length >= 4 && t.endsWith("s") && !t.endsWith("ss")) v.push(t.slice(0, -1));
    return v;
  }
  function parse(q) {
    const f = fold(q);
    const open = !/[\s,]$/.test(q);              // the last word is still being typed
    const all = f.replace(/\s+/g, " ").trim().split(/[\s,;:!?()"/+]+/).map((t) => t.replace(/^[.\-']+|[.']+$/g, "")).filter(Boolean);
    let main = all.filter((t) => !STOP.has(t) && !SOFT.has(t));
    const soft = all.filter((t) => SOFT.has(t));
    if (!main.length) main = all.filter((t) => !STOP.has(t)).slice(0, 2);
    if (!main.length) main = all.slice(0, 1);
    return { text: f.trim(), all, main, soft: soft.filter((t) => !main.includes(t)), open };
  }

  /* ---------- the index ---------- */
  let PAGES = null, WORDS = null, loading = null;
  const FIELDS = [["t", 10], ["w", 8], ["p", 6], ["d", 4], ["lv", 3], ["h", 3], ["s", 2], ["x", 1]];
  function prepare() {
    const Q = window.QUICK_INDEX || { w: [], p: [] };
    const groups = Q.w.map(fold);
    PAGES = Q.p.map((p, n) => {
      const e = { n, f: p.f, l: p.l || "", k: p.k, p: p.p || "", t: p.t || "", d: p.d || "", z: p.z || "",
        F: {} };
      e.F.t = fold(p.t); e.F.p = fold(p.p); e.F.d = fold(p.d); e.F.h = fold(p.h); e.F.s = fold(p.s); e.F.x = fold(p.x);
      e.F.w = (p.w || []).map((i) => groups[i]).join(" , ");
      e.F.lv = fold((p.l ? NAMES[p.l] + " " + ALIAS[p.l] : "") + " " + KINDS[p.k]);
      e.raw = { w: (p.w || []).map((i) => Q.w[i]).join(", "), x: p.x || "" };
      return e;
    });
    // every word of the index, for forgiving typos
    WORDS = new Set();
    PAGES.forEach((e) => FIELDS.forEach(([k]) => e.F[k].split(/[^a-z0-9]+/).forEach((w) => { if (w.length >= 4) WORDS.add(w); })));
  }
  function load() {
    if (PAGES) return Promise.resolve();
    if (window.QUICK_INDEX) { prepare(); return Promise.resolve(); }
    if (!loading) loading = new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = new URL(INDEX, SITE).href;
      s.onload = () => { prepare(); ok(); };
      s.onerror = () => { loading = null; fail(new Error("index")); };
      document.head.appendChild(s);
    });
    return loading;
  }

  /* Damerau–Levenshtein distance, stopping early once it is over max. */
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev2 = null, prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let low = i;
      for (let j = 1; j <= b.length; j++) {
        let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
        cur.push(d);
        if (d < low) low = d;
      }
      if (low > max) return max + 1;
      prev2 = prev; prev = cur;
    }
    return prev[b.length];
  }
  const fixCache = {};
  /* The closest word of the index to a word that matches nothing (one typo, two in long words). */
  function fix(tok) {
    if (tok in fixCache) return fixCache[tok];
    const max = tok.length >= 8 ? 2 : 1;
    let best = null, bd = max + 1;
    for (const w of WORDS) {
      if (Math.abs(w.length - tok.length) > max || w[0] !== tok[0] && tok.length < 6) continue;
      const d = dist(tok, w, max);
      if (d < bd || (d === bd && best && w.length < best.length)) { bd = d; best = w; }
    }
    return (fixCache[tok] = bd <= max ? best : null);
  }

  /* Where a word is found in a page: the best field's weight and the matches, by field. */
  function locate(e, tok, last, open) {
    const prefix = tok.length >= 4 || (last && open);
    let best = 0;
    const hits = {};
    for (const [k, wt] of FIELDS) {
      let m = [];
      for (const v of variants(tok)) { m = find(e.F[k], v, prefix || v !== tok); if (m.length) break; }
      if (m.length) { hits[k] = m; if (wt > best) best = wt; }
    }
    return { best, hits };
  }

  /* The search: pages ranked, best first. opts: level, kind ("g" also takes the Grammar A–Z topics), near (a level to
     put first among good matches), limit. */
  function query(q, opts) {
    opts = opts || {};
    const Q = parse(q);
    if (!PAGES || !Q.main.length) return { items: [], Q, fixed: null };
    const hub = (e) => e.k === "t" || e.k === "w";       // a Grammar A–Z or Vocabulary A–Z topic: every level
    let pool = PAGES.filter((e) => (!opts.level || e.l === opts.level || hub(e)) &&
      (!opts.kind || e.k === opts.kind || (opts.kind === "g" && e.k === "t") || (opts.kind === "v" && e.k === "w")));
    // Words found nowhere: try the closest word of the index instead (a typo), and say so.
    let words = Q.main.slice(), fixed = null;
    words = words.map((w, i) => {
      const last = i === words.length - 1 && Q.open;
      if (w.length < 4 || PAGES.some((e) => locate(e, w, last, Q.open).best)) return w;
      const f = fix(w);
      if (f) { fixed = fixed || {}; fixed[w] = f; return f; }
      return w;
    });
    const phraseToks = Q.all.map((t) => (fixed && fixed[t]) || t);
    const out = [];
    for (const e of pool) {
      let score = 0, missing = 0, phrase = false;
      const marks = {};
      words.forEach((w, i) => {
        const r = locate(e, w, i === words.length - 1, Q.open);
        if (!r.best) { missing++; return; }
        score += r.best;
        for (const k in r.hits) (marks[k] = marks[k] || []).push(...r.hits[k]);
      });
      if (missing) continue;
      Q.soft.forEach((w) => { const r = locate(e, w, false, false); if (r.best >= 3) score += 1; });
      if (phraseToks.length > 1) {
        const ph = (k) => findPhrase(e.F[k], phraseToks.filter((t) => !SOFT.has(t) || Q.main.includes(t)).length > 1 ? phraseToks.filter((t) => !SOFT.has(t) || Q.main.includes(t)) : phraseToks, Q.open);
        const pt = ph("t"), pw = ph("w"), px = ph("x");
        if (pt.length || pw.length || px.length || ["p", "d", "h", "s"].some((k) => ph(k).length)) phrase = true;
        if (pt.length) { score += 14; marks.t = (marks.t || []).concat(pt); }
        else if (pw.length) { score += 14; marks.w = (marks.w || []).concat(pw); }
        else if (["p", "d", "h", "s"].some((k) => ph(k).length)) score += 8;
        if (px.length) { score += 8; marks.xp = px; }
      }
      if (e.F.t === Q.text) score += 6;
      if (/^kids\//.test(e.f)) score -= 3;                // the children's games after the practice for everyone
      if (hub(e)) score += 4;                          // the topic across all levels, before each level’s page
      if (opts.near && e.l === opts.near) score += 3;
      if (e.z && !PT) score -= 4;                           // the Portuguese pages come after the English ones on English pages
      out.push({ e, score, marks, phrase });
    }
    const far = (e) => (opts.near && e.l ? Math.abs(ORDER.indexOf(e.l) - ORDER.indexOf(opts.near)) : 0);
    out.sort((a, b) => b.score - a.score || far(a.e) - far(b.e) || ORDER.indexOf(a.e.l) - ORDER.indexOf(b.e.l) || a.e.n - b.e.n);
    // weak matches (a word found only in an example) go when there are much better ones
    const top = out.length ? out[0].score : 0;
    // and when some pages have the words together ("present perfect"), the pages that only have them apart go, unless they score nearly as well
    const together = words.length > 1 && out.some((r) => r.phrase);
    const items = out.filter((r) => r.score >= Math.min(top * 0.45, 12) && (!together || r.phrase || r.score >= top * 0.8));
    return { items: opts.limit ? items.slice(0, opts.limit) : items, total: items.length, Q, fixed, words };
  }

  /* ---------- showing a result ---------- */
  function marked(text, marks) {
    if (!marks || !marks.length) return esc(text);
    const flag = new Uint8Array(text.length);
    marks.forEach(([a, b]) => { for (let i = a; i < b && i < text.length; i++) flag[i] = 1; });
    let out = "", i = 0;
    while (i < text.length) {
      let j = i;
      while (j < text.length && flag[j] === flag[i]) j++;
      out += flag[i] ? "<mark>" + esc(text.slice(i, j)) + "</mark>" : esc(text.slice(i, j));
      i = j;
    }
    return out;
  }
  /* Marks for any text, found again from the search words (for the description line). */
  function markWords(text, words, open) {
    const f = fold(text);
    let m = [];
    words.forEach((w, i) => variants(w).forEach((v) => { m = m.concat(find(f, v, w.length >= 4 || (open && i === words.length - 1) || v !== w)); }));
    return marked(text, m);
  }
  /* Why a page matched, when its title doesn't show it: the example that has the whole phrase, else the other name it
     is known by ("Also: gerund"), else an example with the words. */
  function piece(raw, sep, at) {
    let pos = 0;
    for (const part of raw.split(sep)) { if (at >= pos && at < pos + part.length + sep.length) return part; pos += part.length + sep.length; }
    return null;
  }
  function why(r, words, open, seen) {
    if (r.marks.t || r.marks.d) return "";
    const ex = (m) => { const p = piece(r.e.raw.x, " · ", m[0][0]); return p ? '<span class="qs-why">“' + markWords(p, words, open) + "”</span>" : ""; };
    if (r.marks.xp) return ex(r.marks.xp);
    if (r.marks.w) {
      const p = piece(r.e.raw.w, ", ", r.marks.w[0][0]);
      // said once: the next pages of the same topic show their own description instead
      if (p && !(seen && seen.has(fold(p.trim())))) { if (seen) seen.add(fold(p.trim())); return '<span class="qs-why">' + (PT ? "Também: " : "Also: ") + markWords(p.trim(), words, open) + "</span>"; }
      return "";
    }
    if (r.marks.x && !r.marks.d) return ex(r.marks.x);
    return "";
  }
  const icon = (e) => new URL(e.k === "t" || e.f === "grammar/index.html" ? "icons/grammar.svg" : e.k === "w" || e.f === "vocabulary/index.html" ? "icons/vocabulary.svg" :
    e.l ? (e.l === "c1" ? "" : e.l + "/") + "favicon.svg?v=2" : "fp-icon.svg?v=2", SITE).href;
  const kicker = (e) => (e.l ? e.l.toUpperCase() + " · " : "") + e.p;
  function row(r, Q, words, seen) {
    const e = r.e;
    return '<img src="' + icon(e) + '" alt="" width="32" height="32"><span class="qs-txt"><span class="qs-k">' + esc(kicker(e)) + "</span>" +
      '<span class="qs-t">' + marked(e.t, r.marks.t) + "</span>" +
      (why(r, words, Q.open, seen) || (e.d ? '<span class="qs-d">' + markWords(e.d, words, Q.open) + "</span>" : "")) + "</span>";
  }
  const href = (e) => new URL(e.f, SITE).href;
  const allHref = (q, near) => new URL("search.html?q=" + encodeURIComponent(q) + (near ? "&near=" + near : ""), SITE).href;

  /* ---------- the list under a search box (a combobox) ---------- */
  let uid = 0;
  function attach(input, opts) {
    if (!input || input.dataset.qs) return;
    opts = opts || {};
    input.dataset.qs = "1";
    const id = "qs-" + (++uid);
    const pop = document.createElement("div");
    pop.className = "qs-pop" + (opts.inline ? " qs-inline" : "");
    pop.id = id;
    pop.hidden = !opts.inline;
    const list = document.createElement("ul");
    list.className = "qs-list";
    list.setAttribute("role", "listbox");
    list.id = id + "-list";
    list.setAttribute("aria-label", T.label);
    const live = document.createElement("p");
    live.className = "sr-only";
    live.setAttribute("aria-live", "polite");
    pop.append(list, live);
    if (opts.hint !== false) { const h = document.createElement("p"); h.className = "qs-hint"; h.textContent = T.hint; pop.appendChild(h); }
    (opts.host || input.closest("form") || input.parentNode).appendChild(pop);
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-controls", list.id);
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("autocomplete", "off");

    let active = -1, opts2 = [], timer = 0, lastQ = null;
    const near = () => (typeof opts.near === "function" ? opts.near() : opts.near) || "";
    const open = (yes) => {
      if (!opts.inline) pop.hidden = !yes;
      input.setAttribute("aria-expanded", yes ? "true" : "false");
      if (!yes) setActive(-1);
    };
    function setActive(i) {
      opts2.forEach((o, n) => o.setAttribute("aria-selected", n === i ? "true" : "false"));
      active = i;
      if (i >= 0 && opts2[i]) { input.setAttribute("aria-activedescendant", opts2[i].id); opts2[i].scrollIntoView({ block: "nearest" }); }
      else input.removeAttribute("aria-activedescendant");
    }
    function option(html, url, cls, onPick) {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.id = id + "-o" + list.children.length;
      li.className = "qs-opt" + (cls ? " " + cls : "");
      const a = document.createElement(url ? "a" : "button");
      if (url) a.href = url; else a.type = "button";
      a.tabIndex = -1;
      a.innerHTML = html;
      if (onPick) a.addEventListener("click", (ev) => { ev.preventDefault(); onPick(); });
      li.appendChild(a);
      li.addEventListener("mousemove", () => { const n = opts2.indexOf(li); if (n !== active) setActive(n); });
      list.appendChild(li);
      return li;
    }
    function paint() {
      const q = input.value;
      if (q === lastQ && list.children.length) return;
      lastQ = q;
      list.innerHTML = "";
      opts2 = [];
      if (!q.trim()) {
        const head = document.createElement("li");
        head.className = "qs-head"; head.setAttribute("role", "presentation"); head.textContent = T.popular;
        list.appendChild(head);
        POPULAR.forEach((s) => opts2.push(option('<span class="qs-pop-term">' + esc(s) + "</span>", null, "qs-sugg", () => { input.value = s; input.focus(); run(); })));
        live.textContent = "";
        setActive(-1);
        return;
      }
      if (!PAGES) {
        const li = document.createElement("li"); li.className = "qs-head"; li.setAttribute("role", "presentation"); li.textContent = T.loading;
        list.appendChild(li);
        return;
      }
      const r = query(q, { near: near(), limit: opts.limit || 7 });
      if (r.fixed) {
        const li = document.createElement("li"); li.className = "qs-head qs-fixed"; li.setAttribute("role", "presentation");
        li.innerHTML = esc(T.fixed) + " <b>" + esc(r.words.join(" ")) + "</b>";
        list.appendChild(li);
      }
      const seen = new Set();
      r.items.forEach((x) => opts2.push(option(row(x, r.Q, r.words, seen), href(x.e), "", null)));
      if (!r.items.length) {
        const li = document.createElement("li"); li.className = "qs-head qs-none"; li.setAttribute("role", "presentation");
        li.innerHTML = esc(T.none) + " <b>" + esc(q.trim()) + "</b>.";
        list.appendChild(li);
      }
      const more = r.total > r.items.length ? " (" + r.total + ")" : "";
      opts2.push(option('<span class="qs-all-t">' + (r.items.length ? esc(T.all) + " “" + esc(q.trim()) + "”" + more : esc(T.tryAll)) +
        '</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>', allHref(q.trim(), near()) + (r.items.length ? "" : "&in=ex"), "qs-all", null));
      live.textContent = T.results(r.total);
      setActive(-1);
    }
    // room for the list: down to the bottom of the screen (above a phone's keyboard); on phones the box moves up first
    function place() {
      if (opts.inline) return;
      let r = input.getBoundingClientRect();
      if (window.innerWidth < 600 && r.top > 120) { window.scrollBy(0, r.top - 76); r = input.getBoundingClientRect(); }
      const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
      pop.style.maxHeight = Math.max(220, Math.min(560, vh - r.bottom - 16)) + "px";
    }
    function run() {
      lastQ = null;
      if (pop.hidden) place();
      open(true);
      paint();
      if (!PAGES) load().then(() => { lastQ = null; if (input.getAttribute("aria-expanded") === "true") paint(); })
        .catch(() => { list.innerHTML = '<li class="qs-head" role="presentation">' + esc(T.offline) + "</li>"; });
    }
    input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(run, PAGES ? 40 : 0); });
    input.addEventListener("focus", () => { if (opts.inline || !pop.hidden) return; run(); });
    input.addEventListener("click", () => { if (pop.hidden) run(); });
    input.addEventListener("keydown", (ev) => {
      const isOpen = input.getAttribute("aria-expanded") === "true";
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        if (!isOpen) { run(); return; }
        if (!opts2.length) return;
        const d = ev.key === "ArrowDown" ? 1 : -1;
        setActive(active < 0 ? (d > 0 ? 0 : opts2.length - 1) : (active + d + opts2.length) % opts2.length);
      } else if (ev.key === "Enter") {
        if (isOpen && active >= 0 && opts2[active]) { ev.preventDefault(); opts2[active].firstChild.click(); }
        else if (input.value.trim() && opts.onEnter) { ev.preventDefault(); opts.onEnter(input.value.trim()); }
      } else if (ev.key === "Escape") {
        if (isOpen && !opts.inline) { ev.preventDefault(); ev.stopPropagation(); open(false); }
        else if (opts.onEscape) { ev.preventDefault(); opts.onEscape(); }
      } else if (ev.key === "Home" || ev.key === "End") {
        if (active >= 0) setActive(-1);
      }
    });
    if (!opts.inline) {
      input.addEventListener("blur", () => setTimeout(() => { if (!pop.contains(document.activeElement)) open(false); }, 150));
      pop.addEventListener("mousedown", (ev) => ev.preventDefault());       // clicking a result keeps the input's focus until the click
    }
    return { run, input, pop };
  }

  /* ---------- the search panel (the header's search button) ---------- */
  let panel = null, opener = null;
  function openPanel(o) {
    o = o || {};
    opener = o.from || document.activeElement;
    if (!panel) {
      panel = document.createElement("div");
      panel.className = "qs-panel";
      panel.hidden = true;
      panel.innerHTML = '<div class="qs-backdrop"></div><div class="qs-dialog" role="dialog" aria-modal="true" aria-label="' + esc(T.label) + '">' +
        '<form class="search-box qs-form" role="search" action="' + new URL("search.html", SITE).href + '"><label class="sr-only" for="qs-q">' + esc(T.label) + "</label>" +
        '<svg class="sb-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/></svg>' +
        '<input id="qs-q" type="search" name="q" placeholder="' + esc(T.ph) + '" enterkeyhint="search" spellcheck="false">' +
        (o.near ? '<input type="hidden" name="near" value="' + esc(o.near) + '">' : "") +
        '<button type="button" class="icon-btn qs-close" aria-label="' + esc(T.close) + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></form></div>';
      document.body.appendChild(panel);
      const input = panel.querySelector("#qs-q"), dialog = panel.querySelector(".qs-dialog");
      attach(input, { inline: true, host: dialog, near: o.near, limit: 8, onEscape: closePanel });
      panel.querySelector(".qs-backdrop").addEventListener("click", closePanel);
      panel.querySelector(".qs-close").addEventListener("click", closePanel);
      panel.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") { ev.preventDefault(); closePanel(); return; }
        if (ev.key !== "Tab") return;
        const stops = [input, panel.querySelector(".qs-close")];
        const i = stops.indexOf(document.activeElement);
        ev.preventDefault();
        stops[(i + (ev.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
      });
    }
    const input = panel.querySelector("#qs-q");
    if (o.text != null) input.value = o.text;
    load().catch(() => {});
    return cssReady.then(() => {
      panel.hidden = false;
      document.documentElement.classList.add("qs-on");
      input.focus();
      input.select();
      input.dispatchEvent(new Event("input"));
    });
  }
  function closePanel() {
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    document.documentElement.classList.remove("qs-on");
    if (opener && opener.focus) opener.focus();
  }

  window.FPSearch = { cssReady, load, query, attach, open: openPanel, close: closePanel, fold, find, parse, marked, markWords, row, why, icon, kicker, href, T, PT, NAMES };
})();
