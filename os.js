/* Desktop-OS skin: menu-bar clock + battery, and the floating dock. */

(function () {
  "use strict";

  /* ---------- menu bar: clock + battery ---------- */

  const right = document.querySelector(".nav__right");
  if (right) {
    const bar = document.createElement("div");
    bar.className = "osbar";
    bar.setAttribute("aria-hidden", "true");
    bar.innerHTML =
      '<span class="osbar__item osbar__batt-wrap" hidden><span class="osbar__batt"><i></i></span><span class="osbar__pct"></span></span>' +
      '<span class="osbar__item osbar__clock"></span>';
    right.insertBefore(bar, right.firstChild);

    const clock = bar.querySelector(".osbar__clock");
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const pad = (n) => String(n).padStart(2, "0");
    const tick = () => {
      const d = new Date();
      clock.textContent =
        days[d.getDay()] + " " + months[d.getMonth()] + " " + d.getDate() + "  " +
        pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
    };
    tick();
    setInterval(tick, 1000);

    // Battery API is Chromium-only; the item stays hidden elsewhere.
    if (navigator.getBattery) {
      navigator.getBattery().then((b) => {
        const wrap = bar.querySelector(".osbar__batt-wrap");
        const fill = bar.querySelector(".osbar__batt");
        const pct = bar.querySelector(".osbar__pct");
        const paint = () => {
          const p = Math.round(b.level * 100);
          fill.style.setProperty("--lvl", p + "%");
          pct.textContent = p + "%" + (b.charging ? " ⚡" : "");
        };
        paint();
        wrap.hidden = false;
        b.addEventListener("levelchange", paint);
        b.addEventListener("chargingchange", paint);
      }).catch(() => {});
    }
  }

  /* ---------- dock ---------- */

  /* ---------- dock icons: inline SVG squircle tiles ---------- */

  // Continuous-corner "squircle" in a 48x48 box.
  const SQ = "M24 1.5C38.6 1.5 46.5 9.4 46.5 24S38.6 46.5 24 46.5 1.5 38.6 1.5 24 9.4 1.5 24 1.5Z";
  // Octicons "mark-github" (MIT licence, github.com/primer/octicons), 16x16.
  const OCTO = "M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z";

  // tile(): gradient body, glossy top highlight, soft bottom shade,
  // a 1px inner rim and a faint outer edge.
  const tile = (id, c1, c2, glyph, clipped) =>
    '<defs>' +
    '<linearGradient id="b-' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient>' +
    '<linearGradient id="h-' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient>' +
    '<linearGradient id="d-' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient>' +
    '<linearGradient id="r-' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".5" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>' +
    '<clipPath id="c-' + id + '"><path d="' + SQ + '"/></clipPath>' +
    '</defs>' +
    '<path d="' + SQ + '" fill="url(#b-' + id + ')"/>' +
    (clipped ? '<g clip-path="url(#c-' + id + ')">' + glyph + '</g>' : glyph) +
    '<path d="' + SQ + '" fill="url(#d-' + id + ')"/>' +
    '<path d="' + SQ + '" fill="url(#h-' + id + ')"/>' +
    '<path d="' + SQ + '" fill="none" stroke="url(#r-' + id + ')" stroke-width="1"/>' +
    '<path d="' + SQ + '" fill="none" stroke="#000" stroke-opacity=".28" stroke-width=".6" transform="translate(0 .3)"/>';

  // glyph with a soft drop shadow underneath
  const both = (d, fill) =>
    '<g transform="translate(0 1.2)" fill="#000" fill-opacity=".22">' + d + '</g><g fill="' + fill + '">' + d + '</g>';

  const icon = {
    home: tile("home", "#6cc3ff", "#1d5fe0",
      both('<path d="M24 11.5 9.5 23.6c-.7.6-.3 1.8.6 1.8H13V35a2.5 2.5 0 0 0 2.5 2.5h17A2.5 2.5 0 0 0 35 35v-9.6h2.9c.9 0 1.3-1.2.6-1.8z"/>', "#fff") +
      '<rect x="20.5" y="27" width="7" height="10.5" rx="1.8" fill="#2a6fe6"/>'),

    about: tile("about", "#5fe0cf", "#0f8a82",
      both('<rect x="8" y="12" width="32" height="24" rx="4.5"/>', "#fff") +
      '<circle cx="18" cy="22" r="4.2" fill="#12857e"/><path d="M11.5 31c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5z" fill="#12857e"/>' +
      '<rect x="27" y="19" width="9" height="2.4" rx="1.2" fill="#8fd8d0"/><rect x="27" y="24" width="9" height="2.4" rx="1.2" fill="#8fd8d0"/><rect x="27" y="29" width="6" height="2.4" rx="1.2" fill="#8fd8d0"/>'),

    skills: tile("skills", "#ffd75a", "#ee7d14",
      both('<rect x="10" y="26" width="6.5" height="12" rx="2.2"/><rect x="20.7" y="18" width="6.5" height="20" rx="2.2"/><rect x="31.5" y="10" width="6.5" height="28" rx="2.2"/>', "#fff") +
      '<path d="M12 20l9-6 7 3 9-8" fill="none" stroke="#b4540a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" opacity=".5"/>'),

    projects: tile("projects", "#f4f8fe", "#bcd0ea",
      '<g transform="translate(0 1.2)"><path d="M8 15a3.5 3.5 0 0 1 3.5-3.5H19l3 3.5h14.5A3.5 3.5 0 0 1 40 18v15.5A3.5 3.5 0 0 1 36.5 37h-25A3.5 3.5 0 0 1 8 33.5z" fill="#000" fill-opacity=".18"/></g>' +
      '<path d="M8 15a3.5 3.5 0 0 1 3.5-3.5H19l3 3.5h14.5A3.5 3.5 0 0 1 40 18v15.5A3.5 3.5 0 0 1 36.5 37h-25A3.5 3.5 0 0 1 8 33.5z" fill="#2b79d8"/>' +
      '<rect x="10.5" y="17" width="27" height="5" rx="1.5" fill="#fff" opacity=".9"/>' +
      '<path d="M8 21.5A3.5 3.5 0 0 1 11.5 18h25a3.5 3.5 0 0 1 3.5 3.5v12a3.5 3.5 0 0 1-3.5 3.5h-25A3.5 3.5 0 0 1 8 33.5z" fill="#5fb2ff"/>'),

    lab: tile("lab", "#d79cff", "#6b34d8",
      both('<path d="M19.5 9h9a1.2 1.2 0 0 1 0 2.4H27V19l8.6 15.6A3.4 3.4 0 0 1 32.6 39.5H15.4a3.4 3.4 0 0 1-3-4.9L21 19v-7.6h-1.5a1.2 1.2 0 0 1 0-2.4z"/>', "#fff") +
      '<path d="M15.6 31h16.8l3 5.4a1.9 1.9 0 0 1-1.7 2.8H14.3a1.9 1.9 0 0 1-1.7-2.8z" fill="#ff7ac0"/><circle cx="22" cy="26" r="1.8" fill="#ff7ac0"/><circle cx="27" cy="23" r="1.2" fill="#ff7ac0"/>'),

    terminal: tile("terminal", "#4b515e", "#12151b",
      '<path d="M12 17l8 7-8 7" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 1)"/>' +
      '<path d="M12 17l8 7-8 7" fill="none" stroke="#5ff08a" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<rect x="24" y="30" width="12" height="3.6" rx="1.8" fill="#e7eef8"/>'),

    github: tile("github", "#454d59", "#0d1117",
      both('<path transform="translate(8.6 8.6) scale(1.9)" d="' + OCTO + '"/>', "#fff")),

    contact: tile("contact", "#5cc8ff", "#1566e8",
      both('<rect x="8" y="12" width="32" height="24" rx="4.5"/>', "#fff") +
      '<path d="M9.8 15.4 24 26.2l14.2-10.8" fill="none" stroke="#1d6fe8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'),

    wall: tile("wall", "#8fd4ff", "#2f74e8",
      '<circle cx="33" cy="16" r="5.5" fill="#ffe27a"/><circle cx="33" cy="16" r="8.5" fill="#ffe27a" opacity=".25"/>' +
      '<path d="M0 36c7-9 13-13 21-13 6 0 10 3 13 6s9 2 14-1v22H0z" fill="#3fa65b"/>' +
      '<path d="M0 41c8-6 15-8 22-6 9 3 17 2 26-4v19H0z" fill="#1f7a45"/>', true),
  };

  const apps = [
    ["home", "Home", "#hero"],
    ["about", "About", "#about"],
    ["skills", "Skills", "#skills"],
    ["projects", "Projects", "#projects"],
    ["lab", "Options Lab", "#lab"],
    ["terminal", "Terminal", "#terminal"],
    ["github", "GitHub", "#github"],
    ["contact", "Contact", "#contact"],
    ["wall", "Wallpaper", "#hero"],
  ];

  const dock = document.createElement("nav");
  dock.className = "dock";
  dock.setAttribute("aria-label", "Dock");
  dock.innerHTML = apps
    .map(([id, label, href]) =>
      (id === "wall" ? '<span class="dock__sep"></span>' : "") + '<a class="dock__item" data-app="' + id + '" data-label="' + label + '" href="' + href +
      '" aria-label="' + label + '"><svg viewBox="0 0 48 48" aria-hidden="true">' + icon[id] + "</svg></a>")
    .join("");
  document.body.appendChild(dock);

  // Mark the dock icon whose section is in view.
  const items = new Map(apps.filter((a) => a[0] !== "wall").map(([id, , href]) => [href.slice(1), dock.querySelector('[data-app="' + id + '"]')]));
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        items.forEach((el) => el.classList.remove("is-active"));
        const el = items.get(en.target.id);
        if (el) el.classList.add("is-active");
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    items.forEach((_, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  }
})();
