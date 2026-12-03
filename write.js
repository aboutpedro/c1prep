/* Future Perfect English: writing sent to a teacher (teacher area, Dec 2026).
   For a student in a teacher's class (this device joined with a personal link or the class code: "fpe-class"), each
   writing task gets a "Send to my teacher" button under the text box, and what happened to the text: sent, or marked
   with the four criteria of Cambridge's writing assessment and the teacher's comments. Nothing shows for anyone else.
   Used on the writing pages (each .task box, after the page's own script has added its text box) and by set.html for a
   teacher's own writing task (window.fpeWriting.attach). class.html uses window.fpeWriting.feedback to show returned
   writing. The text itself stays in the browser as before; it goes to the teacher only when the student presses Send. */
(function () {
  "use strict";
  const CRITERIA = [
    ["c", "Content", "Did the text do everything the task asked, with nothing off the point? Would the reader be fully informed?"],
    ["a", "Communicative achievement", "Is it the right kind of text for the task, the reader and the purpose: format, register and tone?"],
    ["o", "Organisation", "Is it well put together: paragraphs, linking words, referring back and forward?"],
    ["l", "Language", "How wide and how accurate are the vocabulary and grammar?"],
  ];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const WHEN = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const when = (t) => (t ? WHEN.format(new Date(t * 1000)) : "");
  const words = (t) => (String(t).trim().match(/\S+/g) || []).length;
  const ROOT = new URL("./", document.currentScript ? document.currentScript.src : location.href);
  const device = () => { try { const c = JSON.parse(localStorage.getItem("fpe-class") || "null"); return c && c.t ? c : null; } catch (e) { return null; } };

  function api(path, body) {
    const c = device();
    if (!c) return Promise.reject(new Error("no class"));
    const opt = { cache: "no-store", headers: { "x-fpe-device": c.t } };
    if (body) { opt.method = "POST"; opt.headers["content-type"] = "application/json"; opt.body = JSON.stringify(body); }
    return fetch(path, opt).then((r) => r.json().catch(() => ({})).then((d) => { d.status = r.status; return d; }));
  }

  /* ---------- styles (kept here so style.css and its version number stay as they are) ---------- */
  function styles() {
    if (document.getElementById("fpe-write-css")) return;
    const st = document.createElement("style");
    st.id = "fpe-write-css";
    st.textContent =
      ".wsend { margin-top: var(--s3); padding: var(--s3) var(--s4); border: 1px solid var(--border); border-radius: var(--r-md); background: var(--surface-2); }" +
      ".wsend-row { display: flex; flex-wrap: wrap; gap: var(--s2) var(--s3); align-items: center; }" +
      ".wsend-row button { margin: 0; }" +
      ".wsend-status { font-size: 15px; color: var(--muted); }" +
      ".wsend-status b { color: var(--text); }" +
      ".wsend-status .ok-txt { color: var(--ok); font-weight: 600; }" +
      ".wsend-hw { display: inline-block; font-size: 13px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: var(--primary-soft); color: var(--primary); }" +
      ".wfb { margin-top: var(--s3); }" +
      ".wfb h3, .wfb h4 { margin: var(--s4) 0 var(--s2); }" +
      ".wfb-total { font-size: 20px; font-weight: 700; }" +
      ".wcrit { display: grid; gap: var(--s2); margin: var(--s2) 0; padding: 0; list-style: none; }" +
      ".wcrit li { display: grid; grid-template-columns: 1fr auto; gap: 2px var(--s3); align-items: baseline; padding: var(--s2) var(--s3); border-radius: var(--r-sm); background: var(--surface); border: 1px solid var(--border); }" +
      ".wcrit .wc-name { font-weight: 600; }" +
      ".wcrit .wc-score { font-weight: 700; font-variant-numeric: tabular-nums; }" +
      ".wcrit .wc-help { grid-column: 1 / -1; font-size: 14px; color: var(--muted); }" +
      ".wdots { display: inline-flex; gap: 3px; margin-left: 6px; vertical-align: middle; }" +
      ".wdots i { width: 9px; height: 9px; border-radius: 50%; background: var(--border-strong); }" +
      ".wdots i.on { background: var(--primary); }" +
      ".wtext { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.7; padding: var(--s3) var(--s4); border: 1px solid var(--border); border-radius: var(--r-md); background: var(--surface); }" +
      ".wtext mark { background: var(--warn-soft); color: inherit; border-bottom: 2px solid var(--warn); padding: 0 1px; border-radius: 2px; }" +
      ".wtext mark sup, .wnotes .wn-n { font-size: 11px; font-weight: 700; color: var(--warn); margin-left: 1px; }" +
      ".wnotes { margin: var(--s2) 0 0; padding-left: 0; list-style: none; }" +
      ".wnotes li { padding: 6px 0; border-bottom: 1px solid var(--border); }" +
      ".wnotes li:last-child { border-bottom: 0; }" +
      ".wnotes q { color: var(--muted); font-style: italic; }" +
      ".wfb-general { white-space: pre-wrap; padding: var(--s3) var(--s4); border-left: 3px solid var(--primary); background: var(--primary-soft); border-radius: var(--r-sm); }";
    document.head.appendChild(st);
  }

  /* ---------- the marked text ---------- */
  /* The text with each comment's part marked and numbered (comments that overlap an earlier one are only listed). */
  function markedText(text, notes) {
    let out = "", at = 0;
    (notes || []).forEach((n, i) => {
      if (n.s < at || n.e > text.length) return;
      out += esc(text.slice(at, n.s)) + '<mark data-n="' + (i + 1) + '">' + esc(text.slice(n.s, n.e)) + "<sup>" + (i + 1) + "</sup></mark>";
      at = n.e;
    });
    return out + esc(text.slice(at));
  }
  const dots = (v) => '<span class="wdots" aria-hidden="true">' + [1, 2, 3, 4, 5].map((k) => "<i" + (k <= v ? ' class="on"' : "") + "></i>").join("") + "</span>";
  /* Everything the teacher sent back, as HTML (also used by class.html and, for its preview, by the teacher area). */
  function feedback(w) {
    if (!w || !w.marks) return '<p class="small-note">Not marked yet.</p>';
    const sum = CRITERIA.reduce((n, [k]) => n + (Number(w.marks[k]) || 0), 0);
    const notes = w.notes || [];
    return '<div class="wfb">' +
      '<p class="wfb-total">' + sum + " / 20</p>" +
      '<ul class="wcrit">' + CRITERIA.map(([k, name, help]) => '<li><span class="wc-name">' + name + '</span><span class="wc-score">' + (w.marks[k] | 0) + "/5" + dots(w.marks[k] | 0) + "</span>" +
        '<span class="wc-help">' + esc(help) + "</span></li>").join("") + "</ul>" +
      (w.feedback ? "<h4>Your teacher’s comment</h4><div class=\"wfb-general\">" + esc(w.feedback) + "</div>" : "") +
      "<h4>Your text" + (notes.length ? " with " + notes.length + " comment" + (notes.length > 1 ? "s" : "") : "") + "</h4>" +
      '<div class="wtext">' + markedText(w.text || "", notes) + "</div>" +
      (notes.length ? '<ol class="wnotes">' + notes.map((n, i) => '<li><span class="wn-n">' + (i + 1) + ".</span> <q>" + esc((w.text || "").slice(n.s, n.e).slice(0, 120)) + "</q> " + esc(n.t) + "</li>").join("") + "</ol>" : "") +
      '<p class="small-note">' + (w.words ? w.words + " words · " : "") + "sent " + esc(when(w.sent_at)) + (w.returned_at ? " · marked " + esc(when(w.returned_at)) : "") + "</p></div>";
  }

  /* ---------- the send box under a task ---------- */
  let listing = null;           // the student's writing (no texts), fetched once per page
  const list = () => listing || (listing = api("/api/s/writing").then((d) => (d.status === 200 ? d.writings : []), () => []));
  const homeworkFor = (page, task) => {
    try {
      const hw = JSON.parse(localStorage.getItem("fpe-hw") || "null");
      return hw && Array.isArray(hw.list) ? hw.list.find((a) => (a.items || []).some((it) => it.page === page && (!it.set || it.set === task))) : null;
    } catch (e) { return null; }
  };
  const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });

  /* opt: {page, task (from 1), title, text: () => the text now, min, max} */
  function attach(host, opt) {
    if (!device()) return null;
    styles();
    const box = document.createElement("div");
    box.className = "wsend";
    box.dataset.task = opt.task;
    const hw = homeworkFor(opt.page, opt.task);
    box.innerHTML = '<div class="wsend-row">' + (hw ? '<span class="wsend-hw">Homework' + (hw.due_at ? " · due " + esc(DAY.format(new Date(hw.due_at * 1000))) : "") + "</span>" : "") +
      '<button type="button" class="wsend-btn">Send to my teacher</button><span class="wsend-status" aria-live="polite"></span></div><div class="wsend-fb"></div>';
    host.appendChild(box);
    const btn = box.querySelector(".wsend-btn"), status = box.querySelector(".wsend-status"), fb = box.querySelector(".wsend-fb");
    let last = null;
    const paint = () => {
      if (!last) { status.textContent = ""; btn.textContent = "Send to my teacher"; return; }
      if (last.returned_at) {
        status.innerHTML = '<span class="ok-txt">✓ Marked: ' + last.score + "/20</span> · " + esc(when(last.returned_at)) +
          ' · <button type="button" class="linkish wsend-open">' + (fb.innerHTML ? "Hide" : "See") + " the marks and comments</button>";
        btn.textContent = "Send a new version";
      } else {
        status.innerHTML = "<b>Sent</b> " + esc(when(last.sent_at)) + " (" + last.words + " words). Not marked yet: you can still change it and send it again.";
        btn.textContent = "Send again";
      }
    };
    const open = () => api("/api/s/writing/" + last.id).then((d) => {
      if (d.status !== 200) { fb.innerHTML = '<p class="move-msg bad">The marks couldn’t be loaded. Please try again.</p>'; return; }
      fb.innerHTML = feedback(d.writing);
      last.seen_at = last.seen_at || 1;
      paint();
    }, () => { fb.innerHTML = '<p class="move-msg bad">No connection: the marks couldn’t be loaded.</p>'; });
    box.addEventListener("click", (e) => {
      if (!e.target.closest(".wsend-open")) return;
      if (fb.innerHTML) { fb.innerHTML = ""; paint(); } else open();
    });
    btn.addEventListener("click", () => {
      const text = opt.text();
      const n = words(text);
      if (!n) { status.innerHTML = '<span class="move-msg bad">Write your text first.</span>'; return; }
      const short = opt.min && n < opt.min, long = opt.max && n > opt.max;
      if ((short || long) && !window.confirm("Your text has " + n + " words (the task asks for " + (opt.max ? opt.min + "–" + opt.max : opt.min + " or more") + "). Send it anyway?")) return;
      if (last && last.returned_at && !window.confirm("Your teacher has already marked this task. Send this as a new version? The marked one stays as it is.")) return;
      btn.disabled = true;
      status.textContent = "Sending…";
      api("/api/s/writing", { page: opt.page, task: opt.task, title: opt.title, text }).then((d) => {
        btn.disabled = false;
        if (d.status === 200 && d.writing) {
          last = d.writing; fb.innerHTML = ""; paint();
          status.insertAdjacentHTML("afterbegin", '<span class="ok-txt">✓ ' + (d.replaced ? "Sent again. " : "Sent to your teacher. ") + "</span>");
          listing = null;
          try { if (window.c1RefreshClass) window.c1RefreshClass(); } catch (e) {}
          return;
        }
        status.innerHTML = '<span class="move-msg bad">' + (d.status === 401 ? "You’re no longer in the class on this device. Ask your teacher for your link."
          : d.status === 409 ? "Your class is closed, so nothing can be sent." : "That didn’t work. Please try again.") + "</span>";
      }, () => { btn.disabled = false; status.innerHTML = '<span class="move-msg bad">No connection: your text is still here. Try again when you’re online.</span>'; });
    });
    list().then((all) => {
      last = all.find((w) => w.page === opt.page && w.task === opt.task) || null;   // newest first
      paint();
      if (last && last.returned_at && opt.openFeedback) open();
    });
    return box;
  }

  /* ---------- the writing pages ---------- */
  function page() {
    const tasks = Array.from(document.querySelectorAll(".task[data-id]"));
    if (!tasks.length) return;
    const path = location.pathname.replace(/\/$/, "/index.html");
    const want = (location.hash.match(/^#(?:set|task)-(\d+)/) || [])[1];
    tasks.forEach((box, i) => {
      // for everyone: the task as a worksheet to print (lines to write on, word count, checklist, marking grid)
      const pl = document.createElement("p");
      pl.className = "report-line ws-print-line";
      pl.innerHTML = '<a class="print-btn" target="_blank" rel="noopener" href="' + esc(new URL("worksheet.html", ROOT).href + "#w=" + encodeURIComponent(path + ":" + (i + 1))) + '">Print this task as a worksheet</a>';
      box.appendChild(pl);
    });
    if (!device()) return;
    tasks.forEach((box, i) => {
      const ta = box.querySelector("textarea");
      if (!ta) return;
      const sec = box.closest(".tabpanel");
      const tab = sec && document.querySelector('.tabs [data-tab="' + sec.id + '"]');
      let h2 = null;
      for (let el = (sec || box).previousElementSibling; el; el = el.previousElementSibling) {
        if (el.tagName === "H2") { h2 = el; break; }
        if (!h2 && el.classList && el.classList.contains("tabs")) continue;
      }
      const part = h2 ? (h2.textContent.match(/^Part \d+/) || [h2.textContent.split("·")[0].trim()])[0] : "";
      const title = [part, tab ? tab.textContent.trim() : ""].filter(Boolean).join(" · ") || "Task " + (i + 1);
      const range = (box.parentNode.querySelector(".counter") || box.querySelector(".counter") || {}).textContent || "";
      const m = range.match(/(\d+)\s*[–-]\s*(\d+)/), m1 = range.match(/(\d+) or more/);
      const anchor = ta.parentNode.querySelector(".counter") || ta;
      const host = document.createElement("div");
      anchor.after(host);
      const min = Number(box.dataset.min) || (m ? +m[1] : m1 ? +m1[1] : 0), max = box.dataset.min ? Number(box.dataset.max) || 0 : (m ? +m[2] : 0);
      attach(host, { page: path, task: i + 1, title, text: () => ta.value, min, max, openFeedback: String(i + 1) === want });
      if (String(i + 1) === want) {
        if (tab) tab.click();
        setTimeout(() => box.scrollIntoView({ block: "start" }), 50);
      }
    });
  }

  window.fpeWriting = { attach, feedback, markedText, styles, CRITERIA };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", page); else page();
})();
