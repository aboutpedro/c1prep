/* Future Perfect English: printable worksheets (worksheet.html). Builds a real A4 worksheet from the exercises' own data,
   not from the web page: a header for the name, class, date and score; gaps as lines to write on; options to circle;
   key word transformations with the key word in a box; texts with numbered gaps and an options grid; reading texts
   with their questions; writing tasks with lines, a word count and a marking grid. Options (kept in this browser):
   the answer key (none, on its own page, or a teacher's copy with the answers written in), explanations, a second
   version (Version B: questions and options in another order, with its own key), the header, a QR code to each set
   online, and the text size. Several sets, from any level and the teacher's own sets, can go on one worksheet: the
   address keeps the list (#w=<page>:<set>,…&t=<title>), so a worksheet can be shared or opened again. A name (or any
   word) can be changed in every set on the worksheet at once, the key too (&r=[[find, replace], …]&rw=0 for parts of
   words&rc=1 for capital letters to match): only on the worksheet, the sets themselves stay as they are.
   Nothing is sent anywhere; the sets are read from the site's data files (or a teacher's set from the API). */
(function () {
  "use strict";
  const ROOT = new URL("./", document.currentScript ? document.currentScript.src : location.href).href;
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const app = $("#ws-app"), out = $("#ws-doc");
  const LETTERS = "ABCDEFGHIJ", lower = "abcdefghij";
  const PRINTABLE = ["sentences", "kwt", "mc-texts", "mc-reading", "matching", "gapped", "mc-cloze", "open-cloze", "word-form", "writing"];
  const LV = { a1: "A1", a2: "A2", b1: "B1", b2: "B2", c2: "C2" };
  const levelOf = (page) => page.indexOf("/custom/") === 0 ? "" : LV[(page.match(/^\/([a-z0-9]+)\//) || [])[1]] || "C1";

  /* ---------- options and the list of sets ---------- */
  const DEF = { key: "page", explain: false, versions: 1, head: true, qr: true, size: "normal" };
  let O = Object.assign({}, DEF);
  try { Object.assign(O, JSON.parse(localStorage.getItem("fpe-ws-opts") || "{}")); } catch (e) {}
  const saveO = () => { try { localStorage.setItem("fpe-ws-opts", JSON.stringify(O)); } catch (e) {} };
  let W = { title: "", items: [], r: [], rw: true, rc: false };
  function readHash() {
    const P = new URLSearchParams(location.hash.slice(1));
    const items = (P.get("w") || "").split(",").map((x) => {
      const i = x.lastIndexOf(":");
      const page = i > 0 ? x.slice(0, i) : x, set = i > 0 ? parseInt(x.slice(i + 1), 10) || 1 : 1;
      return /^\/(?:(?:[a-z0-9]+\/)?[a-z0-9-]+\.html|custom\/[0-9A-Za-z]{12})$/.test(page) ? { page, set } : null;
    }).filter(Boolean).slice(0, 30);
    let r = [];
    try { r = JSON.parse(P.get("r") || "[]"); } catch (e) {}
    r = (Array.isArray(r) ? r : []).filter((p) => Array.isArray(p) && typeof p[0] === "string" && typeof p[1] === "string" && p[0].trim())
      .map((p) => [p[0].trim().slice(0, 60), p[1].trim().slice(0, 60)]).slice(0, 20);
    W = { title: (P.get("t") || "").slice(0, 120), items, r, rw: P.get("rw") !== "0", rc: P.get("rc") === "1" };
  }
  function writeHash() {
    const P = new URLSearchParams();
    if (W.items.length) P.set("w", W.items.map((it) => it.page + ":" + it.set).join(","));
    if (W.title) P.set("t", W.title);
    if (W.r.length) { P.set("r", JSON.stringify(W.r)); if (!W.rw) P.set("rw", "0"); if (W.rc) P.set("rc", "1"); }
    history.replaceState(null, "", location.pathname + (P.toString() ? "#" + P.toString() : ""));
  }

  /* ---------- loading ---------- */
  let catalogue = null;
  function loadCatalogue() {
    if (catalogue) return Promise.resolve(catalogue);
    return new Promise((ok) => {
      const sc = document.createElement("script");
      sc.src = ROOT + "teach/catalogue.js?v=" + (window.FP_CATALOGUE_V || 1);
      sc.onload = () => { catalogue = window.FP_CATALOGUE || []; ok(catalogue); };
      sc.onerror = () => { catalogue = []; ok(catalogue); };
      document.head.appendChild(sc);
    });
  }
  const cache = {};
  const getText = (url) => cache[url] || (cache[url] = fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.text() : Promise.reject(new Error("load")))).catch((e) => { delete cache[url]; throw e; }));
  function dataSets(page, html) {
    const url = new URL(page.replace(/^\//, ""), ROOT).href;
    const m = html.match(/<script src=["']((?:\.\.\/)*data\/[^"']+\.js[^"']*)["']/);
    if (!m) return Promise.reject(new Error("data"));
    return getText(new URL(m[1], url).href).then((src) => { const w = {}; new Function("window", src)(w); return w.SETS || []; });   // the site's own data file
  }
  /* One worksheet item → {meta, S}: S in the data's own shape (type …), or {type: "writing", …}. */
  function load(it) {
    if (it.page.indexOf("/custom/") === 0) {
      const id = it.page.slice(8);
      return getText("/api/sets/" + id).then((t) => {
        const d = JSON.parse(t), T = d.set;
        const meta = { level: T.level || "", src: (T.level ? T.level + " · " : "") + "A set by " + T.teacher, title: T.title, url: location.origin + "/set.html#" + T.id, mine: !!d.mine, custom: T.id };
        return { meta, S: window.fpSetCopy.toData(T) };
      });
    }
    const url = new URL(it.page.replace(/^\//, ""), ROOT).href;
    return Promise.all([getText(url), loadCatalogue()]).then(([html, cat]) => {
      const e = cat.find((c) => c.f === it.page) || {};
      const level = e.l || levelOf(it.page);
      const pageTitle = e.t || ((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [, ""])[1].replace(/<[^>]+>/g, "").trim());
      if (/\/writing\.html$/.test(it.page)) return { meta: { level, url: url + "#task-" + it.set }, S: window.fpSetCopy.writingTask(html, it.set, level) };
      return dataSets(it.page, html).then((sets) => {
        const S = sets[it.set - 1];
        if (!S) throw new Error("set");
        const st = e.s && e.s[it.set - 1] && e.s[it.set - 1] !== "Set " + it.set ? e.s[it.set - 1] : "";
        return { meta: { level, title: S.textTitle || st || pageTitle, src: level + " · " + (e.k ? e.k.replace(/^Reading and Use of English, /, "") + " · " : "") + pageTitle + " · Set " + it.set, url: url + "#set-" + it.set }, S };
      });
    });
  }
  /* ---------- order: a fixed mixed order from a seed (Version A and B differ) ---------- */
  function rng(seed) {
    let h = 2166136261;
    for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    return () => { h = (Math.imul(h, 1103515245) + 12345) >>> 0; return h / 4294967296; };
  }
  function mixed(n, seed) {
    const ix = Array.from({ length: n }, (_, k) => k), r = rng(seed);
    for (let k = n - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [ix[k], ix[j]] = [ix[j], ix[k]]; }
    return ix;
  }

  /* ---------- pieces ---------- */
  const width = (txt) => Math.max(5, Math.min(18, Math.round(String(txt || "").length * 0.62 + 2.5)));
  const blank = (ans, show, w) => '<span class="ws-blank" style="width:' + (w || width(ans)) + 'em">' + (show ? '<span class="ws-fill">' + esc(ans) + "</span>" : "") + "</span>";
  const gapIn = (s, fill) => esc(s).replace(/_{3,}/, fill);
  const also = (ans, show) => show && ans && ans.length > 1 ? ' <span class="ws-also">also: ' + esc(ans.slice(1, 5).join(" / ")) + "</span>" : "";
  const why = (e, show) => show && e ? '<span class="ws-why">' + esc(e) + "</span>" : "";
  const pic = (id) => id && /^[0-9A-Za-z]{12}$/.test(id) ? '<img class="ws-pic" src="/api/media/' + id + '" alt="">' : "";
  const paras = (t) => String(t || "").split(/\n\s*\n/).map((p) => "<p>" + p + "</p>").join("");
  /* options to circle: letters a, b, c (sentences) or A, B, C, D (exam parts); the right one marked in a teacher's copy */
  function opts(options, answer, order, show, upper, stack) {
    return '<span class="ws-opts' + (stack ? " stack" : "") + '">' + order.map((k, i) =>
      '<span class="ws-o' + (show && k === answer ? " right" : "") + '"><i>' + (upper ? LETTERS : lower)[i] + "</i> " + esc(options[k]) + "</span>").join("") + "</span>";
  }

  /* Each set → {html(mode), key(), count}: mode "student" or "teacher"; v = 0 (Version A) or 1 (B). */
  function build(S, meta, n, v) {
    const T = S.type, seed = (k) => (v ? "B" : "A") + "|" + k;
    // the options' order: the right answers spread over the letters across the set (teach/setcopy.js); Version B has its own
    const spread = (qs) => window.fpSetCopy.spread(qs, seed("letters|" + (meta.url || meta.src || n)));
    const ordOf = (P, q) => P.get(q) || q.options.map((_, k) => k);
    const intro = S.intro ? '<p class="ws-inst">' + esc(S.intro) + "</p>" : "";
    const sub = S.textSub ? '<p class="ws-sub">' + esc(S.textSub) + "</p>" : "";
    const ttl = S.textTitle && T !== "sentences" && S.textTitle !== (meta.title || "") ? "<h3>" + esc(S.textTitle) + "</h3>" : "";
    const x = { count: 0, html: () => "", key: () => "" };

    if (T === "sentences" || T === "kwt") {
      const items = (S.items || []).map((it, i) => ({ it, i }));
      const ord = v ? mixed(items.length, seed("q" + n)).map((k) => items[k]) : items;
      const start = S.startAt || 1;
      const kwt = (it) => T === "kwt" || it.kwt;
      const P = spread(ord.map((o) => o.it).filter((it) => !kwt(it))), so = (it) => ordOf(P, it);
      const line = (it, k, show) => {
        const no = '<span class="ws-n">' + (start + k) + "</span>";
        if (kwt(it)) {
          return "<li>" + no + '<div class="ws-body"><p>' + esc(it.first) + '</p><p><span class="ws-keyw">' + esc(it.key) + "</span></p><p>" + esc(it.before || "") + " " +
            blank(it.answers[0], show, Math.max(14, width(it.answers[0]))) + " " + esc(it.after || "") + also(it.answers, show) + "</p>" + why(it.explain, show && O.explain) + "</div></li>";
        }
        const right = it.options ? it.options[it.answer] : (it.answers || [""])[0];
        const w = it.options ? Math.max(...it.options.map(width)) : width(right);
        const inl = it.options && it.options.join("").length < 34 && it.s.length < 70;
        return "<li>" + no + '<div class="ws-body' + (inl ? " inl" : "") + '"><p>' + gapIn(it.s, blank(right, show, w)) + (it.options ? "" : also(it.answers, show)) + "</p>" +
          (it.options ? opts(it.options, it.answer, so(it), show) : "") + why(it.explain, show && O.explain) + "</div></li>";
      };
      const bank = S.bank ? '<p class="ws-bank">' + [].concat(S.bank).map((b) => "<span>" + esc(b) + "</span>").join("") + "</p>" : "";
      x.count = ord.length;
      const kwtInst = "Complete the second sentence so that it means the same as the first, using the word given. Do not change the word given. Use between " + (meta.level === "C2" ? "three and eight" : "two and five") + " words, including the word given.";
      x.html = (show) => (T === "kwt" && !S.intro ? '<p class="ws-inst">' + kwtInst + "</p>" : intro) +
        bank + '<ol class="ws-qs">' + ord.map((o, k) => line(o.it, k, show)).join("") + "</ol>";
      x.key = () => keyList(ord.map((o, k) => {
        const it = o.it, ans = kwt(it) || !it.options ? it.answers : [it.options[it.answer]];
        const letter = it.options ? lower[so(it).indexOf(it.answer)] + " " : "";
        return [start + k, letter + ans[0] + (ans.length > 1 ? " (also: " + ans.slice(1, 4).join(" / ") + ")" : ""), it.explain];
      }));
      return x;
    }
    if (T === "mc-texts") {
      const items = S.items.map((it, i) => ({ it, i })), ord = v ? mixed(items.length, seed("q" + n)).map((k) => items[k]) : items;
      const start = S.startAt || 1;
      x.count = ord.length;
      const P = spread(ord.map((o) => o.it)), oo = (it) => ordOf(P, it);
      x.html = (show) => '<p class="ws-inst">For each question, choose the correct answer.</p><ol class="ws-qs">' + ord.map((o, k) =>
        '<li><span class="ws-n">' + (start + k) + '</span><div class="ws-body"><div class="ws-notice">' + (o.it.head ? '<span class="nh">' + esc(o.it.head) + "</span>" : "") +
        (o.it.title ? '<span class="nt">' + esc(o.it.title) + "</span>" : "") + pic(o.it.image) + esc(o.it.text || "").replace(/\n/g, "<br>") + "</div>" +
        opts(o.it.options, o.it.answer, oo(o.it), show, true, true) + why(o.it.explain, show && O.explain) + "</div></li>").join("") + "</ol>";
      x.key = () => keyList(ord.map((o, k) => [start + k, LETTERS[oo(o.it).indexOf(o.it.answer)], o.it.explain]));
      return x;
    }
    if (T === "mc-reading") {
      const start = S.startAt || 1;
      const P = spread(S.questions), oo = (q) => ordOf(P, q);
      x.count = S.questions.length;
      x.html = (show) => intro + ttl + sub + '<div class="ws-text">' + paras(esc(S.text)) + "</div>" +
        '<ol class="ws-qs">' + S.questions.map((q, k) => '<li><span class="ws-n">' + (start + k) + '</span><div class="ws-body"><p>' + esc(q.q) + "</p>" +
          opts(q.options, q.answer, oo(q), show, true, true) + why(q.explain, show && O.explain) + "</div></li>").join("") + "</ol>";
      x.key = () => keyList(S.questions.map((q, k) => [start + k, LETTERS[oo(q).indexOf(q.answer)], q.explain]));
      return x;
    }
    if (T === "matching") {
      const start = S.startAt || 1;
      const qs = S.questions.map((q, i) => ({ q, i })), ord = v ? mixed(qs.length, seed("q" + n)).map((k) => qs[k]) : qs;
      x.count = ord.length;
      x.html = (show) => intro + ttl + S.sections.map((s) => '<div class="ws-section"><p class="ws-sec-h"><b>' + esc(s.label) + "</b>" + (s.title ? " " + esc(s.title) : "") + "</p>" + pic(s.image) + (s.text ? paras(esc(s.text)) : "") + "</div>").join("") +
        (S.questionsIntro ? '<p class="ws-inst"><b>' + esc(S.questionsIntro) + "</b></p>" : "") +
        '<ol class="ws-qs ws-match">' + ord.map((o, k) => '<li><span class="ws-n">' + (start + k) + '</span><div class="ws-body"><p>' + esc(o.q.q) + ' <span class="ws-box">' + (show ? esc(o.q.answer) : "") + "</span></p>" +
          why(o.q.explain, show && O.explain) + "</div></li>").join("") + "</ol>";
      x.key = () => keyList(ord.map((o, k) => [start + k, o.q.answer, o.q.explain]));
      return x;
    }
    if (T === "gapped") {
      const labels = Object.keys(S.paragraphs).sort();
      const newL = {};
      (v ? mixed(labels.length, seed("g" + n)) : labels.map((_, k) => k)).forEach((k, i) => { newL[labels[k]] = LETTERS[i]; });
      const byNew = labels.slice().sort((a, b) => newL[a].localeCompare(newL[b]));
      const nums = Object.keys(S.answers).map(Number).sort((a, b) => a - b);
      x.count = nums.length;
      const text = (show) => paras(esc(S.text).replace(/\[\[(\d+)\]\]/g, (m, d) => '<span class="ws-gl"><b>' + d + "</b>" + blank(newL[S.answers[d]] || "", show, 4) + "</span>"));
      x.html = (show) => intro + ttl + sub + '<div class="ws-text">' + text(show) + "</div>" +
        '<div class="ws-removed">' + byNew.map((l) => "<p><b>" + newL[l] + "</b> " + esc(S.paragraphs[l]) + "</p>").join("") + "</div>" +
        (show && O.explain ? '<ul class="ws-whys">' + nums.map((d) => "<li><b>" + d + " " + newL[S.answers[d]] + "</b> " + esc((S.explain || {})[d] || "") + "</li>").join("") + "</ul>" : "");
      x.key = () => keyList(nums.map((d) => [d, newL[S.answers[d]], (S.explain || {})[d]]).concat(S.extra && O.explain ? [["", "Not used: " + S.extra.label.replace(/[A-J]/g, (l) => newL[l] || l), S.extra.explain]] : []));
      return x;
    }
    if (T === "mc-cloze" || T === "open-cloze" || T === "word-form") {
      const nums = (S.text.match(/\[(\d+)\]/g) || []).map((m) => +m.slice(1, -1));
      const ask = nums.filter((d) => d !== 0);
      const right = (g) => (g.options ? g.options[g.answer] : (g.answers || [""])[0]);
      const P = T === "mc-cloze" ? spread(ask.map((d) => S.gaps[d])) : new Map(), oo = (d) => ordOf(P, S.gaps[d]);
      x.count = ask.length;
      const inst = { "mc-cloze": "For each question, choose the correct answer (A, B, C or D). There is an example at the beginning (0).",
        "open-cloze": "For each question, write the correct answer. Write one word in each gap. There is an example at the beginning (0).",
        "word-form": "Use the word given in capitals to form a word that fits in the gap. There is an example at the beginning (0)." }[T];
      const text = (show) => paras(esc(S.text).replace(/\[(\d+)\]/g, (m, d) => {
        const g = S.gaps[d] || {}, ex = +d === 0;
        const stem = T === "word-form" && g.stem ? ' <span class="ws-stem">' + esc(g.stem) + "</span>" : "";
        const b = ex ? '<span class="ws-blank ws-ex" style="width:' + width(right(g)) + 'em">' + esc(right(g)) + "</span>" : T === "mc-cloze" ? blank(right(g), show, 6) : blank(right(g), show);
        return '<span class="ws-gl"><b>' + d + "</b>" + b + "</span>" + stem;
      }));
      x.html = (show) => '<p class="ws-inst">' + esc(S.intro || inst) + "</p>" + ttl + '<div class="ws-text">' + text(show) + "</div>" +
        (T === "mc-cloze" ? '<table class="ws-grid">' + ask.map((d) => { const g = S.gaps[d]; return "<tr><th>" + d + "</th>" + oo(d).map((k, i) =>
          '<td class="' + (show && k === g.answer ? "right" : "") + '"><i>' + LETTERS[i] + "</i> " + esc(g.options[k]) + "</td>").join("") + "</tr>"; }).join("") + "</table>" : "") +
        (show && O.explain ? '<ul class="ws-whys">' + ask.map((d) => "<li><b>" + d + " " + esc(right(S.gaps[d])) + "</b> " + esc(S.gaps[d].explain || "") + "</li>").join("") + "</ul>" : "");
      x.key = () => keyList(ask.map((d) => { const g = S.gaps[d]; return [d, (g.options ? LETTERS[oo(d).indexOf(g.answer)] + " " : "") + right(g) + (g.answers && g.answers.length > 1 ? " (also: " + g.answers.slice(1, 4).join(" / ") + ")" : ""), g.explain]; }));
      return x;
    }
    if (T === "writing") {
      const words = S.max ? S.min + "–" + S.max : S.min ? S.min + " or more" : "";
      const lines = Math.max(8, Math.min(34, Math.round((S.max || S.min || 120) / 9) + 4));
      x.count = 0; x.marks = 20;
      const task = S.taskHTML || paras(esc(S.task).replace(/\n/g, "<br>"));
      const model = S.modelHTML ? '<p class="ws-inst">One good answer (the site’s model answer):</p><div class="ws-text ws-model">' + S.modelHTML + "</div>" : "";
      x.html = (show) => (S.intro ? '<p class="ws-inst">' + esc(S.intro) + "</p>" : "") + '<div class="ws-task">' + task + "</div>" +
        (words ? '<p class="ws-inst">Write ' + words + " words.</p>" : "") +
        (show ? model + '<table class="ws-mark"><tr><th>Content</th><th>Communicative achievement</th><th>Organisation</th><th>Language</th><th>Total</th></tr><tr><td>/5</td><td>/5</td><td>/5</td><td>/5</td><td>/20</td></tr></table>' : "") +
        (show ? "" : '<div class="ws-lines" style="height:' + lines * 9 + 'mm"></div>' +
        '<p class="ws-words">Number of words: <span class="ws-blank" style="width:4em"></span></p>' +
        (S.checks && S.checks.length ? '<div class="ws-checks"><b>Before you finish, check:</b>' + S.checks.map((c) => "<span>☐ " + esc(c) + "</span>").join("") + "</div>" : "") +
        '<table class="ws-mark"><tr><th>Content</th><th>Communicative achievement</th><th>Organisation</th><th>Language</th><th>Total</th></tr><tr><td>/5</td><td>/5</td><td>/5</td><td>/5</td><td>/20</td></tr></table>' +
        '<p class="ws-comment">Teacher’s comment:</p><div class="ws-lines short"></div>');
      x.key = () => model || '<p class="ws-inst">Marked by the teacher with the four criteria (0–5 each).</p>';
      return x;
    }
    x.html = () => '<p class="ws-inst">This kind of exercise can’t be printed. Open it on the site.</p>';
    return x;
  }
  /* The key as a compact grid (number and answer), or one line each with the explanation. */
  function keyList(rows) {
    if (O.explain) return '<ol class="ws-key wide">' + rows.map(([n, a, e]) => "<li><b>" + esc(n) + "</b> " + esc(a) + (e ? ' <span class="ws-why">' + esc(e) + "</span>" : "") + "</li>").join("") + "</ol>";
    return '<ol class="ws-key">' + rows.map(([n, a]) => "<li><b>" + esc(n) + "</b> " + esc(a) + "</li>").join("") + "</ol>";
  }

  /* ---------- the document ---------- */
  let loaded = [];          // [{it, meta, S, S0, meta0} | {it, error}]: S and meta with the names changed, S0 and meta0 as loaded
  let RC = [];              // how many times each change was made
  function applyR() {
    RC = W.r.map(() => 0);
    loaded.forEach((L) => {
      if (L.error) return;
      let v = { S: L.S0, t: L.meta0.title || "" };
      W.r.forEach((p, k) => { const x = window.fpSetCopy.replace(v, [p], W.rw, W.rc); v = x.value; RC[k] += x.count; });
      L.S = v.S;
      L.meta = Object.assign({}, L.meta0, { title: v.t });
    });
  }
  function qr(url) {
    if (!O.qr || !window.fpQRsvg) return "";
    try { return '<div class="ws-qr">' + window.fpQRsvg(url, 72) + "<span>Do it online</span></div>"; } catch (e) { return ""; }
  }
  function sheet(v, mode) {
    const show = mode !== "student";
    const blocks = loaded.map((L, i) => {
      if (L.error) return { html: '<section class="ws-set"><p class="ws-inst">Set ' + (i + 1) + " couldn’t be loaded (" + esc(L.it.page) + ").</p></section>", count: 0 };
      const b = build(L.S, L.meta, i, v);
      const title = L.S.title || L.meta.title || "Writing";
      const same = loaded.length === 1 && (W.title || defaultTitle()) === title;
      const head = '<header class="ws-set-h"><div>' + (same ? "" : "<h2>" + (loaded.length > 1 ? (i + 1) + ". " : "") + esc(title) + "</h2>") +
        '<p class="ws-src">' + esc(L.S.src || L.meta.src || "") + "</p></div>" + (mode === "student" ? qr(L.meta.url) : "") + "</header>";
      return { html: '<section class="ws-set' + (L.S.type === "writing" && i > 0 ? " ws-writing" : "") + '">' + head + b.html(show) + "</section>", count: b.count, marks: b.marks || 0, b, title };
    });
    const total = blocks.reduce((n, b) => n + b.count + (b.marks || 0), 0);
    const ver = O.versions > 1 ? "Version " + "AB"[v] : "";
    const label = mode === "teacher" ? "Teacher’s copy" + (ver ? " · " + ver : "") : ver;
    const top = '<div class="ws-top"><div class="ws-brand"><img src="' + ROOT + 'fp-icon.svg?v=2" alt="" width="22" height="22"> Future Perfect English</div>' + (label ? '<div class="ws-ver">' + esc(label) + "</div>" : "") + "</div>" +
      '<h2 class="ws-title">' + esc(W.title || defaultTitle()) + "</h2>" +
      (O.head && mode === "student" ? '<div class="ws-head"><span>Name <i style="width:16em"></i></span><span>Class <i style="width:6em"></i></span><span>Date <i style="width:6em"></i></span>' +
        (total ? '<span>Score <i style="width:3em"></i> / ' + total + "</span>" : "") + "</div>" : "");
    return '<article class="ws-page ' + mode + '">' + top + blocks.map((b) => b.html).join("") + '<p class="ws-foot">futureperfectenglish.com' + (ver ? " · " + ver : "") + "</p></article>";
  }
  function keyPage(v) {
    const ver = O.versions > 1 ? " · Version " + "AB"[v] : "";
    return '<article class="ws-page key"><div class="ws-top"><div class="ws-brand"><img src="' + ROOT + 'fp-icon.svg?v=2" alt="" width="22" height="22"> Future Perfect English</div><div class="ws-ver">Answer key' + esc(ver) + "</div></div>" +
      '<h2 class="ws-title">' + esc(W.title || defaultTitle()) + "</h2>" +
      loaded.map((L, i) => L.error ? "" : '<section class="ws-set"><header class="ws-set-h"><div><h2>' + (loaded.length > 1 ? (i + 1) + ". " : "") + esc(L.S.title || L.meta.title || "") + "</h2></div></header>" +
        build(L.S, L.meta, i, v).key() + "</section>").join("") +
      '<p class="ws-foot">futureperfectenglish.com' + esc(ver) + "</p></article>";
  }
  const defaultTitle = () => loaded.length === 1 && !loaded[0].error ? (loaded[0].S.title || loaded[0].meta.title || "Worksheet") : "Worksheet";
  function render() {
    document.documentElement.style.setProperty("--ws-size", O.size === "large" ? "13.5pt" : "11pt");
    if (!W.items.length) { out.innerHTML = '<p class="ws-empty">Add sets above to make a worksheet.</p>'; const pt = $("#ws-print-top"); if (pt) pt.disabled = $("#ws-print").disabled = true; return; }
    const vs = O.versions > 1 ? [0, 1] : [0];
    let html = vs.map((v) => sheet(v, "student")).join("");
    if (O.key === "page") html += vs.map((v) => keyPage(v)).join("");
    if (O.key === "copy") html += vs.map((v) => sheet(v, "teacher")).join("");
    out.innerHTML = html;
    const pr = $("#ws-print"), pt = $("#ws-print-top"), ti = $("#ws-title");
    if (pr) pr.disabled = pt.disabled = loaded.every((L) => L.error);
    if (ti) ti.placeholder = defaultTitle();
  }
  let loading = 0;
  function reload() {
    const mine = ++loading;
    out.innerHTML = W.items.length ? '<p class="ws-empty">Making the worksheet…</p>' : "";
    return Promise.all(W.items.map((it) => load(it).then((r) => Object.assign({ it }, r), () => ({ it, error: true })))).then((list) => {
      if (mine !== loading) return;
      loaded = list.map((L) => (L.error ? L : Object.assign(L, { S0: L.S, meta0: L.meta })));
      applyR();
      render();
      drawList();
      drawNames();
      document.title = (W.title || defaultTitle()) + " · Worksheet · Future Perfect English";
    });
  }

  /* Print once the pictures are in (at most 4 seconds). */
  function printNow() {
    const imgs = Array.from(out.querySelectorAll("img")).filter((im) => !im.complete);
    if (!imgs.length) { window.print(); return; }
    Promise.race([Promise.all(imgs.map((im) => new Promise((ok) => { im.addEventListener("load", ok, { once: true }); im.addEventListener("error", ok, { once: true }); }))),
      new Promise((ok) => setTimeout(ok, 4000))]).then(() => window.print());
  }

  /* ---------- the builder (on screen only) ---------- */
  function drawPanel() {
    app.innerHTML =
      '<div class="ws-topbar"><button type="button" id="ws-print-top">Print or save as PDF</button><a href="#ws-doc" id="ws-jump">See the preview</a></div>' +
      '<div class="ws-panel">' +
      '<div class="ws-col"><h2>Sets on this worksheet</h2><ol id="ws-list" class="ws-list"></ol>' +
      '<p class="small-note ws-edit-note">To change names, sentences or answers, or to add questions, use <b>Edit a copy</b>: it makes a copy that is yours, opens it in the set editor, and puts it on this worksheet. Come back here and the worksheet shows your changes.</p>' +
      '<div class="ws-row"><button type="button" class="secondary small" id="ws-own">Write your own questions</button></div>' +
      '<p class="move-msg" id="ws-emsg" aria-live="polite"></p>' +
      '<details class="ws-add ws-rn" id="ws-rn"' + (W.r.length ? " open" : "") + '><summary>Change a name in the whole worksheet</summary>' +
      '<p class="small-note">In every set on this worksheet, and in the answer key. Only on this worksheet: the sets themselves don’t change.</p>' +
      '<div id="ws-names" class="ws-names"></div>' +
      '<form id="ws-rform" class="ws-row ws-rrow"><input class="text-in" id="ws-rf" maxlength="60" placeholder="Change… (e.g. Ana)" aria-label="The name or word to change" autocomplete="off">' +
      '<span aria-hidden="true">→</span><input class="text-in" id="ws-rt" maxlength="60" placeholder="to… (e.g. Maria)" aria-label="The new name or word" autocomplete="off">' +
      '<button type="submit" class="secondary small">Change</button></form>' +
      '<div class="ws-ropts"><label><input type="checkbox" id="ws-rw"' + (W.rw ? " checked" : "") + '> Whole words only</label> <label><input type="checkbox" id="ws-rc"' + (W.rc ? " checked" : "") + '> Capital letters must match</label></div>' +
      '<p class="move-msg" id="ws-rmsg" aria-live="polite"></p><ul id="ws-rlist" class="ws-rlist"></ul></details>' +
      '<details class="ws-add" id="ws-add"' + (W.items.length ? "" : " open") + '><summary>Add sets</summary>' +
      '<div class="ws-row"><select id="ws-lv" aria-label="Level"></select><select id="ws-pg" aria-label="Exercise"></select></div><div id="ws-sets" class="ws-sets"></div>' +
      '<button type="button" class="secondary small" id="ws-addbtn">Add the sets I ticked</button></details></div>' +
      '<div class="ws-col"><h2>Options</h2>' +
      '<label class="field-label" for="ws-title">Title</label><input class="text-in" id="ws-title" maxlength="120" placeholder="Worksheet">' +
      '<fieldset><legend class="field-label">Answers</legend>' +
      [["none", "No answers"], ["page", "Answer key on its own page"], ["copy", "Teacher’s copy: the answers written in"]].map(([k, l]) => '<label><input type="radio" name="ws-key" value="' + k + '"' + (O.key === k ? " checked" : "") + "> " + l + "</label>").join("") +
      '<label><input type="checkbox" id="ws-explain"' + (O.explain ? " checked" : "") + "> With the explanations</label></fieldset>" +
      '<fieldset><legend class="field-label">Versions</legend><label><input type="radio" name="ws-ver" value="1"' + (O.versions > 1 ? "" : " checked") + "> One version</label>" +
      '<label><input type="radio" name="ws-ver" value="2"' + (O.versions > 1 ? " checked" : "") + "> Version A and Version B (questions and options in another order, so neighbours can’t copy)</label></fieldset>" +
      '<fieldset><legend class="field-label">On the sheet</legend><label><input type="checkbox" id="ws-head"' + (O.head ? " checked" : "") + "> Name, class, date and score</label>" +
      '<label><input type="checkbox" id="ws-qr"' + (O.qr ? " checked" : "") + "> QR code to do each set online</label>" +
      '<label><input type="checkbox" id="ws-large"' + (O.size === "large" ? " checked" : "") + "> Large text</label></fieldset>" +
      '<div class="ws-actions"><button type="button" id="ws-print">Print or save as PDF</button><button type="button" class="secondary" id="ws-share">Copy the link to this worksheet</button></div>' +
      '<p class="small-note" id="ws-msg" aria-live="polite">The preview below is what prints. In the print window, choose “Save as PDF” to keep a file.</p></div></div>';
    $("#ws-title").value = W.title;
    $("#ws-title").addEventListener("input", (e) => { W.title = e.target.value.trim(); writeHash(); render(); });
    app.addEventListener("change", (e) => {
      const t = e.target;
      if (t.id === "ws-rw" || t.id === "ws-rc") { W[t.id.slice(3)] = t.checked; changed(); return; }
      if (t.name === "ws-key") O.key = t.value;
      else if (t.name === "ws-ver") O.versions = +t.value;
      else if (t.id === "ws-explain") O.explain = t.checked;
      else if (t.id === "ws-head") O.head = t.checked;
      else if (t.id === "ws-qr") O.qr = t.checked;
      else if (t.id === "ws-large") O.size = t.checked ? "large" : "normal";
      else return;
      saveO(); render();
    });
    $("#ws-print").addEventListener("click", printNow);
    $("#ws-print-top").addEventListener("click", printNow);
    $("#ws-jump").addEventListener("click", (e) => { e.preventDefault(); out.scrollIntoView({ behavior: "smooth" }); });
    $("#ws-share").addEventListener("click", () => {
      const link = location.href;
      const done = () => { $("#ws-msg").textContent = "✓ Link copied: it opens this worksheet with the same sets."; };
      if (navigator.clipboard) navigator.clipboard.writeText(link).then(done, () => window.prompt("Copy this link:", link)); else window.prompt("Copy this link:", link);
    });
    $("#ws-own").addEventListener("click", () => ownSet());
    $("#ws-rform").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = $("#ws-rf").value.trim(), t = $("#ws-rt").value.trim(), m = $("#ws-rmsg");
      m.className = "move-msg bad";
      if (!f) { m.textContent = "Write the name or word to change."; $("#ws-rf").focus(); return; }
      if (!t) { m.textContent = "Write the new name or word."; $("#ws-rt").focus(); return; }
      if (/^[\d\s\[\]]+$/.test(f)) { m.textContent = "Numbers can’t be changed here: they number the questions."; return; }
      const k = W.r.findIndex((p) => p[0].toLowerCase() === f.toLowerCase());
      if (k >= 0) W.r[k] = [f, t]; else if (W.r.length < 20) W.r.push([f, t]); else { m.textContent = "That’s 20 changes already: remove one first."; return; }
      $("#ws-rf").value = $("#ws-rt").value = "";
      changed();
      const n = RC[k >= 0 ? k : W.r.length - 1];
      m.className = "move-msg " + (n ? "ok" : "bad");
      m.textContent = n ? "✓ " + f + " → " + t + ": changed " + n + (n === 1 ? " time." : " times.") : "“" + f + "” isn’t on this worksheet" + (W.rw ? " as a whole word" : "") + ". Check the spelling.";
    });
    $("#ws-rn").addEventListener("click", (e) => {
      const c = e.target.closest("[data-name]"), x = e.target.closest("[data-r-rm]");
      if (c) { $("#ws-rf").value = c.dataset.name; $("#ws-rt").focus(); }
      if (x) { W.r.splice(+x.dataset.rRm, 1); $("#ws-rmsg").textContent = ""; changed(); }
    });
    $("#ws-list").addEventListener("click", (e) => {
      const b = e.target.closest("[data-mv]");
      if (!b) return;
      const i = +b.closest("li").dataset.i, act = b.dataset.mv;
      if (act === "copy") { editCopy(i); return; }
      if (act === "rm") W.items.splice(i, 1);
      else { const j = act === "up" ? i - 1 : i + 1; if (j < 0 || j >= W.items.length) return; [W.items[i], W.items[j]] = [W.items[j], W.items[i]]; }
      writeHash(); reload();
    });
    picker();
  }
  /* The names change: the sets are drawn again from the loaded data (nothing is loaded again). */
  function changed() { writeHash(); applyR(); render(); drawList(); drawNames(); }
  function drawNames() {
    const box = $("#ws-names"), ul = $("#ws-rlist");
    if (!box) return;
    const ok = loaded.filter((L) => !L.error);
    const to = new Set(W.r.map((p) => p[1].toLowerCase()));
    const found = ok.length ? window.fpSetCopy.names(ok.map((L) => ({ S: L.S, t: L.meta.title }))).filter((w) => !to.has(w.toLowerCase())).slice(0, 16) : [];
    box.innerHTML = found.length ? '<span class="small-note">Names in these sets (choose one):</span> ' + found.map((w) => '<button type="button" class="ws-chip" data-name="' + esc(w) + '">' + esc(w) + "</button>").join("")
      : ok.length ? '<span class="small-note">No names found in these sets: you can still change any word.</span>' : "";
    ul.innerHTML = W.r.map((p, k) => "<li><b>" + esc(p[0]) + '</b> <span aria-hidden="true">→</span><span class="sr-only">changed to</span> <b>' + esc(p[1]) + '</b> <span class="ct-meta">' +
      (RC[k] ? RC[k] + (RC[k] === 1 ? " change" : " changes") : "not found") + '</span> <button type="button" class="secondary small" data-r-rm="' + k + '" aria-label="Undo: ' + esc(p[0]) + " → " + esc(p[1]) + '">✕</button></li>').join("");
  }
  function drawList() {
    const ul = $("#ws-list");
    if (!ul) return;
    ul.innerHTML = W.items.length ? W.items.map((it, i) => {
      const L = loaded.find((x) => x.it === it);
      const name = L && !L.error ? (L.S.title || L.meta.title || "") + ' <span class="ct-meta">' + esc(L.S.src || L.meta.src || "") + "</span>" : esc(it.page + " · set " + it.set);
      const custom = it.page.indexOf("/custom/") === 0;
      const edit = custom ? (L && L.meta && L.meta.mine ? '<a class="btn secondary small" href="' + ROOT + "teach/#set/" + esc(it.page.slice(8)) + '" target="_blank" rel="noopener">Edit</a>' : "")
        : L && !L.error ? '<button type="button" class="secondary small" data-mv="copy" title="Make your own copy of this set, to change names, sentences and answers, or add questions">Edit a copy</button>' : "";
      return '<li data-i="' + i + '"><span class="ws-li"><b class="ws-li-n">' + (i + 1) + ".</b> " + name + "</span>" +
        '<span class="ws-li-acts">' + edit + '<button type="button" class="secondary small" data-mv="up" aria-label="Move up"' + (i ? "" : " disabled") + ">↑</button>" +
        '<button type="button" class="secondary small" data-mv="down" aria-label="Move down"' + (i < W.items.length - 1 ? "" : " disabled") + ">↓</button>" +
        '<button type="button" class="secondary small" data-mv="rm" aria-label="Remove">✕</button></span></li>';
    }).join("") : '<li class="small-note">No sets yet: add some below.</li>';
  }
  function picker() {
    Promise.all([loadCatalogue(), fetch("/api/sets", { credentials: "same-origin", cache: "no-store" }).then((r) => (r.ok ? r.json() : { sets: [] }), () => ({ sets: [] }))]).then(([site, mine]) => {
      const own = (mine.sets || []).map((x) => ({ l: "My sets", f: "/custom/" + x.id, k: "My sets", t: x.title, s: [x.kind === "write" ? "The writing task" : "The whole set"], mine: true }));
      const cat = own.concat(site.filter((e) => PRINTABLE.includes(e.y) && e.s));
      const levels = Array.from(new Set(cat.map((e) => e.l)));
      const lv = $("#ws-lv"), pg = $("#ws-pg"), sets = $("#ws-sets");
      if (!lv) return;
      const want = W.items[0] ? levelOf(W.items[0].page) : "";
      lv.innerHTML = levels.map((l) => "<option" + (l === want ? " selected" : "") + ">" + esc(l) + "</option>").join("");
      const pages = () => {
        let last = "";
        pg.innerHTML = cat.map((e, k) => {
          if (e.l !== lv.value) return "";
          const g = e.mine ? "" : e.k.replace(/, Part \d+$/, "").replace(/^Reading and Use of English, /, "");
          const og = g !== last ? (last ? "</optgroup>" : "") + '<optgroup label="' + esc(g || "My sets") + '">' : "";
          last = g || "My sets";
          return og + '<option value="' + k + '">' + esc((e.k && /Part \d+$/.test(e.k) ? e.k.match(/Part \d+$/)[0] + ": " : "") + e.t) + "</option>";
        }).join("") + (last ? "</optgroup>" : "");
        list();
      };
      const list = () => {
        const e = cat[+pg.value];
        sets.innerHTML = !e ? "" : e.s.map((t, i) => '<label><input type="checkbox" value="' + (i + 1) + '"> ' + esc(e.mine || e.y === "writing" ? t : "Set " + (i + 1) + (t !== "Set " + (i + 1) ? ": " + t : "")) + "</label>").join("");
      };
      lv.addEventListener("change", pages); pg.addEventListener("change", list);
      $("#ws-addbtn").addEventListener("click", () => {
        const e = cat[+pg.value];
        if (!e) return;
        const ticked = Array.from(sets.querySelectorAll("input:checked")).map((x) => +x.value);
        if (!ticked.length) { $("#ws-msg").textContent = "Tick at least one set first."; return; }
        ticked.forEach((set) => { if (W.items.length < 30 && !W.items.some((it) => it.page === e.f && it.set === set)) W.items.push({ page: e.f, set }); });
        sets.querySelectorAll("input").forEach((x) => { x.checked = false; });
        writeHash(); reload();
      });
      pages();
    });
  }

  /* ---------- your own copy to edit (teacher area: the set editor) ---------- */
  let me = null;
  const signedIn = () => me ? Promise.resolve(me) : fetch("/api/me", { credentials: "same-origin", cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => (me = d && d.teacher ? d.teacher : null), () => null);
  function post(path, body) {
    return fetch(path, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json().then((d) => { d.status = r.status; return d; }));
  }
  const emsg = (t, kind) => { const m = $("#ws-emsg"); if (m) { m.className = "move-msg " + (kind || ""); m.innerHTML = t; } };
  const NEED = 'Sign in to the <a href="' + ROOT + 'teach/" target="_blank" rel="noopener">teacher area</a> (free) to make your own copies, then try again.';
  /* A new set of the teacher's own (empty, or a copy), put on the worksheet in place of index i (or at the end), and
     opened in the set editor in a new tab (opened at once, so the browser doesn't block it). */
  function makeSet(body, i, label) {
    const tab = window.open("about:blank", "_blank");
    return signedIn().then((t) => {
      if (!t) { if (tab) tab.close(); emsg(NEED, "bad"); return; }
      emsg(label + "…");
      return post("/api/sets", { title: body.title, level: body.level }).then((c) => {
        if (!c.set) throw new Error(c.error || "create");
        if (!body.items) return c.set.id;
        return post("/api/sets/" + c.set.id, body).then((sv) => { if (!sv.saved) throw new Error(sv.error || "save"); return c.set.id; });
      }).then((id) => {
        const it = { page: "/custom/" + id, set: 1 };
        if (i == null) W.items.push(it); else W.items[i] = it;
        writeHash(); reload();
        if (tab) tab.location = ROOT + "teach/#set/" + id; else window.open(ROOT + "teach/#set/" + id, "_blank");
        emsg("✓ Your copy is open in the set editor, in another tab. Change what you like; it saves by itself. Back here, the worksheet shows your changes.", "ok");
      });
    }).catch(() => { if (tab) tab.close(); emsg("That didn’t work. Please try again.", "bad"); });
  }
  function editCopy(i) {
    const L = loaded.find((x) => x.it === W.items[i]);
    if (!L || L.error) return;
    const body = window.fpSetCopy.fromSite(L.S, { page: L.it.page, set: L.it.set, label: L.S.src || L.meta.src || "", level: L.meta.level, title: L.S.title || L.meta.title });
    if (!body) { emsg("This kind of set can’t be copied.", "bad"); return; }
    delete body.skipped;
    makeSet(body, i, W.r.length ? "Making your copy, with the names changed" : "Making your copy");
  }
  function ownSet() {
    const lv = W.items.length ? levelOf(W.items[0].page) : "";
    makeSet({ title: "My questions", level: lv }, null, "Making a new set");
  }
  /* Back from the set editor: the teacher's sets are read again, so the worksheet shows the changes. */
  function fresh() {
    if (!W.items.some((it) => it.page.indexOf("/custom/") === 0)) return;
    Object.keys(cache).forEach((k) => { if (k.indexOf("/api/sets/") === 0) delete cache[k]; });
    reload();
  }
  window.addEventListener("focus", fresh);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") fresh(); });

  readHash();
  drawPanel();
  reload();
  window.addEventListener("hashchange", () => { readHash(); drawPanel(); reload(); });
})();
