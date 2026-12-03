// Accounts PROTOTYPE: sign-in, registration, a club member's page and the staff admin.
// Everything runs in this browser. Accounts, one-time codes, submissions and staff edits are kept in localStorage
// (key r4hw.proto); nothing is sent to a server and no email goes out. The one network call is the read-only data
// health check (/api/health). docs/accounts-prototype.md has the test steps and how the real version would work
// (Cloudflare Access one-time email codes for staff, R4HW review for club accounts).
// On when meta.features includes 'accounts' (scripts/build.mjs; ACCOUNTS_PROTOTYPE=0 leaves it out).
import { store } from './data.js';
import { map, refreshClubs, setPick, showWatershed } from './map.js';
import {
  CLUB_ROLES, CODE_MINUTES, NOTICE_MAX, STAFF_INVITE, checkCode, checkRegistration, checkTest, clubLabel,
  firstName, initials, makeCode, normEmail, overrideClubs, validEmail,
} from './accounts-core.js';
import { esc, fmtMiles, haversineKm } from './util.js';

export const accountsOn = () => (store.meta?.features || []).includes('accounts');
export const ACCOUNT_VIEWS = ['sign-in', 'register', 'account', 'admin'];
// main.js plugs in the phone sheet so picking a spot can show more of the map.
export const hooks = { snap: () => {} };

// ---- browser-only store
const KEY = 'r4hw.proto';
const blank = () => ({ accounts: [], session: null, code: null, submissions: [], hidden: {}, pins: {}, notices: {}, log: [] });
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    return d && typeof d === 'object' ? { ...blank(), ...d } : blank();
  } catch { return blank(); }
}
const db = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* private window: works until the tab closes */ }
}
// After any change: store it, redraw pins and the header, and let the open tab redraw.
function changed() {
  save();
  applyOverrides();
  refreshClubs();
  renderAccountButton();
  window.dispatchEvent(new CustomEvent('r4hw:account'));
}

// ---- small helpers
const $ = (id) => document.getElementById(id);
const ico = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const nowIso = () => new Date().toISOString();
const stamp = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayOf = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const options = (list, chosen = '') => list.map((x) => `<option${x === chosen ? ' selected' : ''}>${esc(x)}</option>`).join('');

export const me = () => (db.session && db.accounts.find((a) => a.email === db.session.email && a.status !== 'removed')) || null;
const isStaff = (u = me()) => Boolean(u && u.role === 'staff' && u.status === 'active');
const clubById = (id) => store.allById?.get(id) || store.clubById?.get(id) || null;
const clubName = (id) => clubById(id)?.name || 'a club no longer listed';
const whereOf = (c) => [c.water_body, c.state].filter(Boolean).join(' · ') || 'State not recorded';
const personOf = (email) => db.accounts.find((a) => a.email === email)?.name || email;
const waitingCount = () => db.accounts.filter((a) => a.status === 'pending').length + db.submissions.filter((s) => s.status === 'waiting').length;

function log(action, clubId = null) {
  const u = me();
  db.log.unshift({ at: nowIso(), by: u ? u.name : 'Someone', staff: isStaff(u), action, clubId });
  db.log = db.log.slice(0, 300);
}

let flash = '';
function flashBand() {
  if (!flash) return '';
  const html = `<div class="flash" role="status">${ico('check')}<span>${esc(flash)}</span></div>`;
  flash = '';
  return html;
}

// Same address again still redraws.
function go(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

const PROTO = '<span class="prototype">Prototype</span>';
const testNote = (extra = '') => `<div class="proto-note"><b>Test mode.</b> Accounts, codes and changes stay in this browser. Nothing is sent to Rowers for Healthy Watersheds, and no email goes out.${extra}</div>`;
const roleTag = (a) => (a.role === 'staff' ? '<span class="tag navy">R4HW staff</span>' : '<span class="tag">Club member</span>');
const stateTag = (a) => ({
  pending: '<span class="tag gold">Waiting for review</span>',
  declined: '<span class="tag warn">Not approved</span>',
  removed: '<span class="tag warn">Access removed</span>',
}[a.status] || '');

function fail(form, field, msg) {
  form.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
  form.querySelector('.form-error').textContent = msg;
  const input = field ? form.elements[field] : null;
  if (input && typeof input.focus === 'function') {
    input.setAttribute('aria-invalid', 'true');
    input.focus();
  }
}

// ---- staff edits on the map (hidden clubs, moved pins). Original records stay in store.allClubs.
export function applyOverrides() {
  if (!store.allClubs) store.allClubs = store.clubs;
  store.allById = new Map(store.allClubs.map((c) => [c.id, c]));
  store.clubs = accountsOn() ? overrideClubs(store.allClubs, db) : store.allClubs;
  store.clubById = new Map(store.clubs.map((c) => [c.id, c]));
}

// ---- header button
export function renderAccountButton() {
  const b = $('account-btn');
  if (!b) return;
  b.hidden = !accountsOn();
  if (b.hidden) return;
  const u = me();
  if (!u) {
    b.href = '#/sign-in';
    b.innerHTML = `${ico('user')}<span>Sign in</span>`;
    b.setAttribute('aria-label', 'Sign in or register');
    return;
  }
  b.href = '#/account';
  b.innerHTML = `<span class="avatar" aria-hidden="true">${esc(initials(u.name))}</span><span>${esc(firstName(u.name))}</span>`;
  b.setAttribute('aria-label', `Your account, ${u.name}`);
}

// ---- views in the detail panel
export function showAccountView(kind, rest = '') {
  if (!accountsOn() || !ACCOUNT_VIEWS.includes(kind)) return false;
  ({ 'sign-in': renderSignIn, register: renderRegister, account: renderAccount, admin: renderAdmin })[kind](rest);
  return true;
}

function shell(html) {
  const el = $('detail');
  el.innerHTML = `<button class="back" type="button" data-back>${ico('back')} Back</button>${html}`;
  delete el.dataset.club;
  el.hidden = false;
  el.scrollTop = 0;
  $('panel-body').inert = true;
  setPick(null);
  showWatershed(null);
  el.querySelector('[data-back]').addEventListener('click', () => {
    if (history.length > 1 && sessionStorage.getItem('r4hw.inapp')) history.back();
    else location.hash = '#/map';
  });
  return el;
}

// ---- sign in
function renderSignIn() {
  if (me()) return go('#/account');
  if (db.code?.purpose === 'signin') return renderCode();
  const el = shell(`${PROTO}<h2>Sign in</h2>
    <p class="detail-sub">For club members and Rowers for Healthy Watersheds staff. You don’t need an account to use the map.</p>
    ${testNote()}
    <form class="form" novalidate>
      <label class="field-label" for="si-email">Email</label>
      <input class="field" id="si-email" name="email" type="email" autocomplete="email" inputmode="email" required>
      <p class="form-error" role="alert"></p>
      <button class="pill" type="submit">Email me a sign-in code</button>
    </form>
    <p class="fine mt">There are no passwords. Each time you sign in, you get a new six-digit code by email.</p>
    <div class="band-soft mt-l"><p><b>No account yet?</b></p>
      <p class="small mt-s">Club members can register to send their club’s water tests. R4HW staff register with an invite code.</p>
      <div class="row mt"><a class="pill ghost small" href="#/register">Register</a></div></div>`);
  const f = el.querySelector('form');
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = normEmail(f.elements.email.value);
    if (!validEmail(email)) return fail(f, 'email', 'Enter an email address like name@club.org.');
    const a = db.accounts.find((x) => x.email === email);
    if (!a) return fail(f, 'email', 'No account uses this email in this browser yet. Register first.');
    if (a.status === 'removed') return fail(f, 'email', 'This account no longer has access. Contact Rowers for Healthy Watersheds.');
    db.code = { email, purpose: 'signin', code: makeCode(), expires: Date.now() + CODE_MINUTES * 60000, tries: 0 };
    save();
    renderCode();
  });
}

// ---- the one-time code, for signing in and for confirming a new account's email
function renderCode() {
  const c = db.code;
  const el = shell(`${PROTO}<h2>Check your email</h2>
    <p class="detail-sub">We sent a six-digit code to <b>${esc(c.email)}</b>. It works for ${CODE_MINUTES} minutes.</p>
    <div class="proto-note"><b>Test mode.</b> No email was sent. Your code is <span class="code-show">${esc(c.code)}</span></div>
    <form class="form" novalidate>
      <label class="field-label" for="code">Six-digit code</label>
      <input class="field code-field" id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required>
      <p class="form-error" role="alert"></p>
      <div class="row form-actions"><button class="pill" type="submit">${c.purpose === 'register' ? 'Confirm my email' : 'Sign in'}</button>
        <button class="pill ghost small" type="button" data-restart>Start over</button></div>
    </form>
    <p class="fine mt">No email? Check your spam folder, or start over to get a new code.</p>`);
  const f = el.querySelector('form');
  el.querySelector('[data-restart]').addEventListener('click', () => {
    db.code = null;
    save();
    go(c.purpose === 'register' ? '#/register' : '#/sign-in');
  });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const r = checkCode(db.code, f.elements.code.value);
    if (r.wrong) { db.code.tries += 1; save(); }
    if (!r.ok) return fail(f, 'code', r.error);
    if (c.purpose === 'register') {
      if (db.accounts.some((a) => a.email === c.email)) { db.code = null; save(); return go('#/sign-in'); }
      const a = { ...c.draft, id: uid(), createdAt: nowIso(), status: c.draft.role === 'staff' ? 'active' : 'pending' };
      db.accounts.push(a);
      db.session = { email: a.email };
      log(a.role === 'staff' ? 'registered as R4HW staff' : `asked to join ${clubName(a.clubId)}`, a.clubId || null);
      flash = a.role === 'staff' ? 'Your staff account is ready.' : 'Request sent to Rowers for Healthy Watersheds.';
    } else {
      db.session = { email: c.email };
      log('signed in');
    }
    db.code = null;
    changed();
    go('#/account');
  });
}

// ---- register
function renderRegister() {
  if (me()) return go('#/account');
  if (db.code?.purpose === 'register') return renderCode();
  const clubs = store.allClubs || store.clubs;
  const el = shell(`${PROTO}<h2>Register</h2>
    <p class="detail-sub">Pick the account that fits you. Rowers for Healthy Watersheds checks every club account before it’s turned on.</p>
    ${testNote()}
    <form class="form" novalidate>
      <fieldset class="choice"><legend>Account type</legend>
        <label class="choice-card"><input type="radio" name="role" value="club" checked>
          <span><b>Club member</b><small>Send your club’s water tests and suggest a better pin for your club.</small></span></label>
        <label class="choice-card"><input type="radio" name="role" value="staff">
          <span><b>R4HW staff</b><small>Review what clubs send and manage the map. Needs an invite code.</small></span></label>
      </fieldset>
      <label class="field-label" for="rg-name">Your name</label>
      <input class="field" id="rg-name" name="fullName" autocomplete="name" required>
      <label class="field-label" for="rg-email">Email</label>
      <input class="field" id="rg-email" name="email" type="email" autocomplete="email" inputmode="email" required>
      <div data-for="club">
        <label class="field-label" for="rg-club">Your club</label>
        <input class="field" id="rg-club" name="club" list="rg-clubs" autocomplete="off" placeholder="Start typing your club’s name">
        <datalist id="rg-clubs">${clubs.map((c) => `<option value="${esc(clubLabel(c))}"></option>`).join('')}</datalist>
        <label class="field-label" for="rg-role">Your role at the club</label>
        <select class="field" id="rg-role" name="clubRole"><option value="">Choose one</option>${options(CLUB_ROLES)}</select>
      </div>
      <div data-for="staff" hidden>
        <label class="field-label" for="rg-invite">Invite code</label>
        <input class="field" id="rg-invite" name="invite" autocomplete="off" autocapitalize="characters" spellcheck="false">
        <div class="proto-note">Test invite code: <span class="code-show">${STAFF_INVITE}</span></div>
      </div>
      <label class="check"><input type="checkbox" name="consent"><span>Rowers for Healthy Watersheds may email me about this account. My email is never shown on the map.</span></label>
      <p class="form-error" role="alert"></p>
      <button class="pill" type="submit">Continue</button>
    </form>
    <p class="note mt">Already registered? <a href="#/sign-in">Sign in</a></p>`);
  const f = el.querySelector('form');
  const sync = () => {
    const role = f.elements.role.value;
    el.querySelector('[data-for="club"]').hidden = role !== 'club';
    el.querySelector('[data-for="staff"]').hidden = role !== 'staff';
  };
  f.addEventListener('change', (e) => { if (e.target.name === 'role') sync(); });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = (n) => f.elements[n].value;
    const draft = { role: v('role'), name: v('fullName'), email: v('email'), club: v('club'), clubRole: v('clubRole'), invite: v('invite'), consent: f.elements.consent.checked };
    const r = checkRegistration(draft, { accounts: db.accounts, clubs });
    if (!r.ok) return fail(f, { name: 'fullName' }[r.field] || r.field, r.error);
    db.code = { email: r.account.email, purpose: 'register', draft: r.account, code: makeCode(), expires: Date.now() + CODE_MINUTES * 60000, tries: 0 };
    save();
    renderCode();
  });
}

// ---- a signed-in person's page
const TESTS = ['E. coli', 'Enterococcus', 'Fecal coliform', 'Cyanobacteria or algal toxins', 'Other'];
const UNITS = ['MPN/100 mL', 'CFU/100 mL', 'µg/L', 'Other'];
const METHODS = ['Certified lab', 'Field test kit', 'Other'];

function subLine(s) {
  if (s.type === 'test') return `Sampled ${dayOf(s.data.sampledOn)} · ${esc(s.data.method)}${s.data.place ? ` · ${esc(s.data.place)}` : ''}`;
  const from = s.data.from || clubById(s.clubId);
  return from ? `New spot ${fmtMiles(haversineKm(from.lat, from.lng, s.data.lat, s.data.lng))} from the pin` : 'New spot for the pin';
}
const subTitle = (s) => (s.type === 'test' ? `${esc(s.data.test)}: ${esc(s.data.result)}${s.data.unit ? ` ${esc(s.data.unit)}` : ''}` : 'Pin fix');
const subTag = (s) => ({ waiting: '<span class="tag gold">Waiting for review</span>', approved: '<span class="tag navy">Approved</span>', declined: '<span class="tag warn">Not approved</span>' }[s.status] || '');

function memberSection(u, club) {
  const mine = db.submissions.filter((s) => s.by === u.email).sort((a, b) => b.at.localeCompare(a.at));
  return `<div class="section"><h3>Your club</h3>
      ${club ? `<a class="card-btn" href="#/club/${encodeURIComponent(club.id)}"><span class="card-main"><span class="card-title">${esc(club.name)}</span><div class="card-sub">${esc(whereOf(club))}</div></span></a>` : '<p class="note">This club isn’t on the map right now.</p>'}
      <details class="tier" data-fold="test"><summary>Report a water test</summary>
        <form class="form" data-test novalidate>
          <label class="field-label" for="t-date">Sample date</label>
          <input class="field" id="t-date" name="sampledOn" type="date" max="${todayIso()}">
          <label class="field-label" for="t-place">Where was the water collected? <span class="muted">(optional)</span></label>
          <input class="field" id="t-place" name="place" placeholder="For example: end of our dock" maxlength="120">
          <label class="field-label" for="t-test">What was tested?</label>
          <select class="field" id="t-test" name="test"><option value="">Choose one</option>${options(TESTS)}</select>
          <label class="field-label" for="t-result">Result</label>
          <input class="field" id="t-result" name="result" placeholder="As the lab or kit reported it, for example 126 or <10" maxlength="40">
          <label class="field-label" for="t-unit">Unit</label>
          <select class="field" id="t-unit" name="unit">${options(UNITS)}</select>
          <label class="field-label" for="t-method">How was it tested?</label>
          <select class="field" id="t-method" name="method"><option value="">Choose one</option>${options(METHODS)}</select>
          <p class="form-error" role="alert"></p>
          <button class="pill" type="submit">Send for review</button>
          <p class="fine mt">After R4HW approves it, the result shows on your club’s page under the club’s name. It never changes the pin’s color.</p>
        </form></details>
      <details class="tier"><summary>Suggest a better pin</summary>
        <p class="mt-s">If the pin isn’t at your launch or dock, show R4HW where it should go. Staff check every fix before the map changes.</p>
        <div class="row mt"><button class="pill small" type="button" data-pick>Choose the spot on the map</button></div></details>
    </div>
    <div class="section"><h3>What you’ve sent</h3>
      ${mine.length ? mine.map((s) => `<div class="review-row"><b>${subTitle(s)}</b><div class="card-sub">${subLine(s)}. Sent ${stamp(s.at)}.</div>${subTag(s)}</div>`).join('') : '<p class="note">Nothing yet.</p>'}
    </div>`;
}

function renderAccount() {
  const u = me();
  if (!u) return go('#/sign-in');
  const club = u.clubId ? clubById(u.clubId) : null;
  let body;
  if (u.role === 'staff') {
    const w = waitingCount();
    body = `<div class="section"><h3>Admin</h3>
      <p>${w ? `${w} ${w === 1 ? 'item is' : 'items are'} waiting for review.` : 'Nothing is waiting for review.'}</p>
      <div class="row mt"><a class="pill small" href="#/admin">Open admin</a></div></div>`;
  } else if (u.status === 'pending') {
    body = `<div class="band club-status status-context mt"><div><b>Waiting for review</b>
      <p class="small mt-s">Your request to join ${esc(club?.name || 'your club')} is with Rowers for Healthy Watersheds. You’ll get an email when it’s approved, usually within a few days.</p></div></div>
      <p class="fine mt">To approve it in this test, sign out, sign in as R4HW staff, and open Admin, then Review.</p>`;
  } else if (u.status === 'declined') {
    body = `<div class="band club-status status-unknown mt"><div><b>Not approved</b>
      <p class="small mt-s">Rowers for Healthy Watersheds couldn’t confirm that you’re with ${esc(club?.name || 'this club')}. Reply to their email if this is a mistake.</p></div></div>`;
  } else {
    body = memberSection(u, club);
  }
  const el = shell(`${PROTO}<h2>${esc(u.name)}</h2>
    <p class="detail-sub">${esc(u.email)}</p>
    <div class="row mt-s">${roleTag(u)}${stateTag(u)}</div>
    ${u.role === 'club' ? `<p class="note mt-s">${esc(u.clubRole)}, ${esc(club?.name || 'club not listed')}</p>` : ''}
    ${flashBand()}
    ${testNote()}
    ${body}
    <div class="section"><h3>Account</h3>
      <div class="row"><button class="pill ghost small" type="button" data-signout>Sign out</button>
        <button class="pill ghost small" type="button" data-delete>Delete this test account</button></div></div>`);
  el.querySelector('[data-signout]').addEventListener('click', () => {
    log('signed out');
    db.session = null;
    changed();
    go('#/sign-in');
  });
  el.querySelector('[data-delete]').addEventListener('click', () => {
    if (!confirm('Delete this test account from this browser? What it sent is deleted too.')) return;
    db.accounts = db.accounts.filter((a) => a.email !== u.email);
    db.submissions = db.submissions.filter((s) => s.by !== u.email);
    db.session = null;
    changed();
    go('#/map');
  });
  const tf = el.querySelector('[data-test]');
  tf?.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = (n) => tf.elements[n].value.trim();
    const data = { sampledOn: v('sampledOn'), place: v('place'), test: v('test'), result: v('result'), unit: v('unit'), method: v('method') };
    const r = checkTest(data);
    if (!r.ok) return fail(tf, r.field, r.error);
    db.submissions.push({ id: uid(), type: 'test', clubId: u.clubId, by: u.email, at: nowIso(), status: 'waiting', data });
    log(`sent a water test for ${clubName(u.clubId)}`, u.clubId);
    flash = 'Test sent. R4HW reviews it before it shows on your club’s page.';
    changed();
    go('#/account');
  });
  el.querySelector('[data-pick]')?.addEventListener('click', () => {
    if (!club) return;
    pickSpot(club, 'Move the map so the cross sits on your launch or dock.', (lat, lng) => {
      db.submissions.push({ id: uid(), type: 'pin', clubId: club.id, by: u.email, at: nowIso(), status: 'waiting', data: { lat, lng, from: { lat: club.lat, lng: club.lng } } });
      log(`suggested a new pin for ${club.name}`, club.id);
      flash = 'Pin fix sent. R4HW checks the spot before the pin moves.';
      changed();
      go('#/account');
    });
  });
}

// ---- choosing a spot: a cross over the middle of the map, then the map's center is the answer
const CROSS = `<svg viewBox="0 0 48 48" width="48" height="48"><g stroke-linecap="round" fill="none">
  <g stroke="#fff" stroke-width="6"><circle cx="24" cy="24" r="9"/><path d="M24 3v11M24 34v11M3 24h11M34 24h11"/></g>
  <g stroke="#0F4068" stroke-width="2.6"><circle cx="24" cy="24" r="9"/><path d="M24 3v11M24 34v11M3 24h11M34 24h11"/></g></g></svg>`;

export function cancelPick() {
  document.querySelectorAll('.pick-cross, .pick-bar').forEach((n) => n.remove());
}

function pickSpot(at, prompt, onDone) {
  if (!map) return;
  cancelPick();
  const wrap = document.querySelector('.map-wrap');
  map.easeTo({ center: [at.lng, at.lat], zoom: Math.max(map.getZoom(), 15.5), padding: { top: 0, right: 0, bottom: 0, left: 0 }, duration: 600 });
  wrap.insertAdjacentHTML('beforeend', `<div class="pick-cross" aria-hidden="true">${CROSS}</div>
    <div class="pick-bar" role="group" aria-label="Choose a spot"><p>${esc(prompt)}</p>
      <div class="row"><button class="pill small" type="button" data-pick-ok>Use this spot</button>
        <button class="pill ghost small" type="button" data-pick-cancel>Cancel</button></div></div>`);
  hooks.snap('peek');
  wrap.querySelector('[data-pick-ok]').addEventListener('click', () => {
    const c = map.getCenter();
    cancelPick();
    hooks.snap('full');
    onDone(+c.lat.toFixed(6), +c.lng.toFixed(6));
  });
  wrap.querySelector('[data-pick-cancel]').addEventListener('click', () => { cancelPick(); hooks.snap('full'); });
  wrap.querySelector('[data-pick-ok]').focus();
}

// ---- admin
const ADMIN_TABS = [['review', 'Review'], ['clubs', 'Clubs'], ['people', 'People'], ['health', 'Data health'], ['activity', 'Activity']];

function renderAdmin(rest = '') {
  const u = me();
  if (!isStaff(u)) {
    shell(`${PROTO}<h2>Admin</h2>
      <p class="detail-sub">${u ? 'Your account doesn’t have staff access.' : 'For Rowers for Healthy Watersheds staff only.'}</p>
      ${testNote()}
      <div class="row mt">${u ? '<a class="pill ghost small" href="#/account">Your account</a>' : '<a class="pill small" href="#/sign-in">Sign in</a><a class="pill ghost small" href="#/register">Register</a>'}</div>`);
    return;
  }
  const [section = 'review', ...idParts] = rest.split('/');
  if (section === 'club') return renderAdminClub(idParts.join('/'));
  const tab = ADMIN_TABS.some(([k]) => k === section) ? section : 'review';
  const w = waitingCount();
  const el = shell(`${PROTO}<h2>Admin</h2>
    <p class="detail-sub">Signed in as ${esc(u.name)}, R4HW staff.</p>
    <nav class="chips admin-nav" aria-label="Admin sections">${ADMIN_TABS.map(([k, label]) => `<a class="chip" href="#/admin/${k}"${k === tab ? ' aria-current="page"' : ''}>${label}${k === 'review' && w ? `<span class="count" aria-label="${w} waiting">${w}</span>` : ''}</a>`).join('')}</nav>
    ${flashBand()}
    <div data-admin></div>
    <div class="mt-l">${testNote()}</div>`);
  const box = el.querySelector('[data-admin]');
  box.addEventListener('click', onAdminAction);
  ({ review: adminReview, clubs: adminClubs, people: adminPeople, health: adminHealth, activity: adminActivity })[tab](box);
}

const btn = (act, id, label, ghost = false) => `<button class="pill ${ghost ? 'ghost ' : ''}small" type="button" data-act="${act}" data-id="${esc(id)}">${label}</button>`;

function adminReview(box) {
  const reqs = db.accounts.filter((a) => a.status === 'pending');
  const tests = db.submissions.filter((s) => s.type === 'test' && s.status === 'waiting');
  const pins = db.submissions.filter((s) => s.type === 'pin' && s.status === 'waiting');
  box.innerHTML = `
    <div class="section"><h3>Club account requests</h3>
      ${reqs.length ? reqs.map((a) => `<div class="review-row"><b>${esc(a.name)}</b>
        <div class="card-sub">${esc(a.clubRole)}, ${esc(clubName(a.clubId))}</div>
        <div class="card-sub">${esc(a.email)} · asked ${stamp(a.createdAt)}</div>
        <div class="row">${btn('approve-account', a.id, 'Approve')}${btn('decline-account', a.id, 'Decline', true)}</div></div>`).join('') : '<p class="note">No requests waiting.</p>'}
      <p class="fine mt">Before approving, check that the person is with the club. Reply to their email if you’re not sure.</p></div>
    <div class="section"><h3>Water tests</h3>
      ${tests.length ? tests.map((s) => `<div class="review-row"><b>${esc(clubName(s.clubId))}: ${subTitle(s)}</b>
        <div class="card-sub">${subLine(s)}</div>
        <div class="card-sub">From ${esc(personOf(s.by))} · sent ${stamp(s.at)}</div>
        <div class="row">${btn('approve-test', s.id, 'Approve')}${btn('decline-test', s.id, 'Decline', true)}</div></div>`).join('') : '<p class="note">No tests waiting.</p>'}
      <p class="fine mt">Check that the date, result and unit look like a real test. Don’t change the numbers: ask the club to send it again.</p></div>
    <div class="section"><h3>Pin fixes</h3>
      ${pins.length ? pins.map((s) => `<div class="review-row"><b>${esc(clubName(s.clubId))}</b>
        <div class="card-sub">${subLine(s)}</div>
        <div class="card-sub">From ${esc(personOf(s.by))} · sent ${stamp(s.at)}</div>
        <div class="row">${btn('show-spot', s.id, 'Show on map', true)}${btn('approve-pin', s.id, 'Approve')}${btn('decline-pin', s.id, 'Decline', true)}</div></div>`).join('') : '<p class="note">No pin fixes waiting.</p>'}</div>`;
}

function clubCard(id) {
  const c = clubById(id);
  if (!c) return '';
  const tags = [db.hidden[id] && '<span class="tag warn">Hidden</span>', db.pins[id] && '<span class="tag navy">Pin moved</span>', db.notices[id] && '<span class="tag gold">Notice</span>'].filter(Boolean).join('');
  return `<a class="card-btn" href="#/admin/club/${encodeURIComponent(id)}"><span class="card-main"><span class="card-title">${esc(c.name)}</span>
    <div class="card-sub">${esc(whereOf(c))}</div>${tags}</span></a>`;
}

function adminClubs(box) {
  const ids = [...new Set([...Object.keys(db.hidden), ...Object.keys(db.pins), ...Object.keys(db.notices)])];
  box.innerHTML = `<div class="section">
      <label class="field-label" for="adm-q">Find a club</label>
      <input class="field" id="adm-q" type="search" placeholder="Club name" autocomplete="off">
      <div data-results></div></div>
    <div class="section"><h3>Changed by staff</h3>
      ${ids.length ? ids.map(clubCard).join('') : '<p class="note">No club has been changed yet. Find a club to move its pin, post a notice or hide it.</p>'}</div>`;
  const q = box.querySelector('#adm-q');
  const out = box.querySelector('[data-results]');
  q.addEventListener('input', () => {
    const t = q.value.trim().toLowerCase();
    if (t.length < 2) { out.innerHTML = ''; return; }
    const hits = store.allClubs.filter((c) => c.name.toLowerCase().includes(t)).slice(0, 12);
    out.innerHTML = hits.length ? hits.map((c) => clubCard(c.id)).join('') : '<p class="note mt-s">No club matches.</p>';
  });
}

function adminPeople(box) {
  const u = me();
  const rows = [...db.accounts].sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'staff' ? -1 : 1));
  const actions = (a) => {
    if (a.email === u.email) return '';
    if (a.status === 'pending') return `<div class="row">${btn('approve-account', a.id, 'Approve')}${btn('decline-account', a.id, 'Decline', true)}</div>`;
    if (a.status === 'active') return `<div class="row">${btn('remove-access', a.id, 'Remove access', true)}</div>`;
    return `<div class="row">${btn('restore-access', a.id, 'Give access again', true)}</div>`;
  };
  box.innerHTML = `<div class="section"><h3>People with accounts</h3>
    ${rows.map((a) => `<div class="review-row"><b>${esc(a.name)}</b>${a.email === u.email ? ' <span class="muted small">(you)</span>' : ''}
      <div class="card-sub">${esc(a.email)}${a.role === 'club' ? ` · ${esc(a.clubRole)}, ${esc(clubName(a.clubId))}` : ''}</div>
      <div>${roleTag(a)}${stateTag(a)}</div>${actions(a)}</div>`).join('')}</div>
    <p class="fine mt">In the live version, staff would sign in through Cloudflare Access: R4HW adds each staff email in its own Cloudflare account. Club accounts would still be approved here.</p>`;
}

const PART_NAMES = {
  collector: 'Clubs and water evidence', rain: 'NOAA rain for every club', imports: 'Public bacteria and sensor imports',
  snapshot: 'Water status for each club', conditions: 'Sensor readings', organizers: 'Regatta organizer feeds',
  regattas: 'Regatta calendar', aqi: 'Air quality', overflows: 'Sewer overflow reports', reports: 'Club water-test reports',
};
function agoText(ms) {
  const h = ms / 3600e3;
  if (h < 1) return 'less than an hour ago';
  if (h < 48) return `${Math.round(h)} hours ago`;
  return `${Math.round(h / 24)} days ago`;
}
const num = (n) => (Number.isFinite(n) ? n.toLocaleString('en-US') : '?');

async function adminHealth(box) {
  box.innerHTML = '<p class="note mt">Checking the data job…</p>';
  let h;
  try {
    const r = await fetch('/api/health', { cache: 'no-store', credentials: 'omit' });
    h = await r.json();
  } catch {
    box.innerHTML = '<p class="note mt">The health check didn’t answer. Try again in a minute.</p>';
    return;
  }
  if (!Number.isFinite(Date.parse(h?.generatedAt))) {
    box.innerHTML = `<div class="section"><div class="band-soft"><p><b>No data run on record</b></p>
      <p class="small mt-s">The data job hasn’t stored a run here yet, so the map has no current water data. On the live map it runs about every 30 minutes.</p></div></div>
      <p class="fine mt">This page is live. It reads the map’s own health check at /api/health.</p>`;
    return;
  }
  const age = Date.now() - Date.parse(h.generatedAt);
  const stale = !(age < 2 * 3600e3);
  box.innerHTML = `<div class="section">
      <div class="band-soft"><p><b>Last data run: ${esc(stamp(h.generatedAt))}</b> (${agoText(age)})</p>
        <p class="small mt-s">${stale ? '<span class="tag warn">Out of date</span> The job should run about every 30 minutes, so the water data on the map is old.' : 'The job runs about every 30 minutes.'}</p></div>
      <h3 class="mt">Parts of the last run</h3>
      ${Object.entries(h.parts || {}).map(([k, p]) => `<div class="health-row"><span>${esc(PART_NAMES[k] || k)}</span>${p.ok ? '<span class="tag navy">OK</span>' : '<span class="tag warn">Failed</span>'}</div>`).join('')}
      <h3 class="mt">What it found</h3>
      <div class="health-row"><span>Clubs checked for rain</span><b>${num(h.rain?.withData)} of ${num(h.rain?.clubs)}</b></div>
      <div class="health-row"><span>Public data imports answering</span><b>${num(h.imports?.ok)} of ${num(h.imports?.sources)}</b></div>
      <div class="health-row"><span>Club report form</span><b>${h.reports?.form ? 'Connected' : 'Not connected yet'}</b></div></div>
    <p class="fine mt">This page is live. It reads the map’s own health check at /api/health.</p>`;
}

const logRow = (l) => `<div class="log-row"><time datetime="${esc(l.at)}">${esc(stamp(l.at))}</time>${esc(l.by)}${l.staff ? ' (staff)' : ''} ${esc(l.action)}</div>`;
function adminActivity(box) {
  box.innerHTML = `<div class="section"><h3>Recent activity</h3>${db.log.length ? db.log.slice(0, 80).map(logRow).join('') : '<p class="note">Nothing yet.</p>'}</div>`;
}

function onAdminAction(e) {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const { act, id } = b.dataset;
  const acc = db.accounts.find((a) => a.id === id);
  const sub = db.submissions.find((s) => s.id === id);
  const u = me();
  if (act === 'show-spot' && sub) {
    setPick(sub.data.lat, sub.data.lng);
    map?.easeTo({ center: [sub.data.lng, sub.data.lat], zoom: Math.max(map.getZoom(), 15.5), duration: 600 });
    hooks.snap('half');
    return;
  }
  if (acc) {
    if (act === 'approve-account') { acc.status = 'active'; log(`approved ${acc.name} for ${clubName(acc.clubId)}`, acc.clubId); flash = `${acc.name} can now send data for ${clubName(acc.clubId)}.`; }
    if (act === 'decline-account') { acc.status = 'declined'; log(`declined the request from ${acc.name}`, acc.clubId); flash = `Request from ${acc.name} declined.`; }
    if (act === 'remove-access') {
      if (!confirm(`Remove access for ${acc.name}? They can’t sign in until staff give access again.`)) return;
      acc.status = 'removed'; log(`removed access for ${acc.name}`, acc.clubId || null); flash = `${acc.name} can no longer sign in.`;
    }
    if (act === 'restore-access') { acc.status = 'active'; log(`gave access back to ${acc.name}`, acc.clubId || null); flash = `${acc.name} can sign in again.`; }
  }
  if (sub) {
    const club = clubName(sub.clubId);
    sub.reviewedBy = u.name;
    sub.reviewedAt = nowIso();
    if (act === 'approve-test') { sub.status = 'approved'; log(`approved a water test for ${club}`, sub.clubId); flash = 'Approved. The test now shows on the club’s page.'; }
    if (act === 'decline-test') { sub.status = 'declined'; log(`declined a water test for ${club}`, sub.clubId); flash = 'Test declined.'; }
    if (act === 'approve-pin') {
      sub.status = 'approved';
      db.pins[sub.clubId] = { lat: sub.data.lat, lng: sub.data.lng, by: u.name, at: nowIso() };
      log(`moved the pin for ${club}, as the club suggested`, sub.clubId);
      flash = `Pin moved for ${club}.`;
    }
    if (act === 'decline-pin') { sub.status = 'declined'; log(`declined a pin fix for ${club}`, sub.clubId); flash = 'Pin fix declined.'; }
  }
  setPick(null);
  changed();
  go(location.hash);
}

function renderAdminClub(id) {
  const u = me();
  const c = store.allById?.get(id);
  if (!c) {
    shell(`${PROTO}<h2>Club not found</h2><div class="row mt"><a class="pill ghost small" href="#/admin/clubs">All clubs</a></div>`);
    return;
  }
  const pin = db.pins[id];
  const hid = db.hidden[id];
  const notice = db.notices[id];
  const history = db.log.filter((l) => l.clubId === id).slice(0, 10);
  const el = shell(`${PROTO}<p class="crumbs"><a href="#/admin">Admin</a> › <a href="#/admin/clubs">Clubs</a></p>
    <h2>${esc(c.name)}</h2>
    <p class="detail-sub">${esc(whereOf(c))}</p>
    ${flashBand()}
    ${hid ? '' : `<div class="row mt"><a class="pill ghost small" href="#/club/${encodeURIComponent(id)}">Open the club page</a></div>`}
    <div class="section"><h3>Pin</h3>
      <p>${pin ? `Moved by ${esc(pin.by)} on ${esc(stamp(pin.at))}, ${fmtMiles(haversineKm(c.lat, c.lng, pin.lat, pin.lng))} from the directory location.` : `${esc(c.location_type || 'Directory address')}.`}</p>
      <div class="row mt"><button class="pill small" type="button" data-move>Move the pin</button>${pin ? '<button class="pill ghost small" type="button" data-reset>Put it back</button>' : ''}</div></div>
    <div class="section"><h3>On the map</h3>
      <p>${hid ? `Hidden by ${esc(hid.by)} on ${esc(stamp(hid.at))}. It doesn’t show on the map, in the club list or in search.` : 'Shown on the map, in the club list and in search.'}</p>
      <div class="row mt">${hid ? '<button class="pill small" type="button" data-show>Show it again</button>' : '<button class="pill ghost small" type="button" data-hide>Hide this club</button>'}</div>
      ${hid ? '' : '<p class="fine mt">For duplicates, closed clubs and test records. Nothing is deleted, and you can show it again.</p>'}</div>
    <div class="section"><h3>Notice</h3>
      <form class="form form-tight" data-notice novalidate>
        <label class="field-label" for="n-text">Shown at the top of the club page, signed by Rowers for Healthy Watersheds</label>
        <textarea class="field" id="n-text" name="text" rows="3" maxlength="${NOTICE_MAX}" placeholder="For example: R4HW sampling day at this dock, Saturday at 9 AM.">${esc(notice?.text || '')}</textarea>
        <p class="fine mt-s"><span data-left>${NOTICE_MAX - (notice?.text.length || 0)}</span> characters left</p>
        <p class="form-error" role="alert"></p>
        <div class="row form-actions"><button class="pill small" type="submit">${notice ? 'Update notice' : 'Post notice'}</button>${notice ? '<button class="pill ghost small" type="button" data-unnotice>Remove notice</button>' : ''}</div>
      </form></div>
    <div class="section"><h3>History</h3>${history.length ? history.map(logRow).join('') : '<p class="note">No staff changes yet.</p>'}</div>
    <div class="mt-l">${testNote()}</div>`);
  const redraw = () => { changed(); go(location.hash); };
  el.querySelector('[data-move]').addEventListener('click', () => {
    pickSpot(pin || c, 'Move the map so the cross sits on the launch or dock.', (lat, lng) => {
      db.pins[id] = { lat, lng, by: u.name, at: nowIso() };
      log(`moved the pin for ${c.name}`, id);
      flash = 'Pin moved.';
      redraw();
    });
  });
  el.querySelector('[data-reset]')?.addEventListener('click', () => { delete db.pins[id]; log(`put the pin for ${c.name} back at the directory location`, id); flash = 'Pin put back.'; redraw(); });
  el.querySelector('[data-hide]')?.addEventListener('click', () => {
    if (!confirm(`Hide ${c.name}? It disappears from the map, the club list and search until staff show it again.`)) return;
    db.hidden[id] = { by: u.name, at: nowIso() }; log(`hid ${c.name}`, id); flash = `${c.name} is hidden.`; redraw();
  });
  el.querySelector('[data-show]')?.addEventListener('click', () => { delete db.hidden[id]; log(`showed ${c.name} again`, id); flash = `${c.name} is back on the map.`; redraw(); });
  const nf = el.querySelector('[data-notice]');
  nf.elements.text.addEventListener('input', () => { el.querySelector('[data-left]').textContent = NOTICE_MAX - nf.elements.text.value.length; });
  nf.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = nf.elements.text.value.trim().replace(/\s+/g, ' ');
    if (!text) return fail(nf, 'text', 'Write the notice first.');
    db.notices[id] = { text: text.slice(0, NOTICE_MAX), by: u.name, at: nowIso() };
    log(`${notice ? 'updated' : 'posted'} a notice on ${c.name}`, id);
    flash = 'Notice posted on the club page.';
    redraw();
  });
  el.querySelector('[data-unnotice]')?.addEventListener('click', () => { delete db.notices[id]; log(`removed the notice on ${c.name}`, id); flash = 'Notice removed.'; redraw(); });
}

// ---- on a club's public page: R4HW's notice, and a shortcut for staff or the club's own members
export function renderClubExtras(el, club) {
  if (!el) return;
  if (!accountsOn()) { el.hidden = true; return; }
  const n = db.notices[club.id];
  const u = me();
  let html = '';
  if (n) {
    html += `<div class="band notice-band"><p class="small"><b>Notice from Rowers for Healthy Watersheds</b></p>
      <p class="mt-s">${esc(n.text)}</p><p class="fine mt-s">Posted ${esc(stamp(n.at))}. Test entry, shown in this browser only.</p></div>`;
  }
  if (isStaff(u)) html += `<div class="staff-band"><span>Staff tools</span><a class="pill ghost small" href="#/admin/club/${encodeURIComponent(club.id)}">Manage this club</a></div>`;
  else if (u?.role === 'club' && u.status === 'active' && u.clubId === club.id) html += `<div class="staff-band"><span>This is your club</span><a class="pill ghost small" href="#/account">Send a test or fix the pin</a></div>`;
  el.innerHTML = html;
  el.hidden = !html;
}

// Approved test entries from this browser, in the shape reports.js draws.
export function localTests(clubId) {
  if (!accountsOn()) return [];
  return db.submissions
    .filter((s) => s.type === 'test' && s.status === 'approved' && s.clubId === clubId)
    .map((s) => ({ sampledOn: s.data.sampledOn, test: s.data.test, result: s.data.result, unit: s.data.unit, method: s.data.method, place: s.data.place, labOrKit: '', prototype: true }));
}
