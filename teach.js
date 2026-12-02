/* Future Perfect English: the teacher area (teach/index.html). Asks the site's API who is signed in and shows either
   the Google sign-in or the teacher's account. Nothing is kept in the browser except the session cookie, which the
   page's scripts can't read. */
(function () {
  "use strict";
  var box = document.getElementById("teach");
  if (!box) return;

  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  };
  var GOOGLE = '<svg viewBox="0 0 18 18" aria-hidden="true" style="fill:initial;stroke:none"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/></svg>';
  var MESSAGES = {
    cancelled: "Sign-in was cancelled. You can try again whenever you like.",
    expired: "That sign-in took too long or was opened twice. Please try again.",
    failed: "Google couldn’t confirm the sign-in. Please try again.",
    unavailable: "Sign-in isn’t switched on yet. Please try again later."
  };

  function api(path, body) {
    var opt = { credentials: "same-origin", cache: "no-store", headers: {} };
    if (body) { opt.method = "POST"; opt.headers["content-type"] = "application/json"; opt.body = JSON.stringify(body); }
    return fetch(path, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { d.status = r.status; return d; });
    });
  }

  function note(kind, text) {
    return '<p class="move-msg ' + kind + '" role="status">' + esc(text) + "</p>";
  }

  function signedOut(why) {
    box.innerHTML =
      (why && MESSAGES[why] ? note("bad", MESSAGES[why]) : "") +
      '<div class="card teach-card">' +
      "<h2>Sign in</h2>" +
      "<p>Use your Google account. Future Perfect English receives only your name and email address from Google; no password is kept here.</p>" +
      '<div class="move-actions"><a class="btn secondary teach-google" href="/api/auth/google/start">' + GOOGLE + "<span>Continue with Google</span></a></div>" +
      '<p class="small-note">Students never need an account: they join from a link their teacher sends them.</p>' +
      "</div>";
  }

  function signedIn(t, msg) {
    box.innerHTML =
      (msg || "") +
      '<div class="card teach-card">' +
      "<h2>Your account</h2>" +
      '<p>Signed in as <b>' + esc(t.name) + "</b> (" + esc(t.email) + ").</p>" +
      '<form id="teach-name" class="teach-form">' +
      '<label class="field-label" for="teach-name-in">Name your students see</label>' +
      '<div class="teach-row"><input class="text-in" id="teach-name-in" name="name" maxlength="60" autocomplete="name" required value="' + esc(t.name) + '">' +
      '<button type="submit" class="secondary">Save</button></div></form>' +
      '<div class="move-actions"><button type="button" class="secondary" id="teach-out">Sign out</button></div>' +
      "</div>" +
      '<div class="card teach-card">' +
      "<h2>Your classes</h2>" +
      "<p>Classes, homework and your students’ results will appear here.</p>" +
      "</div>" +
      '<details class="teach-danger"><summary>Delete my account</summary>' +
      "<p>This deletes your account and everything kept for it on Future Perfect English. It can’t be undone.</p>" +
      '<div class="move-actions"><button type="button" class="danger" id="teach-del">Delete my account</button></div>' +
      "</details>";

    document.getElementById("teach-name").addEventListener("submit", function (e) {
      e.preventDefault();
      var v = document.getElementById("teach-name-in").value;
      api("/api/me/name", { name: v }).then(function (d) {
        if (d.signedIn) signedIn(d.teacher, note("ok", "✓ Name saved."));
        else if (d.status === 401) signedOut();
        else document.getElementById("teach-name").insertAdjacentHTML("afterend", note("bad", "Please type a name (up to 60 characters)."));
      }, offline);
    });
    document.getElementById("teach-out").addEventListener("click", function () {
      api("/api/auth/logout", {}).then(function () { signedOut(); }, offline);
    });
    var del = document.getElementById("teach-del"), sure = false;
    del.addEventListener("click", function () {
      if (!sure) { sure = true; del.textContent = "Yes, delete everything"; return; }
      del.disabled = true;
      api("/api/account/delete", { confirm: "delete" }).then(function (d) {
        if (d.deleted) { signedOut(); box.insertAdjacentHTML("afterbegin", note("ok", "✓ Your account was deleted.")); }
        else { del.disabled = false; box.insertAdjacentHTML("afterbegin", note("bad", "Your account couldn’t be deleted. Please try again.")); }
      }, offline);
    });
  }

  function offline() {
    box.innerHTML = note("warn", "The teacher area needs an internet connection. Please check yours and reload the page.");
  }

  var why = new URLSearchParams(location.search).get("signin");
  if (why !== null) history.replaceState(null, "", location.pathname);
  api("/api/me").then(function (d) {
    if (d.signedIn) signedIn(d.teacher);
    else if (d.status === 200) signedOut(why);
    else offline();
  }, offline);
})();
