/* The questions of a set, for the class-screen games (teach/live.js, teach/battle.js …): reads the set as the class
   screen does (teach/present.html: the site's data file, or the teacher's own set from the API) and makes one question
   per item, or per gap in a text. window.fpGameQs = { load(page, set) → Promise [S, title], build(S, page, set) → questions,
   esc }. Each question: {i, top(show): the screen's HTML above the options, options (in the order shown, the
   right answers spread over the letters as on the class screen: fpSetCopy.spread) or null for a typed answer, answer
   (the right option's place), right (the answer as text), also, explain, text (a gap in a text), phone: what the live
   quiz sends the API}. Needs teach/setcopy.js first. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function api(path) {
    return fetch(path, { credentials: "same-origin", cache: "no-store" }).then((r) => r.json().catch(() => ({})).then((d) => { d.status = r.status; return d; }));
  }
  /* ---------- the set → questions ----------
     Each question: {i, phone: what the API keeps and the phones show (with the answer), top(show): the screen above the
     options, options: in the order shown (or null for a typed answer), answer: the right option's place, right: the
     answer as text, also, explain}. */
  function build(S, page, setNo) {
    const qs = ["mc-cloze", "open-cloze", "word-form"].includes(S.type)
      ? (String(S.text || "").match(/\[(\d+)\]/g) || []).map((m) => +m.slice(1, -1)).filter((n) => n !== 0).map((n) => (S.gaps || {})[n])
      : (S.items || []);
    const ORD = window.fpSetCopy ? window.fpSetCopy.spread(qs, page + "|" + setNo) : new Map();
    const out = [];
    const withOpts = (it, base) => {
      const ix = ORD.get(it) || it.options.map((_, k) => k);
      const options = ix.map((k) => it.options[k]);
      const answer = ix.indexOf(it.answer);
      base.options = options; base.answer = answer; base.right = options[answer];
      base.phone = Object.assign(base.phone, { type: "mc", options, answer });
      return base;
    };
    const typed = (answers, base) => {
      answers = [].concat(answers || []).filter(Boolean);
      base.options = null; base.right = answers[0] || ""; base.also = answers.slice(1, 4);
      base.phone = Object.assign(base.phone, { type: "type", answers });
      return base;
    };
    const gap = (txt, show) => '<span class="pr-gap' + (show ? " shown" : "") + '">' + (show ? esc(txt) : "&nbsp;") + "</span>";
    const withGap = (s, fill) => esc(s).replace(/_{3,}/, fill);
    const add = (q) => { if (q.phone.type === "mc" ? q.options.length >= 2 && q.answer >= 0 : q.phone.answers.length) { q.i = out.length; q.phone.i = q.i; out.push(q); } };

    if (["mc-cloze", "open-cloze", "word-form"].includes(S.type)) {
      const nums = (S.text.match(/\[(\d+)\]/g) || []).map((m) => +m.slice(1, -1)).filter((n) => n !== 0);
      const rightOf = (g) => (g.options ? g.options[g.answer] : (g.answers || [""])[0]);
      nums.forEach((cur) => {
        const g = S.gaps[cur] || {};
        const top = (show) => {
          const body = S.text.split(/\n\s*\n/).map((p) => "<p>" + esc(p).replace(/\[(\d+)\]/g, (m, d) => {
            const n = +d, gg = S.gaps[n] || {};
            const done = n === 0 || n < cur || (n === cur && show);
            const stem = S.type === "word-form" && gg.stem ? '<span class="stem">(' + esc(gg.stem) + ")</span>" : "";
            return '<span class="tg' + (n === cur ? " now" : done ? " done" : "") + '">' + (done ? esc(rightOf(gg)) : n === 0 ? "" : "(" + n + ")") + "</span>" + stem;
          }).replace(/\n/g, "<br>") + "</p>").join("");
          return (S.textTitle ? '<h2 class="pr-texttitle">' + esc(S.textTitle) + "</h2>" : "") + '<div class="pr-text">' + body + "</div>";
        };
        const base = { top, explain: g.explain, text: true, phone: { prompt: "", gap: cur } };
        if (S.type === "word-form" && g.stem) base.phone.stem = g.stem;
        if (g.options) add(withOpts(g, base)); else add(typed(g.answers, base));
      });
      return out;
    }
    if (S.type === "mc-texts") {
      (S.items || []).forEach((it) => {
        const top = () => '<div class="pr-notice">' + (it.head ? '<span class="nh">' + esc(it.head) + "</span>" : "") + (it.title ? '<span class="nt">' + esc(it.title) + "</span>" : "") +
          (/^[0-9A-Za-z]{12}$/.test(it.image || "") ? '<img class="pr-pic" src="/api/media/' + it.image + '" alt="">' : "") + esc(it.text || "") + "</div>";
        if (it.options) add(withOpts(it, { top, explain: it.explain, phone: { prompt: [it.title, it.text].filter(Boolean).join(": ").slice(0, 600) } }));
      });
      return out;
    }
    (S.items || []).forEach((it, n) => {
      if (it.kind === "kwt" || S.type === "kwt") {
        const top = (show) => '<p class="pr-first">' + esc(it.first) + "</p>" + '<p class="pr-q"><span class="pr-key">' + esc(it.key) + "</span></p>" +
          '<p class="pr-q">' + esc(it.before || "") + " " + gap((it.answers || [""])[0], show) + " " + esc(it.after || "") + "</p>";
        add(typed(it.answers, { top, explain: it.explain, phone: { prompt: "", first: it.first, key: it.key, before: it.before || "", after: it.after || "" } }));
        return;
      }
      if (!it.s) return;
      const bank = (S.bank ? '<p class="pr-intro">' + esc([].concat(S.bank).join(" · ")) + "</p>" : "") +
        (/^[0-9A-Za-z]{12}$/.test(it.image || "") ? '<img class="pr-pic" src="/api/media/' + it.image + '" alt="">' : "");      // a picture with the question
      const intro = S.intro && n === 0 ? '<p class="pr-intro">' + esc(S.intro) + "</p>" : "";
      if (it.options) {
        const q = withOpts(it, { explain: it.explain, phone: { prompt: it.s } });
        q.top = (show) => intro + bank + '<p class="pr-q">' + withGap(it.s, gap(q.right, show)) + "</p>";
        add(q);
      } else {
        const q = typed(it.answers, { explain: it.explain, phone: { prompt: it.s } });
        if (S.bank) q.phone.prompt = it.s + "\n(" + [].concat(S.bank).join(" · ") + ")";
        q.top = (show) => intro + bank + '<p class="pr-q">' + withGap(it.s, gap(q.right, show)) + "</p>";
        add(q);
      }
    });
    return out;
  }

  /* the set, from the site's data file or the API (as teach/present.html reads it) → [S, title] */
  function load(page, setNo) {
    if (/^\/custom\/[0-9A-Za-z]{12}$/.test(page)) {
      return api("/api/sets/" + page.slice(8)).then((d) => {
        if (d.status === 401) throw new Error("signin");
        if (!d.set) throw new Error("gone");
        const T = d.set, it0 = T.items[0];
        if (it0 && ["write", "reading", "matching", "gapped"].includes(it0.kind)) throw new Error("kind");
        const S = it0 && it0.kind === "notice" ? { type: "mc-texts", items: T.items }
          : it0 && it0.kind === "text" ? { type: it0.type, textTitle: it0.title, text: it0.text, gaps: it0.gaps }
          : { type: "mixed", intro: T.intro, items: T.items.map((it) => it.kind === "kwt" ? it : { s: it.s, options: it.options, answer: it.answer, answers: it.answers, explain: it.explain, image: it.image }) };
        return [S, T.title];
      });
    }
    if (!/^\/(?:[a-z0-9]+\/)?[a-z0-9-]+\.html$/.test(page)) return Promise.reject(new Error("none"));
    const url = new URL(page.replace(/^\//, ""), new URL("../", location.href)).href;
    return fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.text() : Promise.reject(new Error("gone")))).then((html) => {
      const m = html.match(/<script src=["']((?:\.\.\/)*data\/[^"']+\.js[^"']*)["']/);
      if (!m) throw new Error("kind");
      const h1 = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [, ""])[1].replace(/<[^>]+>/g, "").trim();
      const level = (page.match(/^\/(a1|a2|b1|b2|c2|kids)\//) || [, "c1"])[1].toUpperCase().replace("KIDS", "Kids");
      return fetch(new URL(m[1], url).href).then((r) => r.text()).then((src) => {
        const w = {};
        new Function("window", src)(w);
        const S = (w.SETS || [])[setNo - 1];
        if (!S) throw new Error("gone");
        return [S, level + " · " + h1 + " · Set " + setNo + (S.textTitle ? " · " + S.textTitle : "")];
      });
    });
  }

  window.fpGameQs = { load, build, esc };
})();
