/* வாசகர் வட்டம்: everything behind the front door.
   scene.js draws the walk-in at the top, booking.js runs the booking form. */
(() => {
  'use strict';
  const EV = (window.VV_EVENTS || []).slice().sort((a, b) => b.n - a.n), WAVES = window.VV_VOICES || {};
  const root = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const isDark = () => root.getAttribute('data-theme') === 'dark';
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), soft = (t) => t * t * (3 - 2 * t);
  const TAU = Math.PI * 2, IST = 5.5 * 3600e3;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const day = (t, opts) => new Intl.DateTimeFormat('ta-IN', { ...opts, timeZone: 'Asia/Kolkata' }).format(t);
  const fmtDate = (iso, opts) => iso ? day(new Date(iso + 'T21:30:00+05:30'), opts) : '';
  const handle = (h) => (h || '').replace(/^@/, '');
  const PLAY = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11.5-7z"/></svg>';

  /* One loop for everything that follows the scroll: all reading first, then all writing. */
  const parts = [];
  let queued = 0;
  const poke = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; const vh = innerHeight; parts.map((f) => f(vh)).forEach((w) => w && w()); }); };
  addEventListener('scroll', poke, { passive: true });
  addEventListener('resize', poke);
  const whenSeen = (el, fn, opts) => { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); } }, opts); io.observe(el); };

  /* ---------- How loud each recording is, in 240 steps (voices.js) ---------- */
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const wave = (n) => WAVES[n] ? Array.from(WAVES[n], (c) => ABC.indexOf(c) / 63)
    : Array.from({ length: 240 }, (_, i) => 0.36 + 0.2 * Math.sin(i * 0.21 + n) * Math.sin(i * 0.047 + n * 2) + 0.1 * Math.sin(i * 1.7 + n)); // not measured yet
  const thin = (v, m) => Array.from({ length: m }, (_, i) => { const a = v.slice(Math.floor(i * v.length / m), Math.floor((i + 1) * v.length / m)); return a.reduce((x, y) => x + y, 0) / a.length; });

  /* ---------- Next meeting: Saturday 21:30, Indian time ---------- */
  function nextMeeting(now = Date.now()) {
    const ist = new Date(now + IST); // Indian wall clock, read through the UTC getters
    const today = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), 21, 30) - IST;
    let t = today + ((6 - ist.getUTCDay() + 7) % 7) * 864e5;
    if (t + 2 * 3600e3 < now) t += 7 * 864e5; // this week's meeting is over (two hours count as live)
    return t;
  }
  let nextAt = 0, slots = [];
  const cd = Object.fromEntries($$('[data-cd]').map((e) => [e.dataset.cd, e])), clock = $('#countdown'), clockHTML = [...clock.children];
  function setNext() {
    nextAt = nextMeeting();
    $('#nextDate').textContent = day(nextAt, { weekday: 'long', day: 'numeric', month: 'long' });
    clock.replaceChildren(...clockHTML);
    document.dispatchEvent(new CustomEvent('vv:next', { detail: { at: nextAt } }));
    tonight();
  }
  function tick() {
    const ms = nextAt - Date.now();
    if (ms < -2 * 3600e3) setNext();
    else if (ms <= 0) { if (clock.firstElementChild.className !== 'on-air') { clock.innerHTML = '<p class="on-air">இப்போது நேரலையில்!</p>'; tonight(); } } else {
      const s = Math.floor(ms / 1000), two = (n) => String(n).padStart(2, '0');
      cd.d.textContent = Math.floor(s / 86400); cd.h.textContent = Math.floor(s / 3600) % 24; cd.m.textContent = two(Math.floor(s / 60) % 60); cd.s.textContent = two(s % 60);
      if (s % 60 === 0) tonight();
    }
    setTimeout(tick, 1000 - (Date.now() % 1000));
  }
  /* The story of the night, in the light at the door and in the middle of the clock. */
  function tonight() {
    const now = Date.now(), dayNo = (t) => Math.floor((t + IST) / 864e5), days = dayNo(nextAt) - dayNo(now);
    const near = now >= nextAt ? 'இப்போது நேரலையில்' : days === 0 ? 'இன்று இரவு 9:30' : days === 1 ? 'நாளை இரவு 9:30' : '';
    const date = day(nextAt, { weekday: 'long', day: 'numeric', month: 'long' }), iso = new Date(nextAt + IST).toISOString().slice(0, 10);
    const b = slots.find((s) => s.date === iso && s.story);
    const text = b ? [near || `${date} · இரவு 9:30`, b.story, `${b.author || ''}\nவாசிப்பு @${handle(b.handle)}`]
      : ['அடுத்த கூட்டம்', near || date, near ? 'X Spaces' : 'இரவு 9:30 · X Spaces'];
    [['#heroNext', '#faceWhen'], ['#heroStory', '#faceStory'], ['#heroBy', '#faceBy']].forEach((ids, i) => ids.forEach((id) => { const e = $(id); if (e.textContent !== text[i]) { e.textContent = text[i]; e.hidden = !text[i]; } }));
    fit($('#heroStory'), 1, 0.55); fit($('#faceStory'), 0.27, 0.12, 0.8);
  }
  /* Tamil words can be long: step the size down until the widest one fits its column. */
  function fit(el, from, to, tall) {
    const box = el.parentElement.clientWidth;
    for (let k = from; k >= to; k -= from / 24) {
      el.style.setProperty('--k', k.toFixed(3));
      if (el.scrollWidth <= el.clientWidth + 1 && (!tall || el.offsetHeight <= box * tall * 0.62)) break;
    }
  }
  document.addEventListener('vv:slots', (e) => { slots = e.detail; tonight(); });
  setNext(); tick();
  if (document.fonts) document.fonts.ready.then(tonight);
  addEventListener('resize', () => { clearTimeout(fit.t); fit.t = setTimeout(tonight, 160); });

  /* ---------- Booking: the doors open when you reach them; the chosen one lights the form ---------- */
  (() => {
    const list = $('#slots'), card = $('#bookCard'), street = list.closest('.street'), done = $('#bookDone'), spill = $('#spill');
    let seen = false, was = null, byHand = false;
    const open = () => {
      if (!seen || list.classList.contains('lit') || !list.querySelector('.slot:not(.slot-loading)')) return;
      requestAnimationFrame(() => requestAnimationFrame(() => { list.classList.add('lit'); setTimeout(() => list.classList.add('done'), 1700); }));
    };
    // The chosen door's light: a strip as wide as the door runs past its label, then spreads over the page below.
    const beam = $('path', spill), px = (n) => Math.round(n * 10) / 10;
    let x0 = 0, x1 = 0, g = 0, raf = 0; // the strip's edges, and how far the light has come (0 to 1)
    const place = () => {
      const on = list.querySelector('.slot.on'); if (!on) return null;
      const s = street.getBoundingClientRect(), b = on.parentElement.getBoundingClientRect(), top = $('.slot-sub', on).getBoundingClientRect().top;
      return { l: b.left - s.left, r: b.right - s.left, w: s.width, h: s.bottom - top + 1, c: b.bottom - top };
    };
    const pour = (t) => {
      const h = t.h * g, c = Math.min(t.c, h), m = c + (h - c) * 0.7, L = x0 * (1 - g), R = x1 + (t.w - x1) * g;
      spill.style.height = px(t.h) + 'px';
      beam.setAttribute('d', `M${px(x0)} 0H${px(x1)}V${px(c)}C${px(x1)} ${px(m)} ${px(x1 + (R - x1) * 0.3)} ${px(h)} ${px(R)} ${px(h)}H${px(L)}C${px(x0 + (L - x0) * 0.3)} ${px(h)} ${px(x0)} ${px(m)} ${px(x0)} ${px(c)}Z`);
    };
    const aim = (move) => {
      const t = place(); cancelAnimationFrame(raf); if (!t || !t.w) return;
      if (!move || calm.matches) { x0 = t.l; x1 = t.r; g = 1; pour(t); return; }
      if (!g) { x0 = t.l; x1 = t.r; }
      const a = x0, b = x1, s = g, from = performance.now();
      const run = (now) => {
        const p = clamp((now - from) / 650), e = 1 - Math.pow(1 - p, 3);
        x0 = a + (t.l - a) * e; x1 = b + (t.r - b) * e; g = s + (1 - s) * e; pour(t);
        if (p < 1) raf = requestAnimationFrame(run);
      };
      raf = requestAnimationFrame(run);
    };
    const sync = () => {
      const on = list.querySelector('.slot.on'), d = on ? on.dataset.d : null;
      open();
      street.classList.toggle('chosen', !!on);
      card.classList.toggle('lit', !!on || !done.hidden);
      if (!d) g = 0;
      if (d && d !== was) {
        requestAnimationFrame(() => aim(true));
        // bring the whole form into view, but leave the lower part of the doors on a low screen
        const c = card.getBoundingClientRect(), dy = Math.min(c.bottom - innerHeight + 24, c.top - innerHeight * 0.4);
        if (byHand && innerWidth >= 896 && dy > 0) scrollBy({ top: dy, behavior: calm.matches ? 'auto' : 'smooth' });
      }
      was = d; byHand = false;
    };
    list.addEventListener('click', () => { byHand = true; }, true);
    new MutationObserver(sync).observe(list, { childList: true });
    new MutationObserver(sync).observe(done, { attributes: true, attributeFilter: ['hidden'] });
    whenSeen(list, () => { seen = true; open(); }, { rootMargin: '0px 0px -22% 0px' });
    new ResizeObserver(() => aim()).observe(list);
  })();

  /* ---------- Posters: a wall that curves around you ---------- */
  (() => {
    const rail = $('#rail'), wall = $('#posters'), light = $('#wallLight'), items = [];
    EV.filter((e) => e.poster).forEach((e) => {
      const li = document.createElement('li');
      li.innerHTML = `<button class="poster" type="button" aria-label="${esc(e.story)}: விவரங்கள்"><img src="${e.poster}"${e.posterLg ? ` srcset="${e.poster} 720w, ${e.posterLg} 1200w" sizes="(min-width: 48em) 33rem, 80vw"` : ''} alt="" width="720" height="720" loading="lazy" decoding="async" draggable="false"></button>
        <div class="cap"><div><h3>${esc(e.story)}</h3><p>கூட்டம் ${e.n} · ${esc(e.author || '')}</p></div><div class="cap-go">${e.episode ? `<button class="btn btn-primary" type="button" data-play>${PLAY}கேளுங்கள்</button>` : ''}<button class="btn" type="button" data-more>விவரங்கள்</button></div></div>`;
      const i = items.length;
      $('.poster', li).addEventListener('click', (ev) => { if (i === mid) openSheet(e, ev.currentTarget); else go(i); });
      $('[data-more]', li).addEventListener('click', (ev) => openSheet(e, ev.currentTarget));
      const play = $('[data-play]', li); if (play) play.addEventListener('click', () => openSheet(e, play, { autoplay: true }));
      li.addEventListener('focusin', () => { if (li.matches(':focus-within') && root.dataset.keys) go(i); });
      const img = $('img', li); img.addEventListener('load', () => { tint(i); });
      rail.appendChild(li); items.push({ li, img, x: 0, c: '' });
    });
    if (!items.length) { $('#posters').hidden = true; return; }
    let mid = 0, half = 0, step = 1, wait = 0;
    const measure = () => { half = rail.clientWidth / 2; items.forEach((it) => { it.x = it.li.offsetLeft + it.li.offsetWidth / 2; }); step = items[1] ? items[1].x - items[0].x : 1; bend(); };
    const bend = () => {
      wait = 0; const c = rail.scrollLeft + half; let best = 1e9, m = 0; wall.style.setProperty('--s', Math.round(rail.scrollLeft));
      items.forEach((it, i) => {
        const d = clamp((it.x - c) / step, -2, 2), a = Math.min(1, Math.abs(d));
        it.li.style.setProperty('--d', d.toFixed(3)); it.li.style.setProperty('--a', a.toFixed(3));
        if (Math.abs(d) < best) { best = Math.abs(d); m = i; }
      });
      if (m !== mid) { mid = m; tint(m); }
    };
    // the poster in front of you lights the wall: its strongest colour, read from a tiny copy
    function tint(i) {
      const it = items[i]; if (!it || i !== mid || !it.img.complete || !it.img.naturalWidth) return;
      if (!it.c) {
        try {
          const cv = document.createElement('canvas'), n = 14; cv.width = cv.height = n;
          const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(it.img, 0, 0, n, n);
          const p = g.getImageData(0, 0, n, n).data; let r = 0, v = 0, b = 0, w = 0;
          for (let k = 0; k < p.length; k += 4) { const hi = Math.max(p[k], p[k + 1], p[k + 2]), lo = Math.min(p[k], p[k + 1], p[k + 2]), q = Math.pow((hi - lo) / 255, 1.5) + 0.004; r += p[k] * q; v += p[k + 1] * q; b += p[k + 2] * q; w += q; }
          const s = 215 / Math.max(r / w, v / w, b / w, 60); it.c = `rgb(${[r, v, b].map((x) => Math.round(Math.min(255, (x / w) * s))).join(',')})`;
        } catch (_) { it.c = '#f7a927'; }
      }
      light.style.setProperty('--c', it.c);
    }
    const spot = (i) => items[i].x - half;
    const go = (i) => rail.scrollTo({ left: spot(clamp(i, 0, items.length - 1)), behavior: calm.matches ? 'auto' : 'smooth' });
    rail.addEventListener('scroll', () => { if (!wait) wait = requestAnimationFrame(bend); }, { passive: true });
    $$('[data-rail]').forEach((b) => b.addEventListener('click', () => go(mid + Number(b.dataset.rail))));
    rail.addEventListener('keydown', (e) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); go(mid + k); } });
    addEventListener('resize', measure); measure(); if (document.fonts) document.fonts.ready.then(measure);

    // a mouse can pull the wall along
    let grab = null;
    rail.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0) grab = { x: e.clientX, from: rail.scrollLeft, t: e.timeStamp, last: e.clientX, v: 0, live: false }; });
    addEventListener('pointermove', (e) => {
      if (!grab) return;
      const dx = e.clientX - grab.x;
      if (!grab.live) { if (Math.abs(dx) < 7) return; grab.live = true; rail.classList.add('drag'); }
      grab.v = 0.7 * grab.v + 0.3 * ((e.clientX - grab.last) / Math.max(1, e.timeStamp - grab.t)); grab.last = e.clientX; grab.t = e.timeStamp;
      rail.scrollLeft = grab.from - dx;
    });
    const drop = () => {
      const d = grab; grab = null; if (!d || !d.live) return;
      const aimX = rail.scrollLeft - d.v * 260 + half; let i = 0; items.forEach((it, k) => { if (Math.abs(it.x - aimX) < Math.abs(items[i].x - aimX)) i = k; });
      go(i); setTimeout(() => rail.classList.remove('drag'), calm.matches ? 0 : 520);
    };
    addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
    rail.addEventListener('click', (e) => { if (rail.classList.contains('drag')) { e.preventDefault(); e.stopPropagation(); } }, true);
  })();
  addEventListener('keydown', () => { root.dataset.keys = '1'; }); addEventListener('pointerdown', () => { delete root.dataset.keys; });

  /* ---------- Spotify's player (their iFrame API, so our own buttons can start it) ---------- */
  let api = null;
  const spotify = () => api || (api = new Promise((resolve) => {
    window.onSpotifyIframeApiReady = resolve;
    const s = document.createElement('script'); s.src = 'https://open.spotify.com/embed/iframe-api/v1'; s.async = true; s.onerror = () => resolve(null);
    document.head.appendChild(s);
  }));
  const plainPlayer = (el, id, dark) => { el.outerHTML = `<iframe title="Spotify" src="https://open.spotify.com/embed/episode/${id}?utm_source=generator${dark ? '&theme=0' : ''}" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>`; };

  /* ---------- Listen: a recording as a ring, clockwise from the top ---------- */
  const ring = (() => {
    const box = $('#ring'), cv = $('#ringCanvas'), g = cv.getContext('2d'), btn = $('#ringPlay'), hint = $('#ringHint'), prints = $('#prints');
    const eps = EV.filter((e) => e.episode), quiet = { pause() {} };
    if (!eps.length || !g) { $('#listen').hidden = true; return quiet; }
    const n = 240, shown = new Array(n).fill(0);
    let now = eps[0], goal = wave(now.n), ctl = null, asked = false, plain = false, want = false, heard = false, playing = false, pos = 0, dur = 0, at = 0, seen = false, raf = 0, last = 0, hintT = 0;

    const label = () => {
      $('#nowTitle').textContent = now.story;
      $('#nowMeta').innerHTML = [`கூட்டம் ${now.n}`, now.author, now.reader && `வாசிப்பு @${handle(now.reader)}`, now.length].filter(Boolean).map((t) => `<span>${esc(t)}</span>`).join('');
      $$('.print', prints).forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.n) === now.n)));
    };
    const place = () => (playing ? Math.min(dur, pos + performance.now() - at) : pos);

    function draw(t) {
      const W = cv.width, c = W / 2, r0 = W * 0.305, len = W * 0.185, frac = dur ? place() / dur : 0;
      const sweep = playing || calm.matches ? -9 : ((t / 9000) % 1) * n;
      g.clearRect(0, 0, W, W); g.lineCap = 'butt';
      const paths = [new Path2D(), new Path2D(), new Path2D()];
      for (let i = 0; i < n; i++) {
        let far = Math.abs(i - sweep); far = Math.min(far, n - far);
        const near = Math.exp(-(far * far) / 60), v = shown[i] * (1 + near * 0.1), a = ((i + 0.5) / n) * TAU - Math.PI / 2, x = Math.cos(a), y = Math.sin(a);
        const p = paths[frac > 0 && i / n <= frac ? 1 : near > 0.35 ? 2 : 0], r1 = r0 - len * 0.2 * v, r2 = r0 + len * (0.04 + 0.96 * v);
        p.moveTo(c + x * r1, c + y * r1); p.lineTo(c + x * r2, c + y * r2);
      }
      g.lineWidth = Math.max(1, ((TAU * r0) / n) * 0.5);
      g.strokeStyle = 'rgba(238,245,227,.62)'; g.stroke(paths[0]); g.strokeStyle = '#ffe2a6'; g.stroke(paths[2]); g.strokeStyle = '#f7a927'; g.stroke(paths[1]);
      if (frac > 0) { // where we are now
        const a = frac * TAU - Math.PI / 2; g.strokeStyle = '#ffc95c'; g.lineWidth *= 2.4; g.beginPath(); g.moveTo(c + Math.cos(a) * r0 * 0.86, c + Math.sin(a) * r0 * 0.86); g.lineTo(c + Math.cos(a) * (r0 + len), c + Math.sin(a) * (r0 + len)); g.stroke();
      }
    }
    function frame(t) {
      raf = 0; if (!seen) return;
      const k = calm.matches ? 1 : 1 - Math.exp(-Math.min(0.05, (t - last) / 1000) * 5); let moving = false;
      for (let i = 0; i < n; i++) { const d = goal[i] - shown[i]; if (Math.abs(d) > 0.002) { shown[i] += d * k; moving = true; } }
      if (t - last > (moving ? 0 : 30) || !last) { draw(t); last = t; }
      if (moving || playing || !calm.matches) wake();
    }
    const wake = () => { if (!raf && seen) raf = requestAnimationFrame(frame); };
    const size = () => { const w = Math.round(box.clientWidth * Math.min(2, devicePixelRatio || 1)); if (cv.width !== w) { cv.width = cv.height = w; } last = 0; wake(); };
    addEventListener('resize', size); size();
    new IntersectionObserver((e) => { seen = e[0].isIntersecting; if (seen) { last = 0; wake(); } }).observe(box);

    const state = (on) => { playing = on; box.classList.toggle('playing', on); btn.setAttribute('aria-label', on ? 'இடைநிறுத்து' : 'கேளுங்கள்'); wake(); };
    function update({ data }) {
      if (!data || (data.playingURI && !data.playingURI.endsWith(now.episode))) return;
      if (!data.isPaused) { heard = true; hint.hidden = true; }
      if (data.duration > 0) { dur = data.duration; pos = data.position || 0; at = performance.now(); }
      box.classList.toggle('can-seek', heard && dur > 0);
      if (playing !== !data.isPaused) state(!data.isPaused); else wake();
    }
    async function load() { // only when the section comes near
      if (asked) return; asked = true;
      const a = await spotify(), slot = $('#ringPlayer');
      if (!a) { plain = true; plainPlayer(slot, now.episode, true); return; }
      a.createController(slot, { uri: `spotify:episode:${now.episode}`, width: '100%', height: 152, theme: 'dark' }, (c) => {
        ctl = c; c.addListener('playback_update', update);
        c.addListener('ready', () => { if (want) { want = false; start(); } });
      });
    }
    function start() {
      clearTimeout(hintT); hintT = setTimeout(() => { if (!playing) hint.hidden = false; }, 3500); // some phones only allow a tap inside the player
      if (plain) { hint.hidden = false; return; }
      if (!ctl) { want = true; load(); return; }
      try { heard ? ctl.resume() : ctl.play(); } catch (_) {}
    }
    function pick(e, go) {
      if (e !== now) {
        now = e; goal = wave(e.n); heard = false; pos = dur = 0; state(false); box.classList.remove('can-seek'); label();
        if (ctl) { try { (ctl.loadEntity || ctl.loadUri).call(ctl, `spotify:episode:${e.episode}`); } catch (_) {} } else if (plain) plainPlayer($('#ringEmbed iframe'), e.episode, true);
      }
      if (go) start();
    }
    btn.addEventListener('click', () => { if (playing && ctl) ctl.pause(); else start(); });
    cv.addEventListener('click', (e) => {
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, far = Math.hypot(x, y) / r.width;
      if (far < 0.2 || far > 0.52) return;
      if (!heard || !ctl || !dur) { start(); return; }
      const t = (((Math.atan2(y, x) + Math.PI / 2 + TAU) % TAU) / TAU) * dur; pos = t; at = performance.now(); ctl.seek(t / 1000); if (!playing) ctl.resume(); wake();
    });

    prints.innerHTML = eps.map((e) => {
      const v = thin(wave(e.n), 44);
      const d = v.map((q, i) => { const a = (i / 44) * TAU - Math.PI / 2, r = 21.5 + q * 10; return `M${(32 + Math.cos(a) * 19.5).toFixed(1)} ${(32 + Math.sin(a) * 19.5).toFixed(1)}L${(32 + Math.cos(a) * r).toFixed(1)} ${(32 + Math.sin(a) * r).toFixed(1)}`; }).join('');
      return `<li><button class="print" type="button" data-n="${e.n}" aria-pressed="false" title="${esc(e.story)}" aria-label="கூட்டம் ${e.n}: ${esc(e.story)}"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="${d}"/></svg><span>${e.n}</span></button></li>`;
    }).join('');
    prints.addEventListener('click', (ev) => {
      const b = ev.target.closest('.print'); if (!b) return;
      pick(eps.find((e) => e.n === Number(b.dataset.n)), true);
      if (box.getBoundingClientRect().top < -box.offsetHeight * 0.3) box.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
    });
    label();
    whenSeen($('#listen'), load, { rootMargin: '700px 0px' });
    return { pause() { want = false; clearTimeout(hintT); if (ctl && playing) { try { ctl.pause(); } catch (_) {} } } };
  })();

  /* ---------- Dawn: the door of daylight ---------- */
  const dawn = $('#dawn');
  parts.push((vh) => { const o = calm.matches ? 1 : soft(clamp((vh * 0.96 - dawn.getBoundingClientRect().top) / (vh * 0.68))); return () => { dawn.style.setProperty('--o', o.toFixed(4)); dawn.classList.toggle('open', o === 1); }; });

  /* ---------- Archive ---------- */
  (() => {
    const list = $('#archiveList'), more = $('#moreBtn'), input = $('#q'), tools = $$('.seg button');
    let only = 'all', all = false;
    const facts = {
      meetings: EV.length ? EV[0].n : 0,
      readers: new Set(EV.map((e) => (e.reader || '').toLowerCase()).filter(Boolean)).size,
      authors: new Set(EV.map((e) => e.author).filter(Boolean)).size,
      episodes: EV.filter((e) => e.episode).length,
    };
    $$('[data-stat]').forEach((el) => {
      const to = facts[el.dataset.stat] || 0; el.textContent = to;
      if (!calm.matches) whenSeen(el, () => { // counts up fast, then settles
        let t0 = 0; el.textContent = 0;
        const step = (t) => { t0 = t0 || t; const k = clamp((t - t0) / 1200); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 4))); if (k < 1) requestAnimationFrame(step); };
        requestAnimationFrame(step);
      });
    });

    const many = (n) => `${n} ${n === 1 ? 'கூட்டம்' : 'கூட்டங்கள்'}`;
    const strip = (n) => `<svg viewBox="0 0 240 30" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="${thin(wave(n), 80).map((q, i) => { const h = 1 + q * 13; return `M${i * 3 + 1.5} ${(15 - h).toFixed(1)}V${(15 + h).toFixed(1)}`; }).join('')}"/></svg>`;
    function row(e) {
      const li = document.createElement('li'), other = e.type && e.type !== 'சிறுகதை வாசிப்பு' ? `<span class="tag">${esc(e.type.replace(' வாசிப்பு', ''))}</span>` : '';
      li.className = 'row' + (e.episode ? ' has-ep' : '');
      li.innerHTML = `<button class="row-main" type="button"><span class="row-n">${e.n}</span><span class="row-t"><b>${esc(e.story)}${other}</b><span>${esc(e.author || '')}</span></span>
          <span class="row-wave${e.episode ? '' : ' none'}" aria-hidden="true">${e.episode ? strip(e.n) : ''}</span>
          <span class="row-r">${[e.reader && `<i>${esc(e.reader)}</i>`, e.date && `<i>${esc(fmtDate(e.date, { day: 'numeric', month: 'long' }))}</i>`].filter(Boolean).join(' ')}</span></button>
        ${e.episode ? `<button class="row-play" type="button" aria-label="${esc(e.story)} — இங்கேயே கேளுங்கள்">${PLAY}</button>` : ''}`;
      $('.row-main', li).addEventListener('click', (ev) => openSheet(e, ev.currentTarget));
      const p = $('.row-play', li); if (p) p.addEventListener('click', () => openSheet(e, p, { autoplay: true }));
      return li;
    }
    function render() {
      const q = input.value.trim().toLowerCase();
      const rows = EV.filter((e) => (only === 'all' || e.episode) && (!q || [e.story, e.author, e.reader, e.type, e.n].join(' ').toLowerCase().includes(q)));
      const cut = all || q || only !== 'all' ? rows.length : innerWidth < 992 ? 8 : 12, years = new Map();
      rows.forEach((e, i) => { const y = e.date ? e.date.slice(0, 4) : ''; if (!years.has(y)) years.set(y, { total: 0, items: [] }); const g = years.get(y); g.total++; if (i < cut) g.items.push(e); });
      list.replaceChildren(...[...years].filter(([, g]) => g.items.length).map(([y, g]) => {
        const li = document.createElement('li'); li.className = 'group';
        li.innerHTML = `<h3 class="year">${y || 'தேதி இல்லாதவை'}<small>${many(g.total)}</small></h3><ol></ol>`;
        $('ol', li).append(...g.items.map(row)); return li;
      }));
      const rest = rows.length - cut;
      more.hidden = rest <= 0; more.textContent = `இன்னும் ${many(rest)}`;
      $('#emptyMsg').hidden = rows.length > 0;
      poke();
    }
    more.addEventListener('click', () => { const seen = $$('.row', list).length; all = true; render(); const next = $$('.row-main', list)[seen]; if (next) next.focus({ preventScroll: true }); });
    input.addEventListener('input', render);
    tools.forEach((b) => b.addEventListener('click', () => { only = b.dataset.f; tools.forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }); render(); }));
    render();
  })();

  /* ---------- Readers' words: they light up as you read ---------- */
  (() => {
    const box = $('#voices-list'), T = window.VV_TESTIMONIALS || [];
    if (!T.length) { $('#voices').hidden = true; return; }
    box.innerHTML = T.map((t) => `<figure class="voice"><blockquote>${esc(t.quote).split(/\s+/).map((w) => `<span>${w}</span>`).join(' ')}</blockquote>
        <figcaption>${t.avatar ? `<img src="${esc(t.avatar)}" alt="" width="64" height="64" loading="lazy">` : `<span class="ini">${esc((t.name || '?').slice(0, 1))}</span>`}
          <span class="who"><b>${esc(t.name)}</b><span>${esc(t.role || '')}${t.meeting ? ` · கூட்டம் ${t.meeting}` : ''}</span></span>
          ${t.link ? `<a class="src" href="${esc(t.link)}" target="_blank" rel="noopener" aria-label="${esc(t.name)} — X பதிவு">${esc(t.handle || 'X')} <span aria-hidden="true">↗</span></a>` : ''}</figcaption></figure>`).join('') + `
      <a class="voice-cta" href="https://x.com/vasagar_vattam/status/2078888465870270969" target="_blank" rel="noopener"><b>உங்கள் அனுபவத்தையும் பகிருங்கள்</b>
        <span>ஒரு கூட்டம் உங்களைத் தொட்டதா? குழுவில் எழுதுங்கள் — இங்கே இடம்பெறலாம்.</span><span class="cta-go">குழுவில் எழுத <span aria-hidden="true">→</span></span></a>`;
    $$('blockquote', box).forEach((q) => {
      const words = $$('span', q); let was = -1;
      parts.push((vh) => {
        if (calm.matches) return was === 1 ? null : () => { was = 1; words.forEach((w) => w.style.setProperty('--k', 1)); };
        const r = q.getBoundingClientRect(), t = clamp((vh * 0.86 - r.top) / (r.height + vh * 0.3)); if (t === was) return null; was = t;
        return () => words.forEach((w, i) => w.style.setProperty('--k', clamp(t * (words.length + 5) - i, 0, 5) / 5));
      });
    });
  })();

  /* ---------- The circle: everyone who has read, and one open seat ---------- */
  (() => {
    const svg = $('#names'), seat = $('#seat'), circle = $('#circle'), who = [...new Map(EV.filter((e) => e.reader).map((e) => ['@' + handle(e.reader).toLowerCase(), '@' + handle(e.reader)])).values()];
    const gctx = document.createElement('canvas').getContext('2d'); let mode = '';
    function draw() {
      const small = circle.clientWidth < 460, f = small ? 31 : 25, R = small ? [381, 336, 291] : [377, 327], free = 135, seatGap = small ? 56 : 44;
      gctx.font = `600 ${f}px "Anek Tamil", sans-serif`;
      const w = who.map((h) => gctx.measureText(h).width), room = R.map((r) => (r * TAU * (360 - seatGap)) / 360), total = room.reduce((a, b) => a + b, 0), names = w.reduce((a, b) => a + b, 0);
      const rows = R.map(() => []), used = R.map(() => 0); // fill the rings in proportion to their length
      who.forEach((h, i) => { let k = 0, best = Infinity; R.forEach((_, j) => { const load = (used[j] + w[i]) / room[j]; if (load < best) { best = load; k = j; } }); rows[k].push(i); used[k] += w[i]; });
      let html = '';
      rows.forEach((row, k) => {
        const r = R[k], gap = ((room[k] - used[k]) / row.length / r) * (180 / Math.PI); let a = free + seatGap / 2 + gap / 2;
        row.forEach((i) => {
          const span = (w[i] / r) * (180 / Math.PI), m = (a + span / 2) % 360, low = m > 90 && m < 270, rr = low ? r + f * 0.36 : r - f * 0.36;
          const P = (deg) => { const q = ((deg - 90) * Math.PI) / 180; return `${(400 + Math.cos(q) * rr).toFixed(1)} ${(400 + Math.sin(q) * rr).toFixed(1)}`; }, pad = 4;
          html += `<path id="nm${i}" fill="none" d="${low ? `M${P(a + span + pad)}A${rr} ${rr} 0 0 0 ${P(a - pad)}` : `M${P(a - pad)}A${rr} ${rr} 0 0 1 ${P(a + span + pad)}`}"/><text style="font-size:${f}px"><textPath href="#nm${i}" startOffset="50%" text-anchor="middle">${esc(who[i])}</textPath></text>`;
          a += span + gap;
        });
      });
      svg.innerHTML = `<g>${html}</g>`; mode = small + '';
      const rs = R[small ? 1 : 0] - (small ? 0 : 25), q = ((free - 90) * Math.PI) / 180;
      seat.style.cssText = `left:${50 + (Math.cos(q) * rs) / 8}%;top:${50 + (Math.sin(q) * rs) / 8}%;transform:translate(-50%,-50%) rotate(${free - 180}deg)`;
    }
    draw(); if (document.fonts) document.fonts.load('600 25px "Anek Tamil"', '@a').then(draw, () => {});
    addEventListener('resize', () => { if (String(circle.clientWidth < 460) !== mode) draw(); });
    parts.push((vh) => { if (calm.matches) return null; const r = circle.getBoundingClientRect(); if (r.top > vh || r.bottom < 0) return null; const t = clamp((vh - r.top) / (vh * 0.75)); return () => svg.style.setProperty('--turn', (-70 * Math.pow(1 - t, 2)).toFixed(2) + 'deg'); });
  })();

  /* ---------- Detail sheet: springs, drag to dismiss ---------- */
  function spring({ from, to, velocity = 0, damping = 1, response = 0.4, onUpdate, onDone }) {
    const k = Math.pow(TAU / response, 2), c = (2 * TAU * damping) / response;
    let x = from, v = velocity, last = performance.now(), raf;
    const frame = (t) => {
      const dt = Math.min(0.064, (t - last) / 1000), n = Math.ceil(dt / 0.004); last = t;
      for (let i = 0; i < n; i++) { const h = dt / n; v += (-k * (x - to) - c * v) * h; x += v * h; }
      if (Math.abs(x - to) < 0.3 && Math.abs(v) < 5) { onUpdate(to); if (onDone) onDone(); return; }
      onUpdate(x); raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return { stop: () => cancelAnimationFrame(raf) };
  }
  const sheet = $('#sheet'), scrim = $('#scrim'), body = $('#sheetBody');
  let y = 0, anim = null, opener = null, open = false, player = null, ticket = 0;
  const H = () => sheet.offsetHeight + 48;
  const apply = (v) => { y = v; sheet.style.transform = `translate(-50%, ${Math.max(v, -20)}px)`; scrim.style.opacity = String(clamp(1 - v / H())); };
  function slide(to, velocity = 0, damping = 1, done) {
    if (anim) anim.stop();
    if (calm.matches) { apply(to); if (done) done(); return; }
    anim = spring({ from: y, to, velocity, damping, response: 0.38, onUpdate: apply, onDone: done });
  }
  function dropPlayer() { ticket++; if (player) { try { player.pause(); player.destroy(); } catch (_) {} player = null; } }
  async function mountPlayer(e, autoplay) {
    dropPlayer(); const mine = ticket, a = await spotify(), el = $('#spotifyPlayer');
    if (!el || mine !== ticket) return; // closed or changed meanwhile
    if (!a) { plainPlayer(el, e.episode, isDark()); return; }
    a.createController(el, { uri: `spotify:episode:${e.episode}`, width: '100%', height: 152, ...(isDark() ? { theme: 'dark' } : {}) }, (c) => {
      if (mine !== ticket) { try { c.destroy(); } catch (_) {} return; }
      player = c; if (!autoplay) return;
      let started = false; const tell = (on) => { const h = $('#playerHint'); if (h) h.hidden = !on; };
      c.addListener('playback_update', (ev) => { if (ev && ev.data && !ev.data.isPaused) { started = true; tell(false); } });
      c.addListener('ready', () => { try { c.play(); } catch (_) {} });
      setTimeout(() => { if (!started && mine === ticket) tell(true); }, 3500); // some phones only allow a tap inside the player
    });
  }
  function openSheet(e, src, opts = {}) {
    opener = src || document.activeElement; ring.pause();
    const reader = handle(e.reader);
    body.innerHTML = `
      <div class="sheet-head">${e.poster ? `<img src="${e.poster}" alt="" width="720" height="720">` : ''}<div><p class="kicker">கூட்டம் ${e.n} · ${esc(e.type || 'வாசிப்பு')}</p><h3 id="sheetTitle">${esc(e.story)}</h3></div></div>
      ${e.episode ? '<div class="player"><div class="player-box"><div id="spotifyPlayer"></div></div><p class="player-hint" id="playerHint" hidden>இசைக்க, பிளேயரில் உள்ள Play-ஐ அழுத்துங்கள்.</p></div>' : ''}
      <dl>${e.author ? `<dt>எழுத்தாளர்</dt><dd>${esc(e.author)}</dd>` : ''}${reader ? `<dt>வாசிப்பவர்</dt><dd><a href="https://x.com/${encodeURIComponent(reader)}" target="_blank" rel="noopener">@${esc(reader)}</a></dd>` : ''}
        ${e.date ? `<dt>நாள்</dt><dd>${esc(fmtDate(e.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</dd>` : ''}${e.length ? `<dt>நீளம்</dt><dd>${esc(e.length)}</dd>` : ''}</dl>
      <div class="links">${e.storyLink ? `<a class="btn btn-primary" href="${esc(e.storyLink)}" target="_blank" rel="noopener">கதையை வாசிக்க</a>` : ''}${e.post ? `<a class="btn" href="${esc(e.post)}" target="_blank" rel="noopener">X அறிவிப்பு</a>` : ''}</div>`;
    body.scrollTop = 0;
    if (e.episode) mountPlayer(e, !!opts.autoplay);
    sheet.hidden = scrim.hidden = false; root.classList.add('still');
    if (!open) apply(H());
    open = true; requestAnimationFrame(() => slide(0));
    setTimeout(() => $('#sheetClose').focus({ preventScroll: true }), 50);
  }
  function closeSheet(velocity = 0) {
    if (!open) return;
    open = false; dropPlayer();
    slide(H(), velocity, 1, () => {
      if (open) return;
      sheet.hidden = scrim.hidden = true; body.innerHTML = ''; root.classList.remove('still');
      if (opener && opener.focus) opener.focus({ preventScroll: true });
    });
  }
  $('#sheetClose').addEventListener('click', () => closeSheet());
  scrim.addEventListener('click', () => closeSheet());
  let drag = null;
  sheet.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button, iframe, input') || (body.contains(e.target) && body.scrollTop > 0)) return;
    if (anim) anim.stop();
    drag = { id: e.pointerId, start: e.clientY, base: y, hist: [{ t: e.timeStamp, y: e.clientY }], live: false };
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.start;
    if (!drag.live) { if (Math.abs(dy) < 8) return; drag.live = true; sheet.setPointerCapture(e.pointerId); }
    const to = drag.base + dy, h = H(); apply(to < 0 ? (to * h * 0.55) / (h + 0.55 * Math.abs(to)) : to);
    drag.hist.push({ t: e.timeStamp, y: e.clientY }); if (drag.hist.length > 6) drag.hist.shift();
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; if (!d.live) { if (y !== 0 && open) slide(0); return; }
    const a = d.hist[0], b = d.hist[d.hist.length - 1], v = b.t > a.t && e.timeStamp - b.t < 90 ? ((b.y - a.y) / (b.t - a.t)) * 1000 : 0; // px per second
    if (y + v * 0.499 > H() * 0.45) closeSheet(v); else slide(0, v, v < -50 ? 0.8 : 1);
  };
  sheet.addEventListener('pointerup', release); sheet.addEventListener('pointercancel', release);
  sheet.addEventListener('keydown', (e) => { // keep the focus inside
    if (e.key !== 'Tab') return;
    const f = $$('a, button, iframe', sheet).filter((x) => !x.hidden), first = f[0], end = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); end.focus(); } else if (!e.shiftKey && document.activeElement === end) { e.preventDefault(); first.focus(); }
  });

  /* ---------- Nav: takes the colour of the scene below it, steps aside on the way down ---------- */
  const nav = $('#nav'), menu = $('#menu'), menuBtn = $('#menuBtn'), stage = $('#stage'), walk = $('#walk'), top = $('#top');
  const toned = $$('main [data-tone], .foot[data-tone], #top'), links = $$('.nav-links a, .menu a'), places = ['#next', '#book', '#posters', '#listen', '#archive', '#join'].map((id) => [id, id === '#next' ? $('.next') : $(id)]);
  let lastY = scrollY;
  parts.push((vh) => {
    const line = nav.offsetHeight / 2, sy = scrollY, flat = root.classList.contains('flat');
    let scene = top; toned.forEach((s) => { if (s.offsetParent !== null && s.getBoundingClientRect().top <= line) scene = s; });
    const atTop = scene === top, end = walk.getBoundingClientRect().bottom;
    const tone = atTop && flat ? ($('#night').getBoundingClientRect().top <= line ? 'night' : 'paper') : scene.dataset.tone;
    const solid = flat ? sy > 8 : end < stage.offsetHeight - 8, door = atTop && tone === 'paper' && $('#title').getBoundingClientRect().bottom > line;
    let here = ''; places.forEach(([id, el]) => { if (el && el.getBoundingClientRect().top <= vh * 0.45) here = id; });
    if (atTop && !flat && end > stage.offsetHeight + vh * 0.7) here = '';
    const hide = !nav.classList.contains('open') && sy > 400 && (sy > lastY + 4 || (nav.classList.contains('hide') && sy >= lastY - 4)); lastY = sy;
    return () => {
      nav.dataset.tone = tone; nav.classList.toggle('solid', solid); nav.classList.toggle('at-door', door); nav.classList.toggle('hide', hide);
      links.forEach((l) => l.classList.toggle('on', l.getAttribute('href') === here));
    };
  });
  new MutationObserver(poke).observe(top, { attributes: true, attributeFilter: ['data-tone'] });
  nav.addEventListener('focusin', () => nav.classList.remove('hide'));

  function setMenu(on) {
    nav.classList.toggle('open', on); menu.hidden = !on; root.classList.toggle('still', on);
    menuBtn.setAttribute('aria-expanded', String(on)); menuBtn.setAttribute('aria-label', on ? 'பட்டியை மூடு' : 'பட்டி');
    if (on) { nav.classList.remove('hide'); $('a', menu).focus({ preventScroll: true }); }
  }
  menuBtn.addEventListener('click', () => setMenu(menu.hidden));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  menu.addEventListener('keydown', (e) => { if (e.key === 'Tab' && !e.shiftKey && e.target === menu.lastElementChild) { e.preventDefault(); menuBtn.focus(); } });
  addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (open) closeSheet(); else if (!menu.hidden) { setMenu(false); menuBtn.focus(); } });
  matchMedia('(min-width: 62em)').addEventListener('change', (m) => { if (m.matches && !menu.hidden) setMenu(false); });

  /* ---------- Light or dark: light by default, remembered ---------- */
  const themeBtn = $('#themeToggle');
  function applyTheme(dark, save) {
    if (dark) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    $('#themeColor').setAttribute('content', dark ? '#0d1613' : '#f1f6e6');
    themeBtn.setAttribute('aria-pressed', String(dark)); themeBtn.setAttribute('aria-label', dark ? 'வெளிர் பயன்முறைக்கு மாற்று' : 'இருண்ட பயன்முறைக்கு மாற்று');
    if (save) { try { localStorage.setItem('vv-theme', dark ? 'dark' : 'light'); } catch (_) {} }
  }
  applyTheme(isDark(), false);
  themeBtn.addEventListener('click', () => {
    const swap = () => { root.classList.add('swap'); applyTheme(!isDark(), true); }, rest = () => root.classList.remove('swap');
    if (document.startViewTransition && !calm.matches) document.startViewTransition(swap).ready.then(rest, rest); // the new light sweeps in like a door
    else { swap(); requestAnimationFrame(() => requestAnimationFrame(rest)); }
  });

  calm.addEventListener('change', poke);
  poke();
})();
