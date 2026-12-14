// End-to-end check against a running server with an EMPTY test database.
//   BASE=http://localhost:3111 npm run test:flow -- [path/to/teams.csv]
import assert from 'node:assert/strict';
import fs from 'node:fs';
const BASE = process.env.BASE ?? 'http://localhost:3111';
if (!/localhost|127\.0\.0\.1/.test(BASE)) throw new Error('This test writes data; run it on localhost only.');
const client = () => {
  let cookie = '';
  return async (url, method = 'GET', body) => {
    const r = await fetch(BASE + url, { method, headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    for (const c of r.headers.getSetCookie()) cookie = [...cookie.split('; ').filter((x) => x && !x.startsWith(c.split('=')[0] + '=')), c.split(';')[0]].join('; ');
    const text = await r.text();
    return { status: r.status, text, json: r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null };
  };
};
const ok = (n) => console.log('ok  ' + n);
const admin = client(), anon = client();
const act = (b) => admin('/api/admin', 'POST', b);
assert.equal((await anon('/api/admin')).status, 401);
assert.equal((await anon('/api/admin/credentials')).status, 401);
assert.equal((await anon('/api/rounds')).status, 401);
assert.equal((await anon('/api/admin/login', 'POST', { password: 'nope' })).status, 401);
assert.equal((await admin('/api/admin/login', 'POST', { password: process.env.ADMIN_PASSWORD })).status, 200);
assert.equal((await admin('/api/admin')).json.teams.length, 0, 'test database must be empty');
ok('admin routes are locked without login');

const csv = 'Team ID,Team Name,Team Leader,Leader Email,Members\n' + Array.from({ length: 12 }, (_, i) => `T${i},"Team, ${i}",L${i},l${i}@example.com,A; B`).join('\n') + '\nX,=1+1,Z,z@example.com,';
assert.equal((await act({ action: 'importTeams', csv })).json.added, 13);
assert.deepEqual((await act({ action: 'importTeams', csv })).json, { added: 0, updated: 13, skipped: 0 });
const creds = async () => (await admin('/api/admin/credentials')).text.trim().split('\r\n').slice(1).map((l) => l.slice(1, -1).split('","'));
const c1 = await creds();
assert.equal(new Set(c1.map((r) => r[7])).size, 13); assert.equal(c1[12][1], "'=1+1");
ok('import twice, unique passwords, spreadsheet formulas defused');

const tpl = await (await fetch(BASE + '/team-upload-template.csv')).text();
assert.equal((await act({ action: 'importTeams', csv: tpl })).status, 409);
assert.equal((await act({ action: 'importTeams', csv: tpl.replace('"EXAMPLE"', '"T0"') })).json.updated, 1);
assert.equal((await creds())[0][5], 'one@example.com; two@example.com');
await act({ action: 'importTeams', csv });
ok('upload template works and its example row is ignored');

const day = new Date(Date.now() + 86400000 + 330 * 60000).toISOString().slice(0, 10);
const round = { name: 'R1', date: day, start: '15:00', end: '16:30', minutes: 10, open: true, message: 'Join early. https://chat.example.com/x', autoMax: null, panels: [1, 2, 3].map((n) => ({ name: `P${n}`, meetUrl: `https://meet.example.com/${n}` })) };
assert.equal((await act({ action: 'saveRound', round: { ...round, panels: [{ name: 'P', meetUrl: 'javascript:alert(1)' }] } })).status, 409);
assert.equal((await act({ action: 'saveRound', round })).status, 200);
const teams = await Promise.all(c1.map(async (r) => { const t = client(); assert.equal((await t('/api/login', 'POST', { username: r[6].toLowerCase(), password: r[7] })).status, 200); return t; }));
assert.equal((await anon('/api/login', 'POST', { username: c1[0][6], password: c1[1][7] })).status, 401);
assert.equal((await teams[0]('/api/admin')).status, 401);
const view = async (t) => (await t('/api/rounds')).json[0];
const r = await view(teams[0]);
assert.equal(r.slots.length, 9); assert.equal(r.slots[0].free, 3);
ok('3:00 to 4:30 gives 9 ten-minute slots');

const book = (t, at) => t('/api/book', 'POST', { roundId: r.id, slotAt: at });
const race = await Promise.all(teams.map((t) => book(t, r.slots[0].at)));
assert.equal(race.filter((x) => x.status === 200).length, 3); assert.equal(race.filter((x) => x.status === 409).length, 10);
let st = (await admin('/api/admin')).json.rounds[0];
assert.equal(new Set(st.bookings.map((b) => b.panelId)).size, 3);
ok('13 teams at once on a 3-panel slot: exactly 3 get in, one per panel');

const win = teams[race.findIndex((x) => x.status === 200)], lose = teams[race.findIndex((x) => x.status === 409)];
assert.equal((await book(win, r.slots[8].at)).status, 409); assert.equal((await view(win)).booking.at, r.slots[0].at);
assert.equal((await win('/api/book', 'DELETE', { roundId: r.id })).status, 405);
assert.equal((await book(lose, '2020-01-01T00:00:00.000Z')).status, 409);
const twice = await Promise.all([1, 2, 3].map((i) => book(lose, r.slots[i].at)));
assert.equal(twice.filter((x) => x.status === 200).length, 1);
ok('a confirmed slot is final, even with three requests at once');
assert.equal((await view(win)).booking.link, 'waiting'); assert.ok(!(await win('/api/rounds')).text.includes('meet.example.com'));
assert.match((await view(win)).message, /^Join early/); assert.ok(!(await teams[12]('/api/rounds')).text.includes('Join early'));
ok('only booked teams get the message after booking');
ok('meeting link is not sent before the slot starts');

st = (await admin('/api/admin')).json.rounds[0];
const edit = { ...round, id: st.id, panels: st.panels, autoMax: null };
assert.equal((await act({ action: 'saveRound', round: { ...edit, start: '15:10' } })).status, 409);
assert.equal((await act({ action: 'saveRound', round: { ...edit, panels: st.panels.slice(1), removed: [st.panels[0].id] } })).status, 409);
assert.equal((await act({ action: 'saveRound', round: { ...edit, panels: [...st.panels, { name: 'P4', meetUrl: '' }] } })).status, 200);
assert.equal((await view(win)).panels, 4);
assert.equal((await act({ action: 'setOpen', id: st.id, open: false })).status, 200);
assert.equal((await book(teams[12], r.slots[4].at)).status, 409);
ok('edits that would drop a booked team are refused; closed rounds take no bookings');

// Auto-add: 1 slot x 2 panels, growing to 4, with 13 teams.
const find = async (name) => (await admin('/api/admin')).json.rounds.find((x) => x.name === name);
const two = [1, 2].map((n) => ({ name: `Panel ${n}`, meetUrl: '' }));
assert.equal((await act({ action: 'saveRound', round: { ...round, name: 'Auto', end: '15:10', panels: two, autoMax: 2 } })).status, 409);
await act({ action: 'saveRound', round: { ...round, name: 'Auto', end: '15:10', panels: two, autoMax: 4 } });
let a = await find('Auto');
const take = (t) => t('/api/book', 'POST', { roundId: a.id, slotAt: a.startsAt });
assert.equal((await take(teams[0])).status, 200); assert.equal((await find('Auto')).panels.length, 2);
assert.equal((await take(teams[1])).status, 200); a = await find('Auto');
assert.deepEqual(a.panels.map((p) => p.name), ['Panel 1', 'Panel 2', 'Panel 3']);
await act({ action: 'saveRound', round: { ...round, id: a.id, name: 'Auto', end: '15:10', panels: a.panels.slice(0, 2), autoMax: 4 } });
assert.equal((await find('Auto')).panels.length, 3, 'a stale form must not delete an auto-added panel');
for (let i = 0; i < 4; i++) await Promise.all(teams.slice(2).map(take));
a = await find('Auto');
assert.equal(a.panels.length, 4); assert.equal(a.bookings.length, 4);
await act({ action: 'saveRound', round: { ...round, name: 'Fixed', end: '15:10', panels: two, autoMax: null } });
const f = await find('Fixed');
await Promise.all(teams.map((t) => t('/api/book', 'POST', { roundId: f.id, slotAt: f.startsAt })));
assert.equal((await find('Fixed')).panels.length, 2); assert.equal((await find('Fixed')).bookings.length, 2);
ok('a new panel opens only when all are full, stops at the maximum, and never with the toggle off');

// A round that started a few minutes ago: link is out, later slots still bookable.
const ist = (m) => new Date(Date.now() + (330 + m) * 60000).toISOString();
const live = { ...round, name: 'Live', date: ist(0).slice(0, 10), start: ist(-5).slice(11, 16), end: ist(40).slice(11, 16) };
if (ist(-5).slice(0, 10) === ist(40).slice(0, 10)) {
  await act({ action: 'saveRound', round: live });
  const see = async () => (await teams[0]('/api/rounds')).json.find((x) => x.name === 'Live');
  const l = await see();
  assert.equal((await teams[0]('/api/book', 'POST', { roundId: l.id, slotAt: l.slots[0].at })).status, 409);
  assert.equal((await teams[0]('/api/book', 'POST', { roundId: l.id, slotAt: l.slots[1].at })).status, 200);
  const b0 = (await see()).booking;
  assert.equal(b0.link, 'waiting'); assert.equal(b0.meetUrl, '');
  assert.equal(Date.parse(b0.closesAt) - Date.parse(b0.at), 40 * 60000);
  const own = (await find('Live'));
  assert.equal(own.linkExtra, 30);
  assert.ok(!(await teams[5]('/api/rounds')).text.includes('meet.example.com'));
  ok('a running round still hides the link until the slot of that team begins');
} else console.log('--  skipped the link release check (too close to midnight)');

// Offline is a per-round option.
const goOff = (t, id) => t('/api/offline', 'POST', { roundId: id });
assert.equal((await anon('/api/offline', 'POST', { roundId: r.id })).status, 401);
assert.equal((await goOff(teams[5], f.id)).status, 409, 'round without an offline option');
const offRound = { ...round, name: 'Hybrid', offline: { start: '15:30', end: '16:30', venue: 'Main Hall' } };
assert.equal((await act({ action: 'saveRound', round: { ...offRound, offline: { start: '16:30', end: '15:30', venue: '' } } })).status, 409);
await act({ action: 'saveRound', round: offRound });
let h = await find('Hybrid'); assert.equal(h.offline.venue, 'Main Hall');
const mixed = await Promise.all([goOff(teams[5], h.id), teams[5]('/api/book', 'POST', { roundId: h.id, slotAt: h.startsAt })]);
assert.equal(mixed.filter((x) => x.status === 200).length, 1, 'offline and online at the same instant: one wins');
assert.equal((await goOff(teams[6], h.id)).status, 200);
const hv = (await teams[6]('/api/rounds')).json.find((x) => x.id === h.id);
assert.equal(hv.attendingOffline, true); assert.match(hv.message, /^Join early/); assert.equal(hv.booking, null);
assert.equal((await teams[6]('/api/book', 'POST', { roundId: h.id, slotAt: h.startsAt })).status, 409);
h = await find('Hybrid');
assert.equal((await act({ action: 'saveRound', round: { ...offRound, id: h.id, panels: h.panels, offline: null } })).status, 409);
const t6 = h.offlineTeams.find((t) => t.username === c1[6][6]);
await act({ action: 'clearBooking', roundId: h.id, teamId: t6.teamId });
assert.equal((await teams[6]('/api/book', 'POST', { roundId: h.id, slotAt: h.startsAt })).status, 200);
assert.equal((await goOff(teams[6], h.id)).status, 409);
ok('offline is set per round; a team gets offline or online, never both');

// Event settings
const ev = { name: 'Test Hack', portal: 'Judging Portal', prefix: 'th27', partners: false };
assert.equal((await anon('/api/admin', 'POST', { action: 'saveEvent', event: ev })).status, 401);
assert.equal((await act({ action: 'saveEvent', event: { ...ev, logo: 'data:image/svg+xml;base64,AAAA' } })).status, 409);
assert.equal((await act({ action: 'saveEvent', event: { ...ev, logo: 'data:image/png;base64,iVBORw0KGgo=' } })).status, 200);
const home = (await anon('/')).text;
assert.ok(home.includes('JUDGING PORTAL') && home.includes('/api/logo?v=2') && home.includes('TH27-001') && !home.includes('mlh_dark'));
assert.equal((await fetch(BASE + '/api/logo')).headers.get('content-type'), 'image/png');
await act({ action: 'importTeams', csv: 'Team ID,Team Name\nNEW,New Team' });
assert.equal((await creds()).find((x) => x[0] === 'NEW')[6], 'TH27-014'); const pwOf = async (u) => (await creds()).find((x) => x[6] === u)[7];
assert.equal(await pwOf(c1[0][6]), c1[0][7]);
ok('event name, title, logo and username prefix are editable');

const all = (await admin('/api/admin')).json.teams;
await act({ action: 'resetPassword', id: all.find((t) => t.username === c1[0][6]).id });
assert.equal((await teams[0]('/api/rounds')).status, 401);
assert.notEqual(await pwOf(c1[0][6]), c1[0][7]); assert.equal(await pwOf(c1[1][6]), c1[1][7]);
ok('a password reset logs the team out and changes only that team');

const file = process.argv[2];
if (file) console.log('ok  real CSV:', JSON.stringify((await act({ action: 'importTeams', csv: fs.readFileSync(file, 'utf8'), vitOnly: true })).json));

assert.equal((await act({ action: 'clearEvent' })).status, 409);
assert.equal((await act({ action: 'clearEvent', confirm: 'DELETE' })).status, 200);
const end = (await admin('/api/admin')).json; assert.equal(end.teams.length + end.rounds.length, 0); assert.equal(end.event.name, 'Test Hack');
ok('starting a new event needs confirmation and keeps the event details');
