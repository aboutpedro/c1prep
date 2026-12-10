/* Future Perfect English: the header (logo, level buttons, back link, search, class and settings buttons), the settings
   menu (light/dark/device, themes, and a slot for the Portuguese switch, pt.js), long instructions folded on phones,
   and confetti. Loaded in <head>. */
(function () {
  "use strict";
  const KEY = "c1prep-theme";
  const root = document.documentElement;
  const store = {
    get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } },
    set(v) { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) {} }
  };
  const systemDark = () => window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const current = () => root.getAttribute("data-theme") || (systemDark() ? "dark" : "light");

  // Apply the saved choice before the page paints, so there is no flash.
  const saved = store.get();
  if (saved === "light" || saved === "dark") root.setAttribute("data-theme", saved);

  // Themes (style.css, :root[data-skin]): [id, name, dark?, three swatch colours]. "" is the default theme,
  // which follows light/dark mode. The others have one palette each, so data-theme follows the theme while it is on.
  const SKIN_KEY = "c1prep-skin";
  const SKINS = [
    ["", "Default", null, ["#1f4e79", "#a9c9eb", "#f6f6f3"]],
    ["christmas", "Christmas", false, ["#b3262c", "#1c5b39", "#f6f1e6"]],
    ["newyear", "New Year", true, ["#0b1130", "#e8c36a", "#f5f2ea"]],
    ["thanksgiving", "Thanksgiving", false, ["#a03f1a", "#d9a21b", "#6b4f2a"]],
    ["halloween", "Halloween", true, ["#130f1a", "#ff9440", "#8f5bd6"]],
    ["valentines", "Valentine’s Day", false, ["#ad1f4d", "#f59ab5", "#fdf0f3"]],
    ["whimsical", "Whimsical", false, ["#ff6f91", "#ffc23c", "#22b8a6"]],
    ["kids", "Kids", false, ["#ef4444", "#f59e0b", "#3b82f6"]],
  ];
  const skinStore = {
    get() { try { return localStorage.getItem(SKIN_KEY) || ""; } catch (e) { return ""; } },
    set(v) { try { if (v) localStorage.setItem(SKIN_KEY, v); else localStorage.removeItem(SKIN_KEY); } catch (e) {} }
  };
  const skin = () => root.getAttribute("data-skin") || "";
  function applySkin(id) {
    const s = SKINS.find((x) => x[0] === id && id);
    if (s) {
      root.setAttribute("data-skin", id);
      root.setAttribute("data-theme", s[2] ? "dark" : "light");
    } else {
      root.removeAttribute("data-skin");
      const t = store.get();
      if (t === "light" || t === "dark") root.setAttribute("data-theme", t); else root.removeAttribute("data-theme");
    }
  }
  applySkin(skinStore.get());

  const PALETTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.9 1.8-1.9 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4.3-4-7.7-9-7.7z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7.2" r="1.1"/><circle cx="14.5" cy="7.2" r="1.1"/><circle cx="17" cy="11" r="1.1"/></svg>';
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  // Every level of the site. theme.js lives at the site root, so the level folders are found from its own address.
  const SITE = new URL(".", document.currentScript ? document.currentScript.src : location.href);
  // [code, folder, name, home page]. C1 lives at the site root, where index.html is the site's front page.
  const LEVELS = [
    ["a1", "a1/", "A1 Beginner", ""],
    ["a2", "a2/", "A2 Elementary", ""],
    ["b1", "b1/", "B1 Intermediate", ""],
    ["b2", "b2/", "B2 First", ""],
    ["c1", "", "C1 Advanced", "c1.html"],
    ["c2", "c2/", "C2 Proficiency", ""],
  ];
  // The page's level: from data-level ("B1 Intermediate" → b1). Pages without it are C1, except the
  // site-wide pages (front page, level test, privacy, 404), which carry data-site and belong to no level.
  const pageLevel = () => {
    const lv = root.getAttribute("data-level");
    if (lv) return lv.split(" ")[0].toLowerCase();
    return root.hasAttribute("data-site") ? "" : "c1";
  };

  const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>';

  // Class mode button, next to the themes: opens class.html (join, change the name, or leave). Lit up while this
  // browser is in a class (the name log.js reads); class.html sends "c1class" when that changes.
  const CLASS = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2"/><path d="M15.5 4.9a3.2 3.2 0 0 1 0 6.2M17.6 14.6c1.8.7 3 2.4 3.4 4.9"/></svg>';
  function makeClassBtn() {
    const a = document.createElement("a");
    a.className = "icon-btn class-btn";
    a.href = new URL("class.html", SITE).href;
    a.innerHTML = CLASS + '<span class="skin-dot" aria-hidden="true"></span>';
    if (new URL(a.href).pathname === location.pathname) a.setAttribute("aria-current", "page");
    const paint = () => {
      let n = "";
      try { n = (localStorage.getItem("c1prep-name") || "").trim(); } catch (e) {}
      try { const c = JSON.parse(localStorage.getItem("fpe-class") || "null"); if (c && c.t) n = c.n || "you"; } catch (e) {}   // a teacher's class (log.js)
      a.classList.toggle("on", !!n);
      const t = n ? "My class: you’re in as " + n : "Class mode: join your teacher’s class";
      a.title = t;
      a.setAttribute("aria-label", t);
    };
    paint();
    document.addEventListener("c1class", paint);
    window.addEventListener("storage", (e) => { if (!e.key || e.key === "c1prep-name" || e.key === "fpe-class") paint(); });
    return a;
  }

  // "For teachers" button (Dec 2026), before the class button: the teacher area (teach/) from every page. Its words
  // shorten with the width ("For teachers", "Teach", then the icon alone, style.css); hidden for a student in a class.
  const TEACH = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>';
  function makeTeachBtn() {
    if (/\/kids\//.test(location.pathname)) return null;
    const a = document.createElement("a");
    a.className = "teach-btn";
    a.href = new URL("teach/", SITE).href;
    if (location.pathname.indexOf(new URL(a.href).pathname) === 0) a.setAttribute("aria-current", "page");
    a.setAttribute("aria-label", "For teachers: the teacher area");
    a.innerHTML = TEACH + '<span class="tb-long" aria-hidden="true">For teachers</span><span class="tb-short" aria-hidden="true">Teach</span>';
    return a;
  }

  // Settings button: one menu for how the site looks (light, dark or as on this device; the themes) and, on pages that
  // have it, the Portuguese explanations switch (pt.js puts it in the slot: window.fpSettingsSlot / the "fp-settings" event).
  const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/></svg>';
  const DEVICE = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M8.5 20h7M12 16.5V20"/></svg>';
  function makeSettings() {
    const box = document.createElement("div");
    box.className = "skin-picker settings";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "icon-btn skin-btn";
    btn.setAttribute("aria-haspopup", "true");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-label", "Settings: light or dark, themes");
    btn.title = "Settings";
    btn.innerHTML = GEAR + '<span class="skin-dot" aria-hidden="true"></span><span class="pt-badge" aria-hidden="true">PT</span>';
    const menu = document.createElement("div");
    menu.className = "skin-menu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "Settings");
    menu.hidden = true;
    const label = (id, text) => { const d = document.createElement("div"); d.className = "menu-label"; d.id = id; d.textContent = text; return d; };
    // Light, dark or as on this device: three buttons side by side.
    const modeGroup = document.createElement("div");
    modeGroup.className = "mode-seg";
    modeGroup.setAttribute("role", "group");
    modeGroup.setAttribute("aria-labelledby", "set-mode-h");
    const MODES = [["light", "Light", SUN], ["dark", "Dark", MOON], ["", "Device", DEVICE]];
    const modes = MODES.map(([id, name, ic]) => {
      const it = document.createElement("button");
      it.type = "button";
      it.className = "mode-opt";
      it.setAttribute("role", "menuitemradio");
      it.setAttribute("tabindex", "-1");
      it.dataset.mode = id;
      it.innerHTML = '<span class="mode-ic" aria-hidden="true">' + ic + '</span><span class="mode-name"></span>';
      it.querySelector(".mode-name").textContent = name;
      if (!id) it.setAttribute("aria-label", "As on this device");
      modeGroup.appendChild(it);
      return it;
    });
    const skinGroup = document.createElement("div");
    skinGroup.setAttribute("role", "group");
    skinGroup.setAttribute("aria-labelledby", "set-skin-h");
    const items = SKINS.map(([id, name, , sw]) => {
      const it = document.createElement("button");
      it.type = "button";
      it.className = "skin-item";
      it.setAttribute("role", "menuitemradio");
      it.setAttribute("tabindex", "-1");
      it.dataset.skin = id;
      it.innerHTML = '<span class="skin-sw" aria-hidden="true">' + sw.map((c) => '<i style="background:' + c + '"></i>').join("") +
        '</span><span class="skin-name"></span><span class="skin-check">' + CHECK + "</span>";
      it.querySelector(".skin-name").textContent = name;
      skinGroup.appendChild(it);
      return it;
    });
    const slot = document.createElement("div");
    slot.className = "menu-slot";
    slot.setAttribute("role", "group");
    slot.setAttribute("aria-label", "Português");
    slot.hidden = true;
    menu.append(label("set-mode-h", "Appearance"), modeGroup, label("set-skin-h", "Theme"), skinGroup, slot);
    box.append(btn, menu);
    // pt.js (front page, A1, A2) adds its switch here; the slot shows once it has something in it.
    new MutationObserver(() => { slot.hidden = !slot.children.length; }).observe(slot, { childList: true });
    window.fpSettingsSlot = slot;
    document.dispatchEvent(new CustomEvent("fp-settings", { detail: slot }));

    const all = () => modes.concat(items, Array.from(slot.querySelectorAll('[role^="menuitem"]'))).filter((b) => b.offsetParent !== null);
    const paint = () => {
      const cur = skin(), saved = store.get();
      const mode = saved === "light" || saved === "dark" ? saved : "";
      modes.forEach((m) => m.setAttribute("aria-checked", !cur && m.dataset.mode === mode ? "true" : "false"));
      items.forEach((it) => it.setAttribute("aria-checked", it.dataset.skin === cur ? "true" : "false"));
      const s = SKINS.find((x) => x[0] === cur && cur);
      btn.classList.toggle("on", !!s);
      if (s) btn.style.setProperty("--dot", s[3][0]); else btn.style.removeProperty("--dot");
      btn.title = s ? "Settings (theme: " + s[1] + ")" : "Settings";
    };
    const open = (focusItem) => {
      menu.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      const at = all().find((it) => it.getAttribute("aria-checked") === "true") || all()[0];
      if (focusItem && at) at.focus();
    };
    const close = (focusBtn) => {
      if (menu.hidden) return;
      menu.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      if (focusBtn) btn.focus();
    };
    const animate = () => { root.classList.add("theme-anim"); setTimeout(() => root.classList.remove("theme-anim"), 250); };
    btn.addEventListener("click", () => (menu.hidden ? open(true) : close(false)));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); open(true); }
    });
    menu.addEventListener("click", (e) => {
      const m = e.target.closest(".mode-opt");
      if (m) {
        animate();
        skinStore.set("");
        root.removeAttribute("data-skin");
        store.set(m.dataset.mode);
        if (m.dataset.mode) root.setAttribute("data-theme", m.dataset.mode); else root.removeAttribute("data-theme");
        paint();
        document.dispatchEvent(new Event("c1skin"));
        return;            // the menu stays open: the choice shows at once
      }
      const it = e.target.closest(".skin-item[data-skin]");
      if (it) {
        animate();
        skinStore.set(it.dataset.skin);
        applySkin(it.dataset.skin);
        paint();
        document.dispatchEvent(new Event("c1skin"));
        close(true);
      }
    });
    menu.addEventListener("keydown", (e) => {
      const list = all();
      const i = list.indexOf(document.activeElement);
      const go = (n) => { e.preventDefault(); list[(n + list.length) % list.length].focus(); };
      if (e.key === "ArrowDown" || (e.key === "ArrowRight" && e.target.closest(".mode-seg"))) go(i + 1);
      else if (e.key === "ArrowUp" || (e.key === "ArrowLeft" && e.target.closest(".mode-seg"))) go(i - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(list.length - 1);
      else if (e.key === "Escape") { e.preventDefault(); close(true); }
      else if (e.key === "Tab") close(false);
    });
    document.addEventListener("pointerdown", (e) => { if (!box.contains(e.target)) close(false); });
    document.addEventListener("c1skin", paint);
    if (window.matchMedia) window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paint);
    paint();
    return box;
  }

  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Confetti for a perfect score.
  window.c1Confetti = function () {
    if (reduced()) return;
    const themed = getComputedStyle(root).getPropertyValue("--confetti").trim();
    const colors = themed ? themed.split(/\s+/) : ["#1f4e79", "#8fb8e3", "#e9b949", "#2a9d8f", "#e07a5f", "#f7f5f0"];
    const layer = document.createElement("div");
    layer.className = "confetti";
    for (let i = 0; i < 70; i++) {
      const p = document.createElement("i");
      p.style.left = Math.random() * 100 + "vw";
      p.style.background = colors[i % colors.length];
      p.style.setProperty("--dx", (Math.random() * 160 - 80) + "px");
      p.style.setProperty("--rot", (Math.random() * 720 - 360) + "deg");
      p.style.animationDelay = (Math.random() * 0.35) + "s";
      p.style.animationDuration = (1.6 + Math.random() * 1.1) + "s";
      if (i % 3 === 0) p.style.borderRadius = "50%";
      layer.appendChild(p);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 3200);
  };

  // Offline use (sw.js at the site root). The first page loads before the worker runs, so its files are sent to it.
  const local = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  if ("serviceWorker" in navigator && (location.protocol === "https:" || local)) {
    window.addEventListener("load", () => {
      const fresh = !navigator.serviceWorker.controller;
      navigator.serviceWorker.register(new URL("sw.js", SITE).href)
        .then(() => navigator.serviceWorker.ready)
        .then((reg) => {
          if (!fresh || !reg.active) return;
          const urls = [location.href].concat(performance.getEntriesByType("resource").map((r) => r.name));
          reg.active.postMessage({ type: "keep", urls: urls });
        })
        .catch(() => {});
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const header = document.querySelector("header.site");
    if (!header) return;

    // Logo: the level's own icon, taken from the page's favicon.
    const brand = header.querySelector("a.brand");
    const icon = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
    if (brand && icon && !brand.querySelector("img")) {
      const img = document.createElement("img");
      img.src = icon.getAttribute("href");
      img.alt = "";
      img.width = 28; img.height = 28;
      img.className = "brand-level";
      // Phones show the site's own logo here instead: the level's logo is already on the level menu next to it.
      const site = document.createElement("img");
      site.src = new URL("fp-icon.svg?v=2", SITE).href;
      site.alt = "";
      site.width = 28; site.height = 28;
      site.className = "brand-site";
      brand.prepend(img, site);
    }

    // Level buttons next to the brand: the level's logo; on a computer the name shows in a label under it on hover (style.css).
    if (brand && !header.querySelector(".level-switch")) {
      const here = pageLevel();
      const sw = document.createElement("div");
      sw.className = "level-switch";
      sw.setAttribute("role", "navigation");
      sw.setAttribute("aria-label", "Levels");
      LEVELS.forEach(([code, dir, name, page]) => {
        const a = document.createElement("a");
        a.className = "lvl";
        a.href = new URL(dir + page, SITE).href;
        if (code === here) a.setAttribute("aria-current", "page");
        const img = document.createElement("img");
        img.src = new URL(dir + "favicon.svg?v=2", SITE).href;
        img.alt = "";
        img.width = 28; img.height = 28;
        const label = document.createElement("span");
        label.className = "lvl-name";
        label.textContent = name;
        a.append(img, label);
        sw.appendChild(a);
      });
      brand.after(sw);
    }

    // Phones: the six level buttons become one "B2 ▾" menu, so the header is a single row.
    if (brand && !header.querySelector(".level-menu")) header.querySelector(".level-switch").after(makeLevelMenu());

    let nav = header.querySelector("nav");
    if (!nav) { nav = document.createElement("nav"); header.appendChild(nav); }

    // "All exercises" moves from the header to a back link above the page title.
    const home = nav.querySelector("a");
    const kicker = document.querySelector("main > .kicker, .wrap > .kicker");
    if (home && kicker) {
      const back = document.createElement("a");
      back.className = "backlink";
      back.href = home.getAttribute("href");
      back.innerHTML = BACK + "<span>" + home.textContent + "</span>";
      kicker.before(back);
    }

    // The generic note above sentence sets ("Each set has 15 sentences. Follow the instructions…") is hidden (style.css):
    // the action bar counts the sentences. brand.shell marks it in the page; this catches a page written before that.
    document.querySelectorAll(".card.instructions:not(.generic)").forEach((note) => {
      if (/^Each set has \d+ sentences\. Follow the instructions/.test(note.textContent.trim())) note.classList.add("generic");
    });

    // Phones: long exam instructions (key word transformations: nine lines) fold to their first lines, with a button.
    if (window.matchMedia && window.matchMedia("(max-width: 599px)").matches) {
      document.querySelectorAll(".card.instructions:not(.generic)").forEach((box) => {
        const lh = parseFloat(getComputedStyle(box).lineHeight) || 24;
        if (box.scrollHeight < lh * 6 + 40) return;
        box.classList.add("folded");
        const b = document.createElement("button");
        b.type = "button";
        b.className = "linkish fold-btn";
        b.setAttribute("aria-expanded", "false");
        b.textContent = "Show all the instructions";
        b.addEventListener("click", () => {
          const open = box.classList.toggle("folded") === false;
          b.setAttribute("aria-expanded", open ? "true" : "false");
          b.textContent = open ? "Show less" : "Show all the instructions";
        });
        box.appendChild(b);
      });
    }

    // Phones: long topic lists on the level homes fold to their first rows, with a "Show all" button (homelayout.py).
    const more = document.querySelectorAll(".show-more");
    if (more.length && window.matchMedia && window.matchMedia("(max-width: 599px)").matches) {
      root.classList.add("fold-lists");
      more.forEach((b) => b.addEventListener("click", () => {
        for (let el = b.previousElementSibling; el && el.tagName !== "H2"; el = el.previousElementSibling) el.classList.remove("fold", "more");
        b.remove();
      }));
    }

    const search = makeSearchBtn();
    nav.append(...[search, makeTeachBtn(), makeClassBtn(), makeSettings()].filter(Boolean));
  });

  // Search, always in reach: an icon in the header of every page (not in the kids' section), before the class button.
  // It opens the search panel: results while you type (quicksearch.js, loaded the first time it's needed), with
  // "All results" at the end, which goes to search.html. Also / or Ctrl+K (⌘K). On the search page it goes to the box.
  function makeSearchBtn() {
    if (/\/kids\//.test(location.pathname)) return null;
    const a = document.createElement("a");
    a.className = "icon-btn search-btn";
    a.href = new URL("search.html", SITE).href;
    const here = new URL(a.href).pathname === location.pathname;
    if (here) a.setAttribute("aria-current", "page");
    a.title = "Search (/)";
    a.setAttribute("aria-label", "Search the site");
    a.setAttribute("aria-haspopup", "dialog");
    a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/></svg>';
    a.addEventListener("click", (e) => {
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;     // a new tab: the search page
      e.preventDefault();
      openSearch(a);
    });
    a.addEventListener("pointerenter", () => quickSearch(), { once: true });       // start loading before the click
    return a;
  }
  let qsLoad = null;
  function quickSearch() {
    if (window.FPSearch) return Promise.resolve(window.FPSearch);
    if (!qsLoad) qsLoad = new Promise((ok, fail) => {
      const s = document.createElement("script");
      s.src = new URL("quicksearch.js", SITE).href;
      s.onload = () => { window.FPSearch ? ok(window.FPSearch) : fail(); window.FPSearch && window.FPSearch.load().catch(() => {}); };
      s.onerror = () => { qsLoad = null; fail(); };
      document.head.appendChild(s);
    });
    return qsLoad;
  }
  function openSearch(from) {
    const box = document.querySelector("#search-form #q");
    if (box) { box.focus(); box.select(); return; }                              // the search page: its own box
    quickSearch().then((S) => S.open({ from, near: pageLevel() || "" }))
      .catch(() => { location.href = new URL("search.html", SITE).href; });
  }
  // / or Ctrl+K (⌘K) opens the search, unless you're typing somewhere.
  document.addEventListener("keydown", (e) => {
    const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if ((e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K"))) {
      if (/\/kids\//.test(location.pathname) || document.querySelector(".qs-panel:not([hidden])")) return;
      e.preventDefault();
      openSearch(document.activeElement);
    }
  });
  // The search boxes of the front page and the level homes: results while you type, under the box.
  document.addEventListener("focusin", (e) => {
    const input = e.target;
    if (!input || input.type !== "search" || input.name !== "q" || input.dataset.qs || input.closest("#search-form, .qs-panel")) return;
    const form = input.closest("form.search-box");
    if (!form) return;
    quickSearch().then((S) => S.cssReady.then(() => {
      const near = form.querySelector('input[name="near"]');
      const c = S.attach(input, { near: near ? near.value : "" });
      if (c && document.activeElement === input) c.run();
    })).catch(() => {});
  });

  // Phones: one button with the page's level ("B2", or "Levels" on pages of no level) that opens a menu of the levels.
  const CHEVRON = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  function makeLevelMenu() {
    const here = pageLevel();
    const lv = LEVELS.find((l) => l[0] === here);
    const box = document.createElement("div");
    box.className = "level-menu";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "lvl-btn";
    btn.setAttribute("aria-haspopup", "true");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-label", lv ? "Level: " + lv[2] + ". Change level" : "Choose a level");
    btn.innerHTML = (lv ? '<img src="' + new URL(lv[1] + "favicon.svg?v=2", SITE).href + '" alt="" width="24" height="24"><span>' + here.toUpperCase() + "</span>"
      : "<span>Levels</span>") + CHEVRON;
    const menu = document.createElement("div");
    menu.className = "lvl-menu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "Levels");
    menu.hidden = true;
    const links = LEVELS.map(([code, dir, name, page]) => {
      const a = document.createElement("a");
      a.className = "lvl-item";
      a.setAttribute("role", "menuitem");
      a.href = new URL(dir + page, SITE).href;
      if (code === here) a.setAttribute("aria-current", "page");
      a.innerHTML = '<img src="' + new URL(dir + "favicon.svg?v=2", SITE).href + '" alt="" width="28" height="28"><span></span>';
      a.querySelector("span").textContent = name;
      menu.appendChild(a);
      return a;
    });
    const all = document.createElement("a");
    all.className = "lvl-item lvl-all";
    all.setAttribute("role", "menuitem");
    all.href = SITE.href;
    all.textContent = "All levels and the level test";
    menu.appendChild(all);
    links.push(all);
    box.append(btn, menu);
    const open = () => { menu.hidden = false; btn.setAttribute("aria-expanded", "true"); (links.find((a) => a.getAttribute("aria-current")) || links[0]).focus(); };
    const close = (focusBtn) => { if (menu.hidden) return; menu.hidden = true; btn.setAttribute("aria-expanded", "false"); if (focusBtn) btn.focus(); };
    btn.addEventListener("click", () => (menu.hidden ? open() : close(false)));
    menu.addEventListener("keydown", (e) => {
      const i = links.indexOf(document.activeElement);
      const go = (n) => { e.preventDefault(); links[(n + links.length) % links.length].focus(); };
      if (e.key === "ArrowDown") go(i + 1);
      else if (e.key === "ArrowUp") go(i - 1);
      else if (e.key === "Escape") { e.preventDefault(); close(true); }
      else if (e.key === "Tab") close(false);
    });
    document.addEventListener("pointerdown", (e) => { if (!box.contains(e.target)) close(false); });
    return box;
  }
})();
