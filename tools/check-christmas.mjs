// Christmas: 12/24 is worked and its close runs past midnight (a figure fixed at 12:20 AM, then Save to Log);
// 12/25 is closed. Does anything file a FINAL for 12/25? Two ways the page comes back on 12/26:
//   C1: resumed (iOS woke the tab), C2: fully reloaded (closed and reopened).
// And a control (C3): the same night with no edit after midnight, reloaded on 12/26.
// Runs the real page script (page.mjs). Made-up people.
//   TZ=America/Chicago node tools/check-christmas.mjs
import { loadPage, ok, show, done } from './page.mjs';

const eve = [
  { id: 1, name: 'Server Alpha', role: 'Server', hours: 0, svcChg: 900, cash: 0 },
  { id: 2, name: 'Server Echo', role: 'Server', hours: 0, svcChg: 700, cash: 0 },
  { id: 3, name: 'Bar Bravo', role: 'Bartender', hours: 6, svcChg: 0, cash: 0 },
  { id: 4, name: 'Runner Delta', role: 'Runner', hours: 5, svcChg: 0, cash: 0 },
];
const finalsFor = (p, d) => p.backend.log.filter((e) => !e.draft && e.date === d);
const draftsFor = (p, d) => p.backend.log.filter((e) => e.draft && e.date === d);
const servers = (e) => e.servers.map((s) => s.name + ' ' + s.tips).join(', ');

async function christmasEve({ editAfterMidnight }) {
  const p = await loadPage({ now: '2026-12-24T15:30:00', store: { busserPoolMode: '1' } });
  p.run(`employees = ${JSON.stringify(eve)}; nextId = 5; persistEmployees()`);
  await p.setNow('2026-12-24T23:50:00');
  if (editAfterMidnight) {
    await p.setNow('2026-12-25T00:20:00');            // the close runs past midnight: one figure fixed
    p.run('employees[0].svcChg = 910; persistEmployees()');
  }
  p.run('saveToLog()');
  await p.advance(30_000);
  await p.visibility(true);                             // screen locks
  return p;
}

console.log('C1. Christmas Eve saved at 12:20 AM after a fix; the iPad tab is RESUMED on 12/26');
const a = await christmasEve({ editAfterMidnight: true });
show('12/24 finals after the save', finalsFor(a, '12/24/2026').length);
a.sleepUntil('2026-12-26T15:00:00');
await a.visibility(false); await a.advance(5_000);
const a25 = finalsFor(a, '12/25/2026');
show('finals filed for closed 12/25', a25.length + (a25[0] ? ' (autoSaved=' + a25[0].autoSaved + '): ' + servers(a25[0]) : ''));
ok(a25.length === 0, 'resumed on 12/26: closed 12/25 gets no tip-out entry');

console.log('\nC2. the same night; the tab is fully RELOADED on 12/26 (closed and reopened)');
const b = await christmasEve({ editAfterMidnight: true });
const log = JSON.parse(JSON.stringify(b.backend.log));
const ls = { ...b.ls };
const b2 = await loadPage({ now: '2026-12-26T15:00:00', store: ls, backendLog: log });
await b2.advance(5_000);
const b25 = finalsFor(b2, '12/25/2026');
show('drafts for 12/25', draftsFor(b2, '12/25/2026').length);
show('finals filed for closed 12/25', b25.length + (b25[0] ? ' (autoSaved=' + b25[0].autoSaved + '): ' + servers(b25[0]) : ''));
ok(b25.length === 0, 'reloaded on 12/26: closed 12/25 gets no tip-out entry');

console.log('\nC3. control: saved at 11:50 PM, no edit after midnight, reloaded on 12/26');
const c = await christmasEve({ editAfterMidnight: false });
const c2 = await loadPage({ now: '2026-12-26T15:00:00', store: { ...c.ls }, backendLog: JSON.parse(JSON.stringify(c.backend.log)) });
await c2.advance(5_000);
const c25 = finalsFor(c2, '12/25/2026');
show('finals filed for closed 12/25', c25.length);
ok(c25.length === 0, 'control: closed 12/25 gets no tip-out entry');
done();
