/* Future Perfect English: class mode, and the problem reports (window.c1Report).
   Two kinds of class:
   - A teacher's class in the teacher area: the student opened their personal link (class.html#s=…), and this device
     keeps a token ("fpe-class"). Finished sets go to the site's API (/api/s/result) and the student sees their
     homework. Answers to homework the teacher hides are hidden here too (window.c1KeyHidden, read by quiz.js).
   - Pedro's original class: the student typed a name on class.html; finished sets go to his results sheet.
   Everyone else is never asked for a name and nothing is sent. */
(function () {
  "use strict";
  const ENDPOINT = "https://script.google.com/macros/s/AKfycbwuvbTw5zPsGFrT2ouLKdMJxhaNGn3Gim2-yS_Q-_LXWK8skkK0uVeUgOUG8HUPnjw/exec";
  const SITE_KEY = "c1prep-2026";
  const NAME_KEY = "c1prep-name";
  const QUEUE_KEY = "c1prep-queue";
  // log.js lives at the site root, next to the privacy page.
  const PRIVACY = new URL("privacy.html", document.currentScript ? document.currentScript.src : location.href).href;

  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const getName = () => (ls.get(NAME_KEY) || "").trim();

  /* ---------- a teacher's class (teacher area) ---------- */
  const API_KEY = "fpe-class", HW_KEY = "fpe-hw", AQ_KEY = "fpe-queue";
  const apiClass = () => { try { const c = JSON.parse(ls.get(API_KEY) || "null"); return c && c.t ? c : null; } catch (e) { return null; } };
  const homework = () => { try { return JSON.parse(ls.get(HW_KEY) || "null"); } catch (e) { return null; } };
  function dropApiClass() {
    try { localStorage.removeItem(API_KEY); localStorage.removeItem(HW_KEY); localStorage.removeItem(AQ_KEY); } catch (e) {}
    document.dispatchEvent(new Event("c1class"));
  }
  window.c1ApiClass = apiClass;
  window.c1DropApiClass = dropApiClass;
  /* Homework whose answers the teacher keeps hidden: true for that page and set (set numbers from 1). */
  window.c1KeyHidden = function (page, set) {
    if (!apiClass()) return false;
    const hw = homework();
    if (!hw || !Array.isArray(hw.list)) return false;
    const t = Date.now() / 1000;
    return hw.list.some((a) => a.hideKey && !(a.answers === "after_due" && a.due_at && t >= a.due_at) &&
      (a.items || []).some((it) => it.page === page && (!it.set || it.set === set)));
  };
  /* The student's class and homework from the API (also used by class.html). Keeps a copy for the pages. */
  window.c1RefreshClass = async function () {
    const c = apiClass();
    if (!c) return null;
    const r = await fetch("/api/s/me", { headers: { "x-fpe-device": c.t }, cache: "no-store" });
    if (r.status === 401) { dropApiClass(); toast("You’re no longer in the class on this device. Ask your teacher for your link.", "toast-warn"); return null; }
    if (!r.ok) throw new Error("status " + r.status);
    const d = await r.json();
    ls.set(API_KEY, JSON.stringify(Object.assign(c, { n: d.student.name, c: d.class.name, id: d.class.id, tn: d.teachers })));
    ls.set(HW_KEY, JSON.stringify({ at: Date.now(), list: d.homework }));
    return d;
  };
  const todo = () => {
    const hw = homework();
    return hw && Array.isArray(hw.list) ? hw.list.filter((a) => (a.items || []).some((it) => !it.best)).length : 0;
  };

  const studentName = () => (apiClass() ? apiClass().n || "" : getName());
  const inClass = () => !!(apiClass() || getName());
  window.c1InClass = inClass;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* ---------- toast ---------- */
  function toast(msg, kind) {
    const t = document.createElement("div");
    t.className = "toast" + (kind ? " " + kind : "");
    t.setAttribute("role", "status");
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add("out"), 2600);
    setTimeout(() => t.remove(), 3100);
  }

  /* ---------- name dialog ---------- */
  function askName(onDone) {
    if (document.querySelector(".name-modal")) return;
    const wrap = document.createElement("div");
    wrap.className = "name-modal";
    wrap.innerHTML =
      '<form class="name-card" role="dialog" aria-modal="true" aria-labelledby="nm-title">' +
      '<h2 id="nm-title">What’s your name?</h2>' +
      '<p>Your teacher will see your results under this name. <a href="' + PRIVACY + '" target="_blank" rel="noopener">Privacy</a></p>' +
      '<label for="nm-input">First and last name</label>' +
      '<input id="nm-input" type="text" name="n" maxlength="60" autocomplete="name" required>' +
      '<button type="submit">Let’s start</button></form>';
    document.body.appendChild(wrap);
    const input = wrap.querySelector("input");
    input.value = getName();
    setTimeout(() => input.focus(), 50);
    wrap.querySelector("form").addEventListener("submit", (e) => {
      e.preventDefault();
      const v = input.value.trim().replace(/\s+/g, " ");
      if (v.length < 2) { input.focus(); return; }
      ls.set(NAME_KEY, v);
      document.dispatchEvent(new Event("c1class"));   // theme.js: the class mode button
      wrap.classList.add("out");
      setTimeout(() => wrap.remove(), 250);
      paintNameChips();
      if (onDone) onDone();
    });
  }

  // Kept for the pages that call it: nobody has to give a name any more (class students already have one).
  window.c1RequireName = function () { return true; };

  function paintNameChips() {
    document.querySelectorAll(".name-chip").forEach((chip) => {
      const n = getName();
      chip.innerHTML = n
        ? '<span class="avatar" aria-hidden="true">' + esc(n.charAt(0).toUpperCase()) + '</span><span class="who">' + esc(n) + '</span><span class="edit">change</span>'
        : '<span class="edit">Add your name</span>';
      chip.title = n ? "Change your name" : "Add your name";
    });
    const hello = document.querySelector(".hello");
    if (hello) {
      const n = getName();
      hello.innerHTML = n
        ? "Hi, <b>" + esc(n) + "</b>! Your results go to your teacher automatically. <button type=\"button\" class=\"linkish\">Not you?</button>"
        : "<button type=\"button\" class=\"linkish\">Tell us your name</button> so your teacher can see your results.";
      hello.querySelector("button").onclick = () => askName();
    }
  }

  /* ---------- sending ---------- */
  function readQueue() { try { return JSON.parse(ls.get(QUEUE_KEY) || "[]"); } catch (e) { return []; } }
  function writeQueue(q) { ls.set(QUEUE_KEY, JSON.stringify(q.slice(-30))); }

  async function send(rec) {
    if (ENDPOINT.indexOf("http") !== 0) throw new Error("no endpoint");
    // text/plain keeps this a "simple" request, which Apps Script accepts from any site.
    await fetch(ENDPOINT, { method: "POST", mode: "no-cors", keepalive: true, headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(rec) });
  }

  async function flush() {
    const q = readQueue();
    if (!q.length) return;
    const left = [];
    for (const rec of q) { try { await send(rec); } catch (e) { left.push(rec); } }
    writeQueue(left);
  }

  /* Results for a teacher's class: to the API, kept on the device while offline. */
  function readApiQueue() { try { return JSON.parse(ls.get(AQ_KEY) || "[]"); } catch (e) { return []; } }
  async function sendApi(rec) {
    const c = apiClass();
    if (!c) return "gone";
    const r = await fetch("/api/s/result", { method: "POST", keepalive: true, headers: { "content-type": "application/json", "x-fpe-device": c.t }, body: JSON.stringify(rec) });
    if (r.status === 401) { dropApiClass(); return "gone"; }
    if (r.status === 409 || r.status === 400) return "dropped";     // class archived, or a record the API won't take
    if (!r.ok) throw new Error("status " + r.status);
    return "sent";
  }
  async function flushApi() {
    const q = readApiQueue();
    if (!q.length) return;
    const left = [];
    for (const rec of q) { try { if ((await sendApi(rec)) === "gone") return; } catch (e) { left.push(rec); } }
    ls.set(AQ_KEY, JSON.stringify(left.slice(-50)));
  }

  window.c1Log = async function (r) {
    if (apiClass()) {
      // c1Page: a teacher's own set (set.html) logs as /custom/<id>
      const rec = { page: window.c1Page || location.pathname, set: r.set || 0, part: r.part || "", title: r.title || "", score: r.score, max: r.max,
                    mistakes: (r.mistakes || []).map((m) => ({ n: m.n, given: m.given, correct: m.correct, q: m.q || "" })),
                    seconds: r.seconds, attempt: r.attempt, revealed: !!r.revealed, at: Math.floor(Date.now() / 1000) };
      if (Array.isArray(r.answers)) rec.answers = r.answers;     // the set as the student left it, for the teacher
      try {
        const how = await sendApi(rec);
        if (how === "sent") { toast("✓ Result sent to your teacher", "toast-ok"); window.c1RefreshClass().catch(() => {}); }
      } catch (e) {
        const q = readApiQueue(); q.push(rec); ls.set(AQ_KEY, JSON.stringify(q.slice(-50)));
        toast("Saved. It will be sent when you're back online.", "toast-warn");
      }
      return;
    }
    if (!getName()) return;                 // not in a class: nothing leaves the browser
    const rec = Object.assign({ key: SITE_KEY, name: getName(), page: location.pathname, at: new Date().toISOString() }, r);
    delete rec.answers;                     // Pedro's Google Sheet takes the same columns as before
    rec.mistakes = (r.mistakes || []).map((m) => ({ n: m.n, given: m.given, correct: m.correct }));
    try {
      await send(rec);
      toast("✓ Result sent to your teacher", "toast-ok");
    } catch (e) {
      const q = readQueue(); q.push(rec); writeQueue(q);
      toast("Saved. It will be sent when you're back online.", "toast-warn");
    }
  };

  /* ---------- problem reports (anyone; quiz.js puts the link under every set) ----------
     Sends what the person wrote, the page, the set and the question number to the same sheet, with type "report"
     (the Apps Script puts these in the "Reports" tab). The name goes with it only for class students. */
  window.c1Report = function (info) {
    if (document.querySelector(".name-modal")) return;
    info = info || {};
    const wrap = document.createElement("div");
    wrap.className = "name-modal";
    wrap.innerHTML =
      '<form class="name-card report-card" role="dialog" aria-modal="true" aria-labelledby="rp-title">' +
      '<h2 id="rp-title">Report a problem</h2>' +
      '<p>A wrong answer, a typo, something that doesn’t work? Tell us and it will be fixed. Please don’t include personal details. <a href="' + PRIVACY + '" target="_blank" rel="noopener">Privacy</a></p>' +
      '<label for="rp-q">Question number <span class="opt">(optional)</span></label>' +
      '<input id="rp-q" type="text" name="q" maxlength="10" inputmode="numeric" autocomplete="off">' +
      '<label for="rp-msg">What’s wrong?</label>' +
      '<textarea id="rp-msg" name="m" maxlength="1000" rows="4" required></textarea>' +
      '<div class="report-actions"><button type="button" class="secondary" data-close>Cancel</button><button type="submit">Send</button></div></form>';
    document.body.appendChild(wrap);
    const form = wrap.querySelector("form"), msg = wrap.querySelector("#rp-msg");
    const opener = document.activeElement;
    const onKey = (e) => { if (e.key === "Escape") close(); };
    const close = () => {
      document.removeEventListener("keydown", onKey);
      wrap.classList.add("out");
      setTimeout(() => wrap.remove(), 160);
      if (opener && opener.focus) opener.focus();
    };
    setTimeout(() => wrap.querySelector("#rp-q").focus(), 50);
    wrap.querySelector("[data-close]").addEventListener("click", close);
    wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
    document.addEventListener("keydown", onKey);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = msg.value.trim();
      if (text.length < 3) { msg.focus(); return; }
      const h1 = document.querySelector("h1"), kicker = document.querySelector(".kicker");
      const rec = {
        key: SITE_KEY, type: "report", page: location.pathname, at: new Date().toISOString(),
        name: studentName(),
        level: document.documentElement.getAttribute("data-level") || "",
        part: info.part || ((kicker ? kicker.textContent.trim() + " · " : "") + (h1 ? h1.textContent.trim() : "")),
        set: info.set || "", title: info.title || "",
        question: wrap.querySelector("#rp-q").value.trim(), message: text
      };
      close();
      try {
        await send(rec);
        toast("✓ Thank you! Your report was sent.", "toast-ok");
      } catch (err) {
        const q = readQueue(); q.push(rec); writeQueue(q);
        toast("Saved. It will be sent when you're back online.", "toast-warn");
      }
    });
  };

  const CLASS_PAGE = new URL("class.html", document.currentScript ? document.currentScript.src : location.href).href;
  function paintApiClass() {
    const c = apiClass();
    if (!c) return;
    document.querySelectorAll(".name-chip").forEach((chip) => {
      chip.innerHTML = '<span class="avatar" aria-hidden="true">' + esc((c.n || "?").charAt(0).toUpperCase()) + '</span><span class="who">' + esc(c.n || "") + "</span>";
      chip.title = "My class: " + (c.c || "");
    });
    const hello = document.querySelector(".hello");
    if (hello) {
      const n = todo();
      hello.innerHTML = "Hi, <b>" + esc((c.n || "").split(" ")[0]) + "</b>! You’re in <b>" + esc(c.c || "your class") + "</b>, and your results go to your teacher. " +
        '<a href="' + CLASS_PAGE + '">' + (n ? n + " homework task" + (n > 1 ? "s" : "") + " to do" : "My class") + "</a>";
    }
  }

  /* The front page: a class student with homework still to do sees it first, each task linking straight to its next set. */
  const itemHref = (it) => (it.page.indexOf("/custom/") === 0 ? "set.html#" + it.page.slice(8) : it.page + (it.set ? "#set-" + it.set : ""));
  function paintHwAlert() {
    const box = document.getElementById("hw-alert");
    if (!box) return;
    const c = apiClass(), hw = homework(), now = Date.now() / 1000;
    const open = c && hw && Array.isArray(hw.list) ? hw.list.filter((a) => (a.items || []).some((it) => !it.best)) : [];
    if (!open.length) { box.hidden = true; box.innerHTML = ""; box.removeAttribute("aria-labelledby"); return; }
    open.sort((a, b) => (a.due_at || Infinity) - (b.due_at || Infinity));
    const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
    const rows = open.slice(0, 3).map((a) => {
      const items = a.items, next = items.find((it) => !it.best), done = items.filter((it) => it.best).length;
      const late = a.due_at && now > a.due_at;
      const when = late ? '<span class="hw-late">Late</span>' : a.due_at ? "Due " + esc(day.format(new Date(a.due_at * 1000))) : "";
      return '<li><a href="' + esc(new URL(itemHref(next), CLASS_PAGE).href) + '"><span class="hw-t">' + esc(a.title || "Homework") + "</span>" +
        '<span class="hw-m">' + (when ? when + " · " : "") + done + " of " + items.length + " done · next: " + esc(next.label || next.page) + "</span></a></li>";
    }).join("");
    box.innerHTML = '<p class="hw-k">' + esc(c.c || "Your class") + "</p>" +
      '<h2 id="hw-alert-h">' + (open.length > 1 ? open.length + " homework tasks to do" : "Homework to do") + "</h2>" +
      '<ul class="hw-list">' + rows + "</ul>" +
      '<a class="hw-all" href="' + CLASS_PAGE + '">' + (open.length > 3 ? "See all " + open.length + " in My class" : "My class") + "</a>";
    box.setAttribute("aria-labelledby", "hw-alert-h");
    box.hidden = false;
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (document.getElementById("hw-alert")) {          // the front page: only the homework card (no name chip or banner)
      if (apiClass()) {
        paintHwAlert();
        window.c1RefreshClass().then(paintHwAlert, () => {});
        flushApi();
      }
      flush();
      return;
    }
    const nav = document.querySelector("header.site nav");
    const isExercise = !!document.getElementById("exercise");
    if (apiClass()) {
      if (nav && isExercise) {
        const chip = document.createElement("a");
        chip.className = "name-chip";
        chip.href = CLASS_PAGE;
        nav.insertBefore(chip, nav.firstChild);
      }
      const lead = document.querySelector("main > .lead, .wrap > .lead");
      if (!isExercise && document.querySelector(".grid") && lead) {
        const hello = document.createElement("p");
        hello.className = "hello";
        lead.after(hello);
      }
      paintApiClass();
      const hw = homework();
      if (!hw || Date.now() - hw.at > 10 * 60 * 1000) window.c1RefreshClass().then(paintApiClass, () => {});
      flushApi();
      flush();
      return;
    }
    if (!inClass()) { flush(); return; }    // (queued problem reports) the name chip and banner are for class students only
    if (nav && isExercise) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "name-chip";
      chip.addEventListener("click", () => askName());
      nav.insertBefore(chip, nav.firstChild);
    }
    const lead = document.querySelector("main > .lead, .wrap > .lead");
    if (!isExercise && document.querySelector(".grid") && lead) {
      const hello = document.createElement("p");
      hello.className = "hello";
      lead.after(hello);
    }
    paintNameChips();
    flush();
  });
})();
