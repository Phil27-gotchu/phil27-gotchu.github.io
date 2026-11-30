/* Hero wallpaper (your Fedora wallpapers) with a light-seam wipe-left transition.
   Dock icon cycles wallpapers. Fallbacks: CSS seam sweep (no WebGL), plain crossfade (reduced motion). */

(function () {
  "use strict";

  const hero = document.getElementById("hero");
  if (!hero) return;

  const walls = [
    ["cyclone", "Cyclone"],
    ["iss-window", "ISS window"],
    ["standing-stones", "Standing stones"],
    ["storm-bison", "Storm"],
    ["valley", "Valley"],
    ["forest-bridge", "Forest bridge"],
    ["tennis", "Clay court"],
    ["gnome", "GNOME"],
    ["harbour", "Harbour"],
    ["linux", "Linux"],
    ["manpages", "Man pages"],
    ["porsche", "911"],
  ];
  const LIGHT = ["porsche", "harbour", "tennis"];
  const src = (i) => "asset/wall/" + walls[i][0] + ".webp";
  const DURATION = 1200; // ms
  // Wallpaper-change transition. "wipe-left": the new wallpaper enters from the right edge and the glowing
  // seam travels right -> left, revealing it. Set to "wipe-right" for the mirrored direction.
  const TRANSITION = "wipe-left";
  const DIR = TRANSITION === "wipe-right" ? 1 : -1; // seam travel: -1 = leftwards, +1 = rightwards
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2); // ease-in-out cubic

  let idx = 0;
  try {
    const saved = walls.findIndex((w) => w[0] === localStorage.getItem("wall"));
    if (saved >= 0) idx = saved;
  } catch (e) {}

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const canvas = document.createElement("canvas");
  canvas.className = "wall";
  canvas.setAttribute("aria-hidden", "true");
  hero.insertBefore(canvas, hero.firstChild);

  const loadImage = (i) => new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src(i);
  });

  const setLight = (i) => hero.classList.toggle("wall--light", LIGHT.indexOf(walls[i][0]) >= 0);

  /* ---------- WebGL renderer ---------- */

  const gl = reduced ? null : canvas.getContext("webgl", { premultipliedAlpha: false, antialias: false });
  const U = {};
  let prog = null;
  let texA = null; // current wallpaper
  let texB = null; // incoming wallpaper
  let imgA = null;
  let imgB = null;
  let progress = 0; // 0..1 seam position
  let transitioning = false;
  let raf = 0;

  if (gl) {
    const vs = "attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;v.y=1.-v.y;gl_Position=vec4(p,0.,1.);}";
    const fs = `precision mediump float;
varying vec2 v;
uniform sampler2D texA, texB;
uniform vec2 res, imgResA, imgResB;
uniform float prog, dir; // dir: -1 = wipe-left, +1 = wipe-right

vec3 cover(sampler2D t, vec2 uv, vec2 ir) {
  float sa = res.x / res.y, ia = ir.x / ir.y;
  vec2 s = sa > ia ? vec2(1., ia / sa) : vec2(sa / ia, 1.);
  return texture2D(t, clamp((uv - .5) * s + .5, 0., 1.)).rgb;
}

void main(){
  vec2 uv = v;
  vec3 a = cover(texA, uv, imgResA);
  vec3 b = cover(texB, uv, imgResB);

  // wipeLeft (dir = -1): slightly slanted seam sweeps right -> left, the new wallpaper is revealed on its right.
  // wipeRight (dir = +1) mirrors it.
  float s = v.x + (v.y - 0.5) * 0.14 * -dir;
  float pos = dir < 0. ? mix(1.35, -0.35, prog) : mix(-0.35, 1.35, prog);
  float feather = 0.2;
  float reveal = smoothstep(pos - feather, pos + feather, s); // 1 = new wallpaper
  if (dir > 0.) reveal = 1. - reveal;
  vec3 c = mix(a, b, reveal);

  // old wallpaper dims as the light approaches; glow band is widest/brightest toward the top
  float live = prog > 0. && prog < 1. ? 1. : 0.;
  float ds = (s - pos) / 0.17;
  float band = exp(-ds * ds) * live;
  float tall = mix(0.55, 1.0, smoothstep(1.0, 0.0, v.y));
  float envl = sin(3.14159 * clamp(prog, 0., 1.));
  c *= 1.0 - 0.28 * (1. - reveal) * live * envl;
  c += vec3(1.0, 0.97, 0.92) * band * tall * (0.6 + 0.4 * envl) * 1.15;
  c += vec3(0.8, 0.9, 1.0) * exp(-ds * ds * 0.18) * live * envl * tall * 0.22; // wide soft bloom

  gl_FragColor = vec4(c, 1.);
}`;
    const sh = (type, code) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, code);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const v = sh(gl.VERTEX_SHADER, vs);
    const f = sh(gl.FRAGMENT_SHADER, fs);
    if (v && f) {
      prog = gl.createProgram();
      gl.attachShader(prog, v);
      gl.attachShader(prog, f);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) prog = null;
    }
    if (prog) {
      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, "p");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ["texA", "texB", "res", "imgResA", "imgResB", "prog", "dir"].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
      texA = gl.createTexture();
      texB = gl.createTexture();
      gl.uniform1i(U.texA, 0);
      gl.uniform1i(U.texB, 1);
    }
  }
  const useGL = !!prog;

  function upload(tex, unit, im) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const r = hero.getBoundingClientRect();
    canvas.width = Math.max(2, Math.round(r.width * dpr));
    canvas.height = Math.max(2, Math.round(r.height * dpr));
    if (useGL) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      draw();
    }
  }

  function draw() {
    raf = 0;
    if (!useGL || !imgA) return;
    const b = imgB || imgA;
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform2f(U.imgResA, imgA.naturalWidth, imgA.naturalHeight);
    gl.uniform2f(U.imgResB, b.naturalWidth, b.naturalHeight);
    gl.uniform1f(U.prog, progress);
    gl.uniform1f(U.dir, DIR);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (transitioning) raf = requestAnimationFrame(draw);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };

  /* ---------- non-WebGL fallback layers ---------- */

  let fbNew = null;
  let fbGlow = null;
  if (!useGL) {
    canvas.style.display = "none";
    fbNew = document.createElement("div");
    fbNew.className = "wall-fb wall-fb--new";
    fbGlow = document.createElement("div");
    fbGlow.className = "wall-fb wall-fb--glow";
    hero.insertBefore(fbGlow, hero.firstChild);
    hero.insertBefore(fbNew, hero.firstChild);
  }

  /* ---------- transitions ---------- */

  let token = 0; // guards against rapid clicks

  function finish(i, im) {
    transitioning = false;
    progress = 0;
    if (useGL) {
      imgA = im;
      imgB = null;
      upload(texA, 0, im);
      upload(texB, 1, im);
      draw();
    } else {
      hero.style.setProperty("--wall", "url(" + src(i) + ")");
      fbNew.style.opacity = "0";
      fbNew.style.webkitMaskImage = fbNew.style.maskImage = "none";
      fbGlow.style.opacity = "0";
    }
  }

  function runGL(i, im) {
    imgB = im;
    upload(texB, 1, im);
    transitioning = true;
    const my = ++token;
    const start = performance.now();
    const tick = (n) => {
      if (my !== token) return;
      const k = Math.min(1, (n - start) / DURATION);
      progress = ease(k);
      kick();
      if (k < 1) requestAnimationFrame(tick);
      else finish(i, im);
    };
    requestAnimationFrame(tick);
  }

  function runFallback(i, im) {
    fbNew.style.backgroundImage = "url(" + src(i) + ")";
    const my = ++token;
    transitioning = true;
    if (reduced) {
      // plain crossfade
      fbNew.style.webkitMaskImage = fbNew.style.maskImage = "none";
      fbNew.style.transition = "none";
      fbNew.style.opacity = "0";
      void fbNew.offsetWidth;
      fbNew.style.transition = "opacity 0.6s linear";
      fbNew.style.opacity = "1";
      setTimeout(() => { if (my === token) { fbNew.style.transition = "none"; finish(i, im); } }, 650);
      return;
    }
    // wipeLeft / wipeRight as a CSS/JS seam sweep: masked new layer + glowing band that move together
    fbNew.style.transition = fbGlow.style.transition = "none";
    fbNew.style.opacity = "1";
    const start = performance.now();
    const tick = (n) => {
      if (my !== token) return;
      const k = Math.min(1, (n - start) / DURATION);
      const e = ease(k);
      const pos = DIR < 0 ? 135 - 170 * e : -35 + 170 * e; // % of width, seam centre
      const m = DIR < 0
        ? "linear-gradient(100deg, transparent calc(" + pos + "% - 20%), #000 calc(" + pos + "% + 20%))"
        : "linear-gradient(280deg, transparent calc(" + (100 - pos) + "% - 20%), #000 calc(" + (100 - pos) + "% + 20%))";
      fbNew.style.webkitMaskImage = fbNew.style.maskImage = m;
      const env = Math.sin(Math.PI * e);
      fbGlow.style.opacity = String(0.2 + 0.8 * env);
      fbGlow.style.setProperty("--pos", pos + "%");
      fbGlow.style.setProperty("--ang", DIR < 0 ? "100deg" : "80deg");
      if (k < 1) requestAnimationFrame(tick);
      else finish(i, im);
    };
    requestAnimationFrame(tick);
  }

  let showSeq = 0; // a slower image from an earlier click must not overwrite a later one
  async function show(i, animate) {
    const seq = ++showSeq;
    let im;
    try { im = await loadImage(i); } catch (e) { return; }
    if (seq !== showSeq) return;
    setLight(i);
    hero.dataset.wall = walls[i][0];
    if (!imgA && useGL) {
      // first paint, no transition
      hero.classList.add("has-wall");
      imgA = im;
      upload(texA, 0, im);
      upload(texB, 1, im);
      resize();
      return;
    }
    if (!useGL && !animate) {
      hero.classList.add("has-wall");
      hero.style.setProperty("--wall", "url(" + src(i) + ")");
      return;
    }
    if (useGL) runGL(i, im);
    else runFallback(i, im);
  }

  function setWall(i) {
    idx = (i + walls.length) % walls.length;
    try { localStorage.setItem("wall", walls[idx][0]); } catch (e) {}
    show(idx, true);
    const btn = document.querySelector('[data-app="wall"]');
    if (btn) btn.setAttribute("data-label", "Wallpaper: " + walls[idx][1]);
  }

  if (useGL) new ResizeObserver(resize).observe(hero);

  /* ---------- dock hook ---------- */

  document.addEventListener("click", (e) => {
    const b = e.target.closest('[data-app="wall"]');
    if (!b) return;
    e.preventDefault();
    setWall(idx + 1);
    hero.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  });

  show(idx, false);
  window.addEventListener("load", () => {
    const b = document.querySelector('[data-app="wall"]');
    if (b) b.setAttribute("data-label", "Wallpaper: " + walls[idx][1]);
  });
})();
