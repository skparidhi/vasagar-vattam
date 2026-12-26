/* The walk-in at the top of the page.
   #paper  the title. The ா of வா is a doorway: its door swings open and light falls out.
   #night  what is behind it: a clock made of the 247 Tamil letters. The 12 vowels are the 12 hours,
           ஃ marks 9:30, and a wedge of light is the hour hand (Indian time).
   Scrolling walks the visitor through the door. With reduced motion, or on a very short screen,
   the two pictures simply stand one below the other (html.flat). */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement, TITLE = window.VV_TITLE;
  const top = $('top'), walk = $('walk'), stage = $('stage'), entry = $('entry'), title = $('title'), hit = $('doorHit');
  const paper = $('paper'), night = $('night');
  const P = paper && paper.getContext && paper.getContext('2d'), N = night && night.getContext && night.getContext('2d');
  if (!P || !N || !TITLE || !window.Path2D) { root.classList.remove('js'); return; }

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const span = (v, a, b) => clamp((v - a) / (b - a));
  const soft = (t) => t * t * (3 - 2 * t);
  const out = (t) => 1 - Math.pow(1 - t, 3);
  const TAU = Math.PI * 2, RAD = Math.PI / 180, IST = 5.5 * 3600e3;

  /* ---------- The letters ---------- */
  const VOWELS = 'அ ஆ இ ஈ உ ஊ எ ஏ ஐ ஒ ஓ ஔ'.split(' ');
  const BASE = 'க ங ச ஞ ட ண த ந ப ம ய ர ல வ ழ ள ற ன'.split(' ');
  const SIGNS = ['', 'ா', 'ி', 'ீ', 'ு', 'ூ', 'ெ', 'ே', 'ை', 'ொ', 'ோ', 'ௌ'];
  const MIXED = [];
  for (let i = 0; i < 216; i++) { const j = (i * 35) % 216; MIXED.push(BASE[j % 18] + SIGNS[Math.floor(j / 18)]); } // wide ones end up apart
  const START = 285 * RAD; // 9:30 on the dial

  /* ---------- State ---------- */
  let C = {}, flat = false, phone = false, slim = false, dpr = 1;
  let PW = 0, PH = 0, NW = 0, NH = 0, T = 1, lead = 0;      // canvas sizes, length of the walk, extra scroll on tiny screens
  let cut, shape, k0 = 1, tx = 0, ty = 0, S = 20, door;     // the title
  let rings = [], glyphs = [], atlasNight, atlasLight, rText = 100, rOut = 400;
  let p = 0, goal = 0, drawn = -1, shift = 0;
  let born = 0, aim = 0, aimGoal = 0, near = 0, nearGoal = 0;
  let nextAt = 0, seen = true, raf = 0, last = 0, lastNight = 0;

  const colours = () => {
    const s = getComputedStyle(root), v = (n) => s.getPropertyValue(n).trim();
    C = { paper: v('--paper'), ink: v('--ink'), leaf: v('--leaf'), line: v('--leaf-line'), night: v('--night'), ivory: v('--ivory'),
      amber: v('--amber'), hi: v('--amber-hi'), dark: v('--on-amber'), beam: parseFloat(v('--beam')) || 0.9, mid: parseFloat(v('--beam-mid')) || 0.8 };
  };
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

  const size = (cv, w, h) => { const W = Math.round(w * dpr), H = Math.round(h * dpr); if (cv.width !== W) cv.width = W; if (cv.height !== H) cv.height = H; };

  function layout() {
    flat = calm.matches || innerHeight < 440;
    root.classList.toggle('flat', flat);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    lead = flat ? 0 : Math.max(0, Math.round(entry.offsetHeight - innerHeight));
    walk.style.setProperty('--lead', lead + 'px');
    paper.style.height = flat ? entry.offsetHeight + 'px' : '';
    PW = paper.clientWidth; PH = paper.clientHeight; NW = night.clientWidth; NH = night.clientHeight;
    size(paper, PW, PH); size(night, NW, NH);
    T = flat ? 1 : Math.max(1, walk.offsetHeight - stage.offsetHeight - lead);

    // the title fills the box that the stylesheet gives the <h1>
    const w = walk.getBoundingClientRect(), t = title.getBoundingClientRect();
    cut = TITLE[getComputedStyle(title).getPropertyValue('--cut').trim()] || TITLE.wide;
    shape = new Path2D(cut.d.join(' '));
    k0 = Math.min(t.width / cut.w, t.height / (cut.base - cut.top + 26)); tx = t.left - w.left; ty = t.top - w.top - cut.top * k0;
    const [x0, y0, x1, y1] = cut.door;
    door = { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    S = Math.max((PW * 1.12) / (door.w * k0), (PH * 1.12) / (door.h * k0));
    const hw = Math.max(44, door.w * k0 * 1.5), hh = Math.max(44, door.h * k0 * 1.15);
    Object.assign(hit.style, { left: tx + door.cx * k0 - hw / 2 + 'px', top: ty + door.cy * k0 - hh / 2 + 'px', width: hw + 'px', height: hh + 'px' });

    // the clock
    phone = !matchMedia('(min-width: 62em)').matches; slim = NW < 760; // phone: the text stands below the clock, not beside it
    const u = phone ? Math.min(NW / 390, NH / 700) : Math.min(NH / 900, NW / 1240);
    const R = phone ? [112, 139, 175, 209, 243, 277, 311] : [186, 226, 278, 326, 372, 418, 464];
    const F = phone ? [23, 18, 14.5, 14, 14, 14] : [35, 26, 20, 19, 19, 19];
    rText = R[0] * u; rOut = R[6] * u;
    let m = 0;
    const take = (n) => MIXED.slice(m, (m += n));
    rings = [
      { list: VOWELS, step: 1, turn: 0, a: 0.96 }, { list: BASE.map((c) => c + '்'), turn: 1 / 420, a: 0.66 },
      { list: take(36), turn: -1 / 560, a: 0.4 }, { list: take(48), turn: 1 / 700, a: 0.33 },
      { list: take(60), turn: -1 / 860, a: 0.27 }, { list: take(72), turn: 1 / 1000, a: 0.21 },
    ];
    rings.forEach((r, i) => { r.r = R[i + 1] * u; r.f = F[i] * u; r.w = i === 0 ? 700 : i === 1 ? 600 : 500; });
    sprites();
    drawn = -1;
  }

  /* Every letter is drawn once, in ivory for the night and in ink for inside the light. */
  function sprites() {
    glyphs = [];
    atlasNight = document.createElement('canvas'); atlasLight = document.createElement('canvas');
    const g = atlasNight.getContext('2d'), wide = 2048;
    let x = 0, y = 0, row = 0;
    rings.forEach((r, ri) => {
      const f = r.f * dpr, h = Math.ceil(f * 1.75);
      g.font = `${r.w} ${f}px "Anek Tamil", sans-serif`;
      const list = ri === 0 ? r.list.concat('ஃ') : r.list;
      list.forEach((ch, i) => {
        const w = Math.ceil(g.measureText(ch).width + f * 0.3);
        if (x + w > wide) { x = 0; y += row; row = 0; }
        glyphs.push({ ch, ring: r, ri, sx: x, sy: y, sw: w, sh: h, ax: w / 2, ay: f * 0.9, f,
          a: ri === 0 ? (ch === 'ஃ' ? START : (i + 1) * 30 * RAD) : (i / list.length) * TAU, key: ch === 'ஃ', tw: (i * 2.399 + ri) % TAU });
        x += w; row = Math.max(row, h);
      });
    });
    [[atlasNight, C.ivory, C.hi], [atlasLight, C.dark, C.dark]].forEach(([cv, col, key]) => {
      cv.width = wide; cv.height = y + row;
      const c = cv.getContext('2d'); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      for (const s of glyphs) {
        c.font = `${s.ring.w} ${s.f}px "Anek Tamil", sans-serif`; c.fillStyle = s.key ? key : col;
        c.fillText(s.ch, s.sx + s.ax, s.sy + s.f * 1.18);
      }
    });
  }

  /* ---------- Drawing: the title and its door ---------- */
  function leafPoint(u, v, th) {
    const f = 1 / (1 + (u * Math.sin(th) * door.w) / (door.h * 2.1)), eye = door.y1 - door.h * 0.3;
    return [door.x0 + u * door.w * Math.cos(th) * f, eye + (lerp(door.y0, door.y1, v) - eye) * f];
  }
  const quad = (c, th, u0, v0, u1, v1) => {
    c.beginPath(); c.moveTo(...leafPoint(u0, v0, th)); c.lineTo(...leafPoint(u1, v0, th)); c.lineTo(...leafPoint(u1, v1, th)); c.lineTo(...leafPoint(u0, v1, th)); c.closePath();
  };

  function drawPaper(s, th) {
    const e = S > 1 ? (1 - 1 / s) / (1 - 1 / S) : 0, k = k0 * s;
    const Dx = tx + door.cx * k0, Dy = ty + door.cy * k0 - shift;
    const x = Dx + (PW / 2 - Dx) * e - door.cx * k, y = Dy + (PH / 2 - Dy) * e - door.cy * k;
    P.setTransform(1, 0, 0, 1, 0, 0);
    P.globalCompositeOperation = 'source-over'; P.globalAlpha = 1;
    P.fillStyle = C.paper; P.fillRect(0, 0, paper.width, paper.height);
    P.setTransform(k * dpr, 0, 0, k * dpr, x * dpr, y * dpr);

    // light on the floor: starts at the gap that the door leaves open, falls to the lower right
    const gap = leafPoint(1, 1, th)[0], lit = Math.sin(clamp(th, 0, Math.PI / 2));
    const reach = (entry.offsetHeight - (ty - 0) + 40) / k0, far = reach * 1.25;
    const aL = (slim ? 5 : 13) + aim * 4, aR = (slim ? 37 : 45) + aim * 5;
    if (lit > 0.01) {
      const g = P.createLinearGradient(0, 0, 0, reach);
      const a = C.beam * clamp(lit * 1.25);
      g.addColorStop(0, rgba(C.amber, a)); g.addColorStop(0.42, rgba(C.amber, a * C.mid)); g.addColorStop(0.8, rgba(C.amber, a * C.mid * 0.42)); g.addColorStop(1, rgba(C.amber, 0));
      P.fillStyle = g; P.beginPath(); P.moveTo(gap, 0); P.lineTo(door.x1, 0);
      P.lineTo(door.x1 + Math.tan(aR * RAD) * far, far); P.lineTo(gap + Math.tan(aL * RAD) * far * lit, far); P.closePath(); P.fill();
    }
    // the opening is a hole: the night canvas (full of light at first) shows through
    P.globalCompositeOperation = 'destination-out'; P.fillStyle = '#000';
    P.fillRect(door.x0 - 8, door.y0 - 8, door.w + 16, door.h + 8);
    P.globalCompositeOperation = 'source-over';
    if (flat) { const g = P.createLinearGradient(0, door.y0, 0, door.y1); g.addColorStop(0, C.hi); g.addColorStop(1, C.amber); P.fillStyle = g; P.fillRect(door.x0 - 8, door.y0 - 8, door.w + 16, door.h + 8); }
    P.fillStyle = C.ink; P.fill(shape);
    // the door leaf
    if (th < 1.72) {
      P.fillStyle = C.leaf; quad(P, th, -0.02, -0.004, 1, 1); P.fill();
      P.strokeStyle = C.line; P.lineWidth = 7;
      quad(P, th, 0.17, 0.09, 0.83, 0.45); P.stroke(); quad(P, th, 0.17, 0.54, 0.83, 0.91); P.stroke();
    }
  }

  /* ---------- Drawing: the clock of letters ---------- */
  const hourAngle = () => (((Date.now() + IST) / 3600e3) % 12) * 30 * RAD;

  function drawNight(q, now) {
    const field = 1 - soft(span(q, 0.5, 0.8));                       // 1: all light, 0: only the hour's wedge
    const come = out(span(q, 0.34, 0.9)), z = lerp(0.5, 1, come) * dpr, lettersIn = span(q, 0.3, 0.56);
    const aside = soft(span(q, 0.66, 1));
    const cx = (phone ? NW / 2 : lerp(NW / 2, NW * 0.69, aside)) * dpr, cy = NH * (phone ? 0.44 : 0.5) * dpr;
    const W = night.width, H = night.height, big = Math.hypot(W, H), hour = hourAngle();
    const half = lerp(14.5 * RAD, Math.PI, Math.pow(field, 1.4)), rin = rText * 1.03 * z * (1 - Math.pow(field, 3)), rEnd = lerp(rOut * 1.04 * z, big, field);

    N.setTransform(1, 0, 0, 1, 0, 0); N.globalAlpha = 1;
    N.fillStyle = C.night; N.fillRect(0, 0, W, H);

    const spin = (1 - come) * 1.5, t = now / 1000;
    const place = (s) => {
      const r = s.ring, a = s.a + (s.ri ? t * r.turn * TAU + spin * (s.ri % 2 ? 1 : -1) * (0.4 + s.ri * 0.16) : 0);
      s.x = cx + Math.sin(a) * r.r * z; s.y = cy - Math.cos(a) * r.r * z; s.at = a;
      const w = s.sw * z / dpr;
      s.on = s.x > -w && s.x < W + w && s.y > -w && s.y < H + w;
    };
    const put = (atlas, s, alpha) => {
      const e = z / dpr; N.globalAlpha = alpha;
      N.drawImage(atlas, s.sx, s.sy, s.sw, s.sh, s.x - s.ax * e, s.y - s.ay * e, s.sw * e, s.sh * e);
    };
    glyphs.forEach(place);
    if (field < 0.999) {
      for (const s of glyphs) if (s.on) {
        const tw = s.ri > 1 ? 0.55 + 0.45 * Math.sin(t * 0.7 + s.tw) : 1;
        put(atlasNight, s, clamp(s.ring.a * tw * lettersIn * (s.key ? 1 : 1)));
      }
    }
    // the light
    N.save(); N.globalAlpha = 1; N.beginPath();
    if (half >= Math.PI - 0.001) N.rect(0, 0, W, H);
    else { const a = hour - Math.PI / 2; N.arc(cx, cy, rEnd, a - half, a + half); N.arc(cx, cy, Math.max(0.01, rin), a + half, a - half, true); N.closePath(); }
    N.clip();
    const g = N.createRadialGradient(cx, cy, 0, cx, cy, rEnd), hold = lerp(0.62, 1, field);
    g.addColorStop(0, C.hi); g.addColorStop(0.45, C.amber); g.addColorStop(0.62, rgba(C.amber, lerp(0.9, 1, field))); g.addColorStop(1, rgba(C.amber, hold === 1 ? 1 : field));
    N.fillStyle = g; N.fillRect(0, 0, W, H);
    if (lettersIn > 0) for (const s of glyphs) if (s.on) {
      const d = Math.abs(((s.at - hour + Math.PI * 5) % TAU) - Math.PI);
      if (d < half + 0.16) put(atlasLight, s, lettersIn * (s.ri === 0 ? 1 : s.ri === 1 ? 0.88 : lerp(0.72, 0.36, field)));
    }
    N.restore();

    // a thin ring, and the time still to go as an arc up to ஃ
    const ringIn = span(q, 0.72, 0.88);
    if (ringIn > 0) {
      const rr = rText * 1.03 * z, left = nextAt - Date.now();
      N.lineWidth = 1.2 * dpr; N.strokeStyle = C.ivory; N.globalAlpha = 0.2 * ringIn; N.beginPath(); N.arc(cx, cy, rr, 0, TAU); N.stroke();
      if (left > 0 && left < 12 * 3600e3) {
        N.globalAlpha = ringIn; N.strokeStyle = C.amber; N.lineWidth = 3 * dpr; N.beginPath(); N.arc(cx, cy, rr, hour - Math.PI / 2, START - Math.PI / 2 + (START < hour ? TAU : 0)); N.stroke();
      }
    }
    // keep the page's own text readable: calm the letters behind it
    if (aside > 0) {
      const v = phone ? N.createLinearGradient(0, H * 0.62, 0, H * 0.8) : N.createLinearGradient(W * 0.2, 0, W * 0.46, 0);
      v.addColorStop(phone ? 1 : 0, C.night); v.addColorStop(phone ? 0 : 1, rgba(C.night, 0));
      N.globalAlpha = aside; N.fillStyle = v; N.fillRect(0, 0, W, H);
    }
    N.globalAlpha = 1;
    stage.style.setProperty('--cx', cx / dpr + 'px'); stage.style.setProperty('--cy', (flat ? PH : 0) + cy / dpr + 'px');
    stage.style.setProperty('--r', rText + 'px');
  }

  /* ---------- One frame ---------- */
  function where() {
    const y = scrollY - (walk.getBoundingClientRect().top + scrollY);
    shift = clamp(y, 0, lead);
    return flat ? 0 : clamp((y - lead) / T);
  }
  function render(now) {
    const born01 = flat ? 1 : clamp((now - born - 200) / 1500);
    const ajar = 60 * RAD * (1 - Math.pow(1 - born01, 3)) + near * 12 * RAD;
    const wide = lerp(ajar, 98 * RAD, soft(span(p, 0.02, 0.32)));
    const u = span(p, 0.03, 0.56), s = Math.pow(S, lerp(u, soft(u), 0.55));
    const through = p >= 0.575 && !flat;
    paper.style.visibility = through ? 'hidden' : '';
    if (!through) drawPaper(s, wide);
    entry.style.opacity = flat ? '' : String(1 - span(p, 0.005, 0.1));
    entry.classList.toggle('gone', p > 0.09);
    top.style.setProperty('--face', flat ? 1 : span(p, 0.76, 0.9));
    top.style.setProperty('--panel', flat ? 1 : span(p, 0.7, 0.94));
    top.dataset.tone = p < 0.3 || flat ? 'paper' : p < 0.64 ? 'glow' : 'night';
    root.classList.toggle('walking', p > 0.06 && p < 0.7);
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!seen) return;
    goal = where();
    p += (goal - p) * (1 - Math.exp(-dt * 16)); if (Math.abs(goal - p) < 0.0004) p = goal;
    const a0 = aim, n0 = near;
    aim += (aimGoal - aim) * (1 - Math.exp(-dt * 5)); near += (nearGoal - near) * (1 - Math.exp(-dt * 7));
    const opening = now - born < 1750, moved = Math.abs(aim - a0) + Math.abs(near - n0) > 0.0005;
    const dirty = p !== drawn || opening || (p < 0.1 && moved) || shift !== frame.shift;
    if (dirty) { render(now); drawn = p; frame.shift = shift; }
    if (p > 0.29 ? (dirty || now - lastNight > 32) : frame.dawn !== 0) { drawNight(Math.max(p, 0), now); lastNight = now; frame.dawn = p > 0.29 ? 1 : 0; }
    if (dirty || p > 0.29 || goal !== p || (p < 0.1 && (moved || opening))) wake();
  }
  function wake() { if (!raf) { if (performance.now() - last > 100) last = performance.now() - 16; raf = requestAnimationFrame(frame); } }

  function still() { // the unpinned version: two pictures, redrawn once a minute
    p = 0; near = aim = 0; render(performance.now()); drawNight(1, 0);
  }
  function start() { layout(); frame.dawn = -1; if (flat) still(); else wake(); }

  /* ---------- Wiring ---------- */
  colours(); born = performance.now(); layout(); if (flat) still(); else wake();
  addEventListener('scroll', () => { if (!flat) wake(); }, { passive: true });
  let W0 = innerWidth, H0 = stage.offsetHeight, late;
  addEventListener('resize', () => { clearTimeout(late); late = setTimeout(() => {
    if (innerWidth === W0 && !flat && stage.offsetHeight === H0 && innerHeight >= 440) return; // a phone's address bar came or went
    W0 = innerWidth; start(); H0 = stage.offsetHeight;
  }, 90); });
  if (window.ResizeObserver) { // the story of the night arrived
    const boxes = () => [entry.offsetHeight, title.offsetHeight, paper.clientWidth, paper.clientHeight, night.clientWidth, night.clientHeight].join();
    let was = boxes();
    const ro = new ResizeObserver(() => { if (boxes() !== was) { start(); was = boxes(); } });
    [entry, title, paper, night].forEach((e) => ro.observe(e));
  }
  calm.addEventListener && calm.addEventListener('change', start);
  new MutationObserver(() => { colours(); start(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; if (seen && !flat) wake(); }).observe(stage);
  setInterval(() => { if (flat) drawNight(1, 0); }, 60e3);
  document.addEventListener('vv:next', (e) => { nextAt = e.detail.at; if (flat) drawNight(1, 0); });
  // the letters are pre-drawn, so wait for the typeface and draw them again
  if (document.fonts && document.fonts.load) {
    Promise.all([500, 600, 700].map((w) => document.fonts.load(`${w} 24px "Anek Tamil"`, 'அகஃ'))).then(start, () => {});
    document.fonts.ready.then(start);
  }

  const mouse = matchMedia('(hover: hover) and (pointer: fine)');
  entry.addEventListener('pointermove', (e) => {
    if (flat || !mouse.matches) return;
    aimGoal = clamp(e.clientX / innerWidth, 0, 1) * 2 - 1; aimGoal *= -0.6;
    const r = hit.getBoundingClientRect(), d = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
    nearGoal = clamp(1 - d / 260); wake();
  });
  entry.addEventListener('pointerleave', () => { aimGoal = nearGoal = 0; wake(); });

  /* Links to the next meeting walk through the door instead of jumping. */
  let step = 0;
  const halt = () => { cancelAnimationFrame(step); step = 0; ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => removeEventListener(t, halt)); };
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href="#next"]');
    if (!a || flat || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || where() > 0.5) return;
    e.preventDefault(); halt();
    const from = scrollY, to = walk.getBoundingClientRect().top + scrollY + lead + T, t0 = performance.now(), long = 2600;
    const go = (now) => {
      const t = clamp((now - t0) / long), e2 = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      scrollTo({ top: lerp(from, to, e2), behavior: 'instant' });
      if (t < 1) step = requestAnimationFrame(go);
      else { halt(); history.replaceState(null, '', '#next'); $('next').focus({ preventScroll: true }); }
    };
    step = requestAnimationFrame(go);
    setTimeout(() => ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => addEventListener(t, halt, { passive: true })), 0);
  });
  // Tabbing back into the hero brings it into view again
  entry.addEventListener('focusin', () => { if (!flat && where() > 0.04) scrollTo({ top: walk.getBoundingClientRect().top + scrollY, behavior: 'instant' }); });
})();
