/* Future Perfect English: the teacher area (teach/index.html). One page, drawn from the site's API (/api/…):
   - signed out: Google sign-in
   - #            the home, in tabs: Classes (#), My sets (#sets), Worksheets (#worksheets), Games (#screen, or #games),
                  Account (#account)
   - #class/<id>  one class, in tabs: Students (personal links, QR codes, email), Homework, Results, Writing, Settings
   - #invite=…    a co-teacher invitation (kept through the sign-in if needed)
   Nothing is kept in the browser except the session cookie (which scripts can't read) and, during a sign-in, an
   invitation waiting to be accepted. QR codes are made here (qr.js); CSV files are made here too. */
(function () {
  "use strict";
  const box = document.getElementById("teach");
  if (!box) return;
  const ROOT = new URL("./", document.currentScript ? document.currentScript.src : location.href).href;   // teach.js is at the site root
  const QUIZ_SRC = ROOT + "quiz.js?v=20";
  const KWT = "Complete the second sentence so that it means the same as the first, using the word given. Don’t change the word given.";   // as set.html

  /* ---------- helpers ---------- */
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const TIME = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const fmt = (f, t) => (t ? f.format(new Date(t * 1000)) : "");
  const pct = (s, m) => (m ? Math.round((100 * s) / m) : 0);
  const first = (n) => String(n || "").split(" ")[0];
  const nowS = () => Math.floor(Date.now() / 1000);
  function ago(t) {
    if (!t) return "";
    const d = nowS() - t;
    if (d < 3600) return "just now";
    if (d < 86400) return Math.floor(d / 3600) + " h ago";
    if (d < 86400 * 14) return Math.floor(d / 86400) + " d ago";
    return fmt(DATE, t);
  }
  const GOOGLE = '<svg viewBox="0 0 18 18" aria-hidden="true" style="fill:initial;stroke:none"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/></svg>';
  const MESSAGES = {
    cancelled: "Sign-in was cancelled. You can try again whenever you like.",
    expired: "That sign-in took too long or was opened twice. Please try again.",
    failed: "Google couldn’t confirm the sign-in. Please try again.",
    unavailable: "Sign-in isn’t switched on yet. Please try again later."
  };
  const LEVELS = ["", "A1", "A2", "B1", "B2", "C1", "C2", "Kids"];
  const ANSWERS = { now: "Answers right after checking", after_due: "Answers after the due date", never: "Answers hidden (you go through them)" };

  function api(path, body) {
    const opt = { credentials: "same-origin", cache: "no-store", headers: {} };
    if (body) { opt.method = "POST"; opt.headers["content-type"] = "application/json"; opt.body = JSON.stringify(body); }
    return fetch(path, opt).then((r) => r.json().catch(() => ({})).then((d) => { d.status = r.status; return d; }));
  }
  const note = (kind, text) => '<p class="move-msg ' + kind + '" role="status">' + esc(text) + "</p>";
  let flashMsg = "";
  function flash(kind, text) { flashMsg = note(kind, text); }
  function takeFlash() { const f = flashMsg; flashMsg = ""; return f; }
  function toast(text, kind) {
    const t = document.createElement("div");
    t.className = "toast " + (kind || "toast-ok");
    t.setAttribute("role", "status");
    t.textContent = text;
    document.body.appendChild(t);
    setTimeout(() => t.classList.add("out"), 2400);
    setTimeout(() => t.remove(), 2900);
  }
  /* Tab rows on a phone: fade the edge only when they run past it, and keep the chosen tab in view. */
  function fitTabs() {
    $$(".teach-tabs").forEach((t) => {
      t.classList.remove("overflows");
      t.classList.toggle("overflows", t.scrollWidth > t.clientWidth + 1);
      const on = t.querySelector('[aria-selected="true"]');
      if (on && t.scrollWidth > t.clientWidth) t.scrollLeft = Math.max(0, on.offsetLeft - t.offsetLeft - 24);
    });
  }
  window.addEventListener("resize", () => fitTabs());
  function copy(text) {
    const done = () => toast("✓ Copied");
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, () => fallback());
    else fallback();
    function fallback() {
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { toast("Couldn’t copy: please copy the link by hand.", "toast-warn"); }
      ta.remove();
    }
  }
  /* Two clicks for anything that deletes: the first click only asks. */
  function twice(btn, label, go) {
    if (btn.dataset.sure) { btn.disabled = true; go(); return; }
    btn.dataset.sure = "1";
    btn.dataset.was = btn.textContent;
    btn.textContent = label;
    setTimeout(() => { if (btn.isConnected && !btn.disabled) { delete btn.dataset.sure; btn.textContent = btn.dataset.was; } }, 6000);
  }
  function offline() { box.innerHTML = note("warn", "The teacher area needs an internet connection. Please check yours and reload the page."); }
  function failed(d) {
    if (d && d.status === 401) { signedOut(); return true; }
    if (!d || d.status === 0 || d.status >= 500) { toast("Something went wrong. Please try again.", "toast-warn"); return true; }
    return false;
  }

  /* ---------- state ---------- */
  const S = { teacher: null, classes: null, cls: null, results: null, writings: null, tab: "students", period: 30, student: "", hwOpen: null, wfilter: "tomark", wopen: null };

  /* The page around the view: the paid-plan notice only on the first screen (signed out, or your classes), and a wider
     page for one class, where the tables need the room. */
  const NOTICE_KEY = "fpe-notice-seen";
  function chrome(view) {
    const n = document.querySelector(".teach-notice"), head = document.querySelector(".teach-head");
    let seen = false;
    try { seen = localStorage.getItem(NOTICE_KEY) === "1"; } catch (e) {}
    // The intro and the free-until notice belong to the home; inside a class or a set the class's own name is the title.
    // signed in, the home's greeting takes the place of the page's intro (Dec 2026)
    if (head) head.hidden = view !== "out";
    if (n) {
      n.hidden = !(view === "out" || (view === "home" && !seen));
      const x = n.querySelector(".tn-hide");
      if (x) { x.hidden = view === "out"; x.onclick = () => { try { localStorage.setItem(NOTICE_KEY, "1"); } catch (e) {} n.hidden = true; }; }
    }
  }

  /* ---------- signed out ---------- */
  const FEATURES = [
    ["Classes in a minute", "Type your students’ names. Each one gets a personal link, a QR code to scan, or the class code and a PIN. Students never need an account or an email address."],
    ["Homework from any level", "Pick sets from A1 to C2, Cambridge exam parts or a timed paper. Choose a due date, and whether students see the answers at once, after the due date or never."],
    ["Results as they come in", "Every set a student checks: score, time, mistakes, and which parts are weakest. A grid for each homework, and CSV files for Excel or Google Sheets."],
    ["Writing, marked by you", "Students write on the site and press Send. You mark each text with the four Cambridge criteria, comment on words in the text, and send it back."],
    ["Your own sets", "Write questions, texts with gaps, reading texts, matching or writing tasks, or copy any set from the site and change it: your students’ names, sentences, answers, more questions. Add a picture or a YouTube video."],
    ["Games for the class screen", "Any set on the board one question at a time, or as a game: Team battle, Spin the wheel and Bingo (free, no account), plus Taboo, a Grammar auction and a Live quiz on phones with the teacher plan."],
    ["Worksheets to print", "Any sets as a real worksheet: lines to write on, options to circle, an answer key or a teacher’s copy, and Version A and B for tests."],
    ["Progress reports", "A one-page report for each student, in English or Portuguese, to print or save as PDF for parents and schools."],
    ["Co-teachers", "Invite a colleague to share a class. Archive a class at the end of the term, with everything kept."],
    ["Privacy built in", "Only a first name and an initial are needed. Links, PINs and devices are kept as hashes. You can remove a student or delete everything at any time."],
  ];
  function signedOut(why) {
    S.teacher = null;
    chrome("out");
    const inv = sessionStorage.getItem("fpe-invite");
    const signIn = '<div class="card teach-card teach-signin">' +
      "<h2>Sign in</h2>" +
      "<p>Use your Google account. Future Perfect English receives only your name and email address from Google; no password is kept here.</p>" +
      '<div class="move-actions"><a class="btn secondary teach-google" href="/api/auth/google/start">' + GOOGLE + "<span>Continue with Google</span></a></div>" +
      '<p class="small-note">By signing in you agree to the <a href="../terms.html">terms</a>, which include your part in looking after your students’ data (see <a href="../privacy.html">Privacy</a>).</p>' +
      "</div>";
    box.innerHTML =
      (why && MESSAGES[why] ? note("bad", MESSAGES[why]) : "") +
      (inv ? note("ok", "You’ve been invited to co-teach a class. Sign in to accept.") : "") +
      signIn +
      '<div class="card teach-card teach-try"><h2 class="ch">Try the class games now</h2><p>Present, Team battle, Spin the wheel and Bingo work with any exercise on the site, with no account. Put one on the board in a minute.</p>' +
      '<div class="move-actions"><a class="btn" href="games.html">Games for your class</a></div></div>' +
      "<h2>What you can do here</h2>" +
      '<div class="feat-grid">' + FEATURES.map(([t, d]) => '<div class="feat"><h3>' + esc(t) + "</h3><p>" + esc(d) + "</p></div>").join("") + "</div>" +
      "<h2>How it works</h2>" +
      '<ol class="how-list"><li>Sign in with Google and make a class.</li><li>Add your students’ names and send each one their link or QR code, or give the class the code.</li>' +
      "<li>Students open it once on each phone or computer and tap <b>Join</b>. From then on, every set they check reaches you.</li>" +
      "<li>Set homework, follow the results and download them when you need them.</li></ol>" +
      '<p class="small-note">Students without a class can use every exercise on the site for free, with no sign-up.</p>';
  }

  /* ---------- router ---------- */
  function route() {
    const iv = location.hash.match(/^#invite=([A-Za-z0-9_-]{20,80})$/);
    if (iv) {
      sessionStorage.setItem("fpe-invite", iv[1]);
      history.replaceState(null, "", location.pathname);
      if (S.teacher) acceptInvite(); else signedOut();
      return;
    }
    if (!S.teacher) return;
    const h = location.hash;
    const m = h.match(/^#class\/([0-9A-Za-z]{12})(?:\/(students|homework|results|writing|settings))?(?:\/([0-9A-Za-z]{12}))?$/);
    if (m) {
      if (m[2]) S.tab = m[2];
      S.wopen = m[2] === "writing" && m[3] ? m[3] : null;
      openClass(m[1]);
      return;
    }
    const ms = h.match(/^#set\/([0-9A-Za-z]{12})$/);
    if (ms) { openSet(ms[1]); return; }
    const mt = h.match(/^#(classes|sets|worksheets|screen|games|account)$/);
    S.htab = mt ? (mt[1] === "games" ? "screen" : mt[1]) : "classes";     // #games: the Games tab (its key is still "screen")
    home();
  }
  window.addEventListener("hashchange", route);

  /* ---------- home: classes and account ---------- */
  function home() {
    S.cls = null; S.results = null;
    chrome("home");
    Promise.all([api("/api/classes"), api("/api/sets")]).then(([d, ss]) => {
      if (failed(d)) return;
      S.classes = d.classes;
      S.sets = ss.sets || [];
      drawHome();
    }, offline);
  }
  /* ---------- the teacher home (Dec 2026): a greeting, four jobs, the classes, then what to continue ---------- */
  const JOB_ICONS = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M7 10v4M5 12h4"/><circle cx="16" cy="11" r="1"/><circle cx="18" cy="13" r="1"/></svg>',
    make: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/></svg>',
    hw: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',
    classes: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3 19c0-3 3-5 6-5s6 2 6 5M16 6a3 3 0 0 1 0 6M21 19c0-2-1-4-3-5"/></svg>'
  };
  function homeJobs(t, active) {
    const h = new Date().getHours(), part = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
    const name = String(t.name || "").trim().split(/\s+/)[0];
    const jobs = [
      ["play", "#games", "Play a game now", "Pick an exercise, pick a game, play it on the board. Team battle, Spin the wheel and Bingo work with any set."],
      ["make", "#sets", "Make an exercise", "Copy questions from the site, paste a word list, use a template or start blank."],
      ["hw", "#my-classes", "Set homework", "Any exercise or your own set, with a due date. Results arrive by themselves."],
      ["classes", "#my-classes", "My classes", active.length ? active.length + " class" + (active.length === 1 ? "" : "es") + ": students and their links, homework, results and writing to mark." : "Make your first class: students join with a link, a QR code or the class code."]
    ];
    return '<h1 class="home-hello">' + esc(part + (name ? ", " + name : "")) + ". What are we doing today?</h1>" +
      '<div class="jobs">' + jobs.map(([k, href, title, line], i) => '<a class="job' + (i ? "" : " main") + '" data-job="' + k + '" href="' + href + '">' + JOB_ICONS[k] +
        '<span class="job-t">' + title + '</span><span class="job-l">' + esc(line) + "</span></a>").join("") + "</div>";
  }
  /* The last game opened (the launcher, teach/launcher.js, and the set editor's Play it in class keep it in this browser) */
  const LAST_GAME = "fpe-last-game";
  function rememberGame(a, what) {
    const u = new URL(a.getAttribute("href"), location.href);
    try { localStorage.setItem(LAST_GAME, JSON.stringify({ name: a.textContent.trim(), what, href: u.pathname + u.hash, at: Date.now() })); } catch (e) {}
  }
  function homeContinue(active) {
    const out = [];
    let g = null;
    try { g = JSON.parse(localStorage.getItem(LAST_GAME) || "null"); } catch (e) {}
    if (g && g.href && /^\/teach\/[a-z]+\.html/.test(g.href)) out.push('<a class="cont" href="' + esc(g.href) + '" target="_blank" rel="noopener"><span class="cont-k">Last game · ' + esc(fmt(DAY, Math.floor(g.at / 1000))) + "</span><b>" + esc(g.name + (g.what ? ": " + g.what : "")) + '</b><span class="cont-go">Play again</span></a>');
    const last = (S.sets || []).slice().sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0))[0];
    if (last) out.push('<a class="cont" href="#set/' + esc(last.id) + '"><span class="cont-k">Last edited</span><b>' + esc(last.title) + (last.level ? " (" + esc(last.level) + ")" : "") + " · " + last.items + " question" + (last.items === 1 ? "" : "s") + '</b><span class="cont-go">Keep editing</span></a>');
    active.forEach((c) => {
      if (!c.next_hw && !c.tomark) return;
      out.push('<a class="cont" href="#class/' + esc(c.id) + "/" + (c.tomark ? "writing" : "homework") + '"><span class="cont-k">' + esc(c.name) + (c.next_hw ? " · due " + esc(fmt(DAY, c.next_hw.due_at)) : "") + "</span>" +
        "<b>" + (c.next_hw ? esc(c.next_hw.title) : "Writing from your students") + "</b>" +
        (c.tomark ? '<span class="cont-go todo">' + c.tomark + " text" + (c.tomark === 1 ? "" : "s") + " to mark</span>" : '<span class="cont-go">See the results</span>') + "</a>");
    });
    return out.length ? '<h2 class="ch home-h">Continue</h2><div class="conts">' + out.slice(0, 6).join("") + "</div>" : "";
  }
  function drawHome() {
    box.onclick = null;
    const t = S.teacher, list = S.classes || [];
    const active = list.filter((c) => !c.archived), old = list.filter((c) => c.archived);
    const card = (c) => '<a class="class-tile" href="#class/' + esc(c.id) + '">' +
      '<span class="ct-name">' + esc(c.name) + "</span>" +
      '<span class="ct-meta">' + (c.level ? esc(c.level) + " · " : "") + c.students + " student" + (c.students === 1 ? "" : "s") +
      (c.students ? " · " + c.joined + " joined" : "") + (c.role === "co" ? " · co-teacher" : "") + "</span>" +
      (c.tomark ? '<span class="ct-todo">' + c.tomark + " text" + (c.tomark === 1 ? "" : "s") + " to mark</span>" : "") + "</a>";
    const HT = [["classes", "Home", active.length], ["sets", "My sets", (S.sets || []).length], ["worksheets", "Worksheets"], ["screen", "Games"], ["account", "Account"]];
    const tab = HT.some((x) => x[0] === S.htab) ? S.htab : "classes";
    const panel = (k, html) => '<section class="home-panel" id="hp-' + k + '" role="tabpanel" aria-labelledby="ht-' + k + '"' + (k === tab ? "" : " hidden") + ">" + html + "</section>";
    const newClass = '<form class="card teach-card" id="new-class"><h2 class="ch">' + (active.length ? "New class" : "Make your first class") + "</h2>" +
      '<div class="teach-row"><input class="text-in" name="name" maxlength="80" required placeholder="Class name, e.g. B2 Monday 7pm" aria-label="Class name">' +
      '<select name="level" aria-label="Level">' + LEVELS.map((l) => '<option value="' + l + '">' + (l || "Level (optional)") + "</option>").join("") + "</select>" +
      '<button type="submit">Create</button></div>' +
      '<label class="teach-consent"><input type="checkbox" name="consent" required> My students (or, for students under 18, their parents or guardians) know that the results of their practice will reach me through Future Perfect English.</label></form>';
    box.innerHTML = takeFlash() +
      '<div class="teach-tabs home-tabs" role="tablist" aria-label="Teacher area">' + HT.map(([k, l, n]) =>
        '<a role="tab" id="ht-' + k + '" href="#' + k + '" aria-controls="hp-' + k + '" aria-selected="' + (k === tab) + '"' + (k === tab ? "" : ' tabindex="-1"') + ">" + l +
        (n ? ' <span class="tab-n">' + n + "</span>" : "") + "</a>").join("") + "</div>" +
      panel("classes",
        homeJobs(t, active) +
        '<h2 class="ch home-h" id="my-classes" tabindex="-1">My classes</h2>' +
        (active.length ? '<div class="class-tiles">' + active.map(card).join("") + "</div>" : '<p class="teach-empty">No classes yet. Make one: type a name, then add your students’ names and send each one their link.</p>') +
        newClass +
        (old.length ? '<details class="teach-old"><summary>Archived classes (' + old.length + ")</summary>" + '<div class="class-tiles">' + old.map(card).join("") + "</div></details>" : "") +
        homeContinue(active)) +
      panel("sets",
        '<p class="small-note panel-intro">Write your own questions, or copy any set from the site and change it, and add a picture or a YouTube video. Then set it as homework, or send the link.</p>' +
        ((S.sets || []).length ? '<div class="class-tiles">' + S.sets.map((x) => '<a class="class-tile" href="#set/' + esc(x.id) + '"><span class="ct-name">' + esc(x.title) + "</span>" +
          '<span class="ct-meta">' + (x.level ? esc(x.level) + " · " : "") + (x.kind === "write" ? "Writing task" : x.kind === "text" ? "Text with " + x.items + " gap" + (x.items === 1 ? "" : "s") : x.items + " question" + (x.items === 1 ? "" : "s")) + (x.image ? " · picture" : "") + (x.youtube ? " · video" : "") + "</span></a>").join("") + "</div>" : "") +
        '<form class="card teach-card" id="new-set"><h2 class="ch">New set</h2><div class="teach-row">' +
        '<input class="text-in" name="title" maxlength="120" required placeholder="Title, e.g. Food vocabulary" aria-label="Set title">' +
        '<select name="level" aria-label="Level">' + LEVELS.map((l) => '<option value="' + l + '">' + (l || "Level (optional)") + "</option>").join("") + "</select>" +
        '<button type="submit">Create</button></div></form>' +
        '<details class="card teach-card" id="copy-site"><summary><b>Copy a set from the site and change it</b> <span class="ct-meta">· names, sentences, answers, more questions</span></summary>' +
        '<div class="teach-row"><select id="cs-level" aria-label="Level"></select><select id="cs-page" aria-label="Exercise"></select><select id="cs-set" aria-label="Set"></select>' +
        '<button type="button" class="secondary" id="cs-go">Copy and edit</button></div><p class="move-msg" id="cs-msg" aria-live="polite"></p></details>') +
      panel("worksheets",
        '<div class="card teach-card"><h2 class="ch">Worksheets to print</h2><p class="small-note">Any sets from any level, and your own sets, as one worksheet: lines to write on, options to circle, an answer key or a teacher’s copy, and Version A and B for tests. Save it as a PDF or print it.</p>' +
        '<div class="move-actions"><a class="btn" href="../worksheet.html" target="_blank" rel="noopener">Make a worksheet</a></div></div>') +
      panel("screen", '<div id="pr-pick"></div>') +
      panel("account",
        '<div class="card teach-card"><h2 class="ch">Your account</h2>' +
        "<p>Signed in as <b>" + esc(t.name) + "</b> (" + esc(t.email) + ").</p>" +
        '<form id="teach-name" class="teach-form">' +
        '<label class="field-label" for="teach-name-in">Name your students see</label>' +
        '<div class="teach-row"><input class="text-in" id="teach-name-in" name="name" maxlength="60" autocomplete="name" required value="' + esc(t.name) + '">' +
        '<button type="submit" class="secondary">Save</button></div></form>' +
        '<div class="move-actions"><button type="button" class="secondary" id="teach-out">Sign out</button></div>' +
        "</div>" +
        '<div class="card teach-card"><h2 class="ch">Your plan</h2><p class="small-note">Teacher tools are free until 31 January 2027. From February 2027 they’re part of the paid teacher plan; its price is announced in January.</p>' +
        '<div class="move-actions"><a class="btn secondary" href="../teacher-plan.html">What’s in the teacher plan</a></div></div>' +
        '<details class="teach-danger"><summary>Delete my account</summary>' +
        "<p>This deletes your account and everything kept for it on Future Perfect English, including the classes you own, their students and their results. You leave the classes you co-teach. It can’t be undone.</p>" +
        '<div class="move-actions"><button type="button" class="danger" id="teach-del">Delete my account</button></div>' +
        "</details>");
    // Tabs: switch here without asking the API again; the address keeps the tab (reload, back).
    const tabs = $$(".home-tabs [role=tab]");
    const show = (k, focus) => {
      tabs.forEach((x) => { const on = x.id === "ht-" + k; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; if (on && focus) x.focus(); });
      $$(".home-panel").forEach((pnl) => { pnl.hidden = pnl.id !== "hp-" + k; });
      S.htab = k;
      fitTabs();
      history.replaceState(null, "", location.pathname + (k === "classes" ? "" : "#" + k));
    };
    fitTabs();
    tabs.forEach((x, i) => {
      x.addEventListener("click", (e) => { e.preventDefault(); show(x.id.slice(3)); });
      x.addEventListener("keydown", (e) => {
        const go = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (go) { e.preventDefault(); show(tabs[(i + go + tabs.length) % tabs.length].id.slice(3), true); }
      });
    });
    // the home's four jobs (Dec 2026): a game, a new exercise, homework, the classes
    $("#hp-classes").addEventListener("click", (e) => {
      const j = e.target.closest("[data-job]");
      if (!j) return;
      e.preventDefault();
      const job = j.dataset.job;
      if (job === "play") { show("screen", true); window.scrollTo(0, 0); }
      else if (job === "make") { show("sets"); const ti = $("#new-set input[name=title]"); if (ti) { ti.scrollIntoView({ block: "center" }); ti.focus(); } }
      else if (job === "hw") {
        const act = (S.classes || []).filter((c) => !c.archived);
        if (act.length === 1) { S.tab = "homework"; S.hwOpen = {}; location.hash = "#class/" + act[0].id + "/homework"; }
        else if (!act.length) { const n = $("#new-class input[name=name]"); n.scrollIntoView({ block: "center" }); n.focus(); toast("Make a class first: then set its homework."); }
        else { const h = $("#my-classes"); h.scrollIntoView({ block: "start" }); h.focus(); toast("Choose the class: its Homework tab has Set homework."); }
      }
      else if (job === "classes") { const h = $("#my-classes"); h.scrollIntoView({ block: "start" }); h.focus(); }
    });
    presentPicker();
    copyPicker();
    $("#new-class").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = e.target;
      if (!f.consent.checked) { toast("Please tick the box about your students first.", "toast-warn"); f.consent.focus(); return; }
      api("/api/classes", { name: f.name.value, level: f.level.value }).then((d) => {
        if (failed(d)) return;
        if (!d.class) { toast(d.error === "too_many" ? "You have too many classes: archive or delete some first." : "Please type a class name.", "toast-warn"); return; }
        S.tab = "students";
        location.hash = "#class/" + d.class.id + "/students";
      });
    });
    $("#new-set").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = e.target;
      api("/api/sets", { title: f.title.value, level: f.level.value }).then((d) => {
        if (failed(d)) return;
        if (!d.set) { toast(d.error === "too_many" ? "You have too many sets: delete some first." : "Please type a title.", "toast-warn"); return; }
        location.hash = "#set/" + d.set.id;
      });
    });
    $("#teach-name").addEventListener("submit", (e) => {
      e.preventDefault();
      api("/api/me/name", { name: $("#teach-name-in").value }).then((d) => {
        if (d.signedIn) { S.teacher = d.teacher; flash("ok", "✓ Name saved."); drawHome(); }
        else if (d.status === 401) signedOut();
        else $("#teach-name").insertAdjacentHTML("afterend", note("bad", "Please type a name (up to 60 characters)."));
      }, offline);
    });
    $("#teach-out").addEventListener("click", () => { api("/api/auth/logout", {}).then(() => signedOut(), offline); });
    const del = $("#teach-del");
    del.addEventListener("click", () => twice(del, "Yes, delete everything", () => {
      api("/api/account/delete", { confirm: "delete" }).then((d) => {
        if (d.deleted) { signedOut(); box.insertAdjacentHTML("afterbegin", note("ok", "✓ Your account was deleted.")); }
        else { del.disabled = false; toast("Your account couldn’t be deleted. Please try again.", "toast-warn"); }
      }, offline);
    }));
  }

  /* ---------- one class ---------- */
  function openClass(id) {
    chrome("class");
    const same = S.cls && S.cls.class.id === id;
    if (!same) { S.results = null; S.writings = null; S.student = ""; box.innerHTML = '<p class="small-note">Loading the class…</p>'; }
    Promise.all([api("/api/classes/" + id), api("/api/classes/" + id + "/results"), api("/api/classes/" + id + "/writings"), loadCatalogue().catch(() => null)]).then(([d, r, w]) => {     // fresh on every tab
      if (failed(d)) return;
      if (d.status === 404) { flash("bad", "That class isn’t in your list."); location.hash = ""; return; }
      S.cls = d;
      S.results = r.results || [];
      S.writings = w.writings || [];
      drawClass();
    }, offline);
  }
  function reload() { S.results = null; openClass(S.cls.class.id); }

  function drawClass() {
    box.onclick = null;            // (the set editor's handler)
    const d = S.cls, c = d.class;
    const toMark = (S.writings || []).filter((w) => !w.returned_at).length;
    if (toMark) writingStyles();
    const tabs = [["students", "Students"], ["homework", "Homework"], ["results", "Results"], ["writing", "Writing" + (toMark ? ' <span class="tab-count" aria-label="' + toMark + ' to mark">' + toMark + "</span>" : "")], ["settings", "Settings"]];
    box.innerHTML = takeFlash() +
      '<p class="teach-back"><a href="#">← All classes</a></p>' +
      '<div class="class-head"><h1>' + esc(c.name) + "</h1>" +
      '<span class="ct-meta">' + (c.level ? esc(c.level) + " · " : "") + d.students.length + " student" + (d.students.length === 1 ? "" : "s") +
      (d.role === "co" ? " · you co-teach this class" : "") + "</span></div>" +
      (c.archived ? note("warn", "This class is archived: students can’t send results or join. Open it again in Settings.") : "") +
      '<div class="teach-tabs" role="tablist">' + tabs.map(([k, l]) =>
        '<a role="tab" href="#class/' + esc(c.id) + "/" + k + '" aria-selected="' + (S.tab === k) + '">' + l + "</a>").join("") + "</div>" +
      '<div id="tab"></div>';
    fitTabs();
    if (S.tab === "writing" && S.wopen) { markWriting($("#tab"), S.wopen); return; }
    ({ students: drawStudents, homework: drawHomework, results: drawResults, writing: drawWriting, settings: drawSettings }[S.tab] || drawStudents)($("#tab"));
  }

  /* ---------- Students ---------- */
  const mailto = (s) => {
    const c = S.cls.class, me = S.teacher.name;
    const body = "Hi " + first(s.name) + ",\n\nThis is your link for " + c.name + " on Future Perfect English:\n\n" + s.link +
      "\n\nOpen it on each phone or computer you use for your English practice and tap Join. Your results will come to me.\n\n" + me;
    return "mailto:?subject=" + encodeURIComponent("Your link for " + c.name) + "&body=" + encodeURIComponent(body);
  };
  function drawStudents(host) {
    const d = S.cls, c = d.class, list = d.students;
    // A new class starts with "Add students"; once there are students, their list comes first and the form after it.
    const addForm = '<form class="card teach-card" id="add-stu"><h2 class="ch">Add students</h2>' +
      '<label class="field-label" for="add-names">One name per line (a first name and an initial is enough)</label>' +
      '<textarea id="add-names" class="text-in" rows="4" maxlength="6000" placeholder="Ana S.&#10;Bruno T.&#10;Carla M."></textarea>' +
      '<div class="move-actions"><button type="submit">Add</button></div></form>';
    host.innerHTML =
      (!d.linksReady ? note("bad", "Student links aren’t switched on yet: the site needs one more setting (LINK_KEY). Your students can’t join until then.") : "") +
      (list.length ? "" : '<p class="teach-empty">No students yet. Add their names: each student gets a personal link, a QR code, or can join with the class code.</p>' + addForm) +
      '<div class="teach-bar">' +
      '<button type="button" class="secondary small" data-act="lock">' + (c.join_locked ? "Joining is closed · Open it" : "Joining is open · Close it") + "</button>" +
      (list.length && d.linksReady ? '<button type="button" class="secondary small" data-act="print">Print QR sheet</button>' +
        '<button type="button" class="secondary small" data-act="copyall">Copy all links</button>' +
        '<button type="button" class="secondary small" data-act="csvlinks">Download links (CSV)</button>' : "") +
      "</div>" +
      (d.linksReady && list.length ? codeCard(d) : "") +
      (list.length ? '<ul class="stu-list">' + list.map((s) => {
        const status = (s.devices ? "✓ Joined on " + s.devices + " device" + (s.devices > 1 ? "s" : "") + (s.last_seen_at ? " · seen " + ago(s.last_seen_at) : "")
          : s.joined_at ? "Joined, then left" : "Not joined yet") + (s.pin ? " · PIN set" : "");
        return '<li class="stu" data-id="' + esc(s.id) + '">' +
          '<div class="stu-main"><b class="stu-name">' + esc(s.name) + '</b><span class="stu-status' + (s.devices ? " on" : "") + '">' + esc(status) + "</span></div>" +
          (s.link ? '<div class="stu-acts">' +
            '<button type="button" class="secondary small" data-act="copy">Copy link</button>' +
            '<button type="button" class="secondary small" data-act="qr" aria-expanded="false">QR code</button>' +
            '<details class="stu-more"><summary class="btn-link small">More</summary><div class="stu-menu">' +
            '<a class="btn secondary small" href="' + esc(mailto(s)) + '">Email the link</a>' +
            '<button type="button" class="secondary small" data-act="rename">Rename</button>' +
            '<button type="button" class="secondary small" data-act="newlink">New link</button>' +
            (s.pin ? '<button type="button" class="secondary small" data-act="resetpin">Reset PIN</button>' : "") +
            '<button type="button" class="secondary small" data-act="recommend">Set homework</button>' +
            '<button type="button" class="danger small" data-act="remove">Remove</button></div></details>' +
            "</div>" : "") +
          '<div class="stu-qr" hidden></div></li>';
      }).join("") + "</ul>" + addForm : "") +
      '<p class="small-note">Each link is personal: a student who opens it joins as that name. If a link reaches the wrong person, use More → New link: the old link and the devices that joined with it stop working.</p>';

    $("#add-stu").addEventListener("submit", (e) => {
      e.preventDefault();
      const names = $("#add-names").value.split(/\n/).map((x) => x.trim()).filter(Boolean);
      if (!names.length) return;
      api("/api/classes/" + c.id + "/students", { names }).then((r) => {
        if (failed(r)) return;
        if (r.error === "too_many") { toast("A class can have up to " + r.max + " students.", "toast-warn"); return; }
        flash("ok", "✓ " + r.added + " student" + (r.added > 1 ? "s" : "") + " added. Send each one their link.");
        reload();
      });
    });
    host.addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]");
      if (!b) return;
      const li = b.closest(".stu"), s = li && list.find((x) => x.id === li.dataset.id), act = b.dataset.act;
      if (act === "lock") api("/api/classes/" + c.id, { join_locked: !c.join_locked }).then((r) => { if (!failed(r)) { c.join_locked = r.class.join_locked; drawClass(); } });
      else if (act === "print") printSheet();
      else if (act === "code-on" || act === "code-new" || act === "code-off") {
        const go = () => api("/api/classes/" + c.id + "/code", { action: act.slice(5) }).then((r) => {
          if (failed(r)) return;
          d.code = r.code;
          if (act === "code-new") flash("ok", "✓ New class code. The old one no longer works; students who already joined stay in.");
          drawClass();
        });
        if (act === "code-on") go(); else twice(b, act === "code-new" ? "Yes, a new code" : "Yes, turn it off", go);
      }
      else if (act === "code-copy") copy(codeAddress() + "  ·  " + spaced(d.code));
      else if (act === "resetpin") twice(b, "Yes, reset the PIN", () => api("/api/students/" + s.id + "/reset-pin", {}).then((r) => {
        if (failed(r)) return;
        flash("ok", "✓ " + s.name + " can choose a new PIN the next time they join with the class code.");
        reload();
      }));
      else if (act === "copy") copy(s.link);
      else if (act === "copyall") copy(list.filter((x) => x.link).map((x) => x.name + ": " + x.link).join("\n"));
      else if (act === "csvlinks") download(fileName(c.name) + "-links.csv", [["Student", "Link", "Joined"]].concat(
        list.filter((x) => x.link).map((x) => [x.name, x.link, x.devices ? "yes" : "no"])));
      else if (act === "qr") {
        const q = $(".stu-qr", li), open = q.hidden;
        q.hidden = !open; b.setAttribute("aria-expanded", String(open));
        if (open && !q.innerHTML) q.innerHTML = window.fpQRsvg(s.link, 180) + '<p class="stu-link">' + esc(s.link) + "</p>";
      }
      else if (act === "rename") {
        const n = prompt("New name for " + s.name, s.name);
        if (n && n.trim()) api("/api/students/" + s.id, { name: n }).then((r) => { if (!failed(r)) reload(); });
      }
      else if (act === "newlink") twice(b, "Yes, make a new link", () => api("/api/students/" + s.id + "/new-link", {}).then((r) => {
        if (failed(r)) return;
        flash("ok", "✓ New link for " + s.name + ". Send it to them: the old one no longer works.");
        reload();
      }));
      else if (act === "remove") twice(b, "Yes, remove " + first(s.name), () => api("/api/students/" + s.id + "/delete", {}).then((r) => {
        if (failed(r)) return;
        flash("ok", "✓ " + s.name + " was removed, with their results.");
        reload();
      }));
      else if (act === "recommend") { S.hwOpen = { student_id: s.id }; location.hash = "#class/" + c.id + "/homework"; }
    });
  }

  /* The class code: students open the class page, type it, pick their name and choose a 4-digit PIN. */
  const spaced = (code) => code.slice(0, 3) + " " + code.slice(3);
  const codeAddress = () => location.origin + "/class.html";
  function codeCard(d) {
    if (!d.code) return '<div class="card teach-card code-card"><h2 class="ch">Class code</h2>' +
      '<p class="small-note">Instead of personal links, students can join with a class code: they open the class page, type the code, pick their name and choose a 4-digit PIN.</p>' +
      '<div class="move-actions"><button type="button" class="secondary small" data-act="code-on">Use a class code</button></div></div>';
    return '<div class="card teach-card code-card"><h2 class="ch">Class code</h2>' +
      '<p class="code-big" aria-label="Class code ' + esc(d.code.split("").join(" ")) + '">' + esc(spaced(d.code)) + "</p>" +
      '<p class="small-note">Students go to <b>' + esc(codeAddress().replace(/^https?:\/\//, "")) + "</b>, type this code, pick their name and choose a 4-digit PIN. " +
      "Next time, on another device, they type the same PIN. Personal links keep working too.</p>" +
      '<div class="move-actions"><button type="button" class="secondary small" data-act="code-copy">Copy</button>' +
      '<button type="button" class="secondary small" data-act="code-new">New code</button>' +
      '<button type="button" class="secondary small" data-act="code-off">Turn off</button></div></div>';
  }

  function printSheet() {
    const d = S.cls;
    let sheet = document.getElementById("print-sheet");
    if (!sheet) { sheet = document.createElement("div"); sheet.id = "print-sheet"; document.body.appendChild(sheet); }
    sheet.innerHTML = d.students.filter((s) => s.link).map((s) =>
      '<div class="ps-card">' + window.fpQRsvg(s.link, 150) +
      '<div class="ps-text"><b>' + esc(s.name) + "</b><span>" + esc(d.class.name) + "</span>" +
      "<span>Scan with your phone’s camera and tap Join.</span><small>" + esc(s.link) + "</small>" +
      (d.code ? "<span>Or go to " + esc(codeAddress().replace(/^https?:\/\//, "")) + " with the class code <b>" + esc(spaced(d.code)) + "</b></span>" : "") +
      "</div></div>").join("");
    window.print();
  }

  /* ---------- Homework ---------- */
  let catalogue = null;
  function loadCatalogue() {
    if (catalogue) return Promise.resolve(catalogue);
    return new Promise((ok, no) => {
      const sc = document.createElement("script");
      sc.src = "catalogue.js?v=" + (window.FP_CATALOGUE_V || 1);
      sc.onload = () => { catalogue = window.FP_CATALOGUE || []; ok(catalogue); };
      sc.onerror = no;
      document.head.appendChild(sc);
    });
  }
  /* A homework item's address: a page of the site at its set, or a teacher's own set (/custom/<id> → set.html). */
  const itemHref = (it) => it.page.indexOf("/custom/") === 0 ? "../set.html#" + it.page.slice(8) : it.page + (it.set ? "#set-" + it.set : "");
  const itemLabel = (e, set) => e.mine ? "My set · " + e.t : e.y === "speaking" ? e.l + " · " + e.t : e.y === "writing" ? e.l + " · Writing · " + e.s[set - 1] : e.s ? e.l + " · " + e.t + " · Set " + set + (e.s[set - 1] && e.s[set - 1] !== "Set " + set ? ": " + e.s[set - 1] : "") : e.l + " · Timed paper (exam mode)";
  /* The best result for one homework item by one student, since the homework was set. */
  function bestFor(a, it, sid) {
    let best = null;
    for (const r of S.results) {
      if (r.student_id !== sid || r.page !== it.page || r.at < a.created_at || (it.set && r.set_no !== it.set)) continue;
      if (!best || r.score / (r.max || 1) > best.score / (best.max || 1)) best = r;
    }
    if (best) return best;
    /* a writing task: done once sent ({writing, pending}); scored out of 20 once returned (the best of its versions) */
    for (const w of S.writings || []) {
      if (w.student_id !== sid || w.page !== it.page || w.sent_at < a.created_at || (it.set && w.task !== it.set)) continue;
      const b = w.returned_at ? { writing: w, score: w.score, max: 20 } : { writing: w, pending: true, score: 0, max: 0 };
      if (!best || (best.pending && !b.pending) || (!b.pending && b.score > best.score)) best = b;
    }
    return best;
  }
  /* A homework cell for a writing: "To mark" or its score, both opening the marking. */
  const wCell = (b, s) => b.pending ? '<td class="wpend"><button type="button" class="linkish" data-wr="' + esc(b.writing.id) + '" title="Mark ' + esc(first(s.name)) + '’s text">To mark</button></td>'
    : '<td class="' + (pct(b.score, b.max) >= 70 ? "good" : "low") + '"><button type="button" class="linkish" data-wr="' + esc(b.writing.id) + '" title="' + esc(first(s.name)) + '’s text, marked">' + b.score + "/20</button></td>";
  const openWriting = (wid) => { location.hash = "#class/" + S.cls.class.id + "/writing/" + wid; };
  function forWhom(a) { return a.student_id ? ((S.cls.students.find((s) => s.id === a.student_id) || {}).name || "one student") : "Whole class"; }
  function targets(a) { return a.student_id ? S.cls.students.filter((s) => s.id === a.student_id) : S.cls.students; }

  /* ---------- worksheets to print (worksheet.html, worksheet.js) ---------- */
  const PRINTS = ["sentences", "kwt", "mc-texts", "mc-reading", "matching", "gapped", "mc-cloze", "open-cloze", "word-form", "writing"];
  function worksheetHref(items, title) {
    const p = new URLSearchParams();
    p.set("w", items.map((it) => it.page + ":" + (it.set || 1)).join(","));
    if (title) p.set("t", title);
    return "../worksheet.html#" + p.toString();
  }
  function printable(it) {
    if (it.page.indexOf("/custom/") === 0) return true;
    const e = (catalogue || []).find((c) => c.f === it.page);
    return !!e && PRINTS.includes(e.y) && it.set > 0;
  }

  /* ---------- the class screen (teach/present.html) ---------- */
  const SHOWABLE = ["sentences", "kwt", "mc-texts", "mc-cloze", "open-cloze", "word-form"];
  const isSpeaking = (page) => /\/speaking-\d+\.html$/.test(page);
  const presentHref = (page, set) => isSpeaking(page) ? page + "#present"      // a speaking test: its own class-screen view (speaking.js)
    : "present.html#p=" + encodeURIComponent(page) + (page.indexOf("/custom/") === 0 ? "" : "&s=" + (set || 1));
  /* the live quiz (teach/live.html): the same sets as the class screen, speaking tests aside */
  const liveHref = (page, set) => "live.html#p=" + encodeURIComponent(page) + (page.indexOf("/custom/") === 0 ? "" : "&s=" + (set || 1));
  /* Can this homework item be shown one question at a time? (a teacher's set: yes, unless it is a writing task) */
  function showable(it) {
    if (it.page.indexOf("/custom/") === 0) { const x = (S.sets || []).find((y) => "/custom/" + y.id === it.page); return !x || !["write", "reading", "matching", "gapped"].includes(x.kind); }
    const e = (catalogue || []).find((c) => c.f === it.page);
    return !!e && ((SHOWABLE.includes(e.y) && it.set > 0) || e.y === "speaking");
  }
  /* Copy a whole set of the site's exercises (any kind, writing tasks too) as a set of the teacher's own, and open it. */
  const COPYABLE = ["sentences", "kwt", "mc-texts", "mc-reading", "matching", "gapped", "mc-cloze", "open-cloze", "word-form", "writing"];
  function copyPicker() {
    const host = $("#copy-site");
    if (!host) return;
    host.addEventListener("toggle", () => {
      if (!host.open || host.dataset.ready) return;
      host.dataset.ready = "1";
      loadCatalogue().then((site) => {
        const cat = site.filter((e) => COPYABLE.includes(e.y) && e.s);
        const lv = $("#cs-level"), pg = $("#cs-page"), st = $("#cs-set");
        if (!lv) return;
        lv.innerHTML = Array.from(new Set(cat.map((e) => e.l))).map((l) => "<option>" + esc(l) + "</option>").join("");
        const pages = () => { pg.innerHTML = cat.map((e, k) => (e.l === lv.value ? '<option value="' + k + '">' + esc((e.k ? e.k.replace(/^Reading and Use of English, /, "") + ": " : "") + e.t) + "</option>" : "")).join(""); sets(); };
        const sets = () => { const e = cat[+pg.value]; st.innerHTML = e ? e.s.map((t, k) => '<option value="' + (k + 1) + '">' + esc(e.y === "writing" ? t : "Set " + (k + 1) + (t !== "Set " + (k + 1) ? ": " + t : "")) + "</option>").join("") : ""; };
        lv.addEventListener("change", pages); pg.addEventListener("change", sets);
        pages();
        $("#cs-go").addEventListener("click", () => {
          const e = cat[+pg.value], set = +st.value, msg = $("#cs-msg");
          if (!e || !window.fpSetCopy) return;
          msg.className = "move-msg"; msg.textContent = "Copying…";
          const got = e.y === "writing"
            ? fetch(new URL(e.f.replace(/^\//, ""), ROOT).href, { cache: "no-store" }).then((r) => r.text()).then((html) => window.fpSetCopy.writingTask(html, set, e.l))
            : loadData(e.d).then((SETS) => SETS[set - 1]);
          got.then((S) => {
            const body = window.fpSetCopy.fromSite(S, { page: e.f, set, level: e.l, title: e.y === "writing" ? e.l + " · " + e.s[set - 1] : S.textTitle || e.s[set - 1] || e.t,
              label: e.l + " · " + e.t + " · Set " + set });
            if (!body) throw new Error("kind");
            delete body.skipped;
            return api("/api/sets", { title: body.title, level: body.level }).then((c) => {
              if (failed(c) || !c.set) throw new Error("create");
              return api("/api/sets/" + c.set.id, body).then((sv) => { if (!sv.saved) throw new Error("save"); flash("ok", "✓ Copied. This set is yours now: change anything, it saves by itself."); location.hash = "#set/" + c.set.id; });
            });
          }).catch(() => { msg.className = "move-msg bad"; msg.textContent = "That didn’t work. Please try again."; });
        });
      });
    });
  }
  /* The Games tab: the shared launcher (teach/launcher.js), with the teacher's own sets first. */
  function presentPicker() {
    const host = $("#pr-pick");
    if (!host || !window.fpLauncher) return;
    loadCatalogue().then(() => {
      if (!host.isConnected) return;               // the teacher has moved on to another view
      const own = (S.sets || []).filter((x) => !["write", "reading", "matching", "gapped"].includes(x.kind)).map((x) => ({ l: "My sets", f: "/custom/" + x.id, t: x.title, s: ["The whole set"], mine: true }));
      window.fpLauncher.mount(host, { own, signedIn: true });
    }, () => { host.hidden = true; });
  }

  function drawHomework(host) {
    const d = S.cls, list = d.assignments;
    const m = d.message;
    host.innerHTML =
      '<details class="card teach-card hw-msgbox"' + (m ? " open" : "") + '><summary><b>Message to the class</b>' + (m ? ' <span class="ct-meta">· shown since ' + esc(fmt(DATE, m.at)) + "</span>" : ' <span class="ct-meta">· none</span>') + "</summary>" +
      '<p class="small-note">Students see it at the top of My class, e.g. “Test on Friday: units 3 and 4.”</p>' +
      '<textarea class="text-in" id="cm-text" rows="2" maxlength="1000" placeholder="A short message for everyone in the class">' + esc(m ? m.text : "") + "</textarea>" +
      '<div class="move-actions"><button type="button" class="secondary small" data-act="msg">Save the message</button>' +
      (m ? '<button type="button" class="secondary small" data-act="nomsg">Remove it</button>' : "") + "</div></details>" +
      '<div class="teach-bar"><button type="button" data-act="new">Set homework</button></div>' +
      '<div id="hw-form"></div>' +
      (list.length ? list.map((a) => {
        const studs = targets(a);
        const done = studs.filter((s) => a.items.every((it) => bestFor(a, it, s.id))).length;
        const late = a.due_at && nowS() > a.due_at;
        return '<details class="card hw" data-id="' + esc(a.id) + '">' +
          '<summary><span class="hw-title">' + esc(a.title) + '</span><span class="ct-meta">' + esc(forWhom(a)) +
          (a.due_at ? " · " + (late ? "was due " : "due ") + fmt(DAY, a.due_at) : "") + " · " + done + " of " + studs.length + " done</span></summary>" +
          (a.note ? '<p class="hw-note">' + esc(a.note) + "</p>" : "") +
          '<p class="small-note">' + esc(ANSWERS[a.answers] || "") + " · set " + fmt(DATE, a.created_at) + "</p>" +
          '<div class="table-wrap"><table class="hw-table"><thead><tr><th>Student</th>' + a.items.map((it, i) => '<th title="' + esc(it.label) + '">' + (i + 1) + "</th>").join("") + "</tr></thead><tbody>" +
          studs.map((s) => "<tr><th>" + esc(s.name) + "</th>" + a.items.map((it) => {
            const b = bestFor(a, it, s.id);
            if (b && b.writing) return wCell(b, s);
            return b ? '<td class="' + (pct(b.score, b.max) >= 70 ? "good" : "low") + '">' + (b.has_answers ? '<button type="button" class="linkish" data-rv="' + b.id + '" title="See the set as ' +
              esc(first(s.name)) + ' left it">' + b.score + "/" + b.max + "</button>" : b.score + "/" + b.max) + "</td>" : '<td class="none">–</td>';
          }).join("") + "</tr>").join("") + "</tbody></table></div>" +
          '<ol class="hw-key">' + a.items.map((it) => '<li><a href="' + esc(itemHref(it)) + '" target="_blank" rel="noopener">' + esc(it.label) + "</a>" +
            (showable(it) ? ' · <a class="hw-present" href="' + esc(presentHref(it.page, it.set)) + '" target="_blank" rel="noopener" title="One question at a time, for the class screen">Present</a>' : "") +
            (printable(it) ? ' · <a class="hw-ws" href="' + esc(worksheetHref([it], "")) + '" target="_blank" rel="noopener">Worksheet</a>' : "") + "</li>").join("") + "</ol>" +
          (a.items.filter(printable).length > 1 ? '<p class="small-note"><a class="hw-ws-all" href="' + esc(worksheetHref(a.items.filter(printable), a.title)) + '" target="_blank" rel="noopener">All of it as one worksheet</a></p>' : "") +
          '<div class="move-actions"><button type="button" class="secondary small" data-act="csv">Download CSV</button>' +
          '<button type="button" class="secondary small" data-act="edit">Change</button><button type="button" class="secondary small" data-act="copyto">Copy to another class</button>' +
          '<button type="button" class="danger small" data-act="del">Delete</button></div><div class="hw-more"></div></details>';
      }).join("") : '<p class="small-note">No homework yet.</p>');
    host.addEventListener("click", (e) => {
      const rv = e.target.closest("[data-rv]");
      if (rv) { review(S.results.find((x) => String(x.id) === rv.dataset.rv)); return; }
      const wr = e.target.closest("[data-wr]");
      if (wr) { openWriting(wr.dataset.wr); return; }
      const b = e.target.closest("[data-act]");
      if (!b) return;
      const card = b.closest(".hw"), a = card && list.find((x) => x.id === card.dataset.id);
      if (b.dataset.act === "msg" || b.dataset.act === "nomsg") {
        api("/api/classes/" + d.class.id + "/message", { text: b.dataset.act === "msg" ? $("#cm-text").value : "" }).then((r) => {
          if (failed(r)) return;
          flash("ok", r.message ? "✓ Message saved: your students see it in My class." : "✓ Message removed.");
          openClass(d.class.id);
        });
        return;
      }
      if (b.dataset.act === "new") { S.hwOpen = S.hwOpen || {}; hwForm($("#hw-form")); }
      else if (b.dataset.act === "csv") csvAssignment(a);
      else if (b.dataset.act === "edit") hwEdit(card.querySelector(".hw-more"), a);
      else if (b.dataset.act === "copyto") hwCopy(card.querySelector(".hw-more"), a);
      else if (b.dataset.act === "del") twice(b, "Yes, delete it", () => api("/api/assignments/" + a.id + "/delete", {}).then((r) => {
        if (failed(r)) return;
        flash("ok", "✓ Homework deleted.");
        openClass(S.cls.class.id);
      }));
    });
    if (S.hwOpen) hwForm($("#hw-form"));
  }

  const dayInput = (t) => { if (!t) return ""; const d = new Date(t * 1000), p = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); };
  const endOfDay = (v) => { if (!v) return null; const [y, m, dd] = v.split("-").map(Number); return Math.floor(new Date(y, m - 1, dd, 23, 59, 59).getTime() / 1000); };
  /* Change homework already set: title, due date, when answers show, note (its exercises stay as they are). */
  function hwEdit(host, a) {
    host.innerHTML = '<form class="card teach-card hw-edit"><h2 class="ch">Change this homework</h2>' +
      '<label class="field-label">Title<input class="text-in" name="title" maxlength="120" value="' + esc(a.title) + '"></label>' +
      '<label class="field-label">Due date (optional)<input class="text-in" type="date" name="due" value="' + dayInput(a.due_at) + '"></label>' +
      '<fieldset class="hw-answers"><legend class="field-label">When can students see the answers?</legend>' +
      Object.entries(ANSWERS).map(([k, l]) => '<label><input type="radio" name="answers" value="' + k + '"' + (a.answers === k ? " checked" : "") + "> " + esc(l) + "</label>").join("") + "</fieldset>" +
      '<label class="field-label">Note to students<textarea class="text-in" name="note" rows="2" maxlength="1000">' + esc(a.note) + "</textarea></label>" +
      '<p class="move-msg bad hw-emsg"></p><div class="move-actions"><button type="submit">Save</button><button type="button" class="secondary" data-x>Cancel</button></div></form>';
    const f = host.querySelector("form");
    f.querySelector("[data-x]").addEventListener("click", () => { host.innerHTML = ""; });
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = (n) => f.querySelector("[name=" + n + "]").value;
      const due = endOfDay(val("due")), answers = (f.querySelector("input[name=answers]:checked") || {}).value;
      const msg = f.querySelector(".hw-emsg");
      if (answers === "after_due" && !due) { msg.textContent = "Choose a due date, or another option for the answers."; return; }
      if (due && due !== a.due_at && due < nowS()) { msg.textContent = "The due date is in the past."; return; }
      api("/api/assignments/" + a.id, { title: val("title"), due_at: due, answers, note: val("note") }).then((r) => {
        if (failed(r)) return;
        if (!r.assignment) { msg.textContent = r.error === "title" ? "The homework needs a title." : "That didn’t work. Please check the form."; return; }
        flash("ok", "✓ Homework changed. Students see the change under My class.");
        openClass(S.cls.class.id);
      });
    });
  }
  /* The same homework for another of the teacher's classes (for the whole class there). */
  function hwCopy(host, a) {
    host.innerHTML = '<p class="small-note">Loading your classes…</p>';
    api("/api/classes").then((r) => {
      if (failed(r)) return;
      const others = (r.classes || []).filter((c) => c.id !== S.cls.class.id && !c.archived);
      if (!others.length) { host.innerHTML = note("warn", "You have no other class to copy it to."); return; }
      host.innerHTML = '<form class="card teach-card hw-copy"><h2 class="ch">Copy “' + esc(a.title) + '” to another class</h2>' +
        '<div class="teach-row"><select name="cls" aria-label="Class">' + others.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>").join("") + "</select>" +
        '<label>Due <input class="text-in" type="date" name="due" value="' + (a.due_at && a.due_at > nowS() ? dayInput(a.due_at) : "") + '"></label></div>' +
        '<p class="small-note">It goes to the whole class. You can change it there afterwards.</p>' +
        '<p class="move-msg bad hw-cmsg"></p><div class="move-actions"><button type="submit">Copy</button><button type="button" class="secondary" data-x>Cancel</button></div></form>';
      const f = host.querySelector("form");
      f.querySelector("[data-x]").addEventListener("click", () => { host.innerHTML = ""; });
      f.addEventListener("submit", (e) => {
        e.preventDefault();
        const due = endOfDay(f.due.value);
        if (due && due < nowS()) { f.querySelector(".hw-cmsg").textContent = "The due date is in the past."; return; }
        api("/api/assignments/" + a.id + "/copy", { class_id: f.cls.value, due_at: due }).then((x) => {
          if (failed(x)) return;
          if (!x.assignment) { f.querySelector(".hw-cmsg").textContent = "That didn’t work. Please try again."; return; }
          const name = f.cls.options[f.cls.selectedIndex].text;
          host.innerHTML = note("ok", "✓ Copied to " + name + ".") + '<p><a href="#class/' + esc(f.cls.value) + '/homework">Open ' + esc(name) + "</a></p>";
        });
      });
    }, offline);
  }

  function hwForm(host) {
    const d = S.cls, pre = S.hwOpen || {};
    const items = [];
    host.innerHTML = '<p class="small-note">Loading the exercises…</p>';
    Promise.all([loadCatalogue(), api("/api/sets")]).then(([site, mine]) => {
      const own = (mine.sets || []).map((x) => ({ l: "My sets", f: "/custom/" + x.id, k: "My sets", t: x.title, s: [x.kind === "write" ? "The writing task (students send you their text)" : "The whole set (" + x.items + (x.kind === "text" ? " gaps)" : " questions)")], mine: true }));
      const cat = own.concat(site);
      const levels = Array.from(new Set(cat.map((e) => e.l)));
      const lv0 = pre.set_id && own.length ? "My sets" : levels.includes(d.class.level) ? d.class.level : levels.filter((l) => l !== "My sets")[0];
      host.innerHTML = '<form class="card teach-card" id="hw-new"><h2 class="ch">Set homework</h2>' +
        '<label class="field-label" for="hw-for">For</label><select id="hw-for" name="for"><option value="">The whole class</option>' +
        d.students.map((s) => '<option value="' + esc(s.id) + '"' + (pre.student_id === s.id ? " selected" : "") + ">" + esc(s.name) + "</option>").join("") + "</select>" +
        '<fieldset class="hw-pick"><legend class="field-label">Exercises</legend>' +
        '<div class="teach-row"><select id="hw-level" aria-label="Level">' + levels.map((l) => '<option' + (l === lv0 ? " selected" : "") + ">" + l + "</option>").join("") + "</select>" +
        '<select id="hw-page" aria-label="Page"></select></div>' +
        '<div id="hw-sets" class="hw-sets"></div>' +
        '<button type="button" class="secondary small" id="hw-add">Add the sets I ticked</button></fieldset>' +
        '<ol id="hw-items" class="hw-chosen"></ol>' +
        '<label class="field-label" for="hw-title">Title</label><input class="text-in" id="hw-title" maxlength="120" placeholder="e.g. Articles practice">' +
        '<label class="field-label" for="hw-due">Due date (optional)</label><input class="text-in" type="date" id="hw-due">' +
        '<fieldset class="hw-answers"><legend class="field-label">When can students see the answers?</legend>' +
        '<label><input type="radio" name="answers" value="now" checked> Right after they check a set</label>' +
        '<label><input type="radio" name="answers" value="after_due"> After the due date</label>' +
        '<label><input type="radio" name="answers" value="never"> Not on the site: I’ll go through them in class</label></fieldset>' +
        '<label class="field-label" for="hw-note">Note to students (optional)</label><textarea class="text-in" id="hw-note" rows="2" maxlength="1000"></textarea>' +
        '<p class="move-msg bad" id="hw-msg"></p>' +
        '<div class="move-actions"><button type="submit">Set homework</button><button type="button" class="secondary" id="hw-cancel">Cancel</button></div></form>';
      const fillPages = () => {
        const l = $("#hw-level").value, sel = $("#hw-page");
        let last = "";
        sel.innerHTML = cat.map((e, i) => {
          if (e.l !== l) return "";
          const k = e.k.replace(/, Part \d+$/, "");
          const og = k !== last ? (last ? "</optgroup>" : "") + '<optgroup label="' + esc(k) + '">' : "";
          last = k;
          return og + '<option value="' + i + '">' + esc((e.k.match(/Part \d+$/) ? e.k.match(/Part \d+$/)[0] + ": " : "") + e.t) + "</option>";
        }).join("") + (last ? "</optgroup>" : "");
        fillSets();
      };
      const fillSets = () => {
        const e = cat[+$("#hw-page").value];
        $("#hw-sets").innerHTML = !e ? "" : e.mine ? '<label><input type="checkbox" value="1" checked> ' + esc(e.s[0]) + "</label>"
          : e.y === "writing" ? '<p class="small-note">Students write on the site and press “Send to my teacher”. You mark their texts in the Writing tab.</p>' +
            e.s.map((t, i) => '<label><input type="checkbox" value="' + (i + 1) + '"> ' + esc(t) + "</label>").join("")
          : e.s ? e.s.map((t, i) => '<label><input type="checkbox" value="' + (i + 1) + '"> Set ' + (i + 1) + (t !== "Set " + (i + 1) ? ": " + esc(t) : "") + "</label>").join("")
          : e.y === "speaking" ? '<p class="small-note">Students do the test with a partner (or record themselves), tick the examiners’ criteria at the end and press “I’ve done this test”. You see it as done, with how many criteria they ticked. Their recordings stay on their device.</p>' +
            '<label><input type="checkbox" value="0" checked> The whole test</label>'
          : '<label><input type="checkbox" value="0" checked> A timed paper (any)</label>';
      };
      const drawItems = () => {
        $("#hw-items").innerHTML = items.map((it, i) => "<li>" + esc(it.label) + ' <button type="button" class="linkish" data-rm="' + i + '">remove</button></li>').join("");
      };
      $("#hw-level").addEventListener("change", fillPages);
      $("#hw-page").addEventListener("change", fillSets);
      $("#hw-add").addEventListener("click", () => {
        const e = cat[+$("#hw-page").value];
        $$("#hw-sets input:checked").forEach((x) => {
          const set = +x.value;
          if (!items.some((it) => it.page === e.f && it.set === set)) items.push({ page: e.f, set, label: itemLabel(e, set) });
        });
        $$("#hw-sets input").forEach((x) => { x.checked = !e.s || !!e.mine; });
        if (!$("#hw-title").value && items.length) $("#hw-title").placeholder = e.t;
        drawItems();
      });
      $("#hw-items").addEventListener("click", (ev) => { const r = ev.target.closest("[data-rm]"); if (r) { items.splice(+r.dataset.rm, 1); drawItems(); } });
      $("#hw-cancel").addEventListener("click", () => { S.hwOpen = null; host.innerHTML = ""; });
      $("#hw-new").addEventListener("submit", (ev) => {
        ev.preventDefault();
        const msg = $("#hw-msg");
        if (!items.length) { msg.textContent = "Tick at least one set and press “Add the sets I ticked”."; return; }
        const answers = ($("#hw-new").querySelector("input[name=answers]:checked") || {}).value || "now";
        const dv = $("#hw-due").value;
        let due = null;
        if (dv) { const [y, m, dd] = dv.split("-").map(Number); due = Math.floor(new Date(y, m - 1, dd, 23, 59, 59).getTime() / 1000); }
        if (answers === "after_due" && !due) { msg.textContent = "Choose a due date, or another option for the answers."; return; }
        if (due && due < nowS()) { msg.textContent = "The due date is in the past."; return; }
        api("/api/classes/" + d.class.id + "/assignments", {
          title: $("#hw-title").value || $("#hw-title").placeholder.replace(/^e\.g\. .*/, ""), note: $("#hw-note").value, items, due_at: due, answers,
          student_id: $("#hw-for").value || null
        }).then((r) => {
          if (failed(r)) return;
          if (!r.assignment) { msg.textContent = "That didn’t work. Please check the form."; return; }
          S.hwOpen = null;
          flash("ok", "✓ Homework set. Your students see it under My class.");
          openClass(d.class.id);
        });
      });
      fillPages();
      if (pre.items) {               // suggested practice (Results): the sets chosen already
        pre.items.forEach((it) => { if (!items.some((x) => x.page === it.page && x.set === it.set)) items.push({ page: it.page, set: it.set, label: it.label }); });
        drawItems();
        if (pre.title) $("#hw-title").value = pre.title;
      }
      if (pre.set_id) {
        const k = cat.findIndex((e) => e.f === "/custom/" + pre.set_id);
        if (k >= 0) { $("#hw-page").value = String(k); fillSets(); $("#hw-add").click(); $("#hw-title").value = cat[k].t; }
      }
      host.scrollIntoView({ behavior: "smooth", block: "start" });
    }, () => { host.innerHTML = note("bad", "The list of exercises couldn’t be loaded. Please reload the page."); });
  }

  /* ---------- Results ---------- */
  function inPeriod() {
    const since = S.period ? nowS() - S.period * 86400 : 0;
    return S.results.filter((r) => r.at >= since && (!S.student || r.student_id === S.student));
  }
  const sname = (id) => (S.cls.students.find((s) => s.id === id) || {}).name || "(removed)";
  function drawResults(host) {
    const d = S.cls, rows = inPeriod();
    const per = d.students.map((s) => {
      const mine = rows.filter((r) => r.student_id === s.id);
      const sc = mine.reduce((a, r) => a + r.score, 0), mx = mine.reduce((a, r) => a + r.max, 0);
      return { s, n: mine.length, p: mx ? pct(sc, mx) : null, last: mine.length ? mine[0].at : null };
    });
    const one = S.student ? d.students.find((s) => s.id === S.student) : null;
    let detail = "";
    if (one) {
      const byPart = {};
      rows.forEach((r) => { const k = r.part || r.page; (byPart[k] = byPart[k] || { s: 0, m: 0, n: 0 }); byPart[k].s += r.score; byPart[k].m += r.max; byPart[k].n++; });
      const weak = Object.entries(byPart).filter(([, v]) => v.n >= 2 && v.m).map(([k, v]) => [k, pct(v.s, v.m), v.n]).sort((a, b) => a[1] - b[1]).slice(0, 3);
      const sugg = suggestFor(one, weak.filter((w) => w[1] < 80).map((w) => w[0]), rows);
      S.suggest = sugg.length ? { student_id: one.id, items: sugg, title: "Practice: " + Array.from(new Set(sugg.map((it) => it.topic))).join(", ").slice(0, 100) } : null;
      detail = '<div class="card teach-card"><h2 class="ch">' + esc(one.name) + "</h2>" +
        (weak.length ? '<p class="small-note">Lowest scores in this period:</p><ul class="weak-list">' + weak.map(([k, p, n]) => "<li><b>" + p + "%</b> " + esc(k) + ' <span class="ct-meta">(' + n + " sets)</span></li>").join("") + "</ul>" : "") +
        (sugg.length ? '<p class="small-note">Suggested practice: the next sets ' + esc(first(one.name)) + " hasn’t done on those pages: " + sugg.map((it) => esc(it.label)).join("; ") + ".</p>" : "") +
        '<div class="move-actions">' + (sugg.length ? '<button type="button" class="small" data-act="suggest">Set the suggested practice</button>' : "") +
        '<button type="button" class="secondary small" data-act="recommend">Set homework for ' + esc(first(one.name)) + "</button>" +
        '<button type="button" class="secondary small" data-act="report">Progress report</button></div></div>';
    }
    host.innerHTML =
      '<div class="teach-bar">' +
      '<select id="res-who" aria-label="Student"><option value="">All students</option>' + d.students.map((s) => '<option value="' + esc(s.id) + '"' + (S.student === s.id ? " selected" : "") + ">" + esc(s.name) + "</option>").join("") + "</select>" +
      '<select id="res-period" aria-label="Period">' + [[7, "Last 7 days"], [30, "Last 30 days"], [90, "Last 90 days"], [0, "Everything"]].map(([v, l]) => '<option value="' + v + '"' + (S.period === v ? " selected" : "") + ">" + l + "</option>").join("") + "</select>" +
      '<button type="button" class="secondary small" data-act="csv"' + (rows.length ? "" : " disabled") + ">Download CSV</button>" +
      '<button type="button" class="secondary small" data-act="refresh">Refresh</button>' +
      (d.students.length ? '<button type="button" class="secondary small" data-act="' + (one ? "report" : "reports") + '">' + (one ? "Progress report" : "Progress reports") + "</button>" : "") + "</div>" +
      (!one ? (d.students.length ? '<div class="table-wrap"><table class="res-table"><thead><tr><th>Student</th><th>Sets</th><th>Average</th><th>Last active</th></tr></thead><tbody>' +
        per.map((x) => '<tr><th><button type="button" class="linkish" data-who="' + esc(x.s.id) + '">' + esc(x.s.name) + "</button></th><td>" + x.n + "</td>" +
          '<td class="' + (x.p == null ? "none" : x.p >= 70 ? "good" : "low") + '">' + (x.p == null ? "–" : x.p + "%") + "</td><td>" + esc(x.last ? ago(x.last) : "–") + "</td></tr>").join("") +
        "</tbody></table></div>" : '<p class="small-note">Add students first: their results appear here.</p>') + gradebook() : detail) +
      "<h2 class='ch'>" + (one ? "Sets checked" : "Latest results") + "</h2>" +
      (rows.length ? '<ul class="res-list">' + rows.slice(0, one ? 300 : 60).map((r) =>
        '<li><details><summary><span class="rl-main">' + (one ? "" : "<b>" + esc(sname(r.student_id)) + "</b> · ") + esc(r.part || r.page) + " · Set " + r.set_no +
        (r.title ? " · " + esc(r.title) : "") + '</span><span class="rl-score ' + (pct(r.score, r.max) >= 70 ? "good" : "low") + '">' + r.score + "/" + r.max + "</span></summary>" +
        '<p class="small-note">' + esc(fmt(TIME, r.at)) + (r.seconds ? " · " + Math.max(1, Math.round(r.seconds / 60)) + " min" : "") + (r.attempt > 1 ? " · attempt " + r.attempt : "") +
        (r.revealed ? " · looked at the answers" : "") + "</p>" +
        (r.mistakes.length ? '<ul class="mistakes">' + r.mistakes.map(mistakeLine).join("") + "</ul>" : '<p class="small-note">No mistakes.</p>') +
        (r.has_answers ? '<div class="move-actions"><button type="button" class="secondary small" data-rv="' + r.id + '">See the set as ' + esc(first(sname(r.student_id))) + " left it</button></div>" : "") +
        "</details></li>").join("") + "</ul>" : '<p class="small-note">No results in this period yet.</p>');
    $("#res-who").addEventListener("change", (e) => { S.student = e.target.value; drawResults(host); });
    $("#res-period").addEventListener("change", (e) => { S.period = +e.target.value; drawResults(host); });
    host.onclick = (e) => {
      const rv = e.target.closest("[data-rv]");
      if (rv) { review(S.results.find((x) => String(x.id) === rv.dataset.rv)); return; }
      const gb = e.target.closest("[data-gb]");
      if (gb) { const [aid, sid] = gb.dataset.gb.split("|"); reviewHomework(S.cls.assignments.find((x) => x.id === aid), S.cls.students.find((x) => x.id === sid)); return; }
      const w = e.target.closest("[data-who]");
      if (w) { S.student = w.dataset.who; drawResults(host); return; }
      const b = e.target.closest("[data-act]");
      if (!b) return;
      if (b.dataset.act === "csv") csvResults(rows);
      else if (b.dataset.act === "wr") openWriting(b.dataset.wid);
      else if (b.dataset.act === "gbcsv") csvGradebook();
      else if (b.dataset.act === "report") reportDialog(one);
      else if (b.dataset.act === "reports") reportDialog(null);
      else if (b.dataset.act === "refresh") reload();
      else if (b.dataset.act === "suggest" && S.suggest) { S.hwOpen = S.suggest; location.hash = "#class/" + d.class.id + "/homework"; }
      else if (b.dataset.act === "recommend") { S.hwOpen = { student_id: S.student }; location.hash = "#class/" + d.class.id + "/homework"; }
    };
  }

  /* Suggested practice for one student: for each weak part (its label in the results), the next two sets of that page
     the student hasn't done yet (from the catalogue's sets; whole-text reading parts and timed papers are left out). */
  function suggestFor(st, parts, rows) {
    if (!catalogue) return [];
    const out = [];
    for (const part of parts) {
      const pages = {};
      rows.forEach((r) => { if ((r.part || r.page) === part) pages[r.page] = (pages[r.page] || 0) + 1; });
      const page = Object.keys(pages).sort((a, b) => pages[b] - pages[a])[0];
      const e = page && catalogue.find((c) => c.f === page);
      if (!e || !e.s || ["mc-reading", "gapped", "matching", "listening"].includes(e.y)) continue;
      const done = new Set(S.results.filter((r) => r.student_id === st.id && r.page === page).map((r) => r.set_no));
      const next = e.s.map((t, i) => i + 1).filter((n) => !done.has(n)).slice(0, 2);
      next.forEach((n) => out.push({ page, set: n, label: itemLabel(e, n), topic: e.t }));
    }
    return out.slice(0, 6);
  }

  /* The class gradebook: every student against every homework, newest homework first: how many of its sets they
     did and their average on them. (Each homework's own grid, set by set, is in the Homework tab.) */
  function gbCell(a, s) {
    if (a.student_id && a.student_id !== s.id) return null;
    const bs = a.items.map((it) => bestFor(a, it, s.id)), got = bs.filter(Boolean);
    const sc = got.reduce((x, b) => x + b.score, 0), mx = got.reduce((x, b) => x + b.max, 0);       // writing not marked yet: 0/0
    return { done: got.length, all: a.items.length, p: mx ? pct(sc, mx) : null, pending: got.filter((b) => b.pending).length };
  }
  function gradebook() {
    const d = S.cls, hw = d.assignments.slice(0, 12);
    if (!hw.length || !d.students.length) return "";
    return '<h2 class="ch">Homework</h2><div class="table-wrap"><table class="res-table gb-table"><thead><tr><th>Student</th>' +
      hw.map((a) => '<th title="' + esc(a.title) + '">' + esc(a.title.length > 18 ? a.title.slice(0, 17) + "…" : a.title) +
        (a.due_at ? '<span class="gb-due">' + esc(fmt(DAY, a.due_at)) + "</span>" : "") + "</th>").join("") + "</tr></thead><tbody>" +
      d.students.map((s) => "<tr><th>" + esc(s.name) + "</th>" + hw.map((a) => {
        const c = gbCell(a, s);
        if (!c) return '<td class="none">·</td>';
        if (!c.done) return '<td class="' + (a.due_at && nowS() > a.due_at ? "low" : "none") + '">' + (a.due_at && nowS() > a.due_at ? "missing" : "–") + "</td>";
        return '<td class="' + (c.p == null ? "wpend" : c.p >= 70 ? "good" : "low") + '"><button type="button" class="linkish" data-gb="' + esc(a.id + "|" + s.id) + '" title="See ' + esc(first(s.name)) + '’s sets">' +
          c.done + "/" + c.all + (c.p != null ? " · " + c.p + "%" : "") + (c.pending ? " · " + c.pending + " to mark" : "") + "</button></td>";
      }).join("") + "</tr>").join("") + "</tbody></table></div>" +
      '<div class="move-actions"><button type="button" class="secondary small" data-act="gbcsv">Download the gradebook (CSV)</button></div>';
  }
  function csvGradebook() {
    const d = S.cls, hw = d.assignments;
    download(fileName(d.class.name) + "-gradebook.csv", [["Student"].concat(hw.map((a) => a.title + (a.due_at ? " (due " + stamp(a.due_at).slice(0, 10) + ")" : "")))].concat(
      d.students.map((s) => [s.name].concat(hw.map((a) => { const c = gbCell(a, s); return !c ? "" : c.done + "/" + c.all + (c.p != null ? " " + c.p + "%" : ""); })))));
  }

  /* ---------- CSV (for Excel and Google Sheets; semicolons and a BOM so Excel in Portuguese keeps columns and accents) ---------- */
  function csvCell(v) {
    if (typeof v === "number") return String(v);
    let s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;          // never a formula in a spreadsheet
    return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function download(name, rows) {
    const text = "﻿" + rows.map((r) => r.map(csvCell).join(";")).join("\r\n") + "\r\n";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const stamp = (t) => { const d = new Date(t * 1000), p = (n) => String(n).padStart(2, "0"); return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()); };
  const fileName = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "class";
  /* ---------- a checked set, as the student left it ----------
     The set is built with quiz.js from the page's own data file (or the teacher's set), the student's answers are put
     back (results sent since the answers were kept: has_answers) and it is marked, as the student saw it. */
  let quizReady = null, dataQueue = Promise.resolve();
  const setCache = {};
  function needQuiz() {
    if (window.c1Quiz) return Promise.resolve();
    if (!quizReady) quizReady = new Promise((ok, no) => {
      const sc = document.createElement("script");
      sc.src = QUIZ_SRC; sc.onload = ok; sc.onerror = () => { quizReady = null; no(new Error("quiz")); };
      document.head.appendChild(sc);
    });
    return quizReady;
  }
  /* A data file sets window.SETS: load one at a time and take its sets. */
  function dataSets(src) {
    const run = () => new Promise((ok, no) => {
      const keep = window.SETS;
      window.SETS = undefined;
      const sc = document.createElement("script");
      sc.src = src;
      sc.onload = () => { const v = window.SETS; window.SETS = keep; sc.remove(); Array.isArray(v) ? ok(v) : no(new Error("data")); };
      sc.onerror = () => { window.SETS = keep; sc.remove(); no(new Error("data")); };
      document.head.appendChild(sc);
    });
    const p = dataQueue.then(run, run);
    dataQueue = p.catch(() => {});
    return p;
  }
  function customEX(S) {
    if (S.items[0] && S.items[0].kind === "text") { const T = S.items[0]; return { type: T.type, textTitle: T.title || "", text: T.text, gaps: T.gaps }; }
    if (S.items[0] && ["notice", "reading", "matching", "gapped"].includes(S.items[0].kind) && window.fpSetCopy) return window.fpSetCopy.toData(S);   // as set.html draws them
    return { type: "mixed", items: S.items.map((it) => {
      if (it.kind === "kwt") return { kind: "kwt", first: it.first, key: it.key, before: it.before || "", after: it.after || "", answers: it.answers, explain: it.explain, task: KWT };
      const o = { s: it.s, explain: it.explain };
      if (it.kind === "mc") { o.options = it.options; o.answer = it.answer; } else o.answers = it.answers;
      return o;
    }) };
  }
  function loadSets(page) {
    if (setCache[page]) return setCache[page];
    let p;
    if (page.indexOf("/custom/") === 0) {
      p = api("/api/sets/" + encodeURIComponent(page.slice(8))).then((d) => { if (d.status !== 200 || !d.set) throw new Error("set"); return [customEX(d.set)]; });
    } else {
      const url = new URL(page.replace(/^\//, ""), ROOT).href;
      p = fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.text() : Promise.reject(new Error("page")))).then((html) => {
        const m = html.match(/<script src="((?:\.\.\/)*data\/[^"]+\.js[^"]*)"/);
        if (!m) throw new Error("data");
        return dataSets(new URL(m[1], url).href);
      });
    }
    setCache[page] = p.catch((e) => { delete setCache[page]; throw e; });
    return setCache[page];
  }
  function reviewDialog(head) {
    const dlg = document.createElement("dialog");
    dlg.className = "rv-dialog";
    dlg.innerHTML = '<div class="rv-head"><div class="rv-title">' + head + '</div><button type="button" class="secondary small rv-close">Close</button></div><div class="rv-body"></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener("close", () => dlg.remove());
    dlg.querySelector(".rv-close").addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    dlg.showModal();
    return dlg.querySelector(".rv-body");
  }
  function review(r) {
    if (!r) return;
    const who = sname(r.student_id);
    const body = reviewDialog('<p class="rv-k">' + esc(who) + " · " + esc(fmt(TIME, r.at)) + "</p><h2 class='ch'>" + esc(r.part || r.page) + " · Set " + r.set_no +
      (r.title ? " · " + esc(r.title) : "") + '</h2><p class="rv-score"><b>' + r.score + "/" + r.max + "</b>" + (r.attempt > 1 ? " · attempt " + r.attempt : "") +
      (r.revealed ? " · looked at the answers" : "") + "</p>");
    body.innerHTML = '<p class="small-note">Loading the set…</p>';
    const custom = r.page.indexOf("/custom/") === 0, idx = custom ? 0 : r.set_no - 1;
    Promise.all([needQuiz(), loadSets(r.page), api("/api/classes/" + S.cls.class.id + "/results/" + r.id + "/answers")]).then(([, sets, d]) => {
      const EX = sets[idx];
      if (!EX || !Array.isArray(d.answers)) throw new Error("gone");
      body.innerHTML = "";
      const view = document.createElement("div");
      view.className = "rv-set";
      body.appendChild(view);
      const c = window.c1Quiz.build(EX, view, idx, { embedded: true, noReport: true });
      if (!c.restore(d.answers)) throw new Error("changed");
      const m = c.mark();
      body.insertAdjacentHTML("afterbegin", '<p class="small-note">' + esc(first(who)) + "’s answers, marked as " + esc(first(who)) + " saw them: " +
        "wrong answers in red, with the right answer and the explanation under each question." +
        (m.score !== r.score ? " (This set has been changed a little since then, so the marks may differ.)" : "") + "</p>");
    }).catch((e) => {
      body.innerHTML = note("bad", e && e.message === "changed" ? "This set has been rewritten since " + first(who) + " did it, so it can’t be shown as it was. The mistakes are listed under the result."
        : "This set can’t be shown right now. The mistakes are listed under the result.");
    });
  }
  /* The gradebook: one student's sets for one homework. */
  function reviewHomework(a, s) {
    const body = reviewDialog('<p class="rv-k">' + esc(s.name) + "</p><h2 class='ch'>" + esc(a.title) + "</h2>");
    body.innerHTML = '<ul class="rv-items">' + a.items.map((it) => {
      const b = bestFor(a, it, s.id);
      if (b && b.writing) return "<li><span>" + esc(it.label || it.page) + "</span>" + (b.pending ? '<span class="none">sent, not marked</span>' : '<span class="' + (pct(b.score, 20) >= 70 ? "good" : "low") + '">' + b.score + "/20</span>") +
        '<button type="button" class="secondary small" data-wr="' + esc(b.writing.id) + '">' + (b.pending ? "Mark it" : "See it") + "</button></li>";
      return "<li><span>" + esc(it.label || it.page) + "</span>" + (b ? '<span class="' + (pct(b.score, b.max) >= 70 ? "good" : "low") + '">' + b.score + "/" + b.max + "</span>" +
        (b.has_answers ? '<button type="button" class="secondary small" data-rv="' + b.id + '">See it</button>' : "") : '<span class="none">not done</span>') + "</li>";
    }).join("") + "</ul>";
    body.addEventListener("click", (e) => {
      const rv = e.target.closest("[data-rv]");
      if (rv) review(S.results.find((x) => String(x.id) === rv.dataset.rv));
      const wr = e.target.closest("[data-wr]");
      if (wr) { body.closest("dialog").close(); openWriting(wr.dataset.wr); }
    });
  }
  const mistakeLine = (m) => "<li><b>" + esc(m.n) + ".</b> " + (m.q ? '<span class="mq">' + esc(m.q) + "</span> " : "") +
    '<span class="mg">' + (m.given ? 'wrote <i class="mw">' + esc(m.given) + "</i>" : "left it blank") + ' · answer <i class="mr">' + esc(m.correct) + "</i></span></li>";

  function csvResults(rows) {
    download(fileName(S.cls.class.name) + "-results.csv", [["Student", "Date", "Part", "Set", "Title", "Score", "Max", "Percent", "Minutes", "Attempt", "Looked at the answers", "Mistakes"]].concat(
      rows.map((r) => [sname(r.student_id), stamp(r.at), r.part || r.page, r.set_no, r.title, r.score, r.max, pct(r.score, r.max), r.seconds ? Math.max(1, Math.round(r.seconds / 60)) : "",
        r.attempt || "", r.revealed ? "yes" : "", r.mistakes.map((m) => m.n + ". " + (m.q ? m.q + ": " : "") + (m.given || "—") + " → " + m.correct).join(" | ")])));
  }
  function csvAssignment(a) {
    const head = ["Student"].concat(a.items.map((it) => it.label)).concat(["Done", "Average %"]);
    download(fileName(S.cls.class.name + " " + a.title) + ".csv", [head].concat(targets(a).map((s) => {
      const bs = a.items.map((it) => bestFor(a, it, s.id));
      const got = bs.filter(Boolean), sc = got.reduce((x, b) => x + b.score, 0), mx = got.reduce((x, b) => x + b.max, 0);
      return [s.name].concat(bs.map((b) => (!b ? "" : b.pending ? "sent, not marked" : b.score + "/" + b.max))).concat([got.length + "/" + a.items.length, mx ? pct(sc, mx) : ""]);
    })));
  }

  /* ---------- Writing: texts students sent, marked with the four criteria of Cambridge's writing assessment ---------- */
  const CRIT = [
    ["c", "Content", "Has the student done everything the task asked, with nothing off the point? Is the reader fully informed?"],
    ["a", "Communicative achievement", "Is it the right kind of text for the task, the reader and the purpose: format, register, tone? Does it hold the reader’s attention?"],
    ["o", "Organisation", "Is it well put together: paragraphs, linking words, referring back and forward?"],
    ["l", "Language", "How wide and how accurate are the vocabulary and grammar, for the level?"],
  ];
  const BANDS = ["0: not relevant, or too little to mark", "1", "2", "3: what the level asks for", "4", "5: very good for the level"];
  const QUICK = ["Grammar", "Vocabulary", "Spelling", "Punctuation", "Word order", "Missing word", "Register", "Linking", "Good!"];
  const WLEVEL = { a2: "A2", b1: "B1", b2: "B2", c2: "C2" };
  const wWhere = (w) => w.page.indexOf("/custom/") === 0 ? "Your task" : (WLEVEL[w.page.split("/")[1]] || "C1") + " · Writing";
  const wTaskHref = (w) => w.page.indexOf("/custom/") === 0 ? "../set.html#" + w.page.slice(8) : w.page + "#task-" + w.task;
  function wStatus(w) {
    if (!w.returned_at) return w.marks ? '<span class="wst draft">Draft marks</span>' : '<span class="wst todo">To mark</span>';
    return '<span class="wst ' + (w.score >= 14 ? "good" : w.score >= 10 ? "mid" : "low") + '">' + w.score + "/20</span>" + (w.seen_at ? '<span class="ct-meta"> · read</span>' : '<span class="ct-meta"> · not read yet</span>');
  }
  function writingStyles() {
    if (window.fpeWriting) window.fpeWriting.styles();       // the marked text, as students see it (write.js)
    if (document.getElementById("wm-css")) return;
    const st = document.createElement("style");
    st.id = "wm-css";
    st.textContent =
      ".tab-count { display: inline-block; min-width: 20px; padding: 0 6px; margin-left: 4px; border-radius: 999px; background: var(--warn); color: #fff; font-size: 12px; font-weight: 700; line-height: 20px; text-align: center; }" +
      ".wr-list { list-style: none; padding: 0; margin: var(--s3) 0; display: grid; gap: var(--s2); }" +
      ".wr-row { display: flex; width: 100%; gap: var(--s3); align-items: center; justify-content: space-between; text-align: left; margin: 0; padding: 12px 14px; font: inherit; font-weight: 400; color: var(--text); background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-md); cursor: pointer; }" +
      ".wr-row:hover { border-color: var(--primary); background: var(--surface); color: var(--text); }" +
      ".wr-main { display: flex; flex-direction: column; gap: 2px; min-width: 0; }" +
      ".wst { flex: none; font-weight: 700; font-size: 14px; padding: 2px 10px; border-radius: 999px; }" +
      ".wst.todo { background: var(--warn-soft); color: var(--warn); } .wst.draft { background: var(--surface-2); color: var(--muted); }" +
      ".wst.good { background: var(--ok-soft); color: var(--ok); } .wst.mid { background: var(--primary-soft); color: var(--primary); } .wst.low { background: var(--bad-soft); color: var(--bad); }" +
      "td.wpend { background: var(--warn-soft); } td.wpend .linkish { color: var(--warn); font-weight: 600; }" +
      ".wm-grid { display: grid; gap: var(--s5); } @media (min-width: 960px) { .wm-grid { grid-template-columns: minmax(0, 3fr) minmax(300px, 2fr); align-items: start; } .wm-markcol { position: sticky; top: calc(var(--header-h, 60px) + 12px); } }" +
      ".wm-text { font-size: 17px; cursor: text; } .wm-text mark { cursor: pointer; } .wm-text mark::after { content: attr(data-n); font-size: 11px; font-weight: 700; color: var(--warn); vertical-align: super; margin-left: 1px; }" +
      ".wm-selbar { position: sticky; bottom: 0; display: flex; flex-wrap: wrap; gap: var(--s2) var(--s3); align-items: center; padding: var(--s2) 0; background: var(--bg); }" +
      ".wm-selbar button { margin: 0; }" +
      ".wm-notes { padding-left: 1.4em; } .wm-notes li { margin: 0 0 var(--s4); } .wm-notes q { display: block; color: var(--muted); font-style: italic; margin-bottom: 4px; } .wm-none { list-style: none; margin-left: -1.4em; }" +
      ".wm-quick { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0; } .chip { margin: 0; padding: 2px 10px; min-height: 0; font-size: 13px; font-weight: 500; border-radius: 999px; background: var(--surface-2); color: var(--text); border: 1px solid var(--border); }" +
      ".chip:hover { background: var(--primary-soft); color: var(--text); }" +
      ".wm-crit { border: 1px solid var(--border); border-radius: var(--r-md); padding: var(--s2) var(--s3); margin: 0 0 var(--s3); } .wm-crit legend { font-weight: 700; padding: 0 4px; } .wm-crit .small-note { margin: 4px 0 0; }" +
      ".wm-scale { display: flex; gap: 4px; } .wm-scale label { flex: 1; } .wm-scale input { position: absolute; opacity: 0; width: 1px; height: 1px; }" +
      ".wm-scale span { display: block; text-align: center; padding: 8px 0; border: 1px solid var(--border-strong); border-radius: var(--r-sm); font-weight: 700; cursor: pointer; background: var(--surface); }" +
      ".wm-scale input:checked + span { background: var(--primary); border-color: var(--primary); color: var(--on-primary); } .wm-scale input:focus-visible + span { outline: 2px solid var(--primary); outline-offset: 2px; }" +
      ".wm-total { font-size: 18px; } .wt-words label { display: flex; gap: var(--s2); align-items: center; } .wt-words input { width: 6.5em !important; }";
    document.head.appendChild(st);
  }
  function drawWriting(host) {
    writingStyles();
    const d = S.cls, all = S.writings || [];
    const mine = S.student ? all.filter((w) => w.student_id === S.student) : all;
    const rows = S.wfilter === "tomark" ? mine.filter((w) => !w.returned_at).sort((a, b) => a.sent_at - b.sent_at)
      : S.wfilter === "returned" ? mine.filter((w) => w.returned_at) : mine;
    const n = (f) => (f === "tomark" ? mine.filter((w) => !w.returned_at) : f === "returned" ? mine.filter((w) => w.returned_at) : mine).length;
    host.innerHTML =
      '<p class="small-note">Students in this class see “Send to my teacher” under every writing task on the site (A2 to C2) and under your own writing tasks. ' +
      "Their texts come here. You mark them with the four criteria of Cambridge’s writing assessment (0–5 each, 20 in all), comment on parts of the text, and return them.</p>" +
      '<div class="teach-bar"><select id="wr-filter" aria-label="Show">' + [["tomark", "To mark"], ["returned", "Returned"], ["all", "Everything"]].map(([v, l]) =>
        '<option value="' + v + '"' + (S.wfilter === v ? " selected" : "") + ">" + l + " (" + n(v) + ")</option>").join("") + "</select>" +
      '<select id="wr-who" aria-label="Student"><option value="">All students</option>' + d.students.map((s) => '<option value="' + esc(s.id) + '"' + (S.student === s.id ? " selected" : "") + ">" + esc(s.name) + "</option>").join("") + "</select>" +
      '<button type="button" class="secondary small" data-act="wcsv"' + (all.some((w) => w.returned_at) ? "" : " disabled") + ">Download marks (CSV)</button>" +
      '<button type="button" class="secondary small" data-act="refresh">Refresh</button></div>' +
      (rows.length ? '<ul class="wr-list">' + rows.map((w) =>
        '<li><button type="button" class="wr-row" data-w="' + esc(w.id) + '"><span class="wr-main"><b>' + esc(sname(w.student_id)) + "</b> · " + esc(w.title || "Writing") +
        '<span class="ct-meta">' + esc(wWhere(w)) + " · " + w.words + " words · sent " + esc(ago(w.sent_at)) + "</span></span>" + wStatus(w) + "</button></li>").join("") + "</ul>"
        : '<p class="small-note">' + (S.wfilter === "tomark" ? "Nothing to mark right now." : "No texts yet.") + "</p>");
    $("#wr-filter").addEventListener("change", (e) => { S.wfilter = e.target.value; drawWriting(host); });
    $("#wr-who").addEventListener("change", (e) => { S.student = e.target.value; drawWriting(host); });
    host.onclick = (e) => {
      const r = e.target.closest("[data-w]");
      if (r) { openWriting(r.dataset.w); return; }
      const b = e.target.closest("[data-act]");
      if (!b) return;
      if (b.dataset.act === "refresh") reload();
      else if (b.dataset.act === "wcsv") csvWriting();
    };
  }
  function csvWriting() {
    const rows = (S.writings || []).filter((w) => w.returned_at && (!S.student || w.student_id === S.student));
    download(fileName(S.cls.class.name) + "-writing.csv", [["Student", "Task", "Where", "Sent", "Words", "Content", "Communicative achievement", "Organisation", "Language", "Total (20)", "Returned", "Read"]].concat(
      rows.map((w) => [sname(w.student_id), w.title, wWhere(w), stamp(w.sent_at), w.words, w.marks.c, w.marks.a, w.marks.o, w.marks.l, w.score, stamp(w.returned_at), w.seen_at ? "yes" : ""])));
  }

  /* One text: the marking. Comments are made by selecting words in the text; the text's characters are counted as the
     API counts them (the marked parts carry their number in CSS, not in the text), so a selection gives start and end. */
  function markWriting(host, wid) {
    writingStyles();
    host.innerHTML = '<p class="small-note">Loading the text…</p>';
    api("/api/writings/" + wid).then((d) => {
      if (failed(d)) return;
      if (!d.writing) { host.innerHTML = note("bad", "That text isn’t there any more.") + '<p><a href="#class/' + esc(S.cls.class.id) + '/writing">← Writing</a></p>'; return; }
      const W = d.writing, key = "fpe-mark:" + W.id;
      let M = { marks: W.marks ? Object.assign({}, W.marks) : {}, feedback: W.feedback || "", notes: (W.notes || []).map((n) => Object.assign({ q: W.text.slice(n.s, n.e) }, n)) };
      let restored = false;
      try {
        const dr = JSON.parse(localStorage.getItem(key) || "null");
        if (dr && dr.sent_at === W.sent_at && dr.at > (W.returned_at || 0)) { M = dr.M; restored = true; }
        else if (dr && dr.sent_at !== W.sent_at) {          // a newer version came in: keep the marks, and the comments whose words are still there
          M.marks = dr.M.marks; M.feedback = dr.M.feedback;
          M.notes = dr.M.notes.filter((n) => W.text.slice(n.s, n.e) === n.q);
          restored = true;
        }
      } catch (e) {}
      const keep = () => { try { localStorage.setItem(key, JSON.stringify({ sent_at: W.sent_at, at: nowS(), M })); } catch (e) {} };
      const forget = () => { try { localStorage.removeItem(key); } catch (e) {} };
      const who = W.student || sname(W.student_id);
      const sum = () => CRIT.reduce((n, [k]) => n + (Number.isInteger(M.marks[k]) ? M.marks[k] : 0), 0);
      const complete = () => CRIT.every(([k]) => Number.isInteger(M.marks[k]));
      host.innerHTML =
        '<p class="teach-back"><a href="#class/' + esc(S.cls.class.id) + '/writing">← Writing</a></p>' +
        (restored ? note("ok", "Your unsaved marking of this text was kept on this computer: here it is.") : "") +
        '<div class="card teach-card wm-head"><p class="rv-k">' + esc(who) + " · " + esc(wWhere(W)) + "</p><h2 class='ch'>" + esc(W.title || "Writing") + "</h2>" +
        '<p class="small-note">' + W.words + " words · sent " + esc(fmt(TIME, W.sent_at)) + (W.returned_at ? " · returned " + esc(fmt(TIME, W.returned_at)) + (W.marked_by ? " by " + esc(W.marked_by) : "") + (W.seen_at ? " · " + esc(first(who)) + " has read it" : "") : "") +
        ' · <a href="' + esc(wTaskHref(W)) + '" target="_blank" rel="noopener">See the task</a></p>' +
        (d.others.length ? '<p class="small-note">Other versions: ' + d.others.map((o) => '<button type="button" class="linkish" data-other="' + esc(o.id) + '">' + esc(fmt(DATE, o.sent_at)) + (o.score != null ? " (" + o.score + "/20)" : " (not marked)") + "</button>").join(", ") + "</p>" : "") + "</div>" +
        '<div class="wm-grid"><div class="wm-textcol"><h2 class="ch">The text</h2><p class="small-note">Select words in the text, then press <b>Comment</b>. Click a highlighted part to go to its comment.</p>' +
        '<div class="wtext wm-text" id="wm-text"></div>' +
        '<div class="wm-selbar"><button type="button" class="small" id="wm-add" disabled>Comment on the selected words</button><span class="small-note" id="wm-selmsg" aria-live="polite"></span></div>' +
        '<h2 class="ch">Comments on the text</h2><ol class="wm-notes" id="wm-notes"></ol></div>' +
        '<div class="wm-markcol"><h2 class="ch">Marks</h2><div id="wm-crit"></div><p class="wm-total">Total: <b id="wm-sum">0</b> / 20</p>' +
        '<label class="field-label" for="wm-fb">General comment for ' + esc(first(who)) + "</label>" +
        '<textarea class="text-in" id="wm-fb" rows="6" maxlength="4000" placeholder="What works well, and the one or two things to work on next."></textarea>' +
        '<p class="move-msg" id="wm-msg" aria-live="polite"></p>' +
        '<div class="move-actions"><button type="button" id="wm-return">' + (W.returned_at ? "Save and return again" : "Return to " + esc(first(who))) + "</button>" +
        '<button type="button" class="secondary" id="wm-draft">Save without returning</button>' +
        '<button type="button" class="secondary" id="wm-preview">What ' + esc(first(who)) + " will see</button></div>" +
        '<details class="teach-danger"><summary>Delete this text</summary><p>' + esc(first(who)) + " will no longer see it or its marks. It can’t be undone.</p>" +
        '<div class="move-actions"><button type="button" class="danger" id="wm-del">Delete this text</button></div></details></div></div>';
      const textBox = $("#wm-text"), notesBox = $("#wm-notes");
      const paintText = () => {
        let out = "", at = 0;
        M.notes.forEach((n, i) => { out += esc(W.text.slice(at, n.s)) + '<mark data-n="' + (i + 1) + '" tabindex="0">' + esc(W.text.slice(n.s, n.e)) + "</mark>"; at = n.e; });
        textBox.innerHTML = out + esc(W.text.slice(at));
      };
      const paintNotes = () => {
        notesBox.innerHTML = M.notes.length ? M.notes.map((n, i) => '<li data-i="' + i + '"><q>' + esc(W.text.slice(n.s, n.e).slice(0, 140)) + "</q>" +
          '<div class="wm-quick">' + QUICK.map((q) => '<button type="button" class="chip" data-q="' + esc(q) + '">' + esc(q) + "</button>").join("") + "</div>" +
          '<textarea class="text-in" rows="2" maxlength="600" aria-label="Comment ' + (i + 1) + '" placeholder="Your comment">' + esc(n.t) + "</textarea>" +
          '<button type="button" class="linkish" data-del="' + i + '">Delete this comment</button></li>').join("")
          : '<li class="small-note wm-none">No comments on the text yet.</li>';
      };
      const paintCrit = () => {
        $("#wm-crit").innerHTML = CRIT.map(([k, name, help]) => '<fieldset class="wm-crit"><legend>' + esc(name) + "</legend>" +
          '<div class="wm-scale">' + [0, 1, 2, 3, 4, 5].map((v) => '<label title="' + esc(BANDS[v]) + '"><input type="radio" name="wm-' + k + '" value="' + v + '"' + (M.marks[k] === v ? " checked" : "") + "><span>" + v + "</span></label>").join("") + "</div>" +
          '<p class="small-note">' + esc(help) + "</p></fieldset>").join("") +
          '<p class="small-note">3 is what the level asks for; 5 is very good for the level; 0 is not relevant, or too little to mark.</p>';
        $("#wm-sum").textContent = sum();
      };
      const all = () => { paintText(); paintNotes(); };
      paintCrit(); all();
      $("#wm-fb").value = M.feedback;
      const msg = (k, t) => { const m = $("#wm-msg"); m.className = "move-msg " + k; m.textContent = t; };

      // selecting words → a comment
      const offset = (node, off) => { const r = document.createRange(); r.selectNodeContents(textBox); r.setEnd(node, off); return r.toString().length; };
      let sel = null;
      /* The last words selected stay chosen until they get a comment or another part is selected: on a phone, tapping the
         button can clear the selection before the tap arrives. */
      const clearSel = () => { sel = null; $("#wm-add").disabled = true; $("#wm-selmsg").textContent = ""; };
      const onSel = () => {
        const s = window.getSelection();
        if (!s || s.rangeCount === 0 || s.isCollapsed) return;
        const r = s.getRangeAt(0);
        if (!textBox.contains(r.startContainer) || !textBox.contains(r.endContainer)) return;
        sel = null;
        let a = offset(r.startContainer, r.startOffset), b = offset(r.endContainer, r.endOffset);
        while (a < b && /\s/.test(W.text[a])) a++;
        while (b > a && /\s/.test(W.text[b - 1])) b--;
        if (b <= a) { clearSel(); return; }
        const clash = M.notes.some((n) => a < n.e && b > n.s);
        $("#wm-add").disabled = clash;
        $("#wm-selmsg").textContent = clash ? "Part of that already has a comment: edit it below." : "“" + W.text.slice(a, b).slice(0, 60) + (b - a > 60 ? "…" : "") + "”";
        if (!clash) sel = { s: a, e: b };
      };
      document.addEventListener("selectionchange", onSel);
      const stop = () => document.removeEventListener("selectionchange", onSel);
      window.addEventListener("hashchange", stop, { once: true });
      $("#wm-add").addEventListener("mousedown", (e) => e.preventDefault());   // keep the selection
      $("#wm-add").addEventListener("click", () => {
        if (!sel) return;
        M.notes.push({ s: sel.s, e: sel.e, t: "", q: W.text.slice(sel.s, sel.e) });
        M.notes.sort((x, y) => x.s - y.s);
        const i = M.notes.findIndex((n) => n.s === sel.s);
        window.getSelection().removeAllRanges();
        sel = null; $("#wm-add").disabled = true; $("#wm-selmsg").textContent = "";
        all(); keep();
        const ta = notesBox.querySelector('li[data-i="' + i + '"] textarea');
        if (ta) ta.focus();
      });
      textBox.addEventListener("click", (e) => {
        const mk = e.target.closest("mark[data-n]");
        if (!window.getSelection().isCollapsed) return;
        if (!mk) { clearSel(); return; }
        const li = notesBox.querySelector('li[data-i="' + (mk.dataset.n - 1) + '"]');
        if (li) { li.scrollIntoView({ behavior: "smooth", block: "center" }); li.querySelector("textarea").focus(); }
      });
      notesBox.addEventListener("input", (e) => {
        const li = e.target.closest("li[data-i]");
        if (!li) return;
        M.notes[+li.dataset.i].t = e.target.value;
        keep();
      });
      notesBox.addEventListener("click", (e) => {
        const li = e.target.closest("li[data-i]");
        if (!li) return;
        const i = +li.dataset.i, q = e.target.closest("[data-q]");
        if (q) {
          const ta = li.querySelector("textarea");
          ta.value = ta.value ? (ta.value.replace(/\s+$/, "") + (/[.!?:]$/.test(ta.value.trim()) ? " " : ". ") + q.dataset.q) : q.dataset.q + (q.dataset.q === "Good!" ? "" : ": ");
          M.notes[i].t = ta.value; keep(); ta.focus();
        } else if (e.target.closest("[data-del]")) { M.notes.splice(i, 1); all(); keep(); }
      });
      $("#wm-crit").addEventListener("change", (e) => {
        const r = e.target.closest("input[type=radio]");
        if (!r) return;
        M.marks[r.name.slice(3)] = +r.value;
        $("#wm-sum").textContent = sum();
        if (complete()) msg("", "");
        keep();
      });
      $("#wm-fb").addEventListener("input", (e) => { M.feedback = e.target.value; keep(); });
      host.querySelectorAll("[data-other]").forEach((b) => b.addEventListener("click", () => openWriting(b.dataset.other)));

      const payload = (ret) => ({ marks: complete() ? M.marks : null, feedback: M.feedback, sent_at: W.sent_at, return: ret,
        notes: M.notes.filter((n) => n.t.trim()).map((n) => ({ s: n.s, e: n.e, t: n.t.trim() })) });
      const save = (ret, btn) => {
        if (ret && !complete()) { msg("bad", "Give a mark from 0 to 5 for each of the four criteria first."); return; }
        const empty = M.notes.filter((n) => !n.t.trim()).length;
        btn.disabled = true;
        api("/api/writings/" + W.id, payload(ret)).then((r) => {
          btn.disabled = false;
          if (failed(r)) return;
          if (r.status === 409) { msg("bad", first(who) + " sent a new version while you were marking. Your marking is kept on this computer: open the text again to see the new version."); keep(); return; }
          if (!r.saved) { msg("bad", "That didn’t work. Please try again."); return; }
          forget();
          const w = S.writings.find((x) => x.id === W.id);
          if (w) { w.marks = complete() ? Object.assign({}, M.marks) : null; w.returned_at = r.returned_at; w.score = r.score; if (ret) w.seen_at = null; }
          if (ret) {
            flash("ok", "✓ Returned to " + first(who) + ": " + r.score + "/20." + (empty ? " (" + empty + " empty comment" + (empty > 1 ? "s were" : " was") + " left out.)" : ""));
            location.hash = "#class/" + S.cls.class.id + "/writing";
          } else msg("ok", "✓ Saved. " + first(who) + " won’t see it until you return it.");
        }, () => { btn.disabled = false; keep(); msg("bad", "No connection. Your marking is kept on this computer; try again when you’re online."); });
      };
      $("#wm-return").addEventListener("click", (e) => save(true, e.target));
      $("#wm-draft").addEventListener("click", (e) => save(false, e.target));
      $("#wm-preview").addEventListener("click", () => {
        const body = reviewDialog('<p class="rv-k">' + esc(who) + "</p><h2 class='ch'>" + esc(W.title || "Writing") + "</h2>");
        if (!window.fpeWriting) { body.innerHTML = note("bad", "The preview can’t be shown right now."); return; }
        window.fpeWriting.styles();
        body.innerHTML = complete() ? window.fpeWriting.feedback(Object.assign({}, W, { marks: M.marks, feedback: M.feedback, notes: payload(false).notes, returned_at: W.returned_at || nowS() }))
          : note("warn", "Give all four marks first: this is what " + first(who) + " will see once you return it.");
      });
      $("#wm-del").addEventListener("click", (e) => twice(e.target, "Yes, delete it", () => api("/api/writings/" + W.id + "/delete", {}).then((r) => {
        if (failed(r)) return;
        forget();
        S.writings = S.writings.filter((x) => x.id !== W.id);
        flash("ok", "✓ The text was deleted.");
        location.hash = "#class/" + S.cls.class.id + "/writing";
      })));
    }, offline);
  }

  /* ---------- Progress reports (Results tab): one page per student for the chosen period, to print or save as PDF.
     In English or Portuguese (for parents in Brazil). The teacher's comment is kept in this browser only. ---------- */
  const RL = {
    en: { title: "Progress report", period: "Period", all: "Everything so far", last: (n) => "Last " + n + " days", made: "Printed", teacher: "Teacher", cls: "Class",
      short: ["Content", "Comm.", "Organis.", "Lang."], legend: "Comm. = Communicative achievement · Organis. = Organisation · Lang. = Language",
      sets: "Sets done", avg: "Average score", time: "Time practising", hw: "Homework done", wr: "Writing sent", none: "–", h: "h", min: "min",
      areas: "By area", area: "Area", n: "Sets", score: "Average", work: "To work on", strong: "Strengths", writing: "Writing (marked out of 20)",
      task: "Task", date: "Date", total: "Total", crit: ["Content", "Communicative achievement", "Organisation", "Language"], comment: "Teacher’s comment",
      nothing: "No sets checked in this period.", late: "late", missing: "missing", of: "of", site: "Future Perfect English · futureperfectenglish.com",
      kinds: { grammar: "Grammar", vocabulary: "Vocabulary", uoe: "Use of English", reading: "Reading", listening: "Listening", exam: "Timed papers", custom: "Teacher’s sets", other: "Other practice" } },
    pt: { title: "Relatório de progresso", period: "Período", all: "Desde o início", last: (n) => "Últimos " + n + " dias", made: "Emitido em", teacher: "Professor(a)", cls: "Turma",
      short: ["Conteúdo", "Adequação", "Organização", "Linguagem"], legend: "Adequação = adequação comunicativa (communicative achievement)",
      sets: "Exercícios feitos", avg: "Média", time: "Tempo de prática", hw: "Lições de casa feitas", wr: "Textos enviados", none: "–", h: "h", min: "min",
      areas: "Por área", area: "Área", n: "Exercícios", score: "Média", work: "Pontos a melhorar", strong: "Pontos fortes", writing: "Redação (nota de 0 a 20)",
      task: "Tarefa", date: "Data", total: "Total", crit: ["Conteúdo", "Adequação comunicativa", "Organização", "Linguagem"], comment: "Comentário do(a) professor(a)",
      nothing: "Nenhum exercício corrigido neste período.", late: "atrasada", missing: "não feita", of: "de", site: "Future Perfect English · futureperfectenglish.com",
      kinds: { grammar: "Gramática", vocabulary: "Vocabulário", uoe: "Use of English", reading: "Leitura", listening: "Compreensão auditiva", exam: "Simulados", custom: "Exercícios do(a) professor(a)", other: "Outras práticas" } },
  };
  const kindOf = (page) => page.indexOf("/custom/") === 0 ? "custom" : /\/grammar-\d+\.html$/.test(page) ? "grammar" : /\/vocabulary-\d+\.html$/.test(page) ? "vocabulary"
    : /\/use-of-english-\d+\.html$/.test(page) ? "uoe" : /\/reading-\d+\.html$/.test(page) ? "reading" : /\/listening-\d+\.html$/.test(page) ? "listening" : /\/exam\.html$/.test(page) ? "exam" : "other";
  const topicOf = (r) => { const p = (r.part || r.page).split(" · "); return p.length > 1 ? p.slice(1).join(" · ") : p[0]; };
  const commentKey = (sid) => "fpe-report:" + S.cls.class.id + ":" + sid;
  const getComment = (sid) => { try { return localStorage.getItem(commentKey(sid)) || ""; } catch (e) { return ""; } };
  const setComment = (sid, v) => { try { if (v) localStorage.setItem(commentKey(sid), v); else localStorage.removeItem(commentKey(sid)); } catch (e) {} };

  function reportHTML(s, lang) {
    const L = RL[lang], d = S.cls, since = S.period ? nowS() - S.period * 86400 : 0;
    const D = new Intl.DateTimeFormat(lang === "pt" ? "pt-BR" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
    const df = (t) => D.format(new Date(t * 1000));
    const rows = S.results.filter((r) => r.student_id === s.id && r.at >= since);
    const sc = rows.reduce((a, r) => a + r.score, 0), mx = rows.reduce((a, r) => a + r.max, 0);
    const secs = rows.reduce((a, r) => a + (r.seconds || 0), 0);
    const time = secs >= 3600 ? Math.floor(secs / 3600) + " " + L.h + " " + Math.round((secs % 3600) / 60) + " " + L.min : Math.round(secs / 60) + " " + L.min;
    const hw = d.assignments.filter((a) => (!a.student_id || a.student_id === s.id) && a.created_at >= since);
    let items = 0, done = 0, late = 0;
    hw.forEach((a) => a.items.forEach((it) => { items++; if (bestFor(a, it, s.id)) done++; else if (a.due_at && nowS() > a.due_at) late++; }));
    const ws = (S.writings || []).filter((w) => w.student_id === s.id && w.sent_at >= since);
    const marked = ws.filter((w) => w.returned_at);
    const by = {};
    rows.forEach((r) => { const k = kindOf(r.page); (by[k] = by[k] || { s: 0, m: 0, n: 0 }); by[k].s += r.score; by[k].m += r.max; by[k].n++; });
    const tp = {};
    rows.forEach((r) => { const k = topicOf(r); (tp[k] = tp[k] || { s: 0, m: 0, n: 0 }); tp[k].s += r.score; tp[k].m += r.max; tp[k].n++; });
    const ranked = Object.entries(tp).filter(([, v]) => v.m && v.n >= 2).map(([k, v]) => [k, pct(v.s, v.m), v.n]);
    const weak = ranked.slice().sort((a, b) => a[1] - b[1]).filter((x) => x[1] < 70).slice(0, 4);
    const strong = ranked.slice().sort((a, b) => b[1] - a[1]).filter((x) => x[1] >= 80).slice(0, 4);
    const teachers = d.teachers.map((t) => t.name).join(", ");
    const comment = getComment(s.id);
    const stat = (k, v) => '<div class="rp-stat"><span class="rp-v">' + v + '</span><span class="rp-k">' + esc(k) + "</span></div>";
    return '<section class="rp-page" lang="' + (lang === "pt" ? "pt-BR" : "en") + '">' +
      '<header class="rp-head"><div><p class="rp-kicker">' + esc(L.title) + "</p><h2>" + esc(s.name) + "</h2>" +
      '<p class="rp-meta">' + esc(L.cls) + ": " + esc(d.class.name) + (d.class.level ? " (" + esc(d.class.level) + ")" : "") + " · " + esc(L.teacher) + ": " + esc(teachers) + "</p>" +
      '<p class="rp-meta">' + esc(L.period) + ": " + esc(S.period ? L.last(S.period) + " (" + df(since) + " – " + df(nowS()) + ")" : L.all) + " · " + esc(L.made) + " " + esc(df(nowS())) + "</p></div>" +
      '<img class="rp-logo" src="../fp-icon.svg?v=2" alt="" width="44" height="44"></header>' +
      '<div class="rp-stats">' + stat(L.sets, rows.length) + stat(L.avg, mx ? pct(sc, mx) + "%" : L.none) + stat(L.time, secs ? time : L.none) +
        stat(L.hw, items ? done + " " + L.of + " " + items + (late ? ' <small>(' + late + " " + esc(L.missing) + ")</small>" : "") : L.none) +
        stat(L.wr, ws.length ? ws.length + (marked.length ? ' <small>(' + (Math.round(10 * marked.reduce((a, w) => a + w.score, 0) / marked.length) / 10).toString().replace(".", lang === "pt" ? "," : ".") + "/20)</small>" : "") : L.none) + "</div>" +
      (rows.length ? "<h3>" + esc(L.areas) + '</h3><table class="rp-table"><thead><tr><th>' + esc(L.area) + "</th><th>" + esc(L.n) + "</th><th>" + esc(L.score) + "</th></tr></thead><tbody>" +
        Object.keys(L.kinds).filter((k) => by[k]).map((k) => "<tr><td>" + esc(L.kinds[k]) + "</td><td>" + by[k].n + "</td><td>" + (by[k].m ? pct(by[k].s, by[k].m) + "%" : L.none) + "</td></tr>").join("") + "</tbody></table>"
        : '<p class="rp-none">' + esc(L.nothing) + "</p>") +
      (weak.length || strong.length ? '<div class="rp-two">' +
        (strong.length ? "<div><h3>" + esc(L.strong) + '</h3><ul class="rp-list">' + strong.map(([k, p]) => "<li><b>" + p + "%</b> " + esc(k) + "</li>").join("") + "</ul></div>" : "") +
        (weak.length ? "<div><h3>" + esc(L.work) + '</h3><ul class="rp-list">' + weak.map(([k, p]) => "<li><b>" + p + "%</b> " + esc(k) + "</li>").join("") + "</ul></div>" : "") + "</div>" : "") +
      (marked.length ? "<h3>" + esc(L.writing) + '</h3><table class="rp-table rp-wr"><thead><tr><th>' + esc(L.task) + "</th><th>" + esc(L.date) + "</th>" +
        L.crit.map((c, k) => '<th title="' + esc(c) + '">' + esc(L.short[k]) + "</th>").join("") + "<th>" + esc(L.total) + "</th></tr></thead><tbody>" +
        marked.slice(0, 12).map((w) => "<tr><td>" + esc(w.title || "") + "</td><td>" + esc(df(w.sent_at)) + "</td>" + ["c", "a", "o", "l"].map((k) => "<td>" + w.marks[k] + "</td>").join("") + "<td><b>" + w.score + "</b></td></tr>").join("") +
        "</tbody></table>" + '<p class="rp-note">' + esc(L.legend) + "</p>" : "") +
      (comment ? "<h3>" + esc(L.comment) + '</h3><div class="rp-comment">' + esc(comment) + "</div>" : "") +
      '<footer class="rp-foot">' + esc(L.site) + "</footer></section>";
  }
  function reportStyles() {
    if (document.getElementById("rp-css")) return;
    const st = document.createElement("style");
    st.id = "rp-css";
    st.textContent =
      ".rp-page { font-size: 15px; line-height: 1.5; color: var(--text); }" +
      ".rp-head { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; border-bottom: 2px solid var(--text); padding-bottom: 10px; margin-bottom: 14px; }" +
      ".rp-head h2 { margin: 0 0 4px; } .rp-kicker { margin: 0; font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: var(--primary); } .rp-meta { margin: 0; font-size: 13px; color: var(--muted); }" +
      ".rp-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin: 0 0 14px; }" +
      ".rp-stat { border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px; display: flex; flex-direction: column; } .rp-v { font-size: 22px; font-weight: 700; } .rp-v small { font-size: 13px; font-weight: 500; color: var(--muted); } .rp-k { font-size: 12px; color: var(--muted); }" +
      ".rp-page h3 { font-size: 15px; margin: 14px 0 6px; } .rp-table { width: 100%; border-collapse: collapse; font-size: 14px; } .rp-table th, .rp-table td { text-align: left; padding: 5px 8px; border-bottom: 1px solid var(--border); } .rp-table th { font-size: 12px; color: var(--muted); }" +
      ".rp-two { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; } .rp-list { margin: 0; padding-left: 1.1em; } .rp-list b { display: inline-block; min-width: 3em; }" +
      ".rp-note { font-size: 11px; color: var(--muted); margin: 4px 0 0; } .rp-comment { white-space: pre-wrap; border-left: 3px solid var(--primary); padding: 6px 12px; background: var(--primary-soft); border-radius: 4px; }" +
      ".rp-foot { margin-top: 18px; padding-top: 8px; border-top: 1px solid var(--border); font-size: 11px; color: var(--muted); } .rp-none { color: var(--muted); }" +
      ".rp-tools { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; margin: 0 0 12px; } .rp-tools button { margin: 0; }" +
      ".rp-tools select { min-height: 38px; margin-left: 6px; padding: 0 8px; font: inherit; color: var(--text); background: var(--surface); border: 1px solid var(--border-strong); border-radius: var(--r-md); }" +
      "#rp-comment { width: 100%; min-height: 0; height: auto; margin-bottom: 12px; }" +
      ".rp-sheet { border: 1px solid var(--border); border-radius: 8px; padding: 18px; background: var(--surface); }" +
      "#print-report { display: none; }" +
      "@media print { body.printing-report > *:not(#print-report) { display: none !important; } body.printing-report #print-report { display: block !important; }" +
      "  #print-report .rp-page { break-after: page; color: #000; } #print-report .rp-page:last-child { break-after: auto; } #print-report .rp-stat, #print-report .rp-table th, #print-report .rp-table td { border-color: #bbb; } }";
    document.head.appendChild(st);
  }
  function printReports(list, lang) {
    reportStyles();
    let pr = document.getElementById("print-report");
    if (!pr) { pr = document.createElement("div"); pr.id = "print-report"; document.body.appendChild(pr); }
    pr.innerHTML = list.map((s) => reportHTML(s, lang)).join("");
    document.body.classList.add("printing-report");
    const done = () => { document.body.classList.remove("printing-report"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
    setTimeout(done, 1000);
  }
  let reportLang = "en";
  try { reportLang = localStorage.getItem("fpe-report-lang") || "en"; } catch (e) {}
  function reportDialog(s) {
    reportStyles();
    const body = reviewDialog('<p class="rv-k">' + esc(S.cls.class.name) + "</p><h2 class='ch'>" + esc(s ? s.name : "Reports for the whole class") + "</h2>");
    const draw = () => {
      body.innerHTML = '<div class="rp-tools"><label>Language <select id="rp-lang"><option value="en"' + (reportLang === "en" ? " selected" : "") + ">English</option>" +
        '<option value="pt"' + (reportLang === "pt" ? " selected" : "") + ">Português</option></select></label>" +
        '<button type="button" id="rp-print">' + (s ? "Print or save as PDF" : "Print all " + S.cls.students.length + " (one page each)") + "</button>" +
        '<span class="small-note">Period: ' + esc(S.period ? "last " + S.period + " days" : "everything") + " (change it above the results).</span></div>" +
        (s ? '<label class="field-label" for="rp-comment">Your comment (optional; kept on this computer only, printed on the report)</label>' +
          '<textarea class="text-in" id="rp-comment" rows="3" maxlength="1500">' + esc(getComment(s.id)) + "</textarea>" +
          '<div class="rp-sheet" id="rp-preview">' + reportHTML(s, reportLang) + "</div>"
          : '<p class="small-note">Each student’s report uses the comment you wrote for them in their own report, if any.</p>');
      body.querySelector("#rp-lang").addEventListener("change", (e) => { reportLang = e.target.value; try { localStorage.setItem("fpe-report-lang", reportLang); } catch (x) {} draw(); });
      body.querySelector("#rp-print").addEventListener("click", () => printReports(s ? [s] : S.cls.students, reportLang));
      const c = body.querySelector("#rp-comment");
      if (c) c.addEventListener("input", () => { setComment(s.id, c.value.trim()); body.querySelector("#rp-preview").innerHTML = reportHTML(s, reportLang); });
    };
    draw();
  }

  /* ---------- Settings ---------- */
  function drawSettings(host) {
    const d = S.cls, c = d.class, owner = d.role === "owner";
    host.innerHTML =
      '<form class="card teach-card" id="cls-edit"><h2 class="ch">Class</h2>' +
      '<label class="field-label" for="cls-name">Name</label><input class="text-in" id="cls-name" maxlength="80" required value="' + esc(c.name) + '">' +
      '<label class="field-label" for="cls-level">Level</label><select id="cls-level">' + LEVELS.map((l) => '<option value="' + l + '"' + (l === c.level ? " selected" : "") + ">" + (l || "Not set") + "</option>").join("") + "</select>" +
      '<div class="move-actions"><button type="submit" class="secondary">Save</button></div></form>' +
      '<div class="card teach-card"><h2 class="ch">Teachers</h2><ul class="teach-list">' + d.teachers.map((t) =>
        "<li><span><b>" + esc(t.name) + "</b> " + (t.me ? "(you) " : "") + '<span class="ct-meta">' + esc(t.email) + " · " + (t.role === "owner" ? "owner" : "co-teacher") + "</span></span>" +
        (t.role !== "owner" && (owner || t.me) ? '<button type="button" class="secondary small" data-act="untie" data-tid="' + t.id + '">' + (t.me ? "Leave this class" : "Remove") + "</button>" : "") + "</li>").join("") + "</ul>" +
      (owner ? '<div class="move-actions"><button type="button" class="secondary small" data-act="invite">Invite a co-teacher</button></div><div id="inv-out"></div>' +
        '<p class="small-note">A co-teacher sees the students and results, adds students and sets homework. Only you can invite teachers or delete the class.</p>' : "") +
      "</div>" +
      '<div class="card teach-card"><h2 class="ch">' + (c.archived ? "Archived" : "End of term") + "</h2>" +
      "<p>" + (c.archived ? "Students can’t join or send results. Everything is kept." : "Archive the class when the course ends: students stop sending results, and everything is kept.") + "</p>" +
      '<div class="move-actions"><button type="button" class="secondary small" data-act="archive">' + (c.archived ? "Open the class again" : "Archive the class") + "</button></div></div>" +
      (owner ? '<details class="teach-danger"><summary>Delete this class</summary><p>This deletes the class with its students, their results and the homework. It can’t be undone.</p>' +
        '<div class="move-actions"><button type="button" class="danger" data-act="delete">Delete this class</button></div></details>' : "");
    $("#cls-edit").addEventListener("submit", (e) => {
      e.preventDefault();
      api("/api/classes/" + c.id, { name: $("#cls-name").value, level: $("#cls-level").value }).then((r) => {
        if (failed(r)) return;
        if (!r.class) { toast("Please type a class name.", "toast-warn"); return; }
        Object.assign(c, r.class); flash("ok", "✓ Saved."); drawClass();
      });
    });
    host.onclick = (e) => {
      const b = e.target.closest("[data-act]");
      if (!b) return;
      const act = b.dataset.act;
      if (act === "invite") api("/api/classes/" + c.id + "/invites", {}).then((r) => {
        if (failed(r) || !r.link) return;
        $("#inv-out").innerHTML = '<p class="small-note">Send this link to the other teacher. It works once, for 7 days (until ' + esc(fmt(DATE, r.expires_at)) + ").</p>" +
          '<div class="teach-row"><input class="text-in" readonly value="' + esc(r.link) + '" aria-label="Invitation link"><button type="button" class="secondary small" data-copy="' + esc(r.link) + '">Copy</button></div>';
      });
      else if (act === "untie") {
        const tid = +b.dataset.tid, me = d.teachers.find((t) => t.id === tid && t.me);
        twice(b, me ? "Yes, leave" : "Yes, remove", () => api("/api/classes/" + c.id + "/teachers/remove", { teacher_id: tid }).then((r) => {
          if (failed(r)) return;
          if (me) { flash("ok", "✓ You left " + c.name + "."); location.hash = ""; } else reload();
        }));
      }
      else if (act === "archive") api("/api/classes/" + c.id, { archived: !c.archived }).then((r) => { if (!failed(r)) { Object.assign(c, r.class); drawClass(); } });
      else if (act === "delete") twice(b, "Yes, delete the class", () => api("/api/classes/" + c.id + "/delete", { confirm: "delete" }).then((r) => {
        if (failed(r)) return;
        flash("ok", "✓ " + c.name + " was deleted.");
        location.hash = "";
      }));
    };
    host.addEventListener("click", (e) => { const cp = e.target.closest("[data-copy]"); if (cp) copy(cp.dataset.copy); });
  }

  /* ---------- a teacher's own set: the editor ---------- */
  const KIND = { mc: "Multiple choice", gap: "Write the answer", kwt: "Key word transformation", text: "Text with gaps", notice: "Short text" };
  const MAX_UP = 150 * 1024;     // the API's limit (api/sets.js MAX_IMAGE)
  const PER_SET = 20;            // pictures in one set (api/sets.js MAX_SET_PICS)
  let E = null, saveTimer = 0, saving = null;
  function openSet(id) {
    chrome("set");
    box.innerHTML = '<p class="small-note">Loading the set…</p>';
    api("/api/sets/" + id).then((d) => {
      if (failed(d)) return;
      if (d.status === 404 || !d.mine) { flash("bad", "That set isn’t in your list."); location.hash = ""; return; }
      E = Object.assign({}, d.set, { youtube: d.set.youtube || "" });
      E.pictures = d.pictures || { used: 0, max: 100, perSet: PER_SET };
      drawSet();
    }, offline);
  }
  const lines = (v) => v.split(/\n/).map((x) => x.trim()).filter(Boolean);
  function preview(it) {
    if (it.kind === "notice") return (it.image ? '<img class="set-thumb tiny" src="/api/media/' + esc(it.image) + '" alt=""> ' : "") + (it.title ? "<b>" + esc(it.title) + "</b> " : "") + esc(it.text.slice(0, 120)) + (it.text.length > 120 ? "…" : "") +
      ' <span class="ct-meta">· ' + it.options.map((o, i) => (i === it.answer ? "<b>" + esc(o) + "</b>" : esc(o))).join(" / ") + "</span>";
    if (it.kind === "kwt") return esc(it.first) + ' <span class="ct-meta">→ ' + esc(it.before) + " <b>[" + esc(it.key) + "]</b> " + esc(it.after) + " · " + esc(it.answers.join(" / ")) + "</span>";
    const ans = it.kind === "mc" ? it.options.map((o, i) => (i === it.answer ? "<b>" + esc(o) + "</b>" : esc(o))).join(" / ") : esc(it.answers.join(" / "));
    return (it.image ? '<img class="set-thumb tiny" src="/api/media/' + esc(it.image) + '" alt=""> ' : "") + esc(it.s).replace(/_{3,}/, '<span class="gapmark">___</span>') + ' <span class="ct-meta">· ' + ans + "</span>";
  }
  function setStatus(t, kind) { const st = $("#set-status"); if (st) { st.textContent = t; st.className = "set-status " + (kind || ""); } }
  function saveSet(now) {
    clearTimeout(saveTimer);
    const go = () => {
      setStatus("Saving…");
      const body = { title: E.title, level: E.level, intro: E.intro, youtube: E.youtube, image: E.image, items: E.items };
      saving = api("/api/sets/" + E.id, body).then((r) => {
        saving = null;
        if (r.saved) { setStatus("✓ Saved", "ok"); if (E.pictures && typeof r.pictures === "number") E.pictures.used = r.pictures; drawPicCount(); }
        else if (r.status === 401) signedOut();
        else setStatus(r.error === "youtube" ? "That isn’t a YouTube link: the set wasn’t saved." : r.error === "title" ? "The set needs a title." : r.error === "image" ? "A picture couldn’t be found: upload it again. The set wasn’t saved." : r.error === "images" ? "A set can have at most " + (r.max || PER_SET) + " pictures. The set wasn’t saved." : "Couldn’t save. Check your connection.", "bad");
      }, () => { saving = null; setStatus("Couldn’t save. Check your connection.", "bad"); });
    };
    if (now) go(); else { setStatus("Unsaved changes…"); saveTimer = setTimeout(go, 700); }
  }
  function drawSet() {
    const link = location.origin + "/set.html#" + E.id;
    const mode = E.mode || modeOf(E.items[0]);
    const textMode = mode === "text", writeMode = mode === "write", listMode = mode === "questions" || mode === "notices";
    // a new, empty set starts with four ways in (Dec 2026); the usual editor once one is chosen
    const starting = mode === "questions" && !E.items.length && !E.mode && !E.started;
    box.innerHTML = takeFlash() +
      '<p class="teach-back"><a href="#sets">← My sets</a></p>' +
      '<div class="class-head"><h1>' + esc(E.title) + '</h1><span class="set-status" id="set-status" aria-live="polite"></span></div>' +
      '<div class="teach-bar set-use"><a class="btn secondary small" href="../set.html#' + esc(E.id) + '" target="_blank" rel="noopener">Preview</a>' +
      '<button type="button" class="secondary small" data-act="copylink">Copy link</button>' +
      '<a class="btn secondary small" href="' + esc(worksheetHref([{ page: "/custom/" + E.id, set: 1 }], "")) + '" target="_blank" rel="noopener">Worksheet</a>' +
      '<button type="button" class="secondary small" data-act="assign">Set as homework</button>' +
      '<button type="button" class="secondary small" data-act="dup">Duplicate</button></div>' +
      // Play it in class: only for kinds the class screen and games can show, and only once the set has something to play.
      (["write", "reading", "matching", "gapped"].includes(mode) ? "" : !E.items.length
        ? '<p class="small-note set-play wait">Add questions below, then play them in class: Present, Team battle, Spin the wheel, Bingo, Grammar auction or a Live quiz.</p>'
        : '<div class="teach-bar set-play"><span class="field-label">Play it in class:</span><a class="btn secondary small" href="' + esc(presentHref("/custom/" + E.id)) + '" target="_blank" rel="noopener">Present</a>' +
        '<a class="btn secondary small" href="' + esc(liveHref("/custom/" + E.id).replace(/^live\.html/, "battle.html")) + '" target="_blank" rel="noopener">Team battle</a>' +
        '<a class="btn secondary small" href="' + esc(liveHref("/custom/" + E.id).replace(/^live\.html/, "wheel.html")) + '" target="_blank" rel="noopener">Spin the wheel</a>' +
        '<a class="btn secondary small" href="' + esc(liveHref("/custom/" + E.id).replace(/^live\.html/, "bingo.html")) + '" target="_blank" rel="noopener">Bingo</a>' +
        '<a class="btn secondary small" href="' + esc(liveHref("/custom/" + E.id).replace(/^live\.html/, "auction.html")) + '" target="_blank" rel="noopener">Grammar auction</a>' +
        '<a class="btn secondary small" href="' + esc(liveHref("/custom/" + E.id)) + '" target="_blank" rel="noopener">Live quiz</a></div>') +
      '<div id="assign-out"></div>' +
      (starting ? startScreen() :
      '<fieldset class="set-mode"><legend class="field-label">What kind of set?</legend>' +
      MODES.map(([k, l]) => '<label><input type="radio" name="set-mode" value="' + k + '"' + (mode === k ? " checked" : "") + "> " + esc(l) + "</label>").join("") + "</fieldset>" +
      findCard() +
      (!listMode ? '<div id="part-editor"></div>' :
      "<h2 class='ch'>" + (mode === "notices" ? "Short texts" : "Questions") + " (<span class=\"q-count\">" + E.items.length + "</span>)</h2>" +
      (E.items.length ? '<ol class="q-list">' + E.items.map((it, i) => '<li data-i="' + i + '"><div class="ql-text"><span class="q-kind">' + KIND[it.kind] + (it.src ? " · from " + esc(it.src.label) : "") + "</span>" + preview(it) + "</div>" +
        '<div class="ql-acts"><button type="button" class="secondary small" data-act="up"' + (i ? "" : " disabled") + ' aria-label="Move up">↑</button>' +
        '<button type="button" class="secondary small" data-act="down"' + (i < E.items.length - 1 ? "" : " disabled") + ' aria-label="Move down">↓</button>' +
        '<button type="button" class="secondary small" data-act="edit">Edit</button><button type="button" class="secondary small" data-act="qdup">Duplicate</button><button type="button" class="danger small" data-act="del">Delete</button></div>' +
        '<div class="q-edit"></div></li>').join("") + "</ol>" : '<p class="small-note">No questions yet.</p>') +
      (mode === "notices" ? '<div class="teach-bar add-q"><button type="button" class="secondary small" data-new="notice">Add a short text</button></div>' :
      '<div class="teach-bar add-q"><span class="field-label">Add:</span>' +
      '<button type="button" class="secondary small" data-new="mc">Multiple choice</button><button type="button" class="secondary small" data-new="gap">Write the answer</button>' +
      '<button type="button" class="secondary small" data-new="kwt">Key word transformation</button><button type="button" data-act="site" class="small">From the site’s exercises</button></div>') +
      '<div id="q-new"></div><div id="site-pick"></div>')) +
      '<div class="card teach-card"><h2 class="ch">About the set</h2>' +
      '<label class="field-label" for="set-title">Title</label><input class="text-in" id="set-title" maxlength="120" value="' + esc(E.title) + '">' +
      '<label class="field-label" for="set-level">Level</label><select id="set-level">' + LEVELS.map((l) => '<option value="' + l + '"' + (l === E.level ? " selected" : "") + ">" + (l || "Not set") + "</option>").join("") + "</select>" +
      '<label class="field-label" for="set-intro">Instructions for students (optional)</label><textarea class="text-in" id="set-intro" rows="3" maxlength="1500">' + esc(E.intro) + "</textarea></div>" +
      '<div class="card teach-card"><h2 class="ch">Picture and video (optional)</h2>' +
      '<div id="set-image">' + (E.image ? '<img class="set-thumb" src="/api/media/' + esc(E.image) + '" alt=""><div class="move-actions"><button type="button" class="secondary small" data-act="noimg">Remove the picture</button></div>'
        : '<label class="field-label" for="set-file">A picture (JPEG, PNG or WebP; it’s made smaller before upload)</label><input type="file" id="set-file" accept="image/jpeg,image/png,image/webp">') + "</div>" +
      '<label class="field-label" for="set-yt">YouTube video (paste its link)</label><input class="text-in" id="set-yt" inputmode="url" placeholder="https://www.youtube.com/watch?v=…" value="' + esc(E.youtube ? "https://youtu.be/" + E.youtube : "") + '">' +
      '<p class="small-note">The video plays from youtube-nocookie.com, above the questions.</p></div>' +
      '<details class="teach-danger"><summary>Delete this set</summary><p>Homework that uses it will show “set not found”. It can’t be undone.</p>' +
      '<div class="move-actions"><button type="button" class="danger" data-act="delset">Delete this set</button></div></details>';

    $("#set-title").addEventListener("input", (e) => { E.title = e.target.value; $(".class-head h1").textContent = E.title || "Untitled"; saveSet(); });
    $("#set-level").addEventListener("change", (e) => { E.level = e.target.value; saveSet(); });
    $("#set-intro").addEventListener("input", (e) => { E.intro = e.target.value; saveSet(); });
    $("#set-yt").addEventListener("change", (e) => { E.youtube = e.target.value.trim(); saveSet(true); });
    const file = $("#set-file");
    if (file) file.addEventListener("change", () => { if (file.files[0]) uploadImage(file.files[0]); });
    if (textMode) textEditor($("#part-editor"));
    if (writeMode) writeEditor($("#part-editor"));
    if (mode === "reading" || mode === "matching") partEditor($("#part-editor"), mode);
    if (mode === "gapped") gappedEditor($("#part-editor"));
    if (!starting) findWire();
    else $("#set-start").addEventListener("click", (e) => {
      const c = e.target.closest("[data-start]");
      if (!c) return;
      const how = c.dataset.start;
      if (how === "paste") { wordListForm($("#start-paste")); return; }
      E.started = true;
      drawSet();
      if (how === "site") { sitePicker($("#site-pick")); $("#site-pick").scrollIntoView({ block: "start" }); }
      else if (how === "blank") questionForm($("#q-new"), { kind: "mc" }, -1);
      else if (how === "template") { const fs = $(".set-mode"); if (fs) { fs.classList.add("flash-in"); fs.scrollIntoView({ block: "center" }); const r = fs.querySelector("input"); if (r) r.focus(); } }
    });
    $$("input[name=set-mode]").forEach((r) => r.addEventListener("change", () => {
      const want = r.value;
      if (E.items.length) {     // switching throws away what is there: ask first
        const what = (MODES.find(([k]) => k === want) || ["", "another kind"])[1].split(":")[0].toLowerCase();
        const ok = window.confirm("Switch to " + what + "? What is in this set now will be removed.");
        if (!ok) { drawSet(); return; }
        E.items = [];
        saveSet(true);
      }
      E.mode = want;
      drawSet();
    }));
    box.onclick = (e) => {
      const pl = e.target.closest(".set-play a");
      if (pl) { rememberGame(pl, E.title); return; }
      const nb = e.target.closest("[data-new]");
      if (nb) { (nb.dataset.new === "notice" ? noticeForm : questionForm)($("#q-new"), { kind: nb.dataset.new }, -1); return; }
      const b = e.target.closest("[data-act]");
      if (!b) return;
      const li = b.closest("li[data-i]"), i = li ? +li.dataset.i : -1, act = b.dataset.act;
      if (act === "up" || act === "down") {
        const j = act === "up" ? i - 1 : i + 1;
        [E.items[i], E.items[j]] = [E.items[j], E.items[i]];
        saveSet(true); drawSet();
      } else if (act === "edit") (E.items[i].kind === "notice" ? noticeForm : questionForm)($(".q-edit", li), E.items[i], i);
      else if (act === "del") twice(b, "Yes, delete", () => { E.items.splice(i, 1); saveSet(true); drawSet(); });
      else if (act === "qdup") { E.items.splice(i + 1, 0, JSON.parse(JSON.stringify(E.items[i]))); saveSet(true); drawSet(); toast("✓ Question copied: edit the copy below the first one"); }
      else if (act === "site") sitePicker($("#site-pick"));
      else if (act === "noimg") { E.image = null; saveSet(true); drawSet(); }
      else if (act === "copylink") copy(link);
      else if (act === "dup") api("/api/sets", { copy: E.id }).then((r) => { if (!failed(r) && r.set) { flash("ok", "✓ Copy made: you’re editing the copy now."); location.hash = "#set/" + r.set.id; } });
      else if (act === "assign") api("/api/classes").then((r) => {
        if (failed(r)) return;
        const cl = (r.classes || []).filter((c) => !c.archived);
        $("#assign-out").innerHTML = cl.length ? '<div class="card teach-card"><p>Set “' + esc(E.title) + '” as homework for:</p><div class="teach-bar">' +
          cl.map((c) => '<button type="button" class="secondary small" data-cls="' + esc(c.id) + '">' + esc(c.name) + "</button>").join("") + "</div></div>"
          : note("warn", "Make a class first (Classes and sets → New class).");
      });
      else if (act === "delset") twice(b, "Yes, delete the set", () => api("/api/sets/" + E.id + "/delete", {}).then((r) => {
        if (failed(r)) return;
        flash("ok", "✓ The set was deleted."); location.hash = "#sets";
      }));
    };
    $("#assign-out").addEventListener("click", (e) => {
      const c = e.target.closest("[data-cls]");
      if (!c) return;
      S.hwOpen = { set_id: E.id }; S.tab = "homework";
      location.hash = "#class/" + c.dataset.cls + "/homework";
    });
  }

  /* ---------- a new set: four ways in, and a word list made into questions ---------- */
  const STARTS = [
    ["site", "Copy from the site", "Pick ready questions from any grammar or vocabulary set, A1 to C2, then change names, sentences and answers."],
    ["paste", "Paste a word list", "Word – meaning, one per line. Each becomes a “Which word means…?” question, ready for the class games."],
    ["template", "Use a template", "A text with gaps, short texts, a reading text, matching, a gapped text or a writing task."],
    ["blank", "Start blank", "Write your own questions one by one: choose the answer, type the word, or key word transformations."]
  ];
  function startScreen() {
    return '<div class="card teach-card set-start-card"><h2 class="ch">Make your exercise</h2><p class="small-note">Pick a starting point. You can change everything afterwards.</p>' +
      '<div class="set-start" id="set-start">' + STARTS.map(([k, t, l], i) => '<button type="button" class="start-card" data-start="' + k + '"><span class="sc-n">' + (i + 1) + '</span><b>' + esc(t) + "</b><span>" + esc(l) + "</span></button>").join("") + "</div>" +
      '<div id="start-paste"></div></div><div id="q-new"></div><div id="site-pick"></div>';
  }
  /* "apple – a round red or green fruit" (or with -, :, = or a tab): [word, meaning] */
  const wordLine = (l) => { const m = l.match(/^(.+?)\s*(?:\t|\s[–—-]\s|:\s|=\s?)\s*(.+)$/); return m && m[1].trim() && m[2].trim() ? [m[1].trim(), m[2].trim()] : null; };
  /* Each word → "Which word means “…”? ___" with the word and two (or three) others from the list as options. */
  function wordQuestions(pairs) {
    return pairs.map(([w, m], i) => {
      const others = pairs.map((x) => x[0]).filter((x, j) => j !== i && x.toLowerCase() !== w.toLowerCase());
      for (let j = others.length - 1; j > 0; j--) { const r = Math.floor(Math.random() * (j + 1)); [others[j], others[r]] = [others[r], others[j]]; }
      const opts = [w].concat(others.slice(0, pairs.length >= 8 ? 3 : 2));
      for (let j = opts.length - 1; j > 0; j--) { const r = Math.floor(Math.random() * (j + 1)); [opts[j], opts[r]] = [opts[r], opts[j]]; }
      return { kind: "mc", s: "Which word means “" + m.replace(/[.\s]+$/, "") + "”? ___", options: opts, answer: opts.indexOf(w) };
    });
  }
  function wordListForm(host) {
    host.innerHTML = '<form class="word-paste"><label class="field-label" for="wl-in">Paste your words, one per line: word – meaning</label>' +
      '<textarea class="text-in" id="wl-in" rows="7" placeholder="apple – a round red or green fruit\nbread – food made from flour, baked\ncheese – food made from milk\ncarrot – a long orange vegetable"></textarea>' +
      '<p class="move-msg bad" id="wl-msg" aria-live="polite"></p><div class="move-actions"><button type="submit" id="wl-go">Make the questions</button></div>' +
      '<p class="small-note">You can add a picture to any question afterwards. Words work in Bingo and the wheel too.</p></form>';
    const ta = $("#wl-in", host), go = $("#wl-go", host), msg = $("#wl-msg", host);
    const count = () => { const n = lines(ta.value).map(wordLine).filter(Boolean).length; go.textContent = n ? "Make " + n + " question" + (n > 1 ? "s" : "") : "Make the questions"; };
    ta.addEventListener("input", count);
    ta.focus();
    host.querySelector("form").addEventListener("submit", (e) => {
      e.preventDefault();
      const all = lines(ta.value), pairs = all.map(wordLine).filter(Boolean).slice(0, 60);
      if (pairs.length < 3) { msg.textContent = "Write at least three words, each with its meaning: apple – a round red or green fruit"; return; }
      E.items = wordQuestions(pairs);
      E.started = true;
      saveSet(true); drawSet();
      toast("✓ " + pairs.length + " questions made" + (all.length > pairs.length ? " (" + (all.length - pairs.length) + " lines without a meaning were left out)" : ""));
    });
  }

  /* ---------- whole-part editors: short texts, a reading text, matching, a gapped text; find and replace ---------- */
  const MODES = [["questions", "Separate questions"], ["text", "One text with gaps (like Use of English Parts 1–3)"],
    ["notices", "Short texts with a question each: notices and messages (like A2 Key and B1 Preliminary Reading Part 1)"],
    ["reading", "A reading text with multiple-choice questions"], ["matching", "Matching: short texts A, B, C… and questions about them"],
    ["gapped", "A text with sentences taken out (gapped text)"], ["write", "A writing task: students write on the site and send you their text"]];
  const modeOf = (it) => !it ? "questions" : ({ text: "text", write: "write", notice: "notices", reading: "reading", matching: "matching", gapped: "gapped" })[it.kind] || "questions";
  const ABC = "ABCDEFGHIJKL";
  /* the answer options of a question: inputs with a radio for the right one */
  const optInputs = (name, options, answer, n) => (options || []).concat(["", "", "", ""]).slice(0, Math.max(n || 3, (options || []).length)).map((o, i) =>
    '<label class="mc-opt"><input type="radio" name="' + name + '" value="' + i + '"' + (i === (answer || 0) ? " checked" : "") + ' aria-label="Option ' + ABC[i] + ' is right">' +
    '<input class="text-in" data-opt="' + i + '" maxlength="300" value="' + esc(o) + '" placeholder="Option ' + ABC[i] + '"></label>').join("");
  const readOpts = (box) => {
    const all = $$("input[data-opt]", box).map((x) => x.value.trim()), right = +((box.querySelector("input[type=radio]:checked") || {}).value || 0);
    const kept = all.map((o, i) => [o, i]).filter(([o]) => o);
    return { options: kept.map(([o]) => o), answer: kept.findIndex(([, i]) => i === right), rightEmpty: !all[right] };
  };

  function noticeForm(host, it, index) {
    $$(".q-form").forEach((f) => f.remove());
    const f = document.createElement("form");
    f.className = "card teach-card q-form";
    f.innerHTML = "<h2 class='ch'>" + (index < 0 ? "New short text" : "Edit the short text") + "</h2>" +
      '<label class="field-label">Kind of text (optional), e.g. CITY LIBRARY</label><input class="text-in" name="title" maxlength="80" value="' + esc(it.title || "") + '">' +
      '<label class="field-label">From / To line (optional, for messages), e.g. From: Dan · To: Ellie</label><input class="text-in" name="head" maxlength="120" value="' + esc(it.head || "") + '">' +
      '<label class="field-label">The text (optional with a picture)</label><textarea class="text-in" name="text" rows="4" maxlength="800">' + esc(it.text || "") + "</textarea>" +
      '<div class="nf-pic"></div>' +
      '<fieldset class="mc-opts"><legend class="field-label">What does it say? Options: tick the right one</legend>' + optInputs("right", it.options, it.answer, 3) + "</fieldset>" +
      '<label class="field-label">Explanation (optional)</label><textarea class="text-in" name="explain" rows="2" maxlength="600">' + esc(it.explain || "") + "</textarea>" +
      '<p class="move-msg bad q-msg"></p><div class="move-actions"><button type="submit">' + (index < 0 ? "Add the text" : "Save") + '</button><button type="button" class="secondary" data-cancel>Cancel</button></div>';
    host.appendChild(f);
    f.querySelector("input, textarea").focus();
    f.querySelector("[data-cancel]").addEventListener("click", () => f.remove());
    let pic = it.image || null;
    const picBox = f.querySelector(".nf-pic");
    const drawPic = () => { picBox.innerHTML = picField(pic, "A picture (optional), e.g. a photo of the sign:"); };
    drawPic();
    picBox.addEventListener("change", (e) => { const fi = e.target.closest("[data-pic]"); if (fi && fi.files[0]) resizeUpload(fi.files[0]).then((id) => { pic = id; drawPic(); }, () => {}); });
    picBox.addEventListener("click", (e) => { if (e.target.closest("[data-pic-rm]")) { pic = null; drawPic(); } });
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = (n) => f.elements[n].value.trim(), msg = f.querySelector(".q-msg"), o = readOpts(f);
      if (!v("text") && !pic) { msg.textContent = "Write the text, or add a picture."; return; }
      if (o.rightEmpty) { msg.textContent = "The option you ticked as right is empty."; return; }
      if (o.options.length < 2) { msg.textContent = "Write at least two options."; return; }
      const out = { kind: "notice", title: v("title"), head: v("head"), text: v("text"), options: o.options, answer: o.answer };
      if (pic) out.image = pic;
      if (v("explain")) out.explain = v("explain");
      if (index < 0) E.items.push(out); else E.items[index] = out;
      saveSet(true); drawSet();
    });
  }

  /* A reading text with questions, matching and gapped texts are one item each: the editor keeps it in R, checks it as
     the teacher types and saves it when it is complete (otherwise it says what is missing). */
  function partEditor(host, kind) {
    const blank = {
      reading: { kind: "reading", title: "", sub: "", text: "", start: 1, questions: [{ q: "", options: ["", "", "", ""], answer: 0 }] },
      matching: { kind: "matching", title: "", start: 1, questionsIntro: "Which person", sections: [{ title: "", text: "" }, { title: "", text: "" }, { title: "", text: "" }], questions: [{ q: "", answer: "A" }] },
    }[kind];
    const R = E.items[0] && E.items[0].kind === kind ? JSON.parse(JSON.stringify(E.items[0])) : JSON.parse(JSON.stringify(blank));
    const check = () => {
      if (!R.text && kind === "reading") return "write the text";
      if (kind === "reading") for (let i = 0; i < R.questions.length; i++) {
        const q = R.questions[i];
        if (!q.q) return "question " + (i + 1) + " has no question";
        if (q.options.filter(Boolean).length < 2) return "question " + (i + 1) + " needs at least two options";
        if (!q.options[q.answer]) return "the option ticked as right in question " + (i + 1) + " is empty";
      }
      if (kind === "matching") {
        if (R.sections.length < 2) return "add at least two texts";
        const e = R.sections.findIndex((x) => !x.text && !x.image);
        if (e >= 0) return "text " + ABC[e] + " is empty (write it, or add a picture)";
        for (let i = 0; i < R.questions.length; i++) if (!R.questions[i].q) return "question " + (i + 1) + " is empty";
        if (R.questions.some((q) => ABC.indexOf(q.answer) >= R.sections.length)) return "an answer is a text that isn’t there";
      }
      return "";
    };
    const store = () => {
      const bad = check();
      if (bad) { clearTimeout(saveTimer); setStatus("Not saved yet: " + bad + ".", "bad"); return; }
      const out = JSON.parse(JSON.stringify(R));
      if (kind === "reading") out.questions = out.questions.map((q) => {
        const kept = q.options.map((o, i) => [o, i]).filter(([o]) => o);
        const o = { q: q.q, options: kept.map(([x]) => x), answer: kept.findIndex(([, i]) => i === q.answer) };
        if (q.explain) o.explain = q.explain;
        return o;
      });
      E.items = [out];
      saveSet();
    };
    const draw = () => {
      const qs = kind === "reading" ? R.questions.map((q, i) => '<li class="pe-q" data-q="' + i + '"><label class="field-label">Question ' + ((R.start || 1) + i) + "</label>" +
          '<input class="text-in" data-f="q" maxlength="400" value="' + esc(q.q) + '" placeholder="What does the writer say about…?">' +
          '<fieldset class="mc-opts"><legend class="field-label">Options: tick the right one</legend>' + optInputs("r" + i, q.options, q.answer, 4) + "</fieldset>" +
          '<input class="text-in" data-f="explain" maxlength="600" value="' + esc(q.explain || "") + '" placeholder="Why (optional): where the answer is in the text">' +
          '<button type="button" class="linkish" data-del-q="' + i + '">Delete this question</button></li>').join("")
        : R.questions.map((q, i) => '<li class="pe-q" data-q="' + i + '"><div class="teach-row"><input class="text-in" data-f="q" maxlength="300" value="' + esc(q.q) + '" placeholder="learned their hobby from a family member?" aria-label="Question ' + ((R.start || 1) + i) + '">' +
          '<select data-f="answer" aria-label="Answer">' + R.sections.map((x, k) => '<option' + (ABC[k] === q.answer ? " selected" : "") + ">" + ABC[k] + "</option>").join("") + "</select></div>" +
          '<input class="text-in" data-f="explain" maxlength="600" value="' + esc(q.explain || "") + '" placeholder="Why (optional)">' +
          '<button type="button" class="linkish" data-del-q="' + i + '">Delete this question</button></li>').join("");
      host.innerHTML = '<div class="card teach-card"><h2 class="ch">' + (kind === "reading" ? "The text" : "The texts") + "</h2>" +
        '<label class="field-label">Title (optional)</label><input class="text-in" data-r="title" maxlength="120" value="' + esc(R.title || "") + '">' +
        (kind === "reading" ? '<label class="field-label">Subtitle (optional)</label><input class="text-in" data-r="sub" maxlength="300" value="' + esc(R.sub || "") + '">' +
          '<label class="field-label">Text (a blank line between paragraphs)</label><textarea class="text-in pe-text" data-r="text" rows="12" maxlength="12000">' + esc(R.text || "") + "</textarea>"
          : '<ol class="pe-secs">' + R.sections.map((x, k) => '<li data-s="' + k + '"><b>' + ABC[k] + '</b> <input class="text-in" data-sf="title" maxlength="120" value="' + esc(x.title || "") + '" placeholder="Name or title (optional)">' +
            '<textarea class="text-in" data-sf="text" rows="4" maxlength="3000" placeholder="Text ' + ABC[k] + ' (optional with a picture)">' + esc(x.text || "") + "</textarea>" +
            picField(x.image, "A picture for " + ABC[k] + " (optional):") +
            (R.sections.length > 2 ? '<button type="button" class="linkish" data-del-s="' + k + '">Delete text ' + ABC[k] + "</button>" : "") + "</li>").join("") + "</ol>" +
            (R.sections.length < 10 ? '<button type="button" class="secondary small" data-add-s>Add a text</button>' : "") +
            '<label class="field-label">Above the questions, e.g. Which person</label><input class="text-in" data-r="questionsIntro" maxlength="200" value="' + esc(R.questionsIntro || "") + '">') +
        '<label class="field-label">Number of the first question</label><input class="text-in pe-start" type="number" min="1" max="99" data-r="start" value="' + (R.start || 1) + '"></div>' +
        '<div class="card teach-card"><h2 class="ch">Questions (' + R.questions.length + ')</h2><ol class="pe-qs">' + qs + "</ol>" +
        (R.questions.length < (kind === "reading" ? 15 : 20) ? '<button type="button" class="secondary small" data-add-q>Add a question</button>' : "") + "</div>";
    };
    draw();
    host.oninput = host.onchange = (e) => {
      const t = e.target;
      if (t.matches("[data-pic]")) {
        if (e.type !== "change" || !t.files[0]) return;
        const k = +t.closest("[data-s]").dataset.s;
        resizeUpload(t.files[0]).then((id) => { R.sections[k].image = id; draw(); store(); }, () => {});
        return;
      }
      if (t.dataset.r) R[t.dataset.r] = t.dataset.r === "start" ? Math.max(1, Math.min(99, parseInt(t.value, 10) || 1)) : t.value.trim();
      else if (t.dataset.sf) R.sections[+t.closest("[data-s]").dataset.s][t.dataset.sf] = t.value.trim();
      else {
        const li = t.closest("[data-q]");
        if (!li) return;
        const q = R.questions[+li.dataset.q];
        if (t.dataset.f) q[t.dataset.f] = t.value.trim();
        else if (t.dataset.opt != null) q.options[+t.dataset.opt] = t.value.trim();
        else if (t.type === "radio") q.answer = +t.value;
      }
      store();
    };
    host.onclick = (e) => {
      const t = e.target;
      if (t.matches("[data-add-q]")) R.questions.push(kind === "reading" ? { q: "", options: ["", "", "", ""], answer: 0 } : { q: "", answer: "A" });
      else if (t.matches("[data-del-q]")) { if (R.questions.length > 1) R.questions.splice(+t.dataset.delQ, 1); }
      else if (t.matches("[data-add-s]")) R.sections.push({ title: "", text: "" });
      else if (t.matches("[data-pic-rm]")) delete R.sections[+t.closest("[data-s]").dataset.s].image;
      else if (t.matches("[data-del-s]")) {
        const k = +t.dataset.delS, gone = ABC[k];
        R.sections.splice(k, 1);
        R.questions.forEach((q) => { const i = ABC.indexOf(q.answer); if (q.answer === gone) q.answer = "A"; else if (i > k) q.answer = ABC[i - 1]; });
      } else return;
      draw(); store();
    };
  }

  /* A gapped text: the teacher writes the text with each sentence that is taken out in double square brackets, and the
     extra sentences (the ones that don't fit) one per line. The site puts all of them in a mixed order as A, B, C… */
  function parseGapped(src, extras, first) {
    const removed = [], errors = [];
    let n = first - 1;
    const text = src.replace(/\[\[([\s\S]*?)\]\]/g, (m, sent) => { n++; removed.push(sent.trim()); return "[[" + n + "]]"; });
    if (!removed.length) errors.push("Put each sentence you take out in double square brackets: [[…]].");
    if (removed.some((x) => !x)) errors.push("A pair of double brackets is empty.");
    if (removed.length > 10) errors.push("A text can have up to 10 gaps.");
    if (removed.length + extras.length > 12) errors.push("There can be up to 12 sentences in all (with the extra ones).");
    const all = removed.map((s, i) => ({ s, gap: first + i })).concat(extras.map((s) => ({ s, gap: null })));
    const order = all.map((x, i) => [codeSum(x.s + i), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, i]) => all[i]);
    const paragraphs = {}, answers = {};
    order.forEach((x, k) => { paragraphs[ABC[k]] = x.s; if (x.gap != null) answers[x.gap] = ABC[k]; });
    return { text, paragraphs, answers, n: removed.length, errors };
  }
  function gappedEditor(host) {
    const G0 = E.items[0] && E.items[0].kind === "gapped" ? E.items[0] : null;
    const nums = G0 ? Object.keys(G0.answers).map(Number).sort((a, b) => a - b) : [];
    const used = G0 ? Object.values(G0.answers) : [];
    let first = nums.length ? nums[0] : 1;
    const expl = G0 ? nums.map((d) => (G0.explain || {})[d] || "") : [];
    host.innerHTML = '<div class="card teach-card"><h2 class="ch">The text</h2>' +
      '<label class="field-label">Title (optional)</label><input class="text-in" id="gp-title" maxlength="120" value="' + esc(G0 ? G0.title : "") + '">' +
      '<label class="field-label">Subtitle (optional)</label><input class="text-in" id="gp-sub" maxlength="300" value="' + esc(G0 ? G0.sub : "") + '">' +
      '<label class="field-label" for="gp-text">Text</label><p class="small-note">Put each sentence you take out in double square brackets, where it goes: … at the weekend. [[We always go to the beach.]] The water is… Students see a numbered gap there.</p>' +
      '<textarea class="text-in tx-text" id="gp-text" rows="12" maxlength="14000">' + esc(G0 ? G0.text.replace(/\[\[(\d+)\]\]/g, (m, d) => "[[" + G0.paragraphs[G0.answers[d]] + "]]") : "") + "</textarea>" +
      '<label class="field-label" for="gp-extra">Extra sentences that don’t fit (one per line; optional, but the exam has one or more)</label>' +
      '<textarea class="text-in" id="gp-extra" rows="3" maxlength="3000">' + esc(G0 ? Object.keys(G0.paragraphs).filter((l) => !used.includes(l)).map((l) => G0.paragraphs[l]).join("\n") : "") + "</textarea>" +
      '<label class="field-label">Number of the first gap</label><input class="text-in pe-start" type="number" min="1" max="99" id="gp-first" value="' + first + '">' +
      '<p class="move-msg" id="gp-msg" aria-live="polite"></p>' +
      '<details class="tx-expl"><summary>Explanations for each gap (optional)</summary><ol id="gp-gaps"></ol>' +
      '<label class="field-label">Why the extra sentences don’t fit (optional)</label><input class="text-in" id="gp-xexpl" maxlength="600" value="' + esc(G0 && G0.extra ? G0.extra.explain : "") + '"></details></div>';
    const run = (save, keepList) => {
      first = Math.max(1, Math.min(99, parseInt($("#gp-first").value, 10) || 1));
      const r = parseGapped($("#gp-text").value, lines($("#gp-extra").value), first);
      const msg = $("#gp-msg");
      msg.className = "move-msg " + (r.errors.length ? "bad" : "ok");
      msg.textContent = r.errors.length ? r.errors[0] : "✓ " + r.n + " gap" + (r.n > 1 ? "s" : "") + ", " + Object.keys(r.paragraphs).length + " sentences (A–" + ABC[Object.keys(r.paragraphs).length - 1] + ")";
      if (!keepList) $("#gp-gaps").innerHTML = Object.keys(r.answers).map((d, k) => '<li value="' + d + '"><span class="tx-ans">' + r.answers[d] + " " + esc(r.paragraphs[r.answers[d]]) + '</span><input class="text-in" data-gap="' + k + '" maxlength="600" placeholder="Why this sentence goes here?" value="' + esc(expl[k] || "") + '"></li>').join("");
      if (!save) return;
      if (r.errors.length) { clearTimeout(saveTimer); setStatus("Not saved yet: " + r.errors[0], "bad"); return; }
      const ex = {};
      Object.keys(r.answers).forEach((d, k) => { if (expl[k]) ex[d] = expl[k]; });
      const out = { kind: "gapped", title: $("#gp-title").value.trim(), sub: $("#gp-sub").value.trim(), text: r.text, paragraphs: r.paragraphs, answers: r.answers, explain: ex };
      const xe = $("#gp-xexpl").value.trim();
      if (xe) out.extra = { explain: xe };
      E.items = [out];
      saveSet();
    };
    run(false);
    ["#gp-title", "#gp-sub", "#gp-text", "#gp-extra", "#gp-first", "#gp-xexpl"].forEach((id) => $(id).addEventListener("input", () => run(true)));
    $("#gp-gaps").addEventListener("input", (e) => { const x = e.target.closest("[data-gap]"); if (!x) return; expl[+x.dataset.gap] = x.value.trim(); run(true, true); });
  }

  /* Find and replace in the whole set: names, words, anything (title and instructions too). Answers that are letters or
     numbers, the gap numbers, pictures and where a copied question came from are left alone (teach/setcopy.js: replace). */
  function replaceAll(find, rep, whole, caseOn) {
    const x = window.fpSetCopy.replace({ items: E.items, title: E.title, intro: E.intro || "" }, [[find, rep]], whole, caseOn);
    return { count: x.count, items: x.value.items, title: x.value.title, intro: x.value.intro };
  }
  function findCard() {
    return '<details class="card teach-card fr-card" id="fr"><summary><b>Change names or words everywhere</b> <span class="ct-meta">· e.g. put your students’ names in the sentences</span></summary>' +
      '<div class="teach-row fr-row"><input class="text-in" id="fr-find" maxlength="80" placeholder="Find, e.g. Anna" aria-label="Find"><input class="text-in" id="fr-rep" maxlength="80" placeholder="Replace with, e.g. Júlia" aria-label="Replace with">' +
      '<button type="button" class="secondary small" id="fr-go">Replace everywhere</button></div>' +
      '<label class="fr-opt"><input type="checkbox" id="fr-whole" checked> Whole words only</label> <label class="fr-opt"><input type="checkbox" id="fr-case" checked> Match capital letters</label>' +
      '<p class="move-msg" id="fr-msg" aria-live="polite"></p></details>';
  }
  function findWire() {
    $("#fr-go").addEventListener("click", () => {
      const f = $("#fr-find").value, r = $("#fr-rep").value, m = $("#fr-msg");
      if (!f.trim()) { m.className = "move-msg bad"; m.textContent = "Type what to find."; return; }
      if (/^[\d\s\[\]]+$/.test(f)) { m.className = "move-msg bad"; m.textContent = "Numbers and brackets can’t be replaced here (they number the gaps)."; return; }
      const x = replaceAll(f, r, $("#fr-whole").checked, $("#fr-case").checked);
      if (!x.count) { m.className = "move-msg bad"; m.textContent = "“" + f + "” isn’t in this set."; return; }
      E.items = x.items; E.title = x.title; E.intro = x.intro;
      flash("ok", "✓ Changed " + x.count + " place" + (x.count > 1 ? "s" : "") + ": “" + f + "” → “" + r + "”.");
      saveSet(true); drawSet();
      const d = $("#fr"); if (d) d.open = true;
    });
  }

  /* A set that is one text with gaps (Use of English Parts 1–3). The teacher writes the answers in the text in square
     brackets; the text is kept with [1] … [n] and the gaps apart, as the site's own cloze sets are. */
  const TEXT_TYPES = {
    "open-cloze": { name: "Open cloze: students write one word in each gap", help: "Put each answer in square brackets: She has lived here [since] 2015. Several right answers: [Although / Though] it rained…" },
    "mc-cloze": { name: "Multiple-choice cloze: students choose A, B, C or D", help: "Put 2 to 4 options in square brackets, the right one first: It was a [huge / large / big / great] success. Students see them in another order." },
    "word-form": { name: "Word formation: students change the word in capitals", help: "Put the word to change, a colon, then the answer: The [CREATE: creation] of the park took ten years. Several right answers: [ACCEPT: acceptable / accepted]." },
  };
  const codeSum = (t) => { let h = 0; for (const ch of t) h = (h * 31 + ch.charCodeAt(0)) % 9973; return h; };
  function parseText(type, src, expl, first, example) {
    const gaps = {}, errors = [];
    let n = 0;
    first = first || 1;
    const text = src.replace(/\[([^\[\]\n]*)\]/g, (m, c) => {
      const idx = n++;
      const num = example && idx === 0 ? 0 : first + idx - (example ? 1 : 0);
      const parts = (x) => x.split("/").map((y) => y.trim()).filter(Boolean);
      const g = {};
      if (type === "word-form") {
        const k = c.indexOf(":");
        g.stem = k > 0 ? c.slice(0, k).trim().toUpperCase() : "";
        g.answers = k > 0 ? parts(c.slice(k + 1)) : [];
        if (!g.stem || !g.answers.length) errors.push("Gap " + n + ": write the word in capitals, a colon and the answer, like [CREATE: creation].");
      } else if (type === "mc-cloze") {
        const o = parts(c);
        if (o.length < 2 || o.length > 4) errors.push("Gap " + n + ": write 2 to 4 options, the right one first.");
        const pos = codeSum(c) % Math.max(1, o.length);
        const others = o.slice(1);
        g.options = others.slice(0, pos).concat([o[0]], others.slice(pos));
        g.answer = pos;
      } else {
        g.answers = parts(c);
        if (!g.answers.length) errors.push("Gap " + n + ": the brackets are empty.");
      }
      if (expl[idx]) g.explain = expl[idx];
      gaps[num] = g;
      return "[" + num + "]";
    });
    if (example && n < 2) errors.push("With an example, write at least one more gap.");
    if (!n) errors.push("Put at least one answer in square brackets.");
    if (n > 60) errors.push("A text can have up to 60 gaps.");
    if (/[\[\]]/.test(text.replace(/\[\d+\]/g, ""))) errors.push("A square bracket isn’t closed (or one is inside another).");
    return { text, gaps, n: example ? Math.max(0, n - 1) : n, errors };
  }
  function unparseText(T) {
    return T.text.replace(/\[(\d+)\]/g, (m, d) => {
      const g = T.gaps[d];
      if (!g) return "";
      if (T.type === "word-form") return "[" + g.stem + ": " + g.answers.join(" / ") + "]";
      if (T.type === "mc-cloze") return "[" + [g.options[g.answer]].concat(g.options.filter((o, i) => i !== g.answer)).join(" / ") + "]";
      return "[" + g.answers.join(" / ") + "]";
    });
  }
  function textEditor(host) {
    const T0 = E.items[0] && E.items[0].kind === "text" ? E.items[0] : null;
    let type = T0 ? T0.type : "open-cloze";
    const expl = T0 ? Object.keys(T0.gaps).sort((a, b) => a - b).map((k) => T0.gaps[k].explain || "") : [];
    const keys = T0 ? Object.keys(T0.gaps).map(Number).sort((a, b) => a - b) : [];
    let example = keys[0] === 0, first = keys.filter((k) => k > 0)[0] || 1;
    host.innerHTML = '<div class="card teach-card"><h2 class="ch">The text</h2>' +
      '<label class="field-label" for="tx-type">Type</label><select id="tx-type">' + Object.entries(TEXT_TYPES).map(([k, v]) => '<option value="' + k + '"' + (k === type ? " selected" : "") + ">" + esc(v.name) + "</option>").join("") + "</select>" +
      '<label class="field-label" for="tx-title">Title of the text (optional)</label><input class="text-in" id="tx-title" maxlength="120" value="' + esc(T0 ? T0.title : "") + '">' +
      '<label class="field-label" for="tx-text">Text</label><p class="small-note" id="tx-help"></p>' +
      '<textarea class="text-in tx-text" id="tx-text" rows="12" maxlength="9000">' + esc(T0 ? unparseText(T0) : "") + "</textarea>" +
      '<p class="move-msg" id="tx-msg" aria-live="polite"></p>' +
      '<div class="teach-row tx-num"><label>Number of the first gap <input class="text-in pe-start" type="number" min="1" max="99" id="tx-first" value="' + first + '"></label>' +
      '<label><input type="checkbox" id="tx-ex"' + (example ? " checked" : "") + "> The first gap is an example (0): students see its answer</label></div>" +
      '<details class="tx-expl"><summary>Explanations for each gap (optional)</summary><ol id="tx-gaps"></ol></details></div>';
    const help = () => { $("#tx-help").textContent = TEXT_TYPES[type].help; };
    const run = (save, keepList) => {
      first = Math.max(1, Math.min(99, parseInt($("#tx-first").value, 10) || 1)); example = $("#tx-ex").checked;
      const r = parseText(type, $("#tx-text").value, expl, first, example);
      const msg = $("#tx-msg");
      msg.className = "move-msg " + (r.errors.length ? "bad" : "ok");
      msg.textContent = r.errors.length ? r.errors[0] : "✓ " + r.n + " gap" + (r.n > 1 ? "s" : "");
      if (!keepList) $("#tx-gaps").innerHTML = Object.keys(r.gaps).map((k) => {
        const g = r.gaps[k];
        const ans = type === "mc-cloze" ? g.options[g.answer] : (type === "word-form" ? g.stem + " → " : "") + g.answers.join(" / ");
        const ix = Object.keys(r.gaps).map(Number).sort((a, b) => a - b).indexOf(+k);
        return '<li value="' + k + '"><span class="tx-ans">' + esc(ans || "?") + '</span><input class="text-in" data-gap="' + ix + '" maxlength="400" placeholder="Why this answer?" value="' + esc(expl[ix] || "") + '"></li>';
      }).join("");
      if (!save) return;
      if (r.errors.length) { clearTimeout(saveTimer); setStatus("Not saved yet: " + r.errors[0], "bad"); return; }
      E.items = [{ kind: "text", type, title: $("#tx-title").value.trim(), text: r.text, gaps: r.gaps }];
      saveSet();
    };
    help(); run(false);
    $("#tx-type").addEventListener("change", (e) => { type = e.target.value; help(); run(true); });
    $("#tx-title").addEventListener("input", () => run(true));
    $("#tx-first").addEventListener("input", () => run(true));
    $("#tx-ex").addEventListener("change", () => run(true));
    $("#tx-text").addEventListener("input", () => run(true));
    $("#tx-gaps").addEventListener("input", (e) => { const x = e.target.closest("[data-gap]"); if (!x) return; expl[+x.dataset.gap] = x.value.trim(); run(true, true); });
  }

  /* A writing task: what the students read, the number of words, and a checklist; students send their text to the
     teacher (write.js on set.html), who marks it in the class's Writing tab. */
  function writeEditor(host) {
    const W0 = E.items[0] && E.items[0].kind === "write" ? E.items[0] : { task: "", min: 0, max: 0, checks: [] };
    host.innerHTML = '<div class="card teach-card"><h2 class="ch">The writing task</h2>' +
      '<label class="field-label" for="wt-task">The task, as students will read it</label>' +
      '<textarea class="text-in" id="wt-task" rows="8" maxlength="4000" placeholder="e.g. You have seen this announcement in an English-language magazine… Write your article.">' + esc(W0.task) + "</textarea>" +
      '<div class="teach-row wt-words"><label>Words from <input class="text-in" type="number" id="wt-min" min="0" max="2000" inputmode="numeric" value="' + (W0.min || "") + '"></label>' +
      '<label>to <input class="text-in" type="number" id="wt-max" min="0" max="3000" inputmode="numeric" value="' + (W0.max || "") + '"></label></div>' +
      '<p class="small-note">For example 140 to 190 (B2 First), 220 to 260 (C1 Advanced). Leave “to” empty for “or more”.</p>' +
      '<label class="field-label" for="wt-checks">Checklist for students (optional, one point per line)</label>' +
      '<textarea class="text-in" id="wt-checks" rows="4" maxlength="2400" placeholder="Answers all three questions&#10;Uses paragraphs&#10;Informal register">' + esc((W0.checks || []).join("\n")) + "</textarea>" +
      '<p class="move-msg" id="wt-msg" aria-live="polite"></p>' +
      '<p class="small-note">Students in your classes see “Send to my teacher” under the text box. Their texts come to the class’s Writing tab, where you mark them.</p></div>';
    const run = () => {
      const task = $("#wt-task").value.trim(), min = parseInt($("#wt-min").value, 10) || 0, max = parseInt($("#wt-max").value, 10) || 0;
      const m = $("#wt-msg");
      if (!task) { m.className = "move-msg bad"; m.textContent = "Write the task first."; setStatus("Not saved yet: the task is empty.", "bad"); return; }
      if (max && max < min) { m.className = "move-msg bad"; m.textContent = "The second number must be bigger than the first."; setStatus("Not saved yet: check the number of words.", "bad"); return; }
      m.textContent = "";
      E.items = [{ kind: "write", task, min: Math.min(min, 2000), max: Math.min(max, 3000), checks: lines($("#wt-checks").value).slice(0, 12) }];
      saveSet();
    };
    ["#wt-task", "#wt-min", "#wt-max", "#wt-checks"].forEach((id) => $(id).addEventListener("input", run));
  }

  function questionForm(host, it, index) {
    const k = it.kind;
    $$(".q-form").forEach((f) => f.remove());
    const opts = (it.options || []).concat(["", "", "", ""]).slice(0, Math.max(4, (it.options || []).length));
    const f = document.createElement("form");
    f.className = "card teach-card q-form";
    f.innerHTML = "<h2 class='ch'>" + (index < 0 ? "New question: " : "Edit: ") + KIND[k].toLowerCase() + "</h2>" +
      (k === "kwt" ?
        '<label class="field-label">First sentence</label><input class="text-in" name="first" maxlength="300" value="' + esc(it.first || "") + '" placeholder="I started learning English two years ago.">' +
        '<label class="field-label">Key word</label><input class="text-in" name="key" maxlength="30" value="' + esc(it.key || "") + '" placeholder="BEEN">' +
        '<label class="field-label">Second sentence: before the gap</label><input class="text-in" name="before" maxlength="200" value="' + esc(it.before || "") + '" placeholder="I">' +
        '<label class="field-label">Second sentence: after the gap</label><input class="text-in" name="after" maxlength="200" value="' + esc(it.after || "") + '" placeholder="English for two years.">'
      : '<label class="field-label">Sentence, with ___ (three underscores) where the gap is</label><input class="text-in" name="s" maxlength="400" value="' + esc(it.s || "") + '" placeholder="I’d like ___ apple, please.">') +
      (k === "mc" ? '<fieldset class="mc-opts"><legend class="field-label">Options: tick the right one</legend>' + opts.map((o, i) =>
          '<label class="mc-opt"><input type="radio" name="right" value="' + i + '"' + (i === (it.answer || 0) ? " checked" : "") + ' aria-label="Option ' + (i + 1) + ' is right">' +
          '<input class="text-in" name="opt" maxlength="150" value="' + esc(o) + '" placeholder="Option ' + (i + 1) + '"></label>').join("") + "</fieldset>"
        : '<label class="field-label">Right answers, one per line (all are accepted)</label><textarea class="text-in" name="answers" rows="2" maxlength="1500">' + esc((it.answers || []).join("\n")) + "</textarea>") +
      '<label class="field-label">Explanation (shown after checking; optional)</label><textarea class="text-in" name="explain" rows="2" maxlength="600">' + esc(it.explain || "") + "</textarea>" +
      (k === "kwt" ? "" : '<div class="nf-pic q-pic-box"></div><p class="small-note pic-count"></p>') +
      (k === "kwt" ? "" : '<div class="q-preview" aria-live="polite"><p class="q-preview-h">What students see</p><div class="q-preview-in"></div></div>') +
      '<p class="move-msg bad q-msg"></p><div class="move-actions"><button type="submit">' + (index < 0 ? "Add the question" : "Save") + '</button><button type="button" class="secondary" data-cancel>Cancel</button></div>';
    host.appendChild(f);
    // a picture with the question (Dec 2026): shown above it on the site, on the class screen and in the games
    let pic = it.image || null;
    const picBox = f.querySelector(".q-pic-box");
    const drawPreview = () => {
      const pv = f.querySelector(".q-preview-in");
      if (!pv) return;
      const sv = (f.elements.s ? f.elements.s.value : "") || "Your sentence with a ___ gap.";
      const op = $$("input[name=opt]", f).map((x) => x.value.trim()).filter(Boolean);
      pv.innerHTML = (pic ? '<img class="set-thumb small" src="/api/media/' + esc(pic) + '" alt="">' : "") +
        '<p class="q-preview-s">' + esc(sv).replace(/_{3,}/, '<span class="gapmark">' + (k === "mc" ? "&emsp;&emsp;&emsp;" : "______") + "</span>") + "</p>" +
        (k === "mc" && op.length ? '<p class="q-preview-o">' + op.map((o, i) => "<span>" + "ABCDEF"[i] + " " + esc(o) + "</span>").join("") + "</p>" : "");
    };
    const drawPic = () => { if (picBox) { picBox.innerHTML = picField(pic, "A picture (optional): shown with the question and in the class games."); drawPicCount(); } drawPreview(); };
    if (picBox) {
      picBox.addEventListener("change", (e) => { const fi = e.target.closest("[data-pic]"); if (fi && fi.files[0]) resizeUpload(fi.files[0]).then((id) => { pic = id; drawPic(); }, () => { fi.value = ""; }); });
      picBox.addEventListener("click", (e) => { if (e.target.closest("[data-pic-rm]")) { pic = null; drawPic(); } });
      f.addEventListener("input", drawPreview);
      drawPic();
    }
    f.querySelector("input, textarea").focus();
    f.querySelector("[data-cancel]").addEventListener("click", () => f.remove());
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = (n) => (f.elements[n] ? f.elements[n].value.trim() : "");
      const msg = f.querySelector(".q-msg");
      const out = { kind: k };
      if (it.src) out.src = it.src;
      if (k === "kwt") {
        Object.assign(out, { first: v("first"), key: v("key").toUpperCase(), before: v("before"), after: v("after"), answers: lines(v("answers")) });
        if (!out.first || !out.key) { msg.textContent = "Write the first sentence and the key word."; return; }
      } else {
        out.s = v("s");
        if (out.s.split(/_{3,}/).length !== 2) { msg.textContent = "Put exactly one gap in the sentence: three underscores, ___"; return; }
        if (k === "mc") {
          const all = $$('input[name=opt]', f).map((x) => x.value.trim()), right = +(f.querySelector("input[name=right]:checked") || { value: 0 }).value;
          if (!all[right]) { msg.textContent = "The option you ticked as right is empty."; return; }
          const kept = all.map((o, i) => [o, i]).filter(([o]) => o);
          if (kept.length < 2) { msg.textContent = "Write at least two options."; return; }
          out.options = kept.map(([o]) => o); out.answer = kept.findIndex(([, i]) => i === right);
        } else out.answers = lines(v("answers"));
      }
      if (k !== "mc" && !out.answers.length) { msg.textContent = "Write at least one right answer."; return; }
      const ex = v("explain");
      if (ex) out.explain = ex;
      if (pic && k !== "kwt") out.image = pic;
      if (index < 0) E.items.push(out); else E.items[index] = out;
      saveSet(true); drawSet();
      if (index < 0) toast("✓ Question added");
    });
  }

  /* The pictures this set uses (its own picture and those in its questions), each once. */
  function setPics() {
    const ids = new Set();
    if (E.image) ids.add(E.image);
    (E.items || []).forEach((it) => { if (it.image) ids.add(it.image); (it.sections || []).forEach((x) => { if (x.image) ids.add(x.image); }); });
    return ids.size;
  }
  const picCount = () => setPics() + " of " + ((E.pictures && E.pictures.perSet) || PER_SET) + " pictures in this set · " +
    ((E.pictures && E.pictures.used) || 0) + " of " + ((E.pictures && E.pictures.max) || 100) + " in your account";
  function drawPicCount() { $$(".pic-count").forEach((x) => { x.textContent = picCount(); }); }
  function uploadImage(fileObj) {
    resizeUpload(fileObj).then((id) => { E.image = id; saveSet(true); drawSet(); }, () => {});
  }
  /* A picture made smaller in the browser (and re-drawn, so no camera data goes with it), uploaded: → its id. */
  function resizeUpload(fileObj) {
   return new Promise((done, no) => {
    if (setPics() >= ((E.pictures && E.pictures.perSet) || PER_SET)) { setStatus("This set already has " + PER_SET + " pictures, the most a set can have. Remove one first.", "bad"); no(new Error("full")); return; }
    setStatus("Making the picture smaller…");
    const fail = (t) => { setStatus(t, "bad"); no(new Error(t)); };
    const img = new Image();
    const url = URL.createObjectURL(fileObj);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const encode = (max, q) => new Promise((ok) => {
        const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * sc)); c.height = Math.max(1, Math.round(img.naturalHeight * sc));
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);   // a re-drawn copy: no camera data (location) goes with it
        ctx.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => (b && b.type === "image/webp" ? ok(b) : c.toBlob(ok, "image/jpeg", q)), "image/webp", q);
      });
      (async () => {
        let b = null;
        // about 800 px on the longer side, WebP: sharp on a class screen, small enough to keep (Dec 2026)
        for (const [m, q] of [[800, 0.8], [800, 0.7], [800, 0.6], [640, 0.6], [480, 0.55]]) { b = await encode(m, q); if (b && b.size <= MAX_UP) break; }
        if (!b || b.size > MAX_UP) { fail("That picture is too big, even made smaller. Try another one."); return; }
        setStatus("Uploading the picture…");
        const r = await fetch("/api/media", { method: "POST", credentials: "same-origin", headers: { "content-type": b.type }, body: b });
        const d = await r.json().catch(() => ({}));
        if (!d.id) { fail(d.error === "too_many" ? "You’ve used all " + (d.max || 100) + " pictures in your account. Remove pictures from sets you don’t need, or delete those sets." : "The picture couldn’t be uploaded."); return; }
        if (E && E.pictures && d.used) E.pictures.used = d.used;
        setStatus("✓ Picture uploaded", "ok");
        done(d.id);
      })().catch(() => fail("The picture couldn’t be uploaded. Check your connection."));
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail("That file isn’t a picture this browser can open."); };
    img.src = url;
   });
  }
  /* A picture field: a thumbnail with Remove, or a file input. */
  const picField = (id, label) => id ? '<div class="pic-field"><img class="set-thumb small" src="/api/media/' + esc(id) + '" alt=""><button type="button" class="linkish" data-pic-rm>Remove the picture</button></div>'
    : '<label class="field-label pic-field">' + label + ' <input type="file" data-pic accept="image/jpeg,image/png,image/webp"></label>';

  /* Copying questions from the site's exercises: search every level (search-index.js), or browse a level's pages. */
  let searchIdx = null;
  const dataCache = {};
  function loadIndex() {
    if (searchIdx) return Promise.resolve(searchIdx);
    return new Promise((ok, no) => {
      const sc = document.createElement("script");
      sc.src = "../search-index.js?v=" + (window.FP_SEARCH_V || 1);
      sc.onload = () => { searchIdx = window.SEARCH_INDEX || []; ok(searchIdx); };
      sc.onerror = no;
      document.head.appendChild(sc);
    });
  }
  function loadData(path) {
    if (dataCache[path]) return dataCache[path];
    dataCache[path] = fetch(path, { cache: "force-cache" }).then((r) => r.text()).then((src) => {
      const w = {};
      new Function("window", src)(w);    // the site's own data file: window.SETS = [...]
      return w.SETS || [];
    });
    return dataCache[path];
  }
  /* A question of a site set, in the shape a teacher's set keeps. */
  function copyItem(EX, i, e, set) {
    const it = EX.items[i];
    const src = { page: e.f, set, label: e.l + " · " + e.t + " · Set " + set };
    if (EX.type === "kwt") return { kind: "kwt", first: it.first, key: it.key, before: it.before || "", after: it.after || "", answers: it.answers.slice(0, 12), explain: it.explain || "", src };
    if (it.options) return { kind: "mc", s: it.s, options: it.options.slice(0, 6), answer: it.answer, explain: it.explain || "", src };
    return { kind: "gap", s: it.s, answers: (it.answers || []).slice(0, 12), explain: it.explain || "", src };
  }
  const fold = (t) => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’‘]/g, "'");
  function sitePicker(host) {
    host.innerHTML = '<p class="small-note">Loading the exercises…</p>';
    Promise.all([loadIndex(), loadCatalogue()]).then(([idx, cat]) => {
      const byPage = {};
      cat.forEach((e) => { byPage[e.f] = e; });
      const levels = ["", "A1", "A2", "B1", "B2", "C1", "C2"];
      host.innerHTML = '<div class="card teach-card site-pick"><h2 class="ch">Copy questions from the site</h2>' +
        '<div class="teach-row"><input class="text-in" type="search" id="sp-q" placeholder="Search every level: a topic, a word or a phrase" aria-label="Search the exercises">' +
        '<select id="sp-level" aria-label="Level">' + levels.map((l) => '<option value="' + l + '">' + (l || "All levels") + "</option>").join("") + "</select></div>" +
        '<p class="small-note">Or browse: <select id="sp-page" aria-label="Page"><option value="">Choose a grammar, vocabulary or key word page…</option></select></p>' +
        '<div id="sp-out" class="sp-out"></div><div class="move-actions"><button type="button" class="secondary small" data-close>Close</button></div></div>';
      const pages = cat.filter((e) => e.y === "sentences" || e.y === "kwt");
      const fillPages = () => {
        const l = $("#sp-level").value;
        $("#sp-page").innerHTML = '<option value="">Choose a grammar, vocabulary or key word page…</option>' +
          pages.filter((e) => !l || e.l === l).map((e) => '<option value="' + esc(e.f) + '">' + esc(e.l + " · " + e.k.replace(/^Reading and Use of English, /, "") + " · " + e.t) + "</option>").join("");
      };
      fillPages();
      const out = $("#sp-out");
      const row = (e, set, i, text, already) => '<li><span class="sp-s">' + text + '</span><span class="ct-meta">' + esc(e.l + " · " + e.t + " · Set " + set) + "</span>" +
        '<button type="button" class="secondary small" data-add="' + esc(e.f + "|" + set + "|" + i) + '"' + (already ? " disabled" : "") + ">" + (already ? "Added" : "Add") + "</button></li>";
      const has = () => false;
      const fill = (raw) => { const a = raw.indexOf("|"), b = raw.indexOf("|", a + 1); return esc(raw.slice(0, a)) + '<span class="fill">' + esc(raw.slice(a + 1, b)) + "</span>" + esc(raw.slice(b + 1)); };
      const runSearch = () => {
        const q = fold($("#sp-q").value.trim()), l = $("#sp-level").value;
        if (q.length < 2) { out.innerHTML = ""; return; }
        const words = q.split(/\s+/);
        const hits = [];
        for (const p of idx) {
          const e = byPage["/" + p.f];
          if (!e || (e.y !== "sentences" && e.y !== "kwt") || (l && e.l !== l)) continue;     // whole texts can't be copied question by question
          const topic = fold(p.t + " " + p.p + " " + (p.d || ""));
          p.s.forEach((S, si) => {
            const about = topic + " " + fold(S[0]);      // the page's topic and the set's title count too ("present perfect")
            S[1].forEach((raw, i) => {
              if (hits.length >= 80) return;
              const t = fold(raw.replace(/\|/g, "")) + " " + about;
              if (words.every((w) => t.includes(w))) hits.push(row(e, si + 1, i, fill(raw), has(e.f, si + 1, i)));
            });
          });
        }
        out.innerHTML = hits.length ? '<ul class="sp-list">' + hits.join("") + "</ul>" + (hits.length >= 80 ? '<p class="small-note">Showing the first 80: add a word to narrow it down.</p>' : "")
          : '<p class="small-note">Nothing found. Try one or two words.</p>';
      };
      let t = 0;
      $("#sp-q").addEventListener("input", () => { clearTimeout(t); t = setTimeout(runSearch, 200); });
      $("#sp-level").addEventListener("change", () => { fillPages(); runSearch(); });
      $("#sp-page").addEventListener("change", () => {
        const e = byPage[$("#sp-page").value];
        if (!e) return;
        out.innerHTML = '<p class="small-note">Loading…</p>';
        loadData(e.d).then((SETS) => {
          out.innerHTML = SETS.map((EX, si) => (EX.items || []).length ? '<h4 class="sp-set">Set ' + (si + 1) + (EX.textTitle ? ": " + esc(EX.textTitle) : "") + "</h4><ul class=\"sp-list\">" +
            EX.items.map((it, i) => row(e, si + 1, i, EX.type === "kwt" ? esc(it.first) + " <b>[" + esc(it.key) + "]</b>" : esc(it.s).replace(/_{3,}/, '<span class="fill">' + esc(it.options ? it.options[it.answer] : (it.answers || [""])[0]) + "</span>"), has(e.f, si + 1, i))).join("") + "</ul>" : "").join("");
        }, () => { out.innerHTML = note("bad", "That page couldn’t be loaded."); });
      });
      host.onclick = (ev) => {
        if (ev.target.closest("[data-close]")) { drawSet(); return; }
        const a = ev.target.closest("[data-add]");
        if (!a) return;
        const [f, set, i] = a.dataset.add.split("|"), e = byPage[f];
        if (E.items.length >= 60) { toast("A set can have up to 60 questions.", "toast-warn"); return; }
        a.disabled = true;
        loadData(e.d).then((SETS) => {
          const it = copyItem(SETS[+set - 1], +i, e, +set);
          E.items.push(it);
          a.textContent = "Added";
          saveSet(true);
          const h = $(".q-count"); if (h) h.textContent = E.items.length;
          toast("✓ Added (" + E.items.length + " questions)");
        }, () => { a.disabled = false; toast("That question couldn’t be copied.", "toast-warn"); });
      };
    }, () => { host.innerHTML = note("bad", "The exercises couldn’t be loaded. Please reload the page."); });
  }

  /* ---------- start ---------- */
  const why = new URLSearchParams(location.search).get("signin");
  if (why !== null) history.replaceState(null, "", location.pathname + location.hash);
  const inv = location.hash.match(/^#invite=([A-Za-z0-9_-]{20,80})$/);
  if (inv) { sessionStorage.setItem("fpe-invite", inv[1]); history.replaceState(null, "", location.pathname); }

  function acceptInvite() {
    const token = sessionStorage.getItem("fpe-invite");
    sessionStorage.removeItem("fpe-invite");
    api("/api/invites/accept", { token }).then((r) => {
      if (r.class) { flash("ok", "✓ You now co-teach " + r.class.name + "."); S.tab = "students"; location.hash = "#class/" + r.class.id; }
      else { flash("bad", "That invitation has expired or was already used. Ask for a new one."); home(); }
    }, offline);
  }

  api("/api/me").then((d) => {
    if (!d.signedIn) { if (d.status === 200) signedOut(why); else offline(); return; }
    S.teacher = d.teacher;
    // Signed in from a teacher-plan game (teach/gate.js): back to that game.
    const back = sessionStorage.getItem("fpe-return");
    if (back) { sessionStorage.removeItem("fpe-return"); if (/^\/teach\/[a-z]+\.html(?:#[^<>"\s]*)?$/.test(back)) { location.replace(back); return; } }
    if (sessionStorage.getItem("fpe-invite")) acceptInvite();
    else route();
  }, offline);
})();
