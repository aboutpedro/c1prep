/* Future Perfect English: Speaking tests (B1–C2). Timers for each part, pictures that open larger, recording yourself
   next to a timer (kept in this browser only) with questions to check the answer, the examiners' criteria to tick at the
   end (sent to the teacher for a student in a class) and a class-screen view of the pictures and tasks. */
(function () {
  "use strict";
  const fmt = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  const timers = [];
  let audio = null;

  function beep() {
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      [0, 0.28].forEach((at) => {
        const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
        o.type = "sine"; o.frequency.value = 880;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.connect(g).connect(audio.destination); o.start(t); o.stop(t + 0.25);
      });
    } catch (e) { /* no sound: the timer still shows the end */ }
  }

  function makeTimer(box) {
    const total = +box.dataset.seconds;
    const go = box.querySelector(".sp-go"), word = go.querySelector("span"), time = box.querySelector(".sp-time");
    const bar = box.querySelector(".sp-bar i"), reset = box.querySelector(".sp-reset");
    const startText = word.textContent;
    let left = total, end = 0, tick = 0;

    function draw() {
      time.textContent = left > 0 ? fmt(Math.ceil(left)) : "Time’s up";
      bar.style.width = (100 * (1 - left / total)) + "%";
      box.classList.toggle("ending", left > 0 && left <= 10);
    }
    function stop() { clearInterval(tick); tick = 0; box.classList.remove("running"); }
    function step() {
      left = Math.max(0, (end - Date.now()) / 1000);
      draw();
      if (left <= 0) {
        stop(); box.classList.add("done"); word.textContent = "Start again"; beep();
        time.setAttribute("aria-live", "assertive");
        box.dispatchEvent(new Event("sp-end"));
      }
    }
    const api = {
      pause() { if (!tick) return; left = Math.max(0, (end - Date.now()) / 1000); stop(); word.textContent = "Resume"; draw(); },
      start() {
        timers.forEach((t) => t !== api && t.pause());
        if (box.classList.contains("done")) api.reset();
        if (audio && audio.state === "suspended") audio.resume();
        end = Date.now() + left * 1000; box.classList.add("running"); word.textContent = "Pause"; reset.hidden = false;
        time.removeAttribute("aria-live");
        tick = setInterval(step, 250); step();
      },
      reset() { stop(); left = total; box.classList.remove("done", "ending"); word.textContent = startText; reset.hidden = true; draw(); }
    };
    api.running = () => !!tick;
    box.spTimer = api;
    go.addEventListener("click", () => (tick ? api.pause() : api.start()));
    reset.addEventListener("click", api.reset);
    draw();
    return api;
  }

  document.querySelectorAll(".sp-timer").forEach((b) => timers.push(makeTimer(b)));

  // pictures: open the large version in a dialog
  const big = document.querySelector("dialog.sp-big");
  if (big && big.showModal) {
    const img = big.querySelector("img");
    document.querySelectorAll("button.sp-photo").forEach((b) => b.addEventListener("click", () => {
      const small = b.querySelector("img");
      img.src = b.dataset.full; img.alt = small ? small.alt : "";
      big.showModal();
    }));
    big.querySelector(".sp-close").addEventListener("click", () => big.close());
    big.addEventListener("click", (e) => { if (e.target === big || e.target === img) big.close(); });
    big.addEventListener("close", () => { img.removeAttribute("src"); });
  }

  /* ---------- record yourself ---------- */
  const CHECKS = (() => { try { return JSON.parse(document.getElementById("sp-checks").textContent); } catch (e) { return {}; } })();
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  const canRecord = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  let rec = null;     // {box, recorder, stream, chunks}

  function stopRecording() {
    if (!rec) return;
    const r = rec; rec = null;
    r.box.classList.remove("recording");
    r.btn.innerHTML = MIC + "<span>Record</span>";
    try { if (r.recorder.state !== "inactive") r.recorder.stop(); } catch (e) { done(r); }
  }
  function done(r) {
    r.stream.getTracks().forEach((t) => t.stop());
    if (!r.chunks.length) return;
    const blob = new Blob(r.chunks, { type: r.recorder.mimeType || "audio/webm" });
    showRecording(r.box, URL.createObjectURL(blob));
  }
  function showRecording(box, url) {
    let out = box.nextElementSibling && box.nextElementSibling.classList.contains("sp-recorded") ? box.nextElementSibling : null;
    if (out) { const old = out.querySelector("audio"); if (old && old.src) URL.revokeObjectURL(old.src); }
    else { out = document.createElement("div"); out.className = "sp-recorded"; box.after(out); }
    const qs = CHECKS[box.dataset.check] || [];
    out.innerHTML = '<p class="sp-rec-h">Your recording</p><audio controls preload="metadata"></audio>' +
      '<button type="button" class="secondary sp-rec-del">Delete</button>' +
      (qs.length ? '<div class="sp-rec-check"><p class="sp-rec-h">Listen and check</p><ul>' +
        qs.map((q) => '<li><label><input type="checkbox"><span>' + esc(q) + "</span></label></li>").join("") + "</ul></div>" : "");
    out.querySelector("audio").src = url;
    out.querySelector(".sp-rec-del").addEventListener("click", () => { URL.revokeObjectURL(url); out.remove(); });
  }
  async function startRecording(box, btn) {
    if (rec) { const same = rec.box === box; stopRecording(); if (same) return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) {
      let n = box.parentNode.querySelector(".sp-rec-note");
      if (!n) { n = document.createElement("p"); n.className = "small-note sp-rec-note"; box.after(n); }
      n.textContent = "The microphone isn’t available. Allow it for this site in your browser’s settings, then press Record again.";
      return;
    }
    const recorder = new MediaRecorder(stream);
    const r = { box, btn, stream, recorder, chunks: [] };
    recorder.addEventListener("dataavailable", (e) => { if (e.data && e.data.size) r.chunks.push(e.data); });
    recorder.addEventListener("stop", () => done(r));
    recorder.start();
    rec = r;
    box.classList.add("recording");
    btn.innerHTML = MIC + "<span>Stop recording</span>";
    const note = box.parentNode.querySelector(".sp-rec-note"); if (note) note.remove();
    if (box.spTimer && !box.spTimer.running()) box.spTimer.start();
  }
  if (canRecord) {
    document.querySelectorAll(".sp-timer[data-check]").forEach((box) => {
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "secondary sp-rec";
      btn.innerHTML = MIC + "<span>Record</span>";
      btn.setAttribute("aria-label", "Record yourself: " + (box.dataset.label || ""));
      btn.addEventListener("click", () => startRecording(box, btn));
      box.querySelector(".sp-bar").after(btn);
      box.addEventListener("sp-end", () => { if (rec && rec.box === box) stopRecording(); });
    });
  }

  /* ---------- check your speaking: the examiners' criteria; Send to my teacher for a student in a class ---------- */
  const crits = [...document.querySelectorAll(".sp-crit")];
  const score = document.querySelector(".sp-check-score");
  const ticked = () => crits.filter((c) => c.checked).length;
  crits.forEach((c) => c.addEventListener("change", () => { score.textContent = ticked() + " of " + crits.length + " ticked"; }));
  const send = document.querySelector(".sp-send");
  const showSend = () => { if (send) send.hidden = !(window.c1InClass && window.c1InClass()); };
  showSend();
  document.addEventListener("c1class", showSend);
  if (send) send.querySelector("button").addEventListener("click", function () {
    if (!window.c1Log) return;
    const title = (document.querySelector("h1") || {}).textContent || "Speaking test";
    window.c1Log({ set: 0, part: "Speaking", title: title + " · self-check", score: ticked(), max: crits.length, mistakes: [], seconds: 0, attempt: 1 });
    this.disabled = true; this.textContent = "Sent to your teacher";
  });

  /* ---------- the class screen: each task with its pictures, big ---------- */
  const presentBtn = document.querySelector(".sp-present");
  function slides() {
    const out = [];
    document.querySelectorAll(".sp-part").forEach((part) => {
      const photos = part.querySelector(".sp-photos"), mind = part.querySelector(".sp-mind"), card = part.querySelector(".sp-card");
      if (!photos && !mind && !card) return;
      let h = part.previousElementSibling; while (h && h.tagName !== "H2") h = h.previousElementSibling;
      const head = h ? h.firstChild.textContent.trim() : "";
      const who = part.querySelector(".sp-cand");
      const t = part.querySelector(".sp-timer");
      const sl = { title: head + (who ? " · " + who.textContent.trim() : ""), seconds: t ? +t.dataset.seconds : 0, html: "" };
      const task = part.querySelector(".sp-task");
      if (task) sl.html += '<div class="sh-task">' + task.innerHTML + "</div>";
      if (photos) {
        const ims = [...photos.querySelectorAll("button.sp-photo")];
        sl.html += '<div class="sh-photos n' + ims.length + '">' + ims.map((b) => {
          const i = b.querySelector("img"), l = b.querySelector(".sp-letter");
          return "<figure>" + (l ? '<span class="sp-letter">' + l.textContent + "</span>" : "") + '<img src="' + esc(b.dataset.full) + '" alt="' + esc(i ? i.alt : "") + '"></figure>';
        }).join("") + "</div>";
      }
      if (mind) sl.html += '<div class="sp-mind sh-mind">' + mind.innerHTML + "</div>";
      if (card) sl.html += '<div class="sp-card sh-card">' + card.innerHTML + "</div>";
      out.push(sl);
    });
    return out;
  }
  function present() {
    const S = slides();
    if (!S.length) return;
    let i = 0, left = 0, end = 0, tick = 0;
    const box = document.createElement("div");
    box.className = "sp-show"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Class screen");
    box.innerHTML = '<div class="sh-bar"><span class="sh-title"></span><span class="sh-time" role="timer"></span>' +
      '<button type="button" class="sh-go">Start</button><button type="button" class="secondary sh-prev">Previous</button>' +
      '<span class="sh-count"></span><button type="button" class="secondary sh-next">Next</button><button type="button" class="secondary sh-close">Close</button></div>' +
      '<div class="sh-stage"></div>';
    document.body.appendChild(box);
    const $ = (q) => box.querySelector(q);
    const fmtT = () => { $(".sh-time").textContent = left > 0 ? fmt(Math.ceil(left)) : "Time’s up"; $(".sh-time").classList.toggle("ending", left > 0 && left <= 10); };
    const halt = () => { clearInterval(tick); tick = 0; $(".sh-go").textContent = left > 0 && left < S[i].seconds ? "Resume" : "Start"; };
    function draw() {
      halt(); left = S[i].seconds;
      $(".sh-title").textContent = S[i].title;
      $(".sh-stage").innerHTML = S[i].html;
      $(".sh-count").textContent = (i + 1) + " / " + S.length;
      $(".sh-prev").disabled = i === 0; $(".sh-next").disabled = i === S.length - 1;
      $(".sh-go").hidden = $(".sh-time").hidden = !S[i].seconds;
      fmtT(); $(".sh-go").textContent = "Start";
    }
    $(".sh-go").addEventListener("click", () => {
      if (tick) { left = Math.max(0, (end - Date.now()) / 1000); halt(); fmtT(); return; }
      if (left <= 0) left = S[i].seconds;
      end = Date.now() + left * 1000; $(".sh-go").textContent = "Pause";
      tick = setInterval(() => { left = Math.max(0, (end - Date.now()) / 1000); fmtT(); if (left <= 0) { halt(); $(".sh-go").textContent = "Start again"; beep(); } }, 250);
    });
    const go = (d) => { const n = i + d; if (n >= 0 && n < S.length) { i = n; draw(); } };
    const close = () => {
      halt(); document.removeEventListener("keydown", key); box.remove();
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
      if (presentBtn) presentBtn.focus();
    };
    function key(e) {
      if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); go(1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(-1); }
      else if (e.key === "Escape" && !document.fullscreenElement) close();
    }
    $(".sh-next").addEventListener("click", () => go(1));
    $(".sh-prev").addEventListener("click", () => go(-1));
    $(".sh-close").addEventListener("click", close);
    document.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", function fs() { if (!document.fullscreenElement && document.body.contains(box)) { /* stays open; Close or Esc again */ } });
    draw();
    if (box.requestFullscreen) box.requestFullscreen().catch(() => {});
    $(".sh-next").focus();
  }
  if (presentBtn) {
    presentBtn.addEventListener("click", present);
    if (/(^|[#&])present\b/.test(location.hash)) setTimeout(present, 50);
  }
})();
