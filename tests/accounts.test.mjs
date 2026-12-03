import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  STAFF_INVITE, checkCode, checkRegistration, checkTest, clubLabel, findClub, firstName, initials, makeCode, overrideClubs, validEmail,
} from '../app/js/accounts-core.js';

const clubs = [
  { id: 'a', name: 'Riverside Boat Club', state: 'MA', lat: 42.36, lng: -71.11 },
  { id: 'b', name: 'Lake Rowing', state: 'WA', lat: 47.6, lng: -122.3 },
  { id: 'c', name: 'Lake Rowing', state: 'OR', lat: 45.5, lng: -122.7, flags: ['shared_pin'] },
];
const base = { name: 'Jane Doe', email: 'Jane@Example.org ', consent: true };

test('club members pick a listed club and a role; staff need the invite code', () => {
  const ok = checkRegistration({ ...base, role: 'club', club: 'riverside boat club (ma)', clubRole: 'Coach' }, { clubs });
  assert.deepEqual(ok, { ok: true, account: { name: 'Jane Doe', email: 'jane@example.org', role: 'club', clubId: 'a', clubRole: 'Coach' } });
  assert.equal(checkRegistration({ ...base, role: 'club', club: 'Lake Rowing', clubRole: 'Coach' }, { clubs }).field, 'club', 'two clubs share the name');
  assert.equal(checkRegistration({ ...base, role: 'club', club: 'Lake Rowing (OR)', clubRole: 'Coach' }, { clubs }).account.clubId, 'c');
  assert.equal(checkRegistration({ ...base, role: 'club', club: 'Riverside Boat Club', clubRole: '' }, { clubs }).field, 'clubRole');
  assert.equal(checkRegistration({ ...base, role: 'staff', invite: 'nope' }, { clubs }).field, 'invite');
  assert.equal(checkRegistration({ ...base, role: 'staff', invite: ` ${STAFF_INVITE.toLowerCase()} ` }, { clubs }).account.role, 'staff');
});

test('registration refuses a used email, a bad email and a missing consent', () => {
  const accounts = [{ email: 'jane@example.org' }];
  assert.match(checkRegistration({ ...base, role: 'staff', invite: STAFF_INVITE }, { accounts }).error, /already uses this email/);
  assert.equal(checkRegistration({ ...base, email: 'jane@', role: 'staff', invite: STAFF_INVITE }).field, 'email');
  assert.equal(checkRegistration({ ...base, consent: false, role: 'staff', invite: STAFF_INVITE }).field, 'consent');
  assert.equal(checkRegistration({ ...base, name: ' ', role: 'staff', invite: STAFF_INVITE }).field, 'name');
  assert.equal(checkRegistration({ ...base }).field, 'role');
  assert.ok(validEmail('coach@riverside.org') && !validEmail('coach@riverside') && !validEmail('a b@c.org'));
});

test('one-time codes: six digits, expiry, wrong codes and a tries limit', () => {
  assert.match(makeCode(), /^\d{6}$/);
  assert.equal(makeCode(() => 42), '000042');
  const rec = { code: '123456', expires: 1000, tries: 0 };
  assert.ok(checkCode(rec, '123 456', 999).ok);
  assert.ok(checkCode(rec, '123456', 1001).restart, 'expired');
  assert.ok(checkCode(rec, '654321', 999).wrong);
  assert.match(checkCode(rec, '12', 999).error, /six digits/);
  assert.ok(checkCode({ ...rec, tries: 5 }, '123456', 999).restart, 'too many tries');
  assert.ok(checkCode(null, '123456').restart);
});

test('a club test needs a past date, a test, a result and a method', () => {
  const t = { sampledOn: '2026-11-20', test: 'E. coli', result: '126', method: 'Certified lab' };
  const today = new Date(2026, 10, 30);
  assert.ok(checkTest(t, today).ok);
  assert.equal(checkTest({ ...t, sampledOn: '2026-12-01' }, today).field, 'sampledOn');
  assert.equal(checkTest({ ...t, result: ' ' }, today).field, 'result');
  assert.equal(checkTest({ ...t, method: '' }, today).field, 'method');
});

test('staff edits: hidden clubs drop out and moved pins take the new spot', () => {
  const out = overrideClubs(clubs, { hidden: { b: { by: 'x' } }, pins: { c: { lat: 45.51, lng: -122.68 } } });
  assert.deepEqual(out.map((c) => c.id), ['a', 'c']);
  assert.equal(out[1].lat, 45.51);
  assert.equal(out[1].location_quality, 'staff');
  assert.deepEqual(out[1].flags, []);
  assert.equal(clubs[2].lat, 45.5, 'the directory record is not changed');
  assert.equal(overrideClubs(clubs, {}).length, 3);
});

test('labels and names', () => {
  assert.equal(clubLabel(clubs[0]), 'Riverside Boat Club (MA)');
  assert.equal(findClub(clubs, ' RIVERSIDE BOAT CLUB '), clubs[0]);
  assert.equal(initials('Jane van Doe'), 'JD');
  assert.equal(initials(''), '?');
  assert.equal(firstName('  Jane Doe'), 'Jane');
});

test('the prototype sends nothing: its only network call is the read-only health check', () => {
  const src = fs.readFileSync(new URL('../app/js/account.js', import.meta.url), 'utf8');
  const calls = src.match(/\bfetch\(\s*'[^']*'/g) || [];
  assert.deepEqual(calls, ["fetch('/api/health'"]);
  assert.doesNotMatch(src, /XMLHttpRequest|sendBeacon|WebSocket|new Image\(/);
  assert.doesNotMatch(src, /type="password"/, 'no password fields: sign-in is by one-time code');
});
