// Rules for the accounts prototype (account.js), kept free of the page and of storage so Node can test them.

export const STAFF_INVITE = 'R4HW-STAFF-TEST';
export const CODE_MINUTES = 10;
export const MAX_CODE_TRIES = 5;
export const NOTICE_MAX = 280;
export const CLUB_ROLES = ['Coach', 'Board or committee member', 'Rower', 'Volunteer', 'Other'];

export const normEmail = (s) => String(s ?? '').trim().toLowerCase();
export const validEmail = (s) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i.test(normEmail(s));
export const clubLabel = (c) => (c.state ? `${c.name} (${c.state})` : c.name);
export const firstName = (name) => String(name ?? '').trim().split(/\s+/)[0] || 'You';
export function initials(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Six digits, zero-padded. `rand` returns an unsigned 32-bit integer.
export function makeCode(rand = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
  return String(rand() % 1000000).padStart(6, '0');
}

// The club someone typed: the label offered in the list ("Name (ST)"), or a name only one club has.
export function findClub(clubs, text) {
  const t = String(text ?? '').trim().toLowerCase();
  if (!t) return null;
  const byLabel = clubs.find((c) => clubLabel(c).toLowerCase() === t);
  if (byLabel) return byLabel;
  const byName = clubs.filter((c) => c.name.toLowerCase() === t);
  return byName.length === 1 ? byName[0] : null;
}

// A registration form, checked in the order the fields appear. Returns { ok, account } or { error, field }.
export function checkRegistration(d, { accounts = [], clubs = [] } = {}) {
  if (d.role !== 'club' && d.role !== 'staff') return { error: 'Choose an account type.', field: 'role' };
  const name = String(d.name ?? '').trim().replace(/\s+/g, ' ');
  const email = normEmail(d.email);
  if (name.length < 2) return { error: 'Enter your name.', field: 'name' };
  if (!validEmail(email)) return { error: 'Enter an email address like name@club.org.', field: 'email' };
  if (accounts.some((a) => a.email === email)) return { error: 'An account already uses this email. Sign in instead.', field: 'email' };
  const account = { name, email, role: d.role };
  if (d.role === 'club') {
    const club = findClub(clubs, d.club);
    if (!club) return { error: 'Choose your club from the list that appears as you type.', field: 'club' };
    if (!CLUB_ROLES.includes(d.clubRole)) return { error: 'Choose your role at the club.', field: 'clubRole' };
    Object.assign(account, { clubId: club.id, clubRole: d.clubRole });
  } else if (String(d.invite ?? '').trim().toUpperCase() !== STAFF_INVITE) {
    return { error: 'That invite code isn’t valid. Ask Rowers for Healthy Watersheds for one.', field: 'invite' };
  }
  if (!d.consent) return { error: 'Tick the box to say R4HW may email you about this account.', field: 'consent' };
  return { ok: true, account };
}

// A one-time code typed back. `restart` means a new code is needed; `wrong` counts toward the tries limit.
export function checkCode(rec, input, now = Date.now()) {
  if (!rec) return { error: 'Start over to get a new code.', restart: true };
  if (now > rec.expires) return { error: 'This code has expired. Start over to get a new one.', restart: true };
  if (rec.tries >= MAX_CODE_TRIES) return { error: 'Too many tries. Start over to get a new code.', restart: true };
  const v = String(input ?? '').replace(/\D/g, '');
  if (v.length !== 6) return { error: 'Enter all six digits.' };
  if (v !== rec.code) return { error: 'That code doesn’t match. Check it and try again.', wrong: true };
  return { ok: true };
}

// A club's water test, as sent from the account page.
export function checkTest(d, today = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.sampledOn ?? '')) return { error: 'Enter the sample date.', field: 'sampledOn' };
  if (d.sampledOn > isoLocal(today)) return { error: 'The sample date can’t be in the future.', field: 'sampledOn' };
  if (!d.test) return { error: 'Choose what was tested.', field: 'test' };
  if (!String(d.result ?? '').trim()) return { error: 'Enter the result as the lab or kit reported it.', field: 'result' };
  if (!d.method) return { error: 'Choose how it was tested.', field: 'method' };
  return { ok: true };
}

// Staff edits applied to the directory: hidden clubs drop out, moved pins take the new spot.
export function overrideClubs(all, { hidden = {}, pins = {} } = {}) {
  return all.filter((c) => !hidden[c.id]).map((c) => {
    const p = pins[c.id];
    if (!p) return c;
    return {
      ...c, lat: p.lat, lng: p.lng,
      location_type: 'Pin moved by Rowers for Healthy Watersheds staff',
      location_quality: 'staff',
      flags: (c.flags || []).filter((f) => f !== 'shared_pin'),
    };
  });
}
