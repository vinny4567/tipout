// The midnight catch-up's "fresh rollover" branch files the page's LIVE state as the final entry for
// whatever date just ended, overwriting the entry's own date (entry.date = justEnded). It trusts that
// the live state IS that night — "live state still holds the just-ended crew". On a day with no
// tip-out (Angeli's is closed Mondays; holidays) the live state is the PREVIOUS night's.
// Runs the real page (init, Save to Log, autosave, visibility catch-up). Made-up people.
//   TZ=America/Chicago node tools/check-stale-live-state.mjs
import { loadPage, ok, show, done } from './page.mjs';

const sunday = [
  { id: 1, name: 'Server Alpha', role: 'Server', hours: 0, svcChg: 612.4, cash: 0 },
  { id: 2, name: 'Server Echo', role: 'Server', hours: 0, svcChg: 488.15, cash: 0 },
  { id: 3, name: 'Bar Bravo', role: 'Bartender', hours: 0, svcChg: 0, cash: 0 },
  { id: 4, name: 'Runner Delta', role: 'Runner', hours: 5, svcChg: 0, cash: 0 },
];
const finalsFor = (p, d) => p.backend.log.filter((e) => !e.draft && e.date === d);

console.log('A. host-stand iPad: Sunday 12/20 saved properly; somebody wakes the iPad on closed Monday 12/21; the closer wakes it Tuesday');
const p = await loadPage({ now: '2026-12-20T16:00:00', store: { busserPoolMode: '1' } });
p.run(`employees = ${JSON.stringify(sunday)}; nextId = 5; persistEmployees()`);
await p.setNow('2026-12-20T21:30:00');
p.run('saveToLog()');
await p.advance(30_000);
show('Sunday finals', finalsFor(p, '12/20/2026').length);
await p.visibility(true);                       // 10pm: screen locks, JS suspended
p.sleepUntil('2026-12-21T10:00:00');
await p.visibility(false); await p.advance(60_000);   // Monday (closed): someone taps the iPad
await p.visibility(true);
p.sleepUntil('2026-12-22T15:00:00');
await p.visibility(false); await p.advance(5_000);    // Tuesday: the closer wakes it
const mon = finalsFor(p, '12/21/2026');
show('final entries now filed for closed Monday 12/21', mon.length);
if (mon[0]) show('Monday 12/21 entry (autoSaved=' + mon[0].autoSaved + ')', mon[0].servers.map((s) => s.name + ' tips ' + s.tips + ' keeps ' + s.remaining).join(', ') + ' | pools ' + JSON.stringify(mon[0].pools));
ok(mon.length === 0, 'a closed day gets no tip-out entry');

console.log('\nB. a page that never sleeps (e.g. a desktop browser tab left open on the office Mac) holding the last night worked');
const q = await loadPage({ now: '2026-12-20T16:00:00', store: { busserPoolMode: '1' } });
q.run(`employees = ${JSON.stringify(sunday)}; nextId = 5; persistEmployees()`);
await q.setNow('2026-12-20T21:30:00');
q.run('saveToLog()');
await q.advance(5_000);
await q.setNow('2026-12-22T00:03:00');           // runs straight through Monday
const mon2 = finalsFor(q, '12/21/2026');
show('final entries filed for closed Monday 12/21', mon2.length);
if (mon2[0]) show('Monday 12/21 entry', mon2[0].servers.map((s) => s.name + ' keeps ' + s.remaining).join(', ') + ' | runner ' + mon2[0].runners.map((r) => r.tipReceived) + ' | busser pool ' + mon2[0].pools.busser);
ok(mon2.length === 0, 'a closed day gets no tip-out entry (never-sleeping page)');
const sun2 = finalsFor(q, '12/20/2026')[0];
ok(!(mon2[0] && sun2 && JSON.stringify(mon2[0].servers) === JSON.stringify(sun2.servers)), 'no night is filed under two dates');
done();
