/* Reading-slot booking: one reader per Saturday, first come first served.
   Backend: Google Apps Script web app writing to a Google Sheet (see /booking/Code.gs). */
(() => {
  'use strict';
  const API = window.VV_BOOKING_API || 'https://script.google.com/macros/s/AKfycbzKbsVCaUJboXf4-OohgsGNAcIkyzhdxitRV9tjqlIziO64vxk0r4cqnqhrVq9cvYBU/exec';
  const WEEKS = 8;
  const MIN_LEAD = 8 * 3600e3; // stop booking a Saturday 8 hours before (1:30 pm IST)
  const IST = 5.5 * 3600e3;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const list = $('#slots'); if (!list) return;
  const form = $('#bookForm'), submit = $('#bookSubmit'), msg = $('#bookMsg'), note = $('#slotsNote');

  const at = (iso) => new Date(iso + 'T21:30:00+05:30').getTime();
  const fmt = (iso, o) => new Intl.DateTimeFormat('ta-IN', { timeZone: 'Asia/Kolkata', ...o }).format(at(iso));

  // Upcoming Saturdays (IST) that are still open for booking
  function saturdays() {
    const now = Date.now(), ist = new Date(now + IST);
    const base = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
    const out = [];
    for (let i = 0; out.length < WEEKS && i < 70; i++) {
      const d = new Date(base + i * 864e5);
      if (d.getUTCDay() !== 6) continue;
      const iso = d.toISOString().slice(0, 10);
      if (at(iso) - now >= MIN_LEAD) out.push(iso);
    }
    return out;
  }

  let taken = {}; let selected = null; let loaded = false;
  const days = saturdays();

  function render() {
    list.innerHTML = days.map((iso) => {
      const t = taken[iso];
      const state = !loaded ? 'loading' : t ? (t.status === 'blocked' ? 'blocked' : 'taken') : 'free';
      const sub = state === 'loading' ? '<span class="sk"></span>'
        : state === 'free' ? 'காலி'
        : state === 'blocked' ? 'கூட்டம் இல்லை'
        : `@${esc(t.handle)}${t.story ? `<small>${esc(t.story)}</small>` : ''}`;
      const on = selected === iso;
      return `<li><button type="button" class="slot slot-${state}${on ? ' on' : ''}" data-d="${iso}" ${state === 'free' ? '' : 'disabled'} aria-pressed="${on}">
        <span class="slot-day">${fmt(iso, { day: 'numeric' })}</span>
        <span class="slot-mon">${fmt(iso, { month: 'short' })}</span>
        <span class="slot-sub">${sub}</span></button></li>`;
    }).join('');
  }

  function pick(iso) {
    selected = iso;
    $('#bookDate').textContent = fmt(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '\nஇரவு 9:30';
    $('#bookDate').classList.add('chosen');
    submit.disabled = false; msg.textContent = ''; msg.className = 'form-msg';
    render();
    if (matchMedia('(max-width: 55.99em)').matches) $('#bookCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => (sess ? $('#bkStory') : $('#xSignIn')).focus({ preventScroll: true }), 350);
  }

  /* ---------- Sign in with X (OAuth 2.0 + PKCE) ---------- */
  const X_CLIENT_ID = 'SWJKS0xHVDFFNHZRdXFhaGJNOE06MTpjaQ';
  const REDIRECT = location.origin + '/';
  // localStorage survives the new tab / browser that X often returns to on phones
  const store = (() => { try { localStorage.setItem('vvT', '1'); localStorage.removeItem('vvT'); return localStorage; } catch (e) { return sessionStorage; } })();
  const getJ = (k) => { try { return JSON.parse(store.getItem(k) || 'null'); } catch (e) { return null; } };
  let sess = getJ('vvX');
  if (sess && !(sess.exp > Date.now() + 5 * 60e3)) { sess = null; store.removeItem('vvX'); }
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const rand = (n) => b64u(crypto.getRandomValues(new Uint8Array(n)));

  function showWho() {
    const on = !!sess;
    $('#xSignIn').hidden = on; $('#xWho').hidden = !on; $('#xHint').hidden = on;
    $('#xAuth').classList.remove('need');
    if (on) {
      $('#xHandle').textContent = '@' + sess.handle;
      const n = $('#bkName'); if (n && !n.value && sess.name) n.value = sess.name;
    }
  }

  async function signIn() {
    const btn = $('#xSignIn'); btn.classList.add('busy');
    try {
      // state = nonce.verifier.date so the return works even with no stored data
      // (mobile X app may hand back to another browser); the code exchange
      // still needs the server-side client secret.
      const verifier = rand(48), state = [rand(12), verifier, selected || ''].join('.');
      const challenge = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
      const fields = Object.fromEntries(new FormData(form)); delete fields.website;
      store.setItem('vvPkce', JSON.stringify({ verifier, state }));
      store.setItem('vvDraft', JSON.stringify({ selected, fields }));
      const q = new URLSearchParams({ response_type: 'code', client_id: X_CLIENT_ID, redirect_uri: REDIRECT,
        scope: 'users.read tweet.read', state, code_challenge: challenge, code_challenge_method: 'S256' });
      location.assign('https://x.com/i/oauth2/authorize?' + q);
    } catch (err) {
      btn.classList.remove('busy'); say('இந்த உலாவியில் X உள்நுழைவு இயங்கவில்லை. வேறு உலாவியில் முயலுங்கள்.');
    }
  }

  // Back from X: swap the one-time code for a verified handle
  async function finishSignIn() {
    const p = new URLSearchParams(location.search);
    if (!p.has('state') || !(p.has('code') || p.has('error'))) return false;
    const pk = getJ('vvPkce'); store.removeItem('vvPkce');
    history.replaceState(null, '', location.pathname + '#book');
    restoreDraft();
    setTimeout(() => $('#book') && $('#book').scrollIntoView({ block: 'start' }), 50);
    const st = (p.get('state') || '').split('.');
    if (!pendingDate && /^\d{4}-\d{2}-\d{2}$/.test(st[2] || '')) pendingDate = st[2];
    if (p.has('error')) { say('X உள்நுழைவு ரத்து செய்யப்பட்டது.'); return true; }
    const verifier = (pk && pk.state === p.get('state')) ? pk.verifier : st[1];
    if (!verifier || !/^[A-Za-z0-9\-_]{43,128}$/.test(verifier)) { say('உள்நுழைவு காலாவதியானது. மீண்டும் முயலுங்கள்.'); return true; }
    const btn = $('#xSignIn'); btn.classList.add('busy'); say('உங்கள் X கணக்கை உறுதிசெய்கிறோம்…', 'info');
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'auth', code: p.get('code'), verifier, redirect: REDIRECT }) });
      const j = await r.json();
      if (!j.ok) { say(ERR[j.error] || ERR.auth_failed); return true; }
      sess = { handle: j.handle, name: j.name, session: j.session, exp: Date.now() + 115 * 60e3 };
      store.setItem('vvX', JSON.stringify(sess));
      showWho(); say('');
      if (selected) submit.disabled = false;
    } catch (err) { say(ERR.auth_failed); }
    finally { btn.classList.remove('busy'); }
    return true;
  }

  let pendingDate = null;
  function restoreDraft() {
    const d = getJ('vvDraft'); store.removeItem('vvDraft'); if (!d) return;
    Object.entries(d.fields || {}).forEach(([k, v]) => { const el = form.elements[k]; if (el && v) el.value = v; });
    pendingDate = d.selected || null;
  }

  $('#xSignIn').addEventListener('click', signIn);
  $('#xOut').addEventListener('click', () => { sess = null; store.removeItem('vvX'); showWho(); $('#xSignIn').focus(); });

  list.addEventListener('click', (e) => {
    const b = e.target.closest('.slot-free'); if (b) pick(b.dataset.d);
  });

  async function load() {
    if (!API) { loaded = true; render(); note.hidden = false; note.textContent = 'முன்பதிவு விரைவில் திறக்கும்.'; list.querySelectorAll('.slot').forEach((b) => (b.disabled = true)); return; }
    try {
      const r = await fetch(API, { cache: 'no-store' });
      const j = await r.json();
      taken = {}; (j.slots || []).forEach((s) => { taken[s.date] = s; });
      document.dispatchEvent(new CustomEvent('vv:slots', { detail: j.slots || [] })); // the hero shows the booked story
      if (selected && taken[selected]) { selected = null; submit.disabled = true; $('#bookDate').textContent = 'ஒரு காலியான தேதியைத் தேர்ந்தெடுங்கள்'; $('#bookDate').classList.remove('chosen'); }
      loaded = true; note.hidden = true;
    } catch (err) {
      loaded = true; note.hidden = false; note.textContent = 'பதிவான தேதிகளை ஏற்ற முடியவில்லை. பக்கத்தைப் புதுப்பியுங்கள்.';
    }
    render();
    if (pendingDate) { const d = pendingDate; pendingDate = null; if (days.includes(d) && !taken[d]) pick(d); }
    if (!days.some((d) => !taken[d])) { note.hidden = false; note.textContent = 'வரும் எல்லாச் சனிக்கிழமைகளும் பதிவாகிவிட்டன. சில நாட்களில் மீண்டும் பாருங்கள்.'; }
  }

  const ERR = {
    taken: 'இந்தத் தேதி இப்போதுதான் பதிவாகிவிட்டது. வேறு தேதியைத் தேர்ந்தெடுங்கள்.',
    has_booking: 'உங்களுக்கு ஏற்கெனவே ஒரு சனிக்கிழமை பதிவாகியுள்ளது. அது முடிந்த பிறகு மீண்டும் பதிவு செய்யலாம்.',
    too_soon: 'இந்தத் தேதிக்கான முன்பதிவு மூடப்பட்டுவிட்டது.',
    too_far: 'இவ்வளவு தொலைவான தேதியை இப்போது பதிவு செய்ய இயலாது.',
    missing: 'கதையின் பெயரும் எழுத்தாளரும் தேவை.',
    need_x: 'முன்பதிவு செய்ய முதலில் உங்கள் X கணக்கை உறுதிசெய்யுங்கள்.',
    session: 'உங்கள் X உறுதிப்படுத்தல் காலாவதியானது. மீண்டும் உறுதிசெய்யுங்கள்.',
    auth_failed: 'X கணக்கை உறுதிசெய்ய முடியவில்லை. மீண்டும் முயலுங்கள்.',
    auth_credits: 'X உள்நுழைவு தற்போது இயங்கவில்லை. சிறிது நேரம் கழித்து முயலுங்கள்.',
    auth_setup: 'X உள்நுழைவு தற்போது இயங்கவில்லை. சிறிது நேரம் கழித்து முயலுங்கள்.',
  };
  const say = (t, kind) => { msg.textContent = t; msg.className = 'form-msg ' + (kind || 'err'); };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!selected) return say('முதலில் ஒரு தேதியைத் தேர்ந்தெடுங்கள்.');
    const f = Object.fromEntries(new FormData(form));
    if (!sess) { $('#xAuth').classList.add('need'); $('#xSignIn').focus(); return say(ERR.need_x); }
    f.session = sess.session;
    if (!f.story.trim() || !f.author.trim()) { (f.story.trim() ? $('#bkAuthor') : $('#bkStory')).focus(); return say(ERR.missing); }
    if (f.link && !/^https?:\/\/\S+$/i.test(f.link.trim())) { $('#bkLink').focus(); return say('இணைப்பு https:// என்று தொடங்க வேண்டும்.'); }
    f.date = selected;
    submit.disabled = true; submit.classList.add('busy'); say('பதிவு செய்கிறோம்…', 'info');
    try {
      // text/plain keeps this a "simple" request (no CORS preflight) for Apps Script
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(f) });
      const j = await r.json();
      if (!j.ok) {
        say(ERR[j.error] || 'பதிவு செய்ய முடியவில்லை. மீண்டும் முயலுங்கள்.');
        if (j.error === 'taken') load();
        if (j.error === 'session') { sess = null; store.removeItem('vvX'); showWho(); $('#xAuth').classList.add('need'); }
        submit.disabled = false; return;
      }
      f.handle = j.handle || sess.handle;
      done(f);
    } catch (err) {
      say('இணைப்பில் சிக்கல். மீண்டும் முயலுங்கள்.'); submit.disabled = false;
    } finally { submit.classList.remove('busy'); }
  });

  function done(f) {
    taken[f.date] = { date: f.date, handle: f.handle, story: f.story, status: 'booked' };
    const iso = f.date; selected = null; render();
    $('#doneText').innerHTML = `<strong>${esc(fmt(iso, { weekday: 'long', day: 'numeric', month: 'long' }))}</strong>, இரவு 9:30 மணிக்கு <strong>@${esc(f.handle)}</strong> “${esc(f.story)}” வாசிக்கிறீர்கள். நன்றி!`;
    const s = iso.replace(/-/g, '');
    const title = encodeURIComponent('வாசகர் வட்டம் — நான் வாசிக்கிறேன்: ' + f.story);
    $('#doneCal').href = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${s}T160000Z/${s}T173000Z&ctz=Asia/Kolkata&location=${encodeURIComponent('https://x.com/vasagar_vattam')}&details=${encodeURIComponent(f.story + ' · ' + f.author)}`;
    form.hidden = true; const d = $('#bookDone'); d.hidden = false; d.focus();
  }

  $('#bookAgain').addEventListener('click', () => {
    form.reset(); showWho(); form.hidden = false; $('#bookDone').hidden = true; submit.disabled = true;
    $('#bookDate').textContent = 'ஒரு காலியான தேதியைத் தேர்ந்தெடுங்கள்'; $('#bookDate').classList.remove('chosen');
    msg.textContent = '';
  });

  showWho();
  finishSignIn();
  render();
  load();
})();
