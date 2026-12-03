/* A set of the site's exercises (window.SETS[n] in a data file, or a task on a writing page) as a teacher's own set
   (the shapes api/sets.js keeps), so the teacher can change it in the set editor: names, sentences, answers, more
   questions. Used by the worksheet builder ("Edit a copy") and the teacher area ("Copy a set from the site").
   window.fpSetCopy.fromSite(S, {page, set, label, level, title}) → {title, level, intro, items, skipped} or null.
   Also: toData (a teacher's set in the data's shape), replace (find and replace in a set: the worksheet's "change a name"
   and the set editor's find and replace), names (the names in a set, to suggest), spread (the right answers spread over
   the letters, for the class screen and worksheets). */
(function () {
  "use strict";
  const LV = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const one = (s) => typeof s === "string" && s.split(/_{3,}/).length === 2;
  /* The text of a writing task (HTML from the writing page) as plain text with paragraphs and bullet points. */
  function plain(html) {
    const d = document.createElement("div");
    d.innerHTML = html;
    d.querySelectorAll("li").forEach((li) => li.insertAdjacentText("afterbegin", "• "));
    d.querySelectorAll("p, div, ul, ol, li, br").forEach((el) => el.insertAdjacentText("afterend", el.tagName === "LI" || el.tagName === "BR" ? "\n" : "\n\n"));
    return d.textContent.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }
  function fromSite(S, m) {
    if (!S) return null;
    const src = { page: m.page, set: m.set, label: m.label || "" };
    const base = { title: (m.title || S.textTitle || "My set").slice(0, 120), level: LV.includes(m.level) ? m.level : "", intro: (S.intro || "").slice(0, 1500), items: [], skipped: 0 };
    const T = S.type;
    if (T === "sentences" || T === "mixed") {
      (S.items || []).forEach((it) => {
        if (it.kind === "kwt" || it.first) base.items.push({ kind: "kwt", first: it.first, key: it.key, before: it.before || "", after: it.after || "", answers: it.answers.slice(0, 12), explain: it.explain || "", src });
        else if (!one(it.s)) base.skipped++;
        else if (it.options) base.items.push({ kind: "mc", s: it.s, options: it.options.slice(0, 6), answer: it.answer, explain: it.explain || "", src });
        else base.items.push({ kind: "gap", s: it.s, answers: (it.answers || []).slice(0, 12), explain: it.explain || "", src });
      });
      if (S.bank) base.intro = (base.intro + (base.intro ? "\n\n" : "") + "Words: " + [].concat(S.bank).join(", ")).slice(0, 1500);
    } else if (T === "kwt") {
      base.items = S.items.map((it) => ({ kind: "kwt", first: it.first, key: it.key, before: it.before || "", after: it.after || "", answers: it.answers.slice(0, 12), explain: it.explain || "", src }));
    } else if (T === "mc-cloze" || T === "open-cloze" || T === "word-form") {
      base.items = [{ kind: "text", type: T, title: S.textTitle || "", text: S.text, gaps: S.gaps }];
    } else if (T === "mc-texts") {
      base.items = S.items.map((it) => ({ kind: "notice", title: it.title || "", head: it.head || "", text: it.text, options: it.options, answer: it.answer, explain: it.explain || "" }));
    } else if (T === "mc-reading") {
      base.items = [{ kind: "reading", title: S.textTitle || "", sub: S.textSub || "", text: S.text, start: S.startAt || 1, questions: S.questions }];
    } else if (T === "matching") {
      base.items = [{ kind: "matching", title: S.textTitle || "", start: S.startAt || 1, questionsIntro: S.questionsIntro || "", sections: S.sections.map((x) => ({ title: x.title || "", text: x.text })), questions: S.questions }];
    } else if (T === "gapped") {
      base.items = [{ kind: "gapped", title: S.textTitle || "", sub: S.textSub || "", text: S.text, paragraphs: S.paragraphs, answers: S.answers, explain: S.explain || {}, extra: S.extra || null }];
    } else if (T === "writing") {
      base.items = [{ kind: "write", task: S.task || plain(S.taskHTML || ""), min: S.min || 0, max: S.max || 0, checks: S.checks || [] }];
    } else return null;
    return base;
  }
  /* A task on a writing page (its HTML): the task card, the number of words, the checklist and the model answer. */
  function writingTask(html, n, level) {
    const d = new DOMParser().parseFromString(html, "text/html");
    const task = d.querySelectorAll(".task[data-id]")[n - 1];
    if (!task) throw new Error("set");
    let card = task.previousElementSibling;
    while (card && !card.classList.contains("card")) card = card.previousElementSibling;
    const sec = task.closest(".tabpanel"), tab = sec && d.querySelector('.tabs [data-tab="' + sec.id + '"]');
    let h2 = null;
    for (let el = (sec || task).previousElementSibling; el; el = el.previousElementSibling) if (el.tagName === "H2") { h2 = el; break; }
    const part = h2 ? (h2.textContent.match(/^Part \d+/) || [h2.textContent.split("·")[0].trim()])[0] : "";
    let min = Number(task.dataset.min) || 0, max = Number(task.dataset.max) || 0;
    if (!min) { const m = html.match(/const MIN = (\d+), MAX = (\d+)/); if (m) { min = +m[1]; max = +m[2]; } }
    const model = sec && sec.querySelector(".model-text");
    if (card) card.querySelectorAll("button, script, input").forEach((x) => x.remove());
    return { type: "writing", title: [part, tab ? tab.textContent.trim() : ""].filter(Boolean).join(" · "), taskHTML: card ? card.innerHTML : "",
             min, max, checks: (task.dataset.checks || "").split("|").filter(Boolean), modelHTML: model ? model.innerHTML : "", src: level + " · Writing" };
  }
  /* A teacher's set (as the API gives it) in the site's own data shape, for worksheet.js, the class screen and reviews. */
  function toData(T) {
    const x = T.items[0] || {};
    if (x.kind === "write") return { type: "writing", task: x.task, min: x.min, max: x.max, checks: x.checks || [], intro: T.intro };
    if (x.kind === "text") return { type: x.type, textTitle: x.title, text: x.text, gaps: x.gaps, intro: T.intro };
    if (x.kind === "notice") return { type: "mc-texts", startAt: 1, items: T.items, intro: T.intro };
    if (x.kind === "reading") return { type: "mc-reading", textTitle: x.title, textSub: x.sub, text: x.text, questions: x.questions, startAt: x.start || 1, intro: T.intro };
    if (x.kind === "matching") return { type: "matching", textTitle: x.title, sections: x.sections, questionsIntro: x.questionsIntro, questions: x.questions, startAt: x.start || 1, allowUnused: true, intro: T.intro };
    if (x.kind === "gapped") return { type: "gapped", unit: "sentence", textTitle: x.title, textSub: x.sub, text: x.text, paragraphs: x.paragraphs, answers: x.answers, explain: x.explain || {}, extra: x.extra, intro: T.intro };
    return { type: "sentences", shuffle: true, intro: T.intro, items: T.items.map((q) => q.kind === "kwt" ? Object.assign({ kwt: true }, q) : q) };
  }
  /* Find and replace in a set (a teacher's set or the site's data shape): every piece of text, not the keys, letters given
     as answers, numbers, pictures or where a copied question came from. pairs: [[find, replace], …]; whole: whole words
     only; caseOn: capital letters must match. → {value (a changed copy), count} */
  const SKIP = { kind: 1, type: 1, src: 1, answer: 1, label: 1, start: 1, startAt: 1, pointsEach: 1, min: 1, max: 1, image: 1, unit: 1, shuffle: 1, allowUnused: 1, id: 1, stem: 1 };
  function replace(obj, pairs, whole, caseOn) {
    let count = 0;
    const rxs = pairs.filter((p) => p && p[0] && !/^[\d\s\[\]]+$/.test(p[0])).map(([f, r]) => [new RegExp((whole ? "(?<![\\p{L}\\p{N}])" : "") + f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + (whole ? "(?![\\p{L}\\p{N}])" : ""), "gu" + (caseOn ? "" : "i")), r]);
    const fix = (str) => rxs.reduce((t, [rx, r]) => t.replace(rx, () => { count++; return r; }), str);
    const fixHTML = (h) => {          // HTML (a writing task from its page): only the words, never the tags
      const t = document.createElement("template");
      t.innerHTML = h;
      const tw = document.createTreeWalker(t.content, NodeFilter.SHOW_TEXT);
      for (let n = tw.nextNode(); n; n = tw.nextNode()) n.nodeValue = fix(n.nodeValue);
      return t.innerHTML;
    };
    const walk = (v, key, kind) => {
      if (typeof v === "string") return SKIP[key] ? v : /HTML$/.test(key) ? fixHTML(v) : fix(v);
      if (Array.isArray(v)) return v.map((x) => walk(x, key, kind));
      if (v && typeof v === "object") {
        const o = {}, k2 = v.kind || v.type || kind;
        for (const k in v) o[k] = SKIP[k] || (k2 === "gapped" && k === "answers") ? v[k] : walk(v[k], k, k2);
        return o;
      }
      return v;
    };
    return { value: walk(obj, "", ""), count };
  }
  /* Names (and places) in a set: capitalised words that also appear in the middle of a sentence, most frequent first. */
  const COMMON = new Set(("I Im Ive Ill Id Mr Mrs Ms Dr OK TV UK US USA To From Subject Note Re Dear Hi Hello Love Thanks Please Mum Dad Sir Madam " +
    "All Most Some Of In On At For With By Every Each Many Much More Less Last Next First After Before During Only Just Also Even Still Car " +
    "Part Set Text Email Message Letter Story Article Review Essay Report Notice Question Questions Answer Example Task " +
    "Am Is Are Was Were Be Been Have Has Had Do Does Did Can Could Shall Should Will Would May Might Must Let Lets Use See Look Read Write " +
    "The A An This That These Those It Its He She We You They My Our Your His Her Their There Here What When Where Why How Who Which If But And So Or Not No Yes Then " +
    "Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December English").split(" "));
  function names(obj) {
    const seen = {};
    let short = false;          // a short title (a person's name over a text): its first word counts too
    const look = (str) => {
      const rx = /(^|[^\p{L}\p{N}'’])(\p{Lu}[\p{Ll}’']+)/gu;
      let m;
      while ((m = rx.exec(str))) {
        const w = m[2].replace(/['’]s$/, "").replace(/['’]+$/, ""), before = str.slice(0, m.index + m[1].length).trimEnd();
        const bare = w.replace(/['’]/g, "");
        if ((!before && !short) || /[.!?:;"“‘'(\n–—·|\/→-]$/.test(before) || COMMON.has(bare) || COMMON.has(bare.replace(/s$/, "")) || w.length < 2) continue;
        seen[w] = (seen[w] || 0) + 1;
      }
    };
    const walk = (v, key) => {
      if (typeof v === "string") { if (!SKIP[key]) { short = (key === "title" || key === "head") && v.split(/\s+/).length <= 3; look(/HTML$/.test(key) ? v.replace(/<[^>]*>/g, "\n").replace(/&[a-z#0-9]+;/gi, " ") : v); } return; }
      if (Array.isArray(v)) v.forEach((x) => walk(x, key));
      else if (v && typeof v === "object") for (const k in v) walk(v[k], k);
    };
    walk(obj, "");
    return Object.keys(seen).sort((a, b) => seen[b] - seen[a] || a.localeCompare(b));
  }
  /* Where the right answers go, over a whole set (the class screen and worksheets, which show letters): qs, the questions
     with options in the order shown → Map question → the order to show its options in. In each group of questions with
     the same number of options, each letter is right about as often as the others and never three times in a row; the
     wrong options are mixed too. The same seed gives the same orders every time. */
  function spread(qs, seed) {
    let h = 2166136261;
    for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    const r = () => {               // mulberry32
      h = (h + 0x6D2B79F5) >>> 0;
      let t = Math.imul(h ^ (h >>> 15), h | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const mix = (a) => { for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
    const out = new Map(), byK = new Map();
    for (const q of qs || []) {
      if (!q || !Array.isArray(q.options) || q.options.length < 2 || !(q.answer >= 0 && q.answer < q.options.length) || out.has(q)) continue;
      const k = q.options.length;
      if (!byK.has(k)) byK.set(k, []);
      byK.get(k).push(q);
      out.set(q, null);
    }
    const triple = (p) => p.some((x, i) => i > 1 && x === p[i - 1] && x === p[i - 2]);
    byK.forEach((list, k) => {
      let pos;
      for (let tries = 0; tries < 30; tries++) {
        const off = Math.floor(r() * k);
        pos = mix(list.map((_, i) => (i + off) % k));
        for (let i = 2; i < pos.length; i++) if (pos[i] === pos[i - 1] && pos[i] === pos[i - 2]) {
          const j = pos.findIndex((x, y) => y > i && x !== pos[i]);
          if (j > 0) [pos[i], pos[j]] = [pos[j], pos[i]];
        }
        if (!triple(pos)) break;
      }
      list.forEach((q, i) => {
        const o = mix(q.options.map((_, x) => x).filter((x) => x !== q.answer));
        o.splice(pos[i], 0, q.answer);
        out.set(q, o);
      });
    });
    return out;
  }

  window.fpSetCopy = { fromSite, plain, writingTask, toData, replace, names, spread };
})();
