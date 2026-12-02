/* Future Perfect English: the teacher area (teach/index.html). One page, drawn from the site's API (/api/…):
   - signed out: Google sign-in
   - #            your classes, a new class, your account
   - #class/<id>  one class, in tabs: Students (personal links, QR codes, email), Homework, Results, Settings
   - #invite=…    a co-teacher invitation (kept through the sign-in if needed)
   Nothing is kept in the browser except the session cookie (which scripts can't read) and, during a sign-in, an
   invitation waiting to be accepted. QR codes are made here (qr.js); CSV files are made here too. */
(function () {
  "use strict";
  const box = document.getElementById("teach");
  if (!box) return;
  const ROOT = new URL("./", document.currentScript ? document.currentScript.src : location.href).href;   // teach.js is at the site root
  const QUIZ_SRC = ROOT + "quiz.js?v=18";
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
  const S = { teacher: null, classes: null, cls: null, results: null, tab: "students", period: 30, student: "", hwOpen: null };

  /* The page around the view: the paid-plan notice only on the first screen (signed out, or your classes), and a wider
     page for one class, where the tables need the room. */
  function chrome(view) {
    const n = document.querySelector(".teach-notice"), w = document.querySelector(".wrap");
    if (n) n.hidden = view !== "home";
    if (w) w.classList.toggle("wide", view === "class");
  }

  /* ---------- signed out ---------- */
  const FEATURES = [
    ["Classes in a minute", "Type your students’ names. Each one gets a personal link, a QR code to scan, or the class code and a PIN. Students never need an account or an email address."],
    ["Homework from any level", "Pick sets from A1 to C2, Cambridge exam parts or a timed paper. Choose a due date, and whether students see the answers at once, after the due date or never."],
    ["Results as they come in", "Every set a student checks: score, time, mistakes, and which parts are weakest. A grid for each homework, and CSV files for Excel or Google Sheets."],
    ["Your own sets", "Write questions or copy them from the site’s exercises, add a picture or a YouTube video, and send the link or set it as homework."],
    ["Co-teachers", "Invite a colleague to share a class. Archive a class at the end of the term, with everything kept."],
    ["Privacy built in", "Only a first name and an initial are needed. Links, PINs and devices are kept as hashes. You can remove a student or delete everything at any time."],
  ];
  function signedOut(why) {
    S.teacher = null;
    chrome("home");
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
    const m = h.match(/^#class\/([0-9A-Za-z]{12})(?:\/(students|homework|results|settings))?$/);
    if (m) {
      if (m[2]) S.tab = m[2];
      openClass(m[1]);
      return;
    }
    const ms = h.match(/^#set\/([0-9A-Za-z]{12})$/);
    if (ms) { openSet(ms[1]); return; }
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
  function drawHome() {
    box.onclick = null;
    const t = S.teacher, list = S.classes || [];
    const active = list.filter((c) => !c.archived), old = list.filter((c) => c.archived);
    const card = (c) => '<a class="class-tile" href="#class/' + esc(c.id) + '">' +
      '<span class="ct-name">' + esc(c.name) + "</span>" +
      '<span class="ct-meta">' + (c.level ? esc(c.level) + " · " : "") + c.students + " student" + (c.students === 1 ? "" : "s") +
      (c.students ? " · " + c.joined + " joined" : "") + (c.role === "co" ? " · co-teacher" : "") + "</span></a>";
    box.innerHTML = takeFlash() +
      "<h2>Your classes</h2>" +
      (active.length ? '<div class="class-tiles">' + active.map(card).join("") + "</div>" : '<p class="small-note">No classes yet. Make your first one below.</p>') +
      '<form class="card teach-card" id="new-class"><h3>New class</h3>' +
      '<div class="teach-row"><input class="text-in" name="name" maxlength="80" required placeholder="Class name, e.g. B2 Monday 7pm" aria-label="Class name">' +
      '<select name="level" aria-label="Level">' + LEVELS.map((l) => '<option value="' + l + '">' + (l || "Level (optional)") + "</option>").join("") + "</select>" +
      '<button type="submit">Create</button></div>' +
      '<label class="teach-consent"><input type="checkbox" name="consent" required> My students (or, for students under 18, their parents or guardians) know that the results of their practice will reach me through Future Perfect English.</label></form>' +
      (old.length ? '<details class="teach-old"><summary>Archived classes (' + old.length + ")</summary>" + '<div class="class-tiles">' + old.map(card).join("") + "</div></details>" : "") +
      "<h2>Your sets</h2>" +
      '<p class="small-note">Make your own sets: write questions, copy questions from any level of the site, and add a picture or a YouTube video. Then set them as homework, or send the link.</p>' +
      ((S.sets || []).length ? '<div class="class-tiles">' + S.sets.map((x) => '<a class="class-tile" href="#set/' + esc(x.id) + '"><span class="ct-name">' + esc(x.title) + "</span>" +
        '<span class="ct-meta">' + (x.level ? esc(x.level) + " · " : "") + x.items + " question" + (x.items === 1 ? "" : "s") + (x.image ? " · picture" : "") + (x.youtube ? " · video" : "") + "</span></a>").join("") + "</div>" : "") +
      '<form class="card teach-card" id="new-set"><h3>New set</h3><div class="teach-row">' +
      '<input class="text-in" name="title" maxlength="120" required placeholder="Title, e.g. Food vocabulary" aria-label="Set title">' +
      '<select name="level" aria-label="Level">' + LEVELS.map((l) => '<option value="' + l + '">' + (l || "Level (optional)") + "</option>").join("") + "</select>" +
      '<button type="submit">Create</button></div></form>' +
      '<div class="card teach-card"><h2>Your account</h2>' +
      "<p>Signed in as <b>" + esc(t.name) + "</b> (" + esc(t.email) + ").</p>" +
      '<form id="teach-name" class="teach-form">' +
      '<label class="field-label" for="teach-name-in">Name your students see</label>' +
      '<div class="teach-row"><input class="text-in" id="teach-name-in" name="name" maxlength="60" autocomplete="name" required value="' + esc(t.name) + '">' +
      '<button type="submit" class="secondary">Save</button></div></form>' +
      '<div class="move-actions"><button type="button" class="secondary" id="teach-out">Sign out</button></div>' +
      "</div>" +
      '<details class="teach-danger"><summary>Delete my account</summary>' +
      "<p>This deletes your account and everything kept for it on Future Perfect English, including the classes you own, their students and their results. You leave the classes you co-teach. It can’t be undone.</p>" +
      '<div class="move-actions"><button type="button" class="danger" id="teach-del">Delete my account</button></div>' +
      "</details>";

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
    if (!same) { S.results = null; S.student = ""; box.innerHTML = '<p class="small-note">Loading the class…</p>'; }
    Promise.all([api("/api/classes/" + id), api("/api/classes/" + id + "/results")]).then(([d, r]) => {     // fresh on every tab
      if (failed(d)) return;
      if (d.status === 404) { flash("bad", "That class isn’t in your list."); location.hash = ""; return; }
      S.cls = d;
      S.results = r.results || [];
      drawClass();
    }, offline);
  }
  function reload() { S.results = null; openClass(S.cls.class.id); }

  function drawClass() {
    box.onclick = null;            // (the set editor's handler)
    const d = S.cls, c = d.class;
    const tabs = [["students", "Students"], ["homework", "Homework"], ["results", "Results"], ["settings", "Settings"]];
    box.innerHTML = takeFlash() +
      '<p class="teach-back"><a href="#">← All classes</a></p>' +
      '<div class="class-head"><h2>' + esc(c.name) + "</h2>" +
      '<span class="ct-meta">' + (c.level ? esc(c.level) + " · " : "") + d.students.length + " student" + (d.students.length === 1 ? "" : "s") +
      (d.role === "co" ? " · you co-teach this class" : "") + "</span></div>" +
      (c.archived ? note("warn", "This class is archived: students can’t send results or join. Open it again in Settings.") : "") +
      '<div class="teach-tabs" role="tablist">' + tabs.map(([k, l]) =>
        '<a role="tab" href="#class/' + esc(c.id) + "/" + k + '" aria-selected="' + (S.tab === k) + '">' + l + "</a>").join("") + "</div>" +
      '<div id="tab"></div>';
    ({ students: drawStudents, homework: drawHomework, results: drawResults, settings: drawSettings }[S.tab] || drawStudents)($("#tab"));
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
    host.innerHTML =
      (!d.linksReady ? note("bad", "Student links aren’t switched on yet: the site needs one more setting (LINK_KEY). Your students can’t join until then.") : "") +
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
      }).join("") + "</ul>" : '<p class="small-note">No students yet. Add their names below: each student gets a personal link to join.</p>') +
      '<form class="card teach-card" id="add-stu"><h3>Add students</h3>' +
      '<label class="field-label" for="add-names">One name per line (a first name and an initial is enough)</label>' +
      '<textarea id="add-names" class="text-in" rows="4" maxlength="6000" placeholder="Ana S.&#10;Bruno T.&#10;Carla M."></textarea>' +
      '<div class="move-actions"><button type="submit">Add</button></div></form>' +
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
    if (!d.code) return '<div class="card teach-card code-card"><h3>Class code</h3>' +
      '<p class="small-note">Instead of personal links, students can join with a class code: they open the class page, type the code, pick their name and choose a 4-digit PIN.</p>' +
      '<div class="move-actions"><button type="button" class="secondary small" data-act="code-on">Use a class code</button></div></div>';
    return '<div class="card teach-card code-card"><h3>Class code</h3>' +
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
  const itemLabel = (e, set) => e.mine ? "My set · " + e.t : e.s ? e.l + " · " + e.t + " · Set " + set + (e.s[set - 1] && e.s[set - 1] !== "Set " + set ? ": " + e.s[set - 1] : "") : e.l + " · Timed paper (exam mode)";
  /* The best result for one homework item by one student, since the homework was set. */
  function bestFor(a, it, sid) {
    let best = null;
    for (const r of S.results) {
      if (r.student_id !== sid || r.page !== it.page || r.at < a.created_at || (it.set && r.set_no !== it.set)) continue;
      if (!best || r.score / (r.max || 1) > best.score / (best.max || 1)) best = r;
    }
    return best;
  }
  function forWhom(a) { return a.student_id ? ((S.cls.students.find((s) => s.id === a.student_id) || {}).name || "one student") : "Whole class"; }
  function targets(a) { return a.student_id ? S.cls.students.filter((s) => s.id === a.student_id) : S.cls.students; }

  function drawHomework(host) {
    const d = S.cls, list = d.assignments;
    host.innerHTML =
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
            return b ? '<td class="' + (pct(b.score, b.max) >= 70 ? "good" : "low") + '">' + (b.has_answers ? '<button type="button" class="linkish" data-rv="' + b.id + '" title="See the set as ' +
              esc(first(s.name)) + ' left it">' + b.score + "/" + b.max + "</button>" : b.score + "/" + b.max) + "</td>" : '<td class="none">–</td>';
          }).join("") + "</tr>").join("") + "</tbody></table></div>" +
          '<ol class="hw-key">' + a.items.map((it) => '<li><a href="' + esc(itemHref(it)) + '" target="_blank" rel="noopener">' + esc(it.label) + "</a></li>").join("") + "</ol>" +
          '<div class="move-actions"><button type="button" class="secondary small" data-act="csv">Download CSV</button>' +
          '<button type="button" class="danger small" data-act="del">Delete</button></div></details>';
      }).join("") : '<p class="small-note">No homework yet.</p>');
    host.addEventListener("click", (e) => {
      const rv = e.target.closest("[data-rv]");
      if (rv) { review(S.results.find((x) => String(x.id) === rv.dataset.rv)); return; }
      const b = e.target.closest("[data-act]");
      if (!b) return;
      const card = b.closest(".hw"), a = card && list.find((x) => x.id === card.dataset.id);
      if (b.dataset.act === "new") { S.hwOpen = S.hwOpen || {}; hwForm($("#hw-form")); }
      else if (b.dataset.act === "csv") csvAssignment(a);
      else if (b.dataset.act === "del") twice(b, "Yes, delete it", () => api("/api/assignments/" + a.id + "/delete", {}).then((r) => {
        if (failed(r)) return;
        flash("ok", "✓ Homework deleted.");
        openClass(S.cls.class.id);
      }));
    });
    if (S.hwOpen) hwForm($("#hw-form"));
  }

  function hwForm(host) {
    const d = S.cls, pre = S.hwOpen || {};
    const items = [];
    host.innerHTML = '<p class="small-note">Loading the exercises…</p>';
    Promise.all([loadCatalogue(), api("/api/sets")]).then(([site, mine]) => {
      const own = (mine.sets || []).map((x) => ({ l: "My sets", f: "/custom/" + x.id, k: "My sets", t: x.title, s: ["The whole set (" + x.items + " questions)"], mine: true }));
      const cat = own.concat(site);
      const levels = Array.from(new Set(cat.map((e) => e.l)));
      const lv0 = pre.set_id && own.length ? "My sets" : levels.includes(d.class.level) ? d.class.level : levels.filter((l) => l !== "My sets")[0];
      host.innerHTML = '<form class="card teach-card" id="hw-new"><h3>Set homework</h3>' +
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
          : e.s ? e.s.map((t, i) => '<label><input type="checkbox" value="' + (i + 1) + '"> Set ' + (i + 1) + (t !== "Set " + (i + 1) ? ": " + esc(t) : "") + "</label>").join("")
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
      detail = '<div class="card teach-card"><h3>' + esc(one.name) + "</h3>" +
        (weak.length ? '<p class="small-note">Lowest scores in this period:</p><ul class="weak-list">' + weak.map(([k, p, n]) => "<li><b>" + p + "%</b> " + esc(k) + ' <span class="ct-meta">(' + n + " sets)</span></li>").join("") + "</ul>" : "") +
        '<div class="move-actions"><button type="button" class="secondary small" data-act="recommend">Set homework for ' + esc(first(one.name)) + "</button></div></div>";
    }
    host.innerHTML =
      '<div class="teach-bar">' +
      '<select id="res-who" aria-label="Student"><option value="">All students</option>' + d.students.map((s) => '<option value="' + esc(s.id) + '"' + (S.student === s.id ? " selected" : "") + ">" + esc(s.name) + "</option>").join("") + "</select>" +
      '<select id="res-period" aria-label="Period">' + [[7, "Last 7 days"], [30, "Last 30 days"], [90, "Last 90 days"], [0, "Everything"]].map(([v, l]) => '<option value="' + v + '"' + (S.period === v ? " selected" : "") + ">" + l + "</option>").join("") + "</select>" +
      '<button type="button" class="secondary small" data-act="csv"' + (rows.length ? "" : " disabled") + ">Download CSV</button>" +
      '<button type="button" class="secondary small" data-act="refresh">Refresh</button></div>' +
      (!one ? (d.students.length ? '<div class="table-wrap"><table class="res-table"><thead><tr><th>Student</th><th>Sets</th><th>Average</th><th>Last active</th></tr></thead><tbody>' +
        per.map((x) => '<tr><th><button type="button" class="linkish" data-who="' + esc(x.s.id) + '">' + esc(x.s.name) + "</button></th><td>" + x.n + "</td>" +
          '<td class="' + (x.p == null ? "none" : x.p >= 70 ? "good" : "low") + '">' + (x.p == null ? "–" : x.p + "%") + "</td><td>" + esc(x.last ? ago(x.last) : "–") + "</td></tr>").join("") +
        "</tbody></table></div>" : '<p class="small-note">Add students first: their results appear here.</p>') + gradebook() : detail) +
      "<h3>" + (one ? "Sets checked" : "Latest results") + "</h3>" +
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
      else if (b.dataset.act === "gbcsv") csvGradebook();
      else if (b.dataset.act === "refresh") reload();
      else if (b.dataset.act === "recommend") { S.hwOpen = { student_id: S.student }; location.hash = "#class/" + d.class.id + "/homework"; }
    };
  }

  /* The class gradebook: every student against every homework, newest homework first: how many of its sets they
     did and their average on them. (Each homework's own grid, set by set, is in the Homework tab.) */
  function gbCell(a, s) {
    if (a.student_id && a.student_id !== s.id) return null;
    const bs = a.items.map((it) => bestFor(a, it, s.id)), got = bs.filter(Boolean);
    const sc = got.reduce((x, b) => x + b.score, 0), mx = got.reduce((x, b) => x + b.max, 0);
    return { done: got.length, all: a.items.length, p: mx ? pct(sc, mx) : null };
  }
  function gradebook() {
    const d = S.cls, hw = d.assignments.slice(0, 12);
    if (!hw.length || !d.students.length) return "";
    return '<h3>Homework</h3><div class="table-wrap"><table class="res-table gb-table"><thead><tr><th>Student</th>' +
      hw.map((a) => '<th title="' + esc(a.title) + '">' + esc(a.title.length > 18 ? a.title.slice(0, 17) + "…" : a.title) +
        (a.due_at ? '<span class="gb-due">' + esc(fmt(DAY, a.due_at)) + "</span>" : "") + "</th>").join("") + "</tr></thead><tbody>" +
      d.students.map((s) => "<tr><th>" + esc(s.name) + "</th>" + hw.map((a) => {
        const c = gbCell(a, s);
        if (!c) return '<td class="none">·</td>';
        if (!c.done) return '<td class="' + (a.due_at && nowS() > a.due_at ? "low" : "none") + '">' + (a.due_at && nowS() > a.due_at ? "missing" : "–") + "</td>";
        return '<td class="' + (c.p >= 70 ? "good" : "low") + '"><button type="button" class="linkish" data-gb="' + esc(a.id + "|" + s.id) + '" title="See ' + esc(first(s.name)) + '’s sets">' +
          c.done + "/" + c.all + (c.p != null ? " · " + c.p + "%" : "") + "</button></td>";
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
    const body = reviewDialog('<p class="rv-k">' + esc(who) + " · " + esc(fmt(TIME, r.at)) + "</p><h3>" + esc(r.part || r.page) + " · Set " + r.set_no +
      (r.title ? " · " + esc(r.title) : "") + '</h3><p class="rv-score"><b>' + r.score + "/" + r.max + "</b>" + (r.attempt > 1 ? " · attempt " + r.attempt : "") +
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
    const body = reviewDialog('<p class="rv-k">' + esc(s.name) + "</p><h3>" + esc(a.title) + "</h3>");
    body.innerHTML = '<ul class="rv-items">' + a.items.map((it) => {
      const b = bestFor(a, it, s.id);
      return "<li><span>" + esc(it.label || it.page) + "</span>" + (b ? '<span class="' + (pct(b.score, b.max) >= 70 ? "good" : "low") + '">' + b.score + "/" + b.max + "</span>" +
        (b.has_answers ? '<button type="button" class="secondary small" data-rv="' + b.id + '">See it</button>' : "") : '<span class="none">not done</span>') + "</li>";
    }).join("") + "</ul>";
    body.addEventListener("click", (e) => { const rv = e.target.closest("[data-rv]"); if (rv) review(S.results.find((x) => String(x.id) === rv.dataset.rv)); });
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
      return [s.name].concat(bs.map((b) => (b ? b.score + "/" + b.max : ""))).concat([got.length + "/" + a.items.length, mx ? pct(sc, mx) : ""]);
    })));
  }

  /* ---------- Settings ---------- */
  function drawSettings(host) {
    const d = S.cls, c = d.class, owner = d.role === "owner";
    host.innerHTML =
      '<form class="card teach-card" id="cls-edit"><h3>Class</h3>' +
      '<label class="field-label" for="cls-name">Name</label><input class="text-in" id="cls-name" maxlength="80" required value="' + esc(c.name) + '">' +
      '<label class="field-label" for="cls-level">Level</label><select id="cls-level">' + LEVELS.map((l) => '<option value="' + l + '"' + (l === c.level ? " selected" : "") + ">" + (l || "Not set") + "</option>").join("") + "</select>" +
      '<div class="move-actions"><button type="submit" class="secondary">Save</button></div></form>' +
      '<div class="card teach-card"><h3>Teachers</h3><ul class="teach-list">' + d.teachers.map((t) =>
        "<li><span><b>" + esc(t.name) + "</b> " + (t.me ? "(you) " : "") + '<span class="ct-meta">' + esc(t.email) + " · " + (t.role === "owner" ? "owner" : "co-teacher") + "</span></span>" +
        (t.role !== "owner" && (owner || t.me) ? '<button type="button" class="secondary small" data-act="untie" data-tid="' + t.id + '">' + (t.me ? "Leave this class" : "Remove") + "</button>" : "") + "</li>").join("") + "</ul>" +
      (owner ? '<div class="move-actions"><button type="button" class="secondary small" data-act="invite">Invite a co-teacher</button></div><div id="inv-out"></div>' +
        '<p class="small-note">A co-teacher sees the students and results, adds students and sets homework. Only you can invite teachers or delete the class.</p>' : "") +
      "</div>" +
      '<div class="card teach-card"><h3>' + (c.archived ? "Archived" : "End of term") + "</h3>" +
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
  const KIND = { mc: "Multiple choice", gap: "Write the answer", kwt: "Key word transformation", text: "Text with gaps" };
  const MAX_UP = 450 * 1024;     // the API's limit (api/sets.js MAX_IMAGE)
  let E = null, saveTimer = 0, saving = null;
  function openSet(id) {
    chrome("set");
    box.innerHTML = '<p class="small-note">Loading the set…</p>';
    api("/api/sets/" + id).then((d) => {
      if (failed(d)) return;
      if (d.status === 404 || !d.mine) { flash("bad", "That set isn’t in your list."); location.hash = ""; return; }
      E = Object.assign({}, d.set, { youtube: d.set.youtube || "" });
      drawSet();
    }, offline);
  }
  const lines = (v) => v.split(/\n/).map((x) => x.trim()).filter(Boolean);
  function preview(it) {
    if (it.kind === "kwt") return esc(it.first) + ' <span class="ct-meta">→ ' + esc(it.before) + " <b>[" + esc(it.key) + "]</b> " + esc(it.after) + " · " + esc(it.answers.join(" / ")) + "</span>";
    const ans = it.kind === "mc" ? it.options.map((o, i) => (i === it.answer ? "<b>" + esc(o) + "</b>" : esc(o))).join(" / ") : esc(it.answers.join(" / "));
    return esc(it.s).replace(/_{3,}/, '<span class="gapmark">___</span>') + ' <span class="ct-meta">· ' + ans + "</span>";
  }
  function setStatus(t, kind) { const st = $("#set-status"); if (st) { st.textContent = t; st.className = "set-status " + (kind || ""); } }
  function saveSet(now) {
    clearTimeout(saveTimer);
    const go = () => {
      setStatus("Saving…");
      const body = { title: E.title, level: E.level, intro: E.intro, youtube: E.youtube, image: E.image, items: E.items };
      saving = api("/api/sets/" + E.id, body).then((r) => {
        saving = null;
        if (r.saved) setStatus("✓ Saved", "ok");
        else if (r.status === 401) signedOut();
        else setStatus(r.error === "youtube" ? "That isn’t a YouTube link: the set wasn’t saved." : r.error === "title" ? "The set needs a title." : "Couldn’t save. Check your connection.", "bad");
      }, () => { saving = null; setStatus("Couldn’t save. Check your connection.", "bad"); });
    };
    if (now) go(); else { setStatus("Unsaved changes…"); saveTimer = setTimeout(go, 700); }
  }
  function drawSet() {
    const link = location.origin + "/set.html#" + E.id;
    const textMode = E.mode === "text" || (E.items[0] && E.items[0].kind === "text");
    box.innerHTML = takeFlash() +
      '<p class="teach-back"><a href="#">← Classes and sets</a></p>' +
      '<div class="class-head"><h2>' + esc(E.title) + '</h2><span class="set-status" id="set-status" aria-live="polite"></span></div>' +
      '<div class="teach-bar"><a class="btn secondary small" href="../set.html#' + esc(E.id) + '" target="_blank" rel="noopener">Preview</a>' +
      '<button type="button" class="secondary small" data-act="copylink">Copy link</button>' +
      '<button type="button" class="secondary small" data-act="assign">Set as homework</button>' +
      '<button type="button" class="secondary small" data-act="dup">Duplicate</button></div>' +
      '<div id="assign-out"></div>' +
      '<div class="card teach-card"><h3>About the set</h3>' +
      '<label class="field-label" for="set-title">Title</label><input class="text-in" id="set-title" maxlength="120" value="' + esc(E.title) + '">' +
      '<label class="field-label" for="set-level">Level</label><select id="set-level">' + LEVELS.map((l) => '<option value="' + l + '"' + (l === E.level ? " selected" : "") + ">" + (l || "Not set") + "</option>").join("") + "</select>" +
      '<label class="field-label" for="set-intro">Instructions for students (optional)</label><textarea class="text-in" id="set-intro" rows="3" maxlength="1500">' + esc(E.intro) + "</textarea></div>" +
      '<div class="card teach-card"><h3>Picture and video (optional)</h3>' +
      '<div id="set-image">' + (E.image ? '<img class="set-thumb" src="/api/media/' + esc(E.image) + '" alt=""><div class="move-actions"><button type="button" class="secondary small" data-act="noimg">Remove the picture</button></div>'
        : '<label class="field-label" for="set-file">A picture (JPEG, PNG or WebP; it’s made smaller before upload)</label><input type="file" id="set-file" accept="image/jpeg,image/png,image/webp">') + "</div>" +
      '<label class="field-label" for="set-yt">YouTube video (paste its link)</label><input class="text-in" id="set-yt" inputmode="url" placeholder="https://www.youtube.com/watch?v=…" value="' + esc(E.youtube ? "https://youtu.be/" + E.youtube : "") + '">' +
      '<p class="small-note">The video plays from youtube-nocookie.com, above the questions.</p></div>' +
      '<fieldset class="set-mode"><legend class="field-label">What kind of set?</legend>' +
      '<label><input type="radio" name="set-mode" value="questions"' + (textMode ? "" : " checked") + "> Separate questions</label>" +
      '<label><input type="radio" name="set-mode" value="text"' + (textMode ? " checked" : "") + "> One text with gaps (like Use of English Parts 1–3)</label></fieldset>" +
      (textMode ? '<div id="text-editor"></div>' :
      "<h3>Questions (<span class=\"q-count\">" + E.items.length + "</span>)</h3>" +
      (E.items.length ? '<ol class="q-list">' + E.items.map((it, i) => '<li data-i="' + i + '"><div class="ql-text"><span class="q-kind">' + KIND[it.kind] + (it.src ? " · from " + esc(it.src.label) : "") + "</span>" + preview(it) + "</div>" +
        '<div class="ql-acts"><button type="button" class="secondary small" data-act="up"' + (i ? "" : " disabled") + ' aria-label="Move up">↑</button>' +
        '<button type="button" class="secondary small" data-act="down"' + (i < E.items.length - 1 ? "" : " disabled") + ' aria-label="Move down">↓</button>' +
        '<button type="button" class="secondary small" data-act="edit">Edit</button><button type="button" class="danger small" data-act="del">Delete</button></div>' +
        '<div class="q-edit"></div></li>').join("") + "</ol>" : '<p class="small-note">No questions yet.</p>') +
      '<div class="teach-bar add-q"><span class="field-label">Add:</span>' +
      '<button type="button" class="secondary small" data-new="mc">Multiple choice</button><button type="button" class="secondary small" data-new="gap">Write the answer</button>' +
      '<button type="button" class="secondary small" data-new="kwt">Key word transformation</button><button type="button" data-act="site" class="small">From the site’s exercises</button></div>' +
      '<div id="q-new"></div><div id="site-pick"></div>') +
      '<details class="teach-danger"><summary>Delete this set</summary><p>Homework that uses it will show “set not found”. It can’t be undone.</p>' +
      '<div class="move-actions"><button type="button" class="danger" data-act="delset">Delete this set</button></div></details>';

    $("#set-title").addEventListener("input", (e) => { E.title = e.target.value; $(".class-head h2").textContent = E.title || "Untitled"; saveSet(); });
    $("#set-level").addEventListener("change", (e) => { E.level = e.target.value; saveSet(); });
    $("#set-intro").addEventListener("input", (e) => { E.intro = e.target.value; saveSet(); });
    $("#set-yt").addEventListener("change", (e) => { E.youtube = e.target.value.trim(); saveSet(true); });
    const file = $("#set-file");
    if (file) file.addEventListener("change", () => { if (file.files[0]) uploadImage(file.files[0]); });
    if (textMode) textEditor($("#text-editor"));
    $$("input[name=set-mode]").forEach((r) => r.addEventListener("change", () => {
      const want = r.value;
      if (E.items.length) {     // switching throws away what is there: ask first
        const ok = window.confirm(want === "text" ? "Switch to one text with gaps? The questions in this set will be removed." : "Switch to separate questions? The text in this set will be removed.");
        if (!ok) { drawSet(); return; }
        E.items = [];
        saveSet(true);
      }
      E.mode = want;
      drawSet();
    }));
    box.onclick = (e) => {
      const nb = e.target.closest("[data-new]");
      if (nb) { questionForm($("#q-new"), { kind: nb.dataset.new }, -1); return; }
      const b = e.target.closest("[data-act]");
      if (!b) return;
      const li = b.closest("li[data-i]"), i = li ? +li.dataset.i : -1, act = b.dataset.act;
      if (act === "up" || act === "down") {
        const j = act === "up" ? i - 1 : i + 1;
        [E.items[i], E.items[j]] = [E.items[j], E.items[i]];
        saveSet(true); drawSet();
      } else if (act === "edit") questionForm($(".q-edit", li), E.items[i], i);
      else if (act === "del") twice(b, "Yes, delete", () => { E.items.splice(i, 1); saveSet(true); drawSet(); });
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
        flash("ok", "✓ The set was deleted."); location.hash = "";
      }));
    };
    $("#assign-out").addEventListener("click", (e) => {
      const c = e.target.closest("[data-cls]");
      if (!c) return;
      S.hwOpen = { set_id: E.id }; S.tab = "homework";
      location.hash = "#class/" + c.dataset.cls + "/homework";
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
  function parseText(type, src, expl) {
    const gaps = {}, errors = [];
    let n = 0;
    const text = src.replace(/\[([^\[\]\n]*)\]/g, (m, c) => {
      n++;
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
      if (expl[n - 1]) g.explain = expl[n - 1];
      gaps[n] = g;
      return "[" + n + "]";
    });
    if (!n) errors.push("Put at least one answer in square brackets.");
    if (n > 60) errors.push("A text can have up to 60 gaps.");
    if (/[\[\]]/.test(text.replace(/\[\d+\]/g, ""))) errors.push("A square bracket isn’t closed (or one is inside another).");
    return { text, gaps, n, errors };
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
    host.innerHTML = '<div class="card teach-card"><h3>The text</h3>' +
      '<label class="field-label" for="tx-type">Type</label><select id="tx-type">' + Object.entries(TEXT_TYPES).map(([k, v]) => '<option value="' + k + '"' + (k === type ? " selected" : "") + ">" + esc(v.name) + "</option>").join("") + "</select>" +
      '<label class="field-label" for="tx-title">Title of the text (optional)</label><input class="text-in" id="tx-title" maxlength="120" value="' + esc(T0 ? T0.title : "") + '">' +
      '<label class="field-label" for="tx-text">Text</label><p class="small-note" id="tx-help"></p>' +
      '<textarea class="text-in tx-text" id="tx-text" rows="12" maxlength="9000">' + esc(T0 ? unparseText(T0) : "") + "</textarea>" +
      '<p class="move-msg" id="tx-msg" aria-live="polite"></p>' +
      '<details class="tx-expl"><summary>Explanations for each gap (optional)</summary><ol id="tx-gaps"></ol></details></div>';
    const help = () => { $("#tx-help").textContent = TEXT_TYPES[type].help; };
    const run = (save, keepList) => {
      const r = parseText(type, $("#tx-text").value, expl);
      const msg = $("#tx-msg");
      msg.className = "move-msg " + (r.errors.length ? "bad" : "ok");
      msg.textContent = r.errors.length ? r.errors[0] : "✓ " + r.n + " gap" + (r.n > 1 ? "s" : "");
      if (!keepList) $("#tx-gaps").innerHTML = Object.keys(r.gaps).map((k) => {
        const g = r.gaps[k];
        const ans = type === "mc-cloze" ? g.options[g.answer] : (type === "word-form" ? g.stem + " → " : "") + g.answers.join(" / ");
        return '<li><span class="tx-ans">' + esc(ans || "?") + '</span><input class="text-in" data-gap="' + (k - 1) + '" maxlength="400" placeholder="Why this answer?" value="' + esc(expl[k - 1] || "") + '"></li>';
      }).join("");
      if (!save) return;
      if (r.errors.length) { clearTimeout(saveTimer); setStatus("Not saved yet: " + r.errors[0], "bad"); return; }
      E.items = [{ kind: "text", type, title: $("#tx-title").value.trim(), text: r.text, gaps: r.gaps }];
      saveSet();
    };
    help(); run(false);
    $("#tx-type").addEventListener("change", (e) => { type = e.target.value; help(); run(true); });
    $("#tx-title").addEventListener("input", () => run(true));
    $("#tx-text").addEventListener("input", () => run(true));
    $("#tx-gaps").addEventListener("input", (e) => { const x = e.target.closest("[data-gap]"); if (!x) return; expl[+x.dataset.gap] = x.value.trim(); run(true, true); });
  }

  function questionForm(host, it, index) {
    const k = it.kind;
    $$(".q-form").forEach((f) => f.remove());
    const opts = (it.options || []).concat(["", "", "", ""]).slice(0, Math.max(4, (it.options || []).length));
    const f = document.createElement("form");
    f.className = "card teach-card q-form";
    f.innerHTML = "<h3>" + (index < 0 ? "New question: " : "Edit: ") + KIND[k].toLowerCase() + "</h3>" +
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
      '<p class="move-msg bad q-msg"></p><div class="move-actions"><button type="submit">' + (index < 0 ? "Add the question" : "Save") + '</button><button type="button" class="secondary" data-cancel>Cancel</button></div>';
    host.appendChild(f);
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
      if (index < 0) E.items.push(out); else E.items[index] = out;
      saveSet(true); drawSet();
      if (index < 0) toast("✓ Question added");
    });
  }

  function uploadImage(fileObj) {
    setStatus("Making the picture smaller…");
    const fail = (t) => setStatus(t, "bad");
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
        for (const [m, q] of [[1600, 0.82], [1280, 0.75], [1024, 0.7], [800, 0.65]]) { b = await encode(m, q); if (b && b.size <= MAX_UP) break; }
        if (!b || b.size > MAX_UP) { fail("That picture is too big, even made smaller. Try another one."); return; }
        setStatus("Uploading the picture…");
        const r = await fetch("/api/media", { method: "POST", credentials: "same-origin", headers: { "content-type": b.type }, body: b });
        const d = await r.json().catch(() => ({}));
        if (!d.id) { fail(d.error === "too_many" ? "You have too many pictures: delete some sets first." : "The picture couldn’t be uploaded."); return; }
        E.image = d.id;
        saveSet(true); drawSet();
      })().catch(() => fail("The picture couldn’t be uploaded. Check your connection."));
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail("That file isn’t a picture this browser can open."); };
    img.src = url;
  }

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
      host.innerHTML = '<div class="card teach-card site-pick"><h3>Copy questions from the site</h3>' +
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
    if (sessionStorage.getItem("fpe-invite")) acceptInvite();
    else route();
  }, offline);
})();
