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

  /* ---------- signed out ---------- */
  function signedOut(why) {
    S.teacher = null;
    const inv = sessionStorage.getItem("fpe-invite");
    box.innerHTML =
      (why && MESSAGES[why] ? note("bad", MESSAGES[why]) : "") +
      (inv ? note("ok", "You’ve been invited to co-teach a class. Sign in to accept.") : "") +
      '<div class="card teach-card">' +
      "<h2>Sign in</h2>" +
      "<p>Use your Google account. Future Perfect English receives only your name and email address from Google; no password is kept here.</p>" +
      '<div class="move-actions"><a class="btn secondary teach-google" href="/api/auth/google/start">' + GOOGLE + "<span>Continue with Google</span></a></div>" +
      '<p class="small-note">Students never need an account: they join from a link their teacher sends them.</p>' +
      "</div>";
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
    home();
  }
  window.addEventListener("hashchange", route);

  /* ---------- home: classes and account ---------- */
  function home() {
    S.cls = null; S.results = null;
    api("/api/classes").then((d) => {
      if (failed(d)) return;
      S.classes = d.classes;
      drawHome();
    }, offline);
  }
  function drawHome() {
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
      '<button type="submit">Create</button></div></form>' +
      (old.length ? '<details class="teach-old"><summary>Archived classes (' + old.length + ")</summary>" + '<div class="class-tiles">' + old.map(card).join("") + "</div></details>" : "") +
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
      api("/api/classes", { name: f.name.value, level: f.level.value }).then((d) => {
        if (failed(d)) return;
        if (!d.class) { toast(d.error === "too_many" ? "You have too many classes: archive or delete some first." : "Please type a class name.", "toast-warn"); return; }
        S.tab = "students";
        location.hash = "#class/" + d.class.id + "/students";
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
    const same = S.cls && S.cls.class.id === id;
    if (!same) { S.results = null; S.student = ""; S.hwOpen = null; box.innerHTML = '<p class="small-note">Loading the class…</p>'; }
    Promise.all([api("/api/classes/" + id), (same && S.results) ? Promise.resolve({ results: S.results, status: 200 }) : api("/api/classes/" + id + "/results")]).then(([d, r]) => {
      if (failed(d)) return;
      if (d.status === 404) { flash("bad", "That class isn’t in your list."); location.hash = ""; return; }
      S.cls = d;
      S.results = r.results || [];
      drawClass();
    }, offline);
  }
  function reload() { S.results = null; openClass(S.cls.class.id); }

  function drawClass() {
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
      (list.length && d.linksReady ? '<button type="button" class="secondary small" data-act="print">Print QR sheet</button>' : "") +
      "</div>" +
      (list.length ? '<ul class="stu-list">' + list.map((s) => {
        const status = s.devices ? "✓ Joined on " + s.devices + " device" + (s.devices > 1 ? "s" : "") + (s.last_seen_at ? " · seen " + ago(s.last_seen_at) : "")
          : s.joined_at ? "Joined, then left" : "Not joined yet";
        return '<li class="stu" data-id="' + esc(s.id) + '">' +
          '<div class="stu-main"><b class="stu-name">' + esc(s.name) + '</b><span class="stu-status' + (s.devices ? " on" : "") + '">' + esc(status) + "</span></div>" +
          (s.link ? '<div class="stu-acts">' +
            '<button type="button" class="secondary small" data-act="copy">Copy link</button>' +
            '<button type="button" class="secondary small" data-act="qr" aria-expanded="false">QR code</button>' +
            '<a class="btn secondary small" href="' + esc(mailto(s)) + '">Email</a>' +
            '<details class="stu-more"><summary class="btn-link small">More</summary><div class="stu-menu">' +
            '<button type="button" class="secondary small" data-act="rename">Rename</button>' +
            '<button type="button" class="secondary small" data-act="newlink">New link</button>' +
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
      else if (act === "copy") copy(s.link);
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

  function printSheet() {
    const d = S.cls;
    let sheet = document.getElementById("print-sheet");
    if (!sheet) { sheet = document.createElement("div"); sheet.id = "print-sheet"; document.body.appendChild(sheet); }
    sheet.innerHTML = d.students.filter((s) => s.link).map((s) =>
      '<div class="ps-card">' + window.fpQRsvg(s.link, 150) +
      '<div class="ps-text"><b>' + esc(s.name) + "</b><span>" + esc(d.class.name) + "</span>" +
      "<span>Scan with your phone’s camera and tap Join.</span><small>" + esc(s.link) + "</small></div></div>").join("");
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
  const itemLabel = (e, set) => e.s ? e.l + " · " + e.t + " · Set " + set + (e.s[set - 1] && e.s[set - 1] !== "Set " + set ? ": " + e.s[set - 1] : "") : e.l + " · Timed paper (exam mode)";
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
            return b ? '<td class="' + (pct(b.score, b.max) >= 70 ? "good" : "low") + '">' + b.score + "/" + b.max + "</td>" : '<td class="none">–</td>';
          }).join("") + "</tr>").join("") + "</tbody></table></div>" +
          '<ol class="hw-key">' + a.items.map((it) => '<li><a href="' + esc(it.page + (it.set ? "#set-" + it.set : "")) + '" target="_blank" rel="noopener">' + esc(it.label) + "</a></li>").join("") + "</ol>" +
          '<div class="move-actions"><button type="button" class="secondary small" data-act="csv">Download CSV</button>' +
          '<button type="button" class="danger small" data-act="del">Delete</button></div></details>';
      }).join("") : '<p class="small-note">No homework yet.</p>');
    host.addEventListener("click", (e) => {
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
    loadCatalogue().then((cat) => {
      const levels = Array.from(new Set(cat.map((e) => e.l)));
      const lv0 = levels.includes(d.class.level) ? d.class.level : levels[0];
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
        $("#hw-sets").innerHTML = !e ? "" : e.s ? e.s.map((t, i) => '<label><input type="checkbox" value="' + (i + 1) + '"> Set ' + (i + 1) + (t !== "Set " + (i + 1) ? ": " + esc(t) : "") + "</label>").join("")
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
        $$("#hw-sets input").forEach((x) => { x.checked = !e.s; });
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
        "</tbody></table></div>" : '<p class="small-note">Add students first: their results appear here.</p>') : detail) +
      "<h3>" + (one ? "Sets checked" : "Latest results") + "</h3>" +
      (rows.length ? '<ul class="res-list">' + rows.slice(0, one ? 300 : 60).map((r) =>
        '<li><details><summary><span class="rl-main">' + (one ? "" : "<b>" + esc(sname(r.student_id)) + "</b> · ") + esc(r.part || r.page) + " · Set " + r.set_no +
        (r.title ? " · " + esc(r.title) : "") + '</span><span class="rl-score ' + (pct(r.score, r.max) >= 70 ? "good" : "low") + '">' + r.score + "/" + r.max + "</span></summary>" +
        '<p class="small-note">' + esc(fmt(TIME, r.at)) + (r.seconds ? " · " + Math.max(1, Math.round(r.seconds / 60)) + " min" : "") + (r.attempt > 1 ? " · attempt " + r.attempt : "") +
        (r.revealed ? " · looked at the answers" : "") + "</p>" +
        (r.mistakes.length ? '<ul class="mistakes">' + r.mistakes.map((m) => "<li><b>" + esc(m.n) + ".</b> " + (m.given ? "wrote <i>" + esc(m.given) + "</i>" : "left blank") + " · answer <i>" + esc(m.correct) + "</i></li>").join("") + "</ul>" : '<p class="small-note">No mistakes.</p>') +
        "</details></li>").join("") + "</ul>" : '<p class="small-note">No results in this period yet.</p>');
    $("#res-who").addEventListener("change", (e) => { S.student = e.target.value; drawResults(host); });
    $("#res-period").addEventListener("change", (e) => { S.period = +e.target.value; drawResults(host); });
    host.onclick = (e) => {
      const w = e.target.closest("[data-who]");
      if (w) { S.student = w.dataset.who; drawResults(host); return; }
      const b = e.target.closest("[data-act]");
      if (!b) return;
      if (b.dataset.act === "csv") csvResults(rows);
      else if (b.dataset.act === "refresh") reload();
      else if (b.dataset.act === "recommend") { S.hwOpen = { student_id: S.student }; location.hash = "#class/" + d.class.id + "/homework"; }
    };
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
  function csvResults(rows) {
    download(fileName(S.cls.class.name) + "-results.csv", [["Student", "Date", "Part", "Set", "Title", "Score", "Max", "Percent", "Minutes", "Attempt", "Looked at the answers", "Mistakes"]].concat(
      rows.map((r) => [sname(r.student_id), stamp(r.at), r.part || r.page, r.set_no, r.title, r.score, r.max, pct(r.score, r.max), r.seconds ? Math.max(1, Math.round(r.seconds / 60)) : "",
        r.attempt || "", r.revealed ? "yes" : "", r.mistakes.map((m) => m.n + ": " + (m.given || "—") + " → " + m.correct).join(" | ")])));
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
