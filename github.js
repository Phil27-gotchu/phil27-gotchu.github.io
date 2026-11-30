/* Recent commits from GitHub (public API, no token). Cached in localStorage; shows stale data on errors. */

(function () {
  "use strict";

  const root = document.getElementById("gh-commits");
  if (!root) return;

  const USER = root.dataset.user;
  const SHOW = 8;
  const MAX_REPOS = 4;
  const TTL = 15 * 60 * 1000;
  const KEY = "gh-commits:" + USER;
  const API = "https://api.github.com";

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  const ago = (iso) => {
    const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    const units = [["y", 31536000], ["mo", 2592000], ["d", 86400], ["h", 3600], ["m", 60]];
    for (const [u, n] of units) if (s >= n) return Math.floor(s / n) + u + " ago";
    return "just now";
  };

  const readCache = () => {
    try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; }
  };
  const writeCache = (commits) => {
    try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), commits })); } catch (e) {}
  };

  class RateLimited extends Error {
    constructor(reset) { super("rate limited"); this.reset = reset; }
  }

  async function api(path) {
    const res = await fetch(API + path, { headers: { Accept: "application/vnd.github+json" } });
    if (res.status === 403 || res.status === 429) {
      const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000 || 0;
      throw new RateLimited(reset);
    }
    if (!res.ok) throw new Error("GitHub returned " + res.status);
    return res.json();
  }

  async function load() {
    // Push events no longer carry commits, so use them only to find recently pushed repos.
    const events = await api("/users/" + USER + "/events/public?per_page=100");
    const repos = [];
    for (const e of events) {
      if (e.type === "PushEvent" && !repos.includes(e.repo.name)) repos.push(e.repo.name);
      if (repos.length >= MAX_REPOS) break;
    }
    const lists = await Promise.all(
      repos.map((r) => api("/repos/" + r + "/commits?author=" + encodeURIComponent(USER) + "&per_page=" + SHOW)
        .then((cs) => cs.map((c) => ({
          sha: c.sha.slice(0, 7),
          msg: (c.commit.message || "").split("\n")[0],
          repo: r,
          date: c.commit.author.date,
          url: c.html_url,
        })))
        .catch((err) => { if (err instanceof RateLimited) throw err; return []; }))
    );
    return lists.flat().sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, SHOW);
  }

  /* ---------- rendering ---------- */

  function clear() { root.replaceChildren(); }

  function skeleton() {
    clear();
    root.setAttribute("aria-busy", "true");
    for (let i = 0; i < 5; i++) {
      const row = el("li", "gh__row gh__row--skeleton");
      row.append(el("span", "gh__bar gh__bar--sha"), el("span", "gh__bar gh__bar--msg"), el("span", "gh__bar gh__bar--meta"));
      root.append(row);
    }
  }

  function note(text, cls) {
    const li = el("li", "gh__note" + (cls ? " " + cls : ""), text);
    root.append(li);
    return li;
  }

  function render(commits, extraNote) {
    clear();
    root.setAttribute("aria-busy", "false");
    if (!commits.length) {
      note("no public commits to show yet.");
    }
    commits.forEach((c) => {
      const row = el("li", "gh__row");
      const sha = el("a", "gh__sha", c.sha);
      sha.href = c.url;
      sha.target = "_blank";
      sha.rel = "noopener noreferrer";
      const msg = el("span", "gh__msg", c.msg || "(no message)");
      msg.title = c.msg;
      const meta = el("span", "gh__meta");
      meta.append(el("span", "gh__repo", c.repo.split("/")[1]));
      const time = el("time", "gh__time", ago(c.date));
      time.dateTime = c.date;
      time.title = new Date(c.date).toLocaleString();
      meta.append(" · ", time);
      row.append(sha, msg, meta);
      root.append(row);
    });
    if (extraNote) note(extraNote, "gh__note--warn");
  }

  function failed(err, cached) {
    let why;
    if (err instanceof RateLimited) {
      const mins = err.reset ? Math.max(1, Math.ceil((err.reset - Date.now()) / 60000)) : 0;
      why = "github's rate limit for this connection is used up" + (mins ? "; try again in about " + mins + " min." : ".");
    } else {
      why = "couldn't reach github right now.";
    }
    if (cached && cached.commits && cached.commits.length) {
      render(cached.commits, "showing saved commits (" + ago(new Date(cached.t).toISOString()) + "): " + why);
    } else {
      clear();
      root.setAttribute("aria-busy", "false");
      note(why, "gh__note--warn");
    }
  }

  let started = false;
  async function start() {
    if (started) return;
    started = true;
    const cached = readCache();
    if (cached && Date.now() - cached.t < TTL) {
      render(cached.commits);
      return;
    }
    if (cached && cached.commits) render(cached.commits);
    else skeleton();
    try {
      const commits = await load();
      writeCache(commits);
      render(commits);
    } catch (err) {
      failed(err, cached);
    }
  }

  skeleton();
  const section = document.getElementById("github");
  if ("IntersectionObserver" in window && section) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); start(); }
    }, { rootMargin: "400px 0px" });
    io.observe(section);
  } else {
    start();
  }

  /* ---------- contribution graph ---------- */

  const graph = document.getElementById("gh-graph");
  if (graph) {
    const GKEY = "gh-graph:" + USER;
    const GTTL = 6 * 60 * 60 * 1000;
    const scroll = document.getElementById("gh-scroll");
    const totalEl = document.getElementById("gh-total");
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    const tip = el("div", "ghg__tip");
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    graph.append(tip);

    const gRead = () => { try { return JSON.parse(localStorage.getItem(GKEY)); } catch (e) { return null; } };
    const gWrite = (data) => { try { localStorage.setItem(GKEY, JSON.stringify({ t: Date.now(), data })); } catch (e) {} };

    // Dates are ISO yyyy-mm-dd; parse as local so weekday/month never shift with the timezone.
    const parse = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
    const nice = (iso) => parse(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

    function drawGraph(data, staleNote) {
      const days = data.contributions;
      const first = parse(days[0].date);
      const lead = first.getDay(); // empty cells so each column is a Sunday-first week
      const weeks = Math.ceil((lead + days.length) / 7);

      const wrap = el("div", "ghg__wrap");
      wrap.style.setProperty("--weeks", weeks);

      const months = el("div", "ghg__months");
      months.setAttribute("aria-hidden", "true");
      let lastMonth = -1;
      let lastCol = -10;
      for (let w = 0; w < weeks; w++) {
        const d = parse(days[Math.min(Math.max(0, w * 7 - lead), days.length - 1)].date);
        if (d.getMonth() === lastMonth) continue;
        lastMonth = d.getMonth();
        // a partial month at the start would sit right on top of the next label
        if (w - lastCol < 3) continue;
        lastCol = w;
        const m = el("span", "ghg__month", MONTHS[d.getMonth()]);
        m.style.gridColumn = String(w + 1);
        months.append(m);
      }

      const labels = el("div", "ghg__days");
      labels.setAttribute("aria-hidden", "true");
      [1, 3, 5].forEach((n) => { const l = el("span", "", DAYS[n]); l.style.gridRow = String(n + 1); labels.append(l); });

      const grid = el("div", "ghg__grid");
      grid.setAttribute("aria-hidden", "true");
      for (let i = 0; i < lead; i++) grid.append(el("i", "ghg__cell ghg__cell--pad"));
      days.forEach((d) => {
        const c = el("i", "ghg__cell");
        c.dataset.l = String(d.level);
        c.dataset.date = d.date;
        c.dataset.n = String(d.count);
        grid.append(c);
      });

      wrap.append(months, labels, grid);
      scroll.replaceChildren(wrap);
      scroll.scrollLeft = scroll.scrollWidth; // narrow screens: start at "today"

      const total = (data.total && (data.total.lastYear != null ? data.total.lastYear : Object.values(data.total)[0])) ||
        days.reduce((a, d) => a + d.count, 0);
      totalEl.textContent = total.toLocaleString() + " contributions in the last year" + (staleNote ? " · " + staleNote : "");
      graph.setAttribute("aria-busy", "false");
      scroll.setAttribute("aria-label", "Contribution graph: " + total + " contributions in the last year");
    }

    function graphFailed() {
      graph.setAttribute("aria-busy", "false");
      scroll.replaceChildren(el("p", "ghg__fail", "couldn't load the contribution graph right now."));
      const a = el("a", "", " see it on github ↗");
      a.href = "https://github.com/" + USER;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      scroll.firstChild.append(a);
      graph.classList.add("ghg--failed");
    }

    function skeletonGraph() {
      graph.setAttribute("aria-busy", "true");
      scroll.replaceChildren(el("div", "ghg__skeleton"));
    }

    let gStarted = false;
    async function startGraph() {
      if (gStarted) return;
      gStarted = true;
      const cached = gRead();
      if (cached && Date.now() - cached.t < GTTL) { drawGraph(cached.data); return; }
      try {
        const res = await fetch("https://github-contributions-api.jogruber.de/v4/" + encodeURIComponent(USER) + "?y=last");
        if (!res.ok) throw new Error("status " + res.status);
        const data = await res.json();
        if (!data || !Array.isArray(data.contributions) || !data.contributions.length) throw new Error("bad data");
        gWrite(data);
        drawGraph(data);
      } catch (err) {
        if (cached && cached.data) drawGraph(cached.data, "saved " + ago(new Date(cached.t).toISOString()));
        else graphFailed();
      }
    }

    const show = (cell) => {
      const n = Number(cell.dataset.n);
      tip.textContent = (n === 0 ? "No contributions" : n + (n === 1 ? " contribution" : " contributions")) + " on " + nice(cell.dataset.date);
      tip.hidden = false;
      const g = graph.getBoundingClientRect();
      const r = cell.getBoundingClientRect();
      const w = tip.offsetWidth;
      const x = Math.min(Math.max(r.left - g.left + r.width / 2 - w / 2, 0), Math.max(0, g.width - w));
      tip.style.left = x + "px";
      tip.style.top = (r.top - g.top - tip.offsetHeight - 8) + "px";
    };
    scroll.addEventListener("pointerover", (e) => {
      const c = e.target.closest(".ghg__cell[data-date]");
      if (c) show(c);
    });
    scroll.addEventListener("pointerleave", () => { tip.hidden = true; });
    scroll.addEventListener("scroll", () => { tip.hidden = true; }, { passive: true });

    skeletonGraph();
    const gsec = document.getElementById("github");
    if ("IntersectionObserver" in window && gsec) {
      const gio = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) { gio.disconnect(); startGraph(); }
      }, { rootMargin: "400px 0px" });
      gio.observe(gsec);
    } else {
      startGraph();
    }
  }
})();
