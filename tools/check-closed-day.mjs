// A CLOSED DAY NEVER GETS ANOTHER NIGHT'S TIPS (Jarvis's tip-out sweep H1 + his Christmas addendum, 12/24).
// The midnight catch-up filed the LIVE SCREEN under whatever date had just ended, and the screen was stamped with the
// calendar day of its last edit. After a closed day (Mondays, Christmas), or a close that ran past midnight, the last
// night worked was filed again under the closed day, and the Watch Tower pays any date in the period. It pays a lone
// DRAFT too, when a date has no final. So a closed day must get no final AND no draft.
//
//     node tools/check-closed-day.mjs        (with tools/check-stale-live-state.mjs and tools/check-christmas.mjs)
//
// Runs the page's REAL script (tools/page.mjs: node:vm, fake clock, fetch stubbed, nothing leaves the machine).
// Made-up people only — this repo is public.
import { loadPage, ok, show, done } from './page.mjs';

const crew = (a, b) => [
  { id: 1, name: 'Server Alpha', role: 'Server', hours: 0, svcChg: a, cash: 0 },
  { id: 2, name: 'Server Echo', role: 'Server', hours: 0, svcChg: b, cash: 0 },
  { id: 3, name: 'Bar Bravo', role: 'Bartender', hours: 6, svcChg: 0, cash: 0 },
  { id: 4, name: 'Runner Delta', role: 'Runner', hours: 5, svcChg: 0, cash: 0 },
];
const finals = (p, d) => p.backend.log.filter((e) => !e.draft && e.date === d);
const drafts = (p, d) => p.backend.log.filter((e) => e.draft && e.date === d);
const tips = (e) => e.servers.map((s) => s.name + ' ' + s.tips).join(', ');
const enter = (p, list) => p.run(`employees = ${JSON.stringify(list)}; nextId = 9; persistEmployees()`);
const fix = (p, v) => p.run(`employees[0].svcChg = ${v}; persistEmployees()`);
const reload = (p, now, extra = {}) => loadPage({ now, store: { ...p.ls }, backendLog: JSON.parse(JSON.stringify(p.backend.log)), ...extra });

// ── 1. Christmas: the iPad is woken on Christmas Day (after 3 AM), then on 12/26 ─────────────────────────────────────
console.log('1. 12/24 worked, the close past midnight (12:20 AM fix, then Save); the iPad is woken on closed 12/25, then 12/26');
{
  const p = await loadPage({ now: '2026-12-24T15:30:00', store: { busserPoolMode: '1' } });
  enter(p, crew(900, 700));
  await p.setNow('2026-12-25T00:20:00'); fix(p, 910);
  p.run('saveToLog()'); await p.advance(30_000);
  await p.visibility(true);
  p.sleepUntil('2026-12-25T11:00:00'); await p.visibility(false); await p.advance(60_000);   // Christmas Day: somebody taps it
  show('Christmas Day: report date on screen', p.el('reportDate').value + ' · backup badge ' + (p.el('backupStatus').style.display || 'shown'));
  ok(drafts(p, '12/25/2026').length === 0 && finals(p, '12/25/2026').length === 0, '⛔ woken on closed 12/25 (the date rolled at 3 AM): nothing is backed up under 12/25, though 12/24\'s crew is still on screen');
  ok(p.el('backupStatus').style.display === 'none', '…and the badge does not claim a backup that is not happening');
  await p.visibility(true);
  p.sleepUntil('2026-12-26T15:00:00'); await p.visibility(false); await p.advance(5_000);
  show('12/25 entries', p.backend.log.filter((e) => e.date === '12/25/2026').map((e) => (e.draft ? 'draft ' : 'FINAL ') + tips(e)));
  ok(finals(p, '12/25/2026').length === 0 && drafts(p, '12/25/2026').length === 0, '⛔ woken again on 12/26: closed 12/25 gets no final and no draft');
  ok(finals(p, '12/24/2026').length >= 1 && finals(p, '12/24/2026').every((e) => e.date === '12/24/2026'), '12/24 keeps its own final(s), dated 12/24');
}

// ── 2. Christmas on a page that never sleeps (a desktop tab left open) ───────────────────────────────────────────────
console.log('\n2. the same night on a page that never sleeps, straight through to 12/26');
{
  const p = await loadPage({ now: '2026-12-24T15:30:00', store: { busserPoolMode: '1' } });
  enter(p, crew(900, 700));
  await p.setNow('2026-12-25T00:20:00'); fix(p, 910);
  p.run('saveToLog()');
  await p.setNow('2026-12-26T00:05:00');
  ok(finals(p, '12/25/2026').length === 0 && drafts(p, '12/25/2026').length === 0, '⛔ never-sleeping page: closed 12/25 gets no final and no draft');
}

// ── 3. A Monday banquet ──────────────────────────────────────────────────────────────────────────────────────────────
console.log('\n3. a Monday banquet: Sunday saved, the iPad resumed Monday afternoon, the banquet entered');
for (const savedByHand of [true, false]) {
  const p = await loadPage({ now: '2026-12-20T16:00:00', store: { busserPoolMode: '1' } });
  enter(p, crew(612.4, 488.15));
  await p.setNow('2026-12-20T21:30:00'); p.run('saveToLog()'); await p.advance(30_000);
  await p.visibility(true);
  p.sleepUntil('2026-12-21T16:00:00'); await p.visibility(false); await p.advance(30_000);
  enter(p, [{ id: 11, name: 'Server Golf', role: 'Server', hours: 0, svcChg: 350, cash: 0 }, { id: 12, name: 'Bar Bravo', role: 'Bartender', hours: 4, svcChg: 0, cash: 0 }]);
  await p.setNow('2026-12-21T22:00:00');
  if (savedByHand) p.run('saveToLog()');
  await p.advance(30_000); await p.visibility(true);
  p.sleepUntil('2026-12-22T15:00:00'); await p.visibility(false); await p.advance(5_000);
  const mon = finals(p, '12/21/2026');
  show('Monday finals (' + (savedByHand ? 'saved by hand' : 'save forgotten') + ')', mon.map((e) => (e.autoSaved ? 'auto ' : 'hand ') + tips(e)));
  if (savedByHand) ok(mon.length === 1 && !mon[0].autoSaved && tips(mon[0]) === 'Server Golf 350', '⛔ a Monday banquet saved by hand still files, under Monday, once');
  else ok(mon.length === 1 && mon[0].autoSaved === true && tips(mon[0]) === 'Server Golf 350', '⛔ a Monday banquet whose save was forgotten is filed by the failsafe, under Monday, once');
  ok(p.backend.log.every((e) => e.date !== '12/21/2026' || !/Server Alpha/.test(tips(e))), '…and no Monday entry carries Sunday\'s crew');
}

// ── 4. The forgotten-save failsafe still files a night once, under its own date ─────────────────────────────────────
console.log('\n4. a forgotten Save to Log');
{
  const p = await loadPage({ now: '2026-12-18T16:00:00', store: { busserPoolMode: '1' } });
  enter(p, crew(400, 300));
  await p.setNow('2026-12-19T00:05:00');
  const fri = finals(p, '12/18/2026');
  show('never-sleeping: Friday finals at 12:05 AM', fri.map((e) => (e.autoSaved ? 'auto ' : '') + tips(e)));
  ok(fri.length === 1 && fri[0].autoSaved === true && tips(fri[0]) === 'Server Alpha 400, Server Echo 300', '⛔ never-sleeping page: the forgotten night is filed once, under Friday, with Friday\'s figures');
  await p.setNow('2026-12-20T00:05:00');                 // through Saturday (nobody entered Saturday on this device)
  ok(finals(p, '12/18/2026').length === 1, '…still once, a day later');
  ok(finals(p, '12/19/2026').length === 0 && drafts(p, '12/19/2026').length === 0, '⛔ …and Friday\'s figures are never filed or backed up under Saturday');
}
{
  const p = await loadPage({ now: '2026-12-18T16:00:00', store: { busserPoolMode: '1' } });
  enter(p, crew(400, 300));
  await p.setNow('2026-12-18T23:30:00'); await p.visibility(true);
  p.sleepUntil('2026-12-19T15:00:00'); await p.visibility(false); await p.advance(60_000);
  const fri = finals(p, '12/18/2026');
  ok(fri.length === 1 && tips(fri[0]) === 'Server Alpha 400, Server Echo 300', '⛔ the iPad locked at 11:30 PM and woken the next afternoon: the night is filed once, under Friday');
  ok(finals(p, '12/19/2026').length === 0 && drafts(p, '12/19/2026').length === 0, '…and nothing is filed or backed up under Saturday');
}

// ── 5. The service night (3 AM rule) ─────────────────────────────────────────────────────────────────────────────────
console.log('\n5. the service night: a close past midnight stays on its night');
{
  const p = await loadPage({ now: '2026-12-18T16:00:00', store: { busserPoolMode: '1' } });
  enter(p, crew(400, 300));
  await p.setNow('2026-12-19T00:20:00'); fix(p, 410);
  ok(p.ls.employeesDate === '2026-12-18', '⛔ a figure fixed at 12:20 AM stamps the screen with Friday\'s night, not Saturday', p.ls.employeesDate);
  const q = await reload(p, '2026-12-19T00:30:00');          // iOS reloads the tab mid-close
  const names = q.run('employees.filter(function(e){return e.name}).map(function(e){return e.name+" "+e.svcChg}).join(", ")');
  show('reloaded at 12:30 AM: on screen', names + ' · report date ' + q.el('reportDate').value);
  ok(names === 'Server Alpha 410, Server Echo 300, Bar Bravo 0, Runner Delta 0' && q.el('reportDate').value === '2026-12-18', '⛔ a reload at 12:30 AM keeps the night being closed, and its date');
  q.run('saveToLog()'); await q.advance(5_000);
  ok(q.alerts.includes('Saved to log for 12/18/2026') && finals(q, '12/18/2026').some((e) => tips(e) === 'Server Alpha 410, Server Echo 300'), '…and Save to Log files it under Friday', q.alerts);
  const r = await reload(q, '2026-12-19T16:00:00');            // the next afternoon
  ok(r.run('employees.filter(function(e){return e.name}).length') === 0 && r.el('reportDate').value === '2026-12-19', 'the next afternoon\'s reload is a new day: last night\'s crew is cleared, though a figure was fixed after midnight');
}
{
  // The 3 AM line itself (Jarvis's G10, 12/24: `< 3` → `< 2` survived). 2:30 AM is still the night before; 3:30 AM is the new day.
  const onScreen = (q) => q.run('employees.filter(function(e){return e.name}).map(function(e){return e.name+" "+e.svcChg}).join(", ")');
  const p = await loadPage({ now: '2026-12-18T16:00:00', store: { busserPoolMode: '1' } });
  enter(p, crew(400, 300));
  await p.setNow('2026-12-19T02:30:00'); fix(p, 420);
  ok(p.ls.employeesDate === '2026-12-18', '⛔ an edit at 2:30 AM still stamps the night before (the line is 3 AM, not 2 AM)', p.ls.employeesDate);
  const q = await reload(p, '2026-12-19T02:30:30');
  ok(onScreen(q) === 'Server Alpha 420, Server Echo 300, Bar Bravo 0, Runner Delta 0' && q.el('reportDate').value === '2026-12-18', '⛔ a reload at 2:30 AM keeps the screen and its date', onScreen(q) + ' · ' + q.el('reportDate').value);
  const r = await reload(p, '2026-12-19T03:30:00');
  ok(onScreen(r) === '' && r.el('reportDate').value === '2026-12-19' && r.backend.log.every((e) => e.date !== '12/19/2026'), '⛔ a reload at 3:30 AM is the new day: the crew is cleared, and nothing of it goes under the new date', onScreen(r) + ' · ' + r.el('reportDate').value);
  const s = await loadPage({ now: '2026-12-19T03:30:00', store: { busserPoolMode: '1' } });
  enter(s, crew(10, 20));
  ok(s.ls.employeesDate === '2026-12-19', '⛔ an edit at 3:30 AM stamps the new day (the line is 3 AM, not 4 AM)', s.ls.employeesDate);
}
{
  // offline all night (no drafts reached the cloud), a figure fixed after midnight, Save forgotten; reloaded online the next day
  const p = await loadPage({ now: '2026-12-18T16:00:00', store: { busserPoolMode: '1' }, failWrites: true });
  enter(p, crew(400, 300));
  await p.setNow('2026-12-19T00:20:00'); fix(p, 410); await p.advance(30_000);
  const q = await reload(p, '2026-12-19T16:00:00', { failWrites: false });
  await q.advance(5_000);
  show('entries after the online reload', q.backend.log.map((e) => (e.draft ? 'draft ' : 'FINAL ') + e.date + ' ' + tips(e)));
  const flushed = q.calls.filter((c) => c.method === 'POST' && c.body && c.body.autoBackup && c.body.draft).map((c) => c.body.date + ' ' + tips(c.body));
  show('the new-day backup sent', flushed);
  ok(flushed.length === 1 && flushed[0] === '12/18/2026 Server Alpha 410, Server Echo 300', '⛔ the new-day backup of last night is dated by the night it holds (Friday), not the day of its last edit');
  ok(finals(q, '12/18/2026').length === 1 && tips(finals(q, '12/18/2026')[0]) === 'Server Alpha 410, Server Echo 300', '…and the catch-up files it once, under Friday');
  ok(q.backend.log.every((e) => e.date !== '12/19/2026'), '⛔ …and nothing carries Friday\'s crew under Saturday');
}

// ── 6. A report date picked by hand ──────────────────────────────────────────────────────────────────────────────────
console.log('\n6. Friday\'s tip-out typed on Saturday afternoon, with the report date set to Friday by hand');
{
  const p = await loadPage({ now: '2026-12-19T15:00:00', store: { busserPoolMode: '1' } });
  p.el('reportDate').value = '2026-12-18'; p.run('saveSettings()');
  enter(p, crew(400, 300));
  await p.advance(30_000);
  ok(drafts(p, '12/18/2026').length === 1 && p.backend.log.every((e) => e.date === '12/18/2026'), '⭐ a missed night typed up the next day is still backed up, under the night picked (Friday), as before, and nothing goes under Saturday', p.backend.log.map((e) => (e.draft ? 'draft ' : 'FINAL ') + e.date));
  p.run('saveToLog()'); await p.advance(5_000);
  ok(finals(p, '12/18/2026').length === 1 && p.alerts.includes('Saved to log for 12/18/2026'), 'Save to Log files it under the date picked (Friday)');
  await p.setNow('2026-12-20T00:05:00');
  ok(finals(p, '12/19/2026').length === 0 && drafts(p, '12/19/2026').length === 0, '⛔ at the next midnight, the catch-up does not file it again under Saturday');
}

// ── 7. The sweep's Sunday / closed Monday / Tuesday case leaves no Monday DRAFT either ───────────────────────────────
console.log('\n7. Sunday saved; the iPad woken on closed Monday, then Tuesday');
{
  const p = await loadPage({ now: '2026-12-20T16:00:00', store: { busserPoolMode: '1' } });
  enter(p, crew(612.4, 488.15));
  await p.setNow('2026-12-20T21:30:00'); p.run('saveToLog()'); await p.advance(30_000);
  await p.visibility(true);
  p.sleepUntil('2026-12-21T10:00:00'); await p.visibility(false); await p.advance(60_000);
  await p.visibility(true);
  p.sleepUntil('2026-12-22T15:00:00'); await p.visibility(false); await p.advance(5_000);
  ok(finals(p, '12/21/2026').length === 0 && drafts(p, '12/21/2026').length === 0, '⛔ closed Monday gets no final and no draft (the Watch Tower pays a lone draft)');
  const q = await reload(p, '2026-12-22T15:30:00');
  await q.advance(5_000);
  ok(q.backend.log.every((e) => e.date !== '12/21/2026'), '…nor after a full reload on Tuesday');
}

// ── 8. The live screen is still the failsafe's first choice for its own night ────────────────────────────────────────
console.log('\n8. a forgotten save whose balance sheet was counted after the last backup (the backup skips a balance-only change)');
{
  const BAL = ['balStartBar', 'balStartDine', 'balCash', 'balTips', 'balPayout', 'balEndBar', 'balEndDine'];
  const p = await loadPage({ now: '2026-12-18T16:00:00', store: { busserPoolMode: '1' } });
  enter(p, crew(400, 300));
  await p.setNow('2026-12-18T23:30:00');
  p.el('balDate').value = '2026-12-18';
  BAL.forEach((id, i) => { p.el(id).value = String(100 + i); });
  await p.setNow('2026-12-18T23:59:30');
  const before = drafts(p, '12/18/2026');
  ok(before.length >= 1 && before.every((d) => !d.balance), '(at 11:59 PM, the backup in the cloud has no balance sheet: a balance-only change does not trigger one)', before.map((d) => d.balance));
  await p.setNow('2026-12-19T00:05:00');
  const fri = finals(p, '12/18/2026');
  show('Friday final', fri.map((e) => tips(e) + ' | balance ' + JSON.stringify(e.balance)));
  ok(fri.length === 1 && !!fri[0].balance && fri[0].balance.cash === 102, '⛔ the night is filed from the live screen, balance sheet included, not from the older backup without it');
}

// ── 9. The date rolled before the catch-up ran ──────────────────────────────────────────────────────────────────────
console.log('\n9. a forgotten save; the iPad asleep two days; the 3 AM date roll runs before the catch-up on wake');
{
  const p = await loadPage({ now: '2026-12-18T16:00:00', store: { busserPoolMode: '1' } });
  enter(p, crew(400, 300));
  await p.setNow('2026-12-18T23:30:00'); await p.visibility(true);
  p.sleepUntil('2026-12-20T15:00:00');
  p.run('refreshDateToToday()');                         // the overdue 3 AM timer happens to fire first
  await p.visibility(false); await p.advance(60_000);
  const fri = finals(p, '12/18/2026');
  ok(fri.length === 1 && tips(fri[0]) === 'Server Alpha 400, Server Echo 300', '⛔ the live screen is not re-dated: Friday\'s own backup is promoted, under Friday, once');
  ok(p.backend.log.every((e) => e.date === '12/18/2026'), '…and nothing is filed or backed up under Saturday or Sunday', p.backend.log.map((e) => e.date));
}
done();
