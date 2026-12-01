(() => {
  'use strict';
  const EV = (window.VV_EVENTS || []).slice().sort((a, b) => b.n - a.n);
  const $ = (s, r = document) => r.querySelector(s);
  const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = (iso, opts = { day: 'numeric', month: 'long', year: 'numeric' }) =>
    iso ? new Intl.DateTimeFormat('ta-IN', { ...opts, timeZone: 'Asia/Kolkata' }).format(new Date(iso + 'T21:30:00+05:30')) : '';
  const handle = (h) => (h || '').replace(/^@/, '');

  /* ---------- Stats ---------- */
  const latestN = EV.length ? EV[0].n : 0;
  const stats = {
    meetings: latestN,
    readers: new Set(EV.map((e) => (e.reader || '').toLowerCase()).filter(Boolean)).size,
    authors: new Set(EV.map((e) => e.author).filter(Boolean)).size,
    episodes: EV.filter((e) => e.episode).length,
  };
  document.querySelectorAll('[data-stat]').forEach((el) => {
    const target = stats[el.dataset.stat] || 0;
    if (reduceMotion.matches) { el.textContent = target; return; }
    // Critically-damped count-up: fast start, settles without overshoot
    let v = 0, vel = 0, last = performance.now();
    const k = 60, c = 2 * Math.sqrt(k);
    const step = (now) => {
      const dt = Math.min(0.032, (now - last) / 1000); last = now;
      vel += (k * (target - v) - c * vel) * dt; v += vel * dt;
      el.textContent = Math.round(v);
      if (Math.abs(target - v) > 0.4 || Math.abs(vel) > 0.4) requestAnimationFrame(step); else el.textContent = target;
    };
    el.textContent = 0;
    setTimeout(() => requestAnimationFrame((t) => { last = t; step(t); }), 500);
  });

  /* ---------- Next meeting (Saturday 21:30 IST) ---------- */
  const IST = 5.5 * 3600e3;
  function nextMeeting(now = Date.now()) {
    const ist = new Date(now + IST); // wall-clock in IST, read via UTC getters
    const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), 21, 30) - IST);
    let add = (6 - ist.getUTCDay() + 7) % 7;
    let t = d.getTime() + add * 864e5;
    if (t + 2 * 3600e3 < now) t += 7 * 864e5; // past this week's session (allow 2h live window)
    return t;
  }
  const nextAt = nextMeeting();
  $('#nextDate').textContent = new Intl.DateTimeFormat('ta-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' }).format(nextAt);
  const cd = { d: $('[data-cd="d"]'), h: $('[data-cd="h"]'), m: $('[data-cd="m"]'), s: $('[data-cd="s"]') };
  function tick() {
    const ms = nextAt - Date.now();
    if (ms <= 0) { $('#countdown').innerHTML = '<p class="next-date" style="grid-column:1/-1;color:var(--accent)">இப்போது நேரலையில்!</p>'; return; }
    const s = Math.floor(ms / 1000);
    cd.d.textContent = Math.floor(s / 86400); cd.h.textContent = Math.floor(s / 3600) % 24;
    cd.m.textContent = String(Math.floor(s / 60) % 60).padStart(2, '0'); cd.s.textContent = String(s % 60).padStart(2, '0');
    setTimeout(tick, 1000 - (Date.now() % 1000));
  }
  tick();

  /* ---------- Hero: live pill + poster fan ---------- */
  (() => {
    const days = Math.floor((nextAt - Date.now()) / 864e5);
    const when = new Intl.DateTimeFormat('ta-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).format(nextAt);
    const rel = nextAt - Date.now() <= 0 ? 'இப்போது நேரலையில்' : days === 0 ? 'இன்று இரவு 9:30' : days === 1 ? 'நாளை இரவு 9:30' : `${days} நாளில்`;
    const pill = $('#heroNext');
    if (pill) pill.innerHTML = `<span class="pill-label">அடுத்த கூட்டம் · </span>${when} · ${rel}`;

    const fan = $('#fan');
    const ps = EV.filter((e) => e.poster).slice(0, 5);
    if (!fan || !ps.length) return;
    // newest in the middle, older ones fanning out to either side
    const order = [ps[3], ps[1], ps[0], ps[2], ps[4]].filter(Boolean);
    const spread = [-22, -11, 0, 11, 22], lift = [10, 2, 0, 2, 10];
    const offset = Math.floor((5 - order.length) / 2);
    const inner = document.createElement('div'); inner.className = 'fan-inner';
    order.forEach((e, i) => {
      const k = i + offset, d = document.createElement('div');
      d.className = 'card-p';
      d.style.setProperty('--r', spread[k] + 'deg'); d.style.setProperty('--y', lift[k] + 'px'); d.style.setProperty('--d', (-k * 1.3) + 's');
      d.style.transitionDelay = (Math.abs(k - 2) * 90 + 150) + 'ms';
      d.innerHTML = `<img src="${e.poster}" alt="" width="168" height="168" ${k === 2 ? '' : 'loading="lazy"'}>`;
      inner.appendChild(d);
    });
    fan.appendChild(inner);
    fan.classList.add('pre');
    requestAnimationFrame(() => requestAnimationFrame(() => fan.classList.remove('pre')));
    setTimeout(() => fan.querySelectorAll('.card-p').forEach((c) => (c.style.transitionDelay = '0ms')), 1600);

    if (reduceMotion.matches) return;
    // Tilt toward the pointer (desktop) — follows continuously, eases back on leave
    const hero = $('#top');
    hero.addEventListener('pointermove', (ev) => {
      if (ev.pointerType !== 'mouse') return;
      const r = hero.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width - 0.5, y = (ev.clientY - r.top) / r.height - 0.5;
      inner.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 10}deg)`;
    });
    hero.addEventListener('pointerleave', () => { inner.style.transform = ''; });
    // Scroll: the hand opens slightly as you begin to scroll
    let ticking = false;
    addEventListener('scroll', () => {
      if (ticking) return; ticking = true;
      requestAnimationFrame(() => {
        const p = Math.min(1, scrollY / 400);
        fan.style.setProperty('--open', p);
        fan.style.transform = `translateY(${p * -18}px) scale(${1 + p * 0.04})`;
        fan.style.opacity = String(1 - p * 0.6);
        ticking = false;
      });
    }, { passive: true });
  })();

  /* ---------- Latest card ---------- */
  const latest = EV.find((e) => e.poster) || EV[0];
  if (latest) {
    const card = $('#latest');
    if (latest.poster) card.style.setProperty('--art', `url("${new URL(latest.poster, location.href).href}")`);
    card.innerHTML = `
      <div class="latest-bg" aria-hidden="true"></div>
      ${latest.poster ? `<div class="latest-art"><img src="${latest.poster}" alt="${esc(latest.story)} — சுவரொட்டி" loading="lazy" width="720" height="720"></div>` : ''}
      <div class="latest-info">
        <p class="kicker"><span class="dot" aria-hidden="true"></span>சென்ற கூட்டம் · ${latest.n}</p>
        <h3>${esc(latest.story)}</h3>
        <p class="latest-author">${esc(latest.author || '')}</p>
        <ul class="chips">
          ${latest.reader ? `<li>வாசிப்பு ${esc(latest.reader)}</li>` : ''}
          ${latest.date ? `<li>${esc(fmtDate(latest.date, { day: 'numeric', month: 'short', year: 'numeric' }))}</li>` : ''}
          ${latest.length ? `<li>${esc(latest.length)}</li>` : ''}
        </ul>
        <div class="latest-actions">
          ${latest.episode
            ? `<a class="btn btn-primary" href="https://open.spotify.com/episode/${latest.episode}" target="_blank" rel="noopener"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>கேளுங்கள்</a>`
            : (latest.post ? `<a class="btn btn-primary" href="${esc(latest.post)}" target="_blank" rel="noopener">X பதிவு</a>` : '')}
          <button class="btn btn-glass" type="button" data-open>விவரங்கள்</button>
        </div>
      </div>`;
    card.removeAttribute('role'); card.removeAttribute('tabindex'); card.removeAttribute('aria-label');
    card.querySelector('[data-open]').addEventListener('click', (e) => openSheet(latest, e.currentTarget));
    card.querySelector('.latest-art')?.addEventListener('click', (e) => openSheet(latest, e.currentTarget));
  }

  /* ---------- Poster rail ---------- */
  const rail = $('#rail');
  EV.filter((e) => e.poster).forEach((e) => {
    const li = document.createElement('li');
    li.innerHTML = `<button class="poster" type="button">
        <div class="art"><img src="${e.poster}" alt="${esc(e.story)} — சுவரொட்டி" loading="lazy" width="300" height="300"></div>
        <div class="cap"><b>${esc(e.story)}</b><span>கூட்டம் ${e.n} · ${esc(e.author || '')}</span></div>
      </button>`;
    li.firstElementChild.addEventListener('click', (ev) => openSheet(e, ev.currentTarget));
    rail.appendChild(li);
  });
  document.querySelectorAll('[data-rail]').forEach((b) => b.addEventListener('click', () => {
    const w = rail.querySelector('li')?.getBoundingClientRect().width || 280;
    rail.scrollBy({ left: Number(b.dataset.rail) * (w + 18) * 2, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  }));

  /* ---------- Archive ---------- */
  const list = $('#archiveList');
  let filter = 'all', query = '';
  function renderArchive() {
    const q = query.trim().toLowerCase();
    const rows = EV.filter((e) => (filter === 'all' || e.episode) &&
      (!q || [e.story, e.author, e.reader, e.type, String(e.n)].join(' ').toLowerCase().includes(q)));
    list.innerHTML = '';
    const groups = new Map();
    for (const e of rows) {
      const y = e.date ? e.date.slice(0, 4) : '—';
      if (!groups.has(y)) groups.set(y, []);
      groups.get(y).push(e);
    }
    for (const [y, items] of groups) {
      const g = document.createElement('li');
      g.className = 'group';
      g.innerHTML = `<h3 class="year">${y === '—' ? 'தேதி இல்லாதவை' : y}<small>${items.length} கூட்டங்கள்</small></h3><ol class="group-list"></ol>`;
      const ol = g.querySelector('ol');
      for (const e of items) {
        const li = document.createElement('li');
        li.className = 'row'; li.tabIndex = 0; li.setAttribute('role', 'button');
        li.setAttribute('aria-label', `கூட்டம் ${e.n}: ${e.story}`);
        const hue = (e.n * 47) % 360;
        const odd = e.type && e.type !== 'சிறுகதை வாசிப்பு' ? `<span class="tag">${esc(e.type.replace(' வாசிப்பு', ''))}</span>` : '';
        li.innerHTML = `
          <span class="thumb" style="--h:${hue}">${e.poster ? `<img src="${e.poster}" alt="" loading="lazy" width="56" height="56">` : `<span>${e.n}</span>`}</span>
          <span class="t">
            <b>${esc(e.story)}${odd}</b>
            <span class="sub">${esc(e.author || '')}</span>
            <span class="sub2">#${e.n}${e.reader ? ' · ' + esc(e.reader) : ''}${e.date ? ' · ' + esc(fmtDate(e.date, { day: 'numeric', month: 'short' })) : ''}</span>
          </span>
          ${e.episode
            ? `<button class="play" type="button" aria-label="${esc(e.story)} — இங்கேயே கேளுங்கள்"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg></button>`
            : `<span class="chev" aria-hidden="true">›</span>`}`;
        li.querySelector('.play')?.addEventListener('click', (ev) => { ev.stopPropagation(); openSheet(e, ev.currentTarget, { autoplay: true }); });
        li.addEventListener('click', () => openSheet(e, li));
        li.addEventListener('keydown', (k) => { if (k.target === li && (k.key === 'Enter' || k.key === ' ')) { k.preventDefault(); openSheet(e, li); } });
        ol.appendChild(li);
      }
      list.appendChild(g);
    }
    $('#emptyMsg').hidden = rows.length > 0;
  }
  $('#q').addEventListener('input', (e) => { query = e.target.value; renderArchive(); });
  document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.seg button').forEach((x) => x.classList.toggle('on', x === b));
    filter = b.dataset.f; renderArchive();
  }));
  renderArchive();

  /* ---------- Testimonials ---------- */
  (() => {
    const box = $('#voices-list'); const T = window.VV_TESTIMONIALS || [];
    if (!box) return;
    if (!T.length) { $('#voices').hidden = true; return; }
    const card = (t, featured) => `
      <figure class="voice${featured ? ' voice-featured' : ''}">
        <svg class="qmark" viewBox="0 0 48 36" aria-hidden="true"><path d="M0 36V22C0 9.5 6.4 2.2 19.2 0l2 5.3C14 7.4 10.5 11.6 10.2 18H19v18H0Zm28 0V22C28 9.5 34.4 2.2 47.2 0l2 5.3C42 7.4 38.5 11.6 38.2 18H47v18H28Z"/></svg>
        <blockquote>${esc(t.quote)}</blockquote>
        <figcaption>
          ${t.avatar ? `<img src="${t.avatar}" alt="" width="56" height="56" loading="lazy">` : `<span class="ini">${esc((t.name || '?').slice(0, 1))}</span>`}
          <span class="who"><b>${esc(t.name)}</b><span>${esc(t.role || '')}${t.meeting ? ` · கூட்டம் ${t.meeting}` : ''}</span></span>
          ${t.link ? `<a class="src" href="${esc(t.link)}" target="_blank" rel="noopener" aria-label="${esc(t.name)} — X பதிவு">${esc(t.handle || 'X')} <span aria-hidden="true">↗</span></a>` : ''}
        </figcaption>
      </figure>`;
    box.innerHTML = T.map((t, i) => card(t, i === 0)).join('') + `
      <a class="voice voice-cta" href="https://x.com/vasagar_vattam/status/2078888465870270969" target="_blank" rel="noopener">
        <svg class="cta-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="M14.5 7.5l3 3"/></svg>
        <b>உங்கள் அனுபவத்தையும் பகிருங்கள்</b>
        <span>ஒரு கூட்டம் உங்களைத் தொட்டதா? குழுவில் எழுதுங்கள் — இங்கே இடம்பெறலாம்.</span>
        <span class="cta-go">குழுவில் எழுத <span aria-hidden="true">→</span></span>
      </a>`;
    box.dataset.count = String(T.length);
  })();

  /* ---------- Spring (damping ratio + response, Apple-style) ---------- */
  function spring({ from, to, velocity = 0, damping = 1, response = 0.4, onUpdate, onDone }) {
    const k = Math.pow((2 * Math.PI) / response, 2);
    const c = 4 * Math.PI * damping / response;
    let x = from, v = velocity, last = performance.now(), raf;
    const frame = (now) => {
      const dt = Math.min(0.064, (now - last) / 1000); last = now;
      const steps = Math.ceil(dt / 0.004);
      for (let i = 0; i < steps; i++) { const h = dt / steps; v += (-k * (x - to) - c * v) * h; x += v * h; }
      onUpdate(x);
      if (Math.abs(x - to) < 0.3 && Math.abs(v) < 5) { onUpdate(to); onDone && onDone(); return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return { stop: () => cancelAnimationFrame(raf), get value() { return x; }, get velocity() { return v; } };
  }
  const project = (v, rate = 0.998) => (v / 1000) * rate / (1 - rate);

  /* ---------- Sheet ---------- */
  const sheet = $('#sheet'), scrim = $('#scrim'), body = $('#sheetBody');
  let y = 0, anim = null, opener = null, open = false;
  const H = () => sheet.getBoundingClientRect().height + 40;
  const apply = (val) => {
    y = val;
    sheet.style.transform = `translate(-50%, ${Math.max(val, -20)}px)`;
    scrim.style.opacity = String(Math.max(0, Math.min(1, 1 - val / H())));
  };
  function animateTo(target, velocity = 0, damping = 1, done) {
    anim && anim.stop();
    if (reduceMotion.matches) {
      sheet.style.transition = 'opacity .2s'; apply(target); done && done(); return;
    }
    anim = spring({ from: y, to: target, velocity, damping, response: 0.38, onUpdate: apply, onDone: done });
  }


  /* ---------- Spotify player (iFrame API, so we can start playback from our own button) ---------- */
  let spotifyAPI = null, spotifyReady = null, controller = null;
  function loadSpotifyAPI() {
    if (spotifyReady) return spotifyReady;
    spotifyReady = new Promise((resolve) => {
      window.onSpotifyIframeApiReady = (api) => { spotifyAPI = api; resolve(api); };
      const sc = document.createElement('script');
      sc.src = 'https://open.spotify.com/embed/iframe-api/v1'; sc.async = true;
      sc.onerror = () => resolve(null);
      document.head.appendChild(sc);
    });
    return spotifyReady;
  }
  function plainIframe(el, id) {
    el.outerHTML = `<iframe title="Spotify" src="https://open.spotify.com/embed/episode/${id}?utm_source=generator${isDark() ? '&theme=0' : ''}" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>`;
  }
  function destroyPlayer() {
    if (controller) { try { controller.pause(); controller.destroy(); } catch (_) {} controller = null; }
  }
  async function mountPlayer(e, autoplay) {
    destroyPlayer();
    const el = document.getElementById('spotifyPlayer');
    if (!el) return;
    const api = await loadSpotifyAPI();
    const target = document.getElementById('spotifyPlayer');
    if (!target) return; // sheet closed meanwhile
    if (!api) { plainIframe(target, e.episode); return; }
    api.createController(target, { uri: `spotify:episode:${e.episode}`, width: '100%', height: 152, ...(isDark() ? { theme: 'dark' } : {}) }, (c) => {
      controller = c;
      if (!autoplay) return;
      let started = false;
      c.addListener('playback_update', (ev) => { if (ev?.data && !ev.data.isPaused) { started = true; const h = document.getElementById('playerHint'); if (h) h.hidden = true; } });
      c.addListener('ready', () => { try { c.play(); } catch (_) {} });
      // Some phones block playback that doesn't start from a tap inside the player: show a hint.
      setTimeout(() => { if (!started) { const h = document.getElementById('playerHint'); if (h) h.hidden = false; } }, 3500);
    });
  }

  function openSheet(e, src, opts = {}) {
    opener = src || document.activeElement;
    const reader = handle(e.reader);
    body.innerHTML = `
      ${e.poster ? `<div class="sheet-art"><img src="${e.poster}" alt=""></div>` : ''}
      <p class="kicker">கூட்டம் ${e.n} · ${esc(e.type || 'வாசிப்பு')}</p>
      <h3 id="sheetTitle">${esc(e.story)}</h3>
      <dl>
        ${e.author ? `<dt>எழுத்தாளர்</dt><dd>${esc(e.author)}</dd>` : ''}
        ${reader ? `<dt>வாசிப்பவர்</dt><dd><a href="https://x.com/${encodeURIComponent(reader)}" target="_blank" rel="noopener">@${esc(reader)}</a></dd>` : ''}
        ${e.date ? `<dt>நாள்</dt><dd>${esc(fmtDate(e.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</dd>` : ''}
        ${e.length ? `<dt>நீளம்</dt><dd>${esc(e.length)}</dd>` : ''}
      </dl>
      <div class="links">
        ${e.storyLink ? `<a class="btn btn-glass" href="${esc(e.storyLink)}" target="_blank" rel="noopener">கதையை வாசிக்க</a>` : ''}
        ${e.post ? `<a class="btn btn-glass" href="${esc(e.post)}" target="_blank" rel="noopener">X அறிவிப்பு</a>` : ''}
      </div>
      ${e.episode ? `<div class="player"><div id="spotifyPlayer"></div><p class="player-hint" id="playerHint" hidden>இசைக்க, பிளேயரில் உள்ள Play-ஐ அழுத்துங்கள்.</p></div>` : ''}`;
    if (e.episode) mountPlayer(e, !!opts.autoplay);
    sheet.hidden = false; scrim.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    if (!open) apply(H());
    open = true;
    requestAnimationFrame(() => animateTo(0));
    setTimeout(() => $('#sheetClose').focus({ preventScroll: true }), 50);
  }
  function closeSheet(velocity = 0) {
    if (!open) return;
    open = false;
    destroyPlayer();
    animateTo(H(), velocity, 1, () => {
      if (open) return;
      sheet.hidden = true; scrim.hidden = true; destroyPlayer(); body.innerHTML = '';
      document.documentElement.style.overflow = '';
      opener && opener.focus && opener.focus({ preventScroll: true });
    });
  }
  $('#sheetClose').addEventListener('click', () => closeSheet());
  scrim.addEventListener('click', () => closeSheet());
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) closeSheet(); });

  // Drag to dismiss: 1:1 tracking, grab offset, rubber-band above, velocity handoff + projection
  let drag = null;
  const rubber = (o, d, c = 0.55) => (o * d * c) / (d + c * Math.abs(o));
  sheet.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a, button, iframe, input')) return;
    const inBody = e.target.closest('.sheet-body');
    if (inBody && inBody.scrollTop > 0) return;
    anim && anim.stop();
    drag = { id: e.pointerId, startY: e.clientY, base: y, hist: [{ t: e.timeStamp, y: e.clientY }], live: false };
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.startY;
    if (!drag.live) { if (Math.abs(dy) < 8) return; drag.live = true; sheet.setPointerCapture(e.pointerId); }
    let next = drag.base + dy;
    if (next < 0) next = rubber(next, H());
    apply(next);
    drag.hist.push({ t: e.timeStamp, y: e.clientY });
    if (drag.hist.length > 6) drag.hist.shift();
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.live) return;
    const a = d.hist[0], b = d.hist[d.hist.length - 1];
    const vel = b.t > a.t ? ((b.y - a.y) / (b.t - a.t)) * 1000 : 0; // px/s
    const projected = y + project(vel);
    if (projected > H() * 0.45) closeSheet(vel); else animateTo(0, vel, vel < -50 ? 0.8 : 1);
  };
  sheet.addEventListener('pointerup', endDrag);
  sheet.addEventListener('pointercancel', endDrag);

  // Simple focus trap
  sheet.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...sheet.querySelectorAll('a, button, iframe')].filter((el) => !el.hidden);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });

  /* ---------- Nav: hide on scroll down, show on up; active section ---------- */
  const nav = $('#nav'), menu = $('#menu'), menuBtn = $('#menuBtn');
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const cy = scrollY;
    if (!nav.classList.contains('open')) {
      nav.classList.toggle('hide', cy > 400 && cy > lastY + 4);
      if (cy < lastY - 4) nav.classList.remove('hide');
    }
    lastY = cy;
  }, { passive: true });
  const links = [...document.querySelectorAll('.nav-links a, .menu a:not(.btn)')];
  const io = new IntersectionObserver((ents) => ents.forEach((en) => {
    if (en.isIntersecting) links.forEach((l) => l.classList.toggle('on', l.getAttribute('href') === '#' + en.target.id));
  }), { rootMargin: '-45% 0px -50% 0px' });
  ['next', 'posters', 'listen', 'archive', 'join'].forEach((id) => { const s = document.getElementById(id); s && io.observe(s); });

  /* ---------- Mobile menu ---------- */
  function setMenu(openIt) {
    nav.classList.toggle('open', openIt);
    menu.hidden = !openIt;
    menuBtn.setAttribute('aria-expanded', String(openIt));
    menuBtn.setAttribute('aria-label', openIt ? 'பட்டியை மூடு' : 'பட்டி');
    if (openIt) { nav.classList.remove('hide'); menu.querySelector('a')?.focus({ preventScroll: true }); }
  }
  menuBtn.addEventListener('click', () => setMenu(menu.hidden));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); } });
  document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !e.target.closest('#menu, #menuBtn')) setMenu(false); });
  matchMedia('(min-width: 64em)').addEventListener('change', (m) => { if (m.matches) setMenu(false); });

  /* ---------- Theme toggle (light default, remembered) ---------- */
  const themeBtn = $('#themeToggle');
  function applyTheme(dark, save) {
    const root = document.documentElement;
    root.classList.add('theme-anim');
    if (dark) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    $('#themeColor')?.setAttribute('content', dark ? '#0c0b0a' : '#faf7f1');
    themeBtn.setAttribute('aria-pressed', String(dark));
    themeBtn.setAttribute('aria-label', dark ? 'வெளிர் பயன்முறைக்கு மாற்று' : 'இருண்ட பயன்முறைக்கு மாற்று');
    if (save) { try { localStorage.setItem('vv-theme', dark ? 'dark' : 'light'); } catch (_) {} }
    const show = $('#showEmbed');
    if (show) { const u = new URL(show.src); if (dark) u.searchParams.set('theme', '0'); else u.searchParams.delete('theme'); if (u.href !== show.src) show.src = u.href; }
  }
  applyTheme(isDark(), false);
  themeBtn.addEventListener('click', () => applyTheme(!isDark(), true));

  /* ---------- Reveal ---------- */
  const rv = new IntersectionObserver((ents) => ents.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); rv.unobserve(en.target); } }), { threshold: 0.1 });
  document.querySelectorAll('.reveal').forEach((el, i) => { el.style.transitionDelay = `${i * 70}ms`; rv.observe(el); });
})();
