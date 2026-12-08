/**
 * வாசகர் வட்டம் — reading slot bookings (Google Apps Script web app).
 * Bound to the "Vasagar Vattam — Reading bookings" Google Sheet.
 * Deploy: Web app, execute as me, access: anyone.
 *
 * Readers verify their X account with "Sign in with X" (OAuth 2.0 + PKCE).
 * The browser gets a code from X, this script swaps it for the reader's
 * X username, and returns a signed session that the booking must carry.
 * The handle is never taken from the form, so it cannot be faked.
 *
 * Script properties (Project Settings > Script properties):
 *   X_CLIENT_SECRET  OAuth 2.0 client secret of the X app "Vasagar Vattam"
 *   SESSION_KEY      created automatically on first use
 *
 * Sheet "Bookings" columns:
 *   Saturday | Handle | Name | Type | Story | Author | Link | Note | Booked at | Status | X ID
 * Status: booked (default) | cancelled (frees the slot) | blocked (no meeting that week)
 * You can add or edit rows by hand; the website reads them live.
 */
const SHEET = 'Bookings';
const HEAD = ['Saturday', 'Handle', 'Name', 'Type', 'Story', 'Author', 'Link', 'Note', 'Booked at', 'Status', 'X ID'];
const TZ = 'Asia/Kolkata';
const MAX_WEEKS = 12;
const NOTIFY = true; // email the sheet owner on each booking
const X_CLIENT_ID = 'SWJKS0xHVDFFNHZRdXFhaGJNOE06MTpjaQ';
const REDIRECTS = ['https://vasagar.in/', 'http://localhost:8765/'];
const SESSION_HOURS = 2;

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET);
    sh.appendRow(HEAD);
    sh.setFrozenRows(1);
    sh.getRange('A:A').setNumberFormat('@');
  }
  if (sh.getRange(1, HEAD.length).getValue() !== HEAD[HEAD.length - 1]) {
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]);
  }
  sh.getRange(1, 1, 1, HEAD.length).setFontWeight('bold');
  return sh;
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function day_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  return String(v || '').trim();
}

function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }

function active_() {
  const vals = sheet_().getDataRange().getValues().slice(1);
  const t = today_();
  return vals
    .map((r) => ({ date: day_(r[0]), handle: String(r[1] || '').replace(/^@/, ''), type: String(r[3] || ''),
      story: String(r[4] || ''), author: String(r[5] || ''), status: String(r[9] || 'booked').toLowerCase().trim(),
      xid: String(r[10] || '') }))
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date >= t && r.status !== 'cancelled');
}

// Public list: only what is shown on the site (no names, links, notes or ids).
function doGet() {
  return out_({ ok: true, slots: active_().map((r) => ({ date: r.date, handle: r.handle, type: r.type,
    story: r.story, author: r.author, status: r.status })) });
}

function clean_(s, max) {
  s = String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
  return /^[=+\-@]/.test(s) ? "'" + s : s; // no spreadsheet formulas
}

/* ---------- signed sessions ---------- */
function key_() {
  const p = PropertiesService.getScriptProperties();
  let k = p.getProperty('SESSION_KEY');
  if (!k) { k = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('SESSION_KEY', k); }
  return k;
}
function b64_(bytesOrStr) { return Utilities.base64EncodeWebSafe(bytesOrStr).replace(/=+$/, ''); }
function sign_(payload) { return b64_(Utilities.computeHmacSha256Signature(payload, key_())); }

function makeSession_(u) {
  const payload = b64_(JSON.stringify({ h: u.username, n: u.name, id: u.id, exp: Date.now() + SESSION_HOURS * 3600e3 }));
  return payload + '.' + sign_(payload);
}

function readSession_(tok) {
  const parts = String(tok || '').split('.');
  if (parts.length !== 2) return null;
  const want = sign_(parts[0]);
  if (want.length !== parts[1].length) return null;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ parts[1].charCodeAt(i);
  if (diff) return null;
  let s;
  try { s = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0] + '==='.slice((parts[0].length + 3) % 4))).getDataAsString()); }
  catch (err) { return null; }
  if (!s || !s.h || !(s.exp > Date.now())) return null;
  return s;
}

/* ---------- Sign in with X ---------- */
function auth_(d) {
  const code = String(d.code || ''), verifier = String(d.verifier || ''), redirect = String(d.redirect || '');
  if (!code || !/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier) || REDIRECTS.indexOf(redirect) < 0)
    return out_({ ok: false, error: 'auth_failed' });
  const secret = PropertiesService.getScriptProperties().getProperty('X_CLIENT_SECRET');
  if (!secret) return out_({ ok: false, error: 'auth_setup' });

  const tr = UrlFetchApp.fetch('https://api.x.com/2/oauth2/token', {
    method: 'post', muteHttpExceptions: true,
    headers: { Authorization: 'Basic ' + Utilities.base64Encode(X_CLIENT_ID + ':' + secret) },
    payload: { grant_type: 'authorization_code', code: code, redirect_uri: redirect, code_verifier: verifier, client_id: X_CLIENT_ID },
  });
  let tok;
  try { tok = JSON.parse(tr.getContentText()); } catch (err) { tok = {}; }
  if (tr.getResponseCode() !== 200 || !tok.access_token) {
    console.warn('token ' + tr.getResponseCode() + ' ' + tr.getContentText().slice(0, 300));
    return out_({ ok: false, error: 'auth_failed' });
  }

  const ur = UrlFetchApp.fetch('https://api.x.com/2/users/me', {
    muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + tok.access_token },
  });
  // We only need the username once: give the access back to the reader right away.
  try {
    UrlFetchApp.fetch('https://api.x.com/2/oauth2/revoke', {
      method: 'post', muteHttpExceptions: true,
      headers: { Authorization: 'Basic ' + Utilities.base64Encode(X_CLIENT_ID + ':' + secret) },
      payload: { token: tok.access_token, token_type_hint: 'access_token', client_id: X_CLIENT_ID },
    });
  } catch (err) {}

  let me;
  try { me = JSON.parse(ur.getContentText()); } catch (err) { me = {}; }
  const u = me && me.data;
  if (ur.getResponseCode() !== 200 || !u || !u.username) {
    console.warn('users/me ' + ur.getResponseCode() + ' ' + ur.getContentText().slice(0, 300));
    return out_({ ok: false, error: ur.getResponseCode() === 402 ? 'auth_credits' : 'auth_failed' });
  }
  return out_({ ok: true, handle: u.username, name: u.name || '', session: makeSession_(u) });
}

/* ---------- booking ---------- */
function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad_request' }); }
  if (d.action === 'auth') return auth_(d);
  if (d.website) return out_({ ok: true }); // honeypot: bots fill hidden field

  const s = readSession_(d.session);
  if (!s) return out_({ ok: false, error: 'session' });
  const handle = String(s.h);

  const date = String(d.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return out_({ ok: false, error: 'bad_date' });
  const when = new Date(date + 'T21:30:00+05:30');
  if (new Date(date + 'T12:00:00Z').getUTCDay() !== 6) return out_({ ok: false, error: 'not_saturday' });
  const now = Date.now();
  if (when.getTime() - now < 48 * 3600e3) return out_({ ok: false, error: 'too_soon' });
  if (when.getTime() - now > MAX_WEEKS * 7 * 864e5) return out_({ ok: false, error: 'too_far' });
  if (!String(d.story || '').trim() || !String(d.author || '').trim()) return out_({ ok: false, error: 'missing' });

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const act = active_();
    if (act.some((r) => r.date === date)) return out_({ ok: false, error: 'taken' });
    if (act.some((r) => r.status === 'booked' &&
        ((r.xid && r.xid === String(s.id)) || r.handle.toLowerCase() === handle.toLowerCase())))
      return out_({ ok: false, error: 'has_booking' });
    const row = ["'" + date, handle, clean_(d.name || s.n, 60), clean_(d.type, 40), clean_(d.story, 140), clean_(d.author, 80),
      clean_(d.link, 300), clean_(d.note, 500), Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'), 'booked',
      "'" + String(s.id || '')];
    sheet_().appendRow(row);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }

  if (NOTIFY) {
    try {
      MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
        'வாசகர் வட்டம்: ' + date + ' — @' + handle,
        'புதிய வாசிப்பு முன்பதிவு (X மூலம் உறுதிசெய்யப்பட்டது)\n\nசனி: ' + date + '\nவாசிப்பவர்: @' + handle + ' (' + (d.name || s.n || '') + ')\nவகை: ' + (d.type || '') +
        '\nகதை: ' + d.story + '\nஎழுத்தாளர்: ' + d.author + '\nஇணைப்பு: ' + (d.link || '') + '\nகுறிப்பு: ' + (d.note || '') +
        '\n\nரத்து செய்ய Sheet-ல் Status-ஐ cancelled என மாற்றுங்கள்: ' + SpreadsheetApp.getActiveSpreadsheet().getUrl());
    } catch (err) {}
  }
  return out_({ ok: true, handle: handle });
}

// Run once from the editor to create the sheet and grant permissions.
function setup() {
  sheet_();
  key_();
  UrlFetchApp.fetch('https://api.x.com/2/openapi.json', { muteHttpExceptions: true }); // asks for the external-request permission
}
