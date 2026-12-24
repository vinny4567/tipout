// Direct-tip search covers the WHOLE staff list (Vinny 12/21) — runs the REAL page code and sw.js.
//   node tools/check-direct-staff.mjs [index.html] [sw.js]
// Every person below is MADE UP (this repo is public). The answer has the exact shape of the
// scheduler's GET /api/roster/all (src/app/api/roster/all/route.ts): {count, counts, employees[]}.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const PAGE = fs.readFileSync(process.argv[2] || path.join(here, '..', 'index.html'), 'utf8');
const SW = fs.readFileSync(process.argv[3] || path.join(here, '..', 'sw.js'), 'utf8');
let fails = 0, oks = 0;
const ok = (cond, what) => { if (cond) { oks++; console.log('  ok    ' + what); } else { fails++; console.log('  FAIL  ' + what); } };
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what + (JSON.stringify(a) === JSON.stringify(b) ? '' : '  got ' + JSON.stringify(a) + ' want ' + JSON.stringify(b)));
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setImmediate(r)); };

function slice(from, to) {
  const a = PAGE.indexOf(from); if (a < 0) throw new Error('anchor missing: ' + from);
  const b = PAGE.indexOf(to, a); if (b < 0) throw new Error('anchor missing: ' + to);
  return PAGE.slice(a, b);
}
const MAP_ROLE = (() => { const a = PAGE.indexOf('function mapPositionToRole(pos) {'); return PAGE.slice(a, PAGE.indexOf('\n}\n', a) + 3); })();
const DIRECT = slice('// --- Direct Tips ---', 'function syncDirectTipsToGoogleSheets');

function el(tag) {
  return { tag, style: {}, value: '', _t: '', children: [], listeners: {}, htmlSets: 0, _h: '',
    set textContent(v) { this._t = String(v); this.children = []; },
    get textContent() { return this._t + this.children.map((c) => c.textContent).join(''); },
    set innerHTML(v) { this.htmlSets++; this._h = String(v); this.children = []; },
    get innerHTML() { return this._h; },
    appendChild(c) { this.children.push(c); return c; },
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
    click() { (this.listeners.click || []).forEach((f) => f()); } };
}
function world({ key = 'test-key-not-real', store = {}, answer } = {}) {
  const els = {}, ls = Object.assign({}, store), calls = [], clock = { t: 1_000_000 };
  class FakeDate extends Date { static now() { return clock.t; } }
  const ctx = vm.createContext({
    console: { log() {}, error() {} }, alert() {}, Date: FakeDate, JSON, Math, Promise, Array, Object, String, Error,
    SCHEDULER_API_KEY: key,
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } },
    document: { getElementById: (id) => (els[id] = els[id] || el(id)), createElement: (t) => el(t), createTextNode: (t) => ({ textContent: t }) },
    // capped: a runaway reader (each answer starting another read) is reported by the count
    // assertions below instead of hanging the check
    fetch: (url, init) => { calls.push({ url, init }); return calls.length > 20 ? new Promise(() => {}) : answer(calls.length); },
  });
  vm.runInContext('var roster = ' + JSON.stringify({
    Server: ['Alicia Example', 'Jenna Rostered'], Bartender: ["Kirsten O'Harrow", 'Prissy Lagacey'],
    Busser: ['Lauren Jenkinsfield'], Runner: ['Riley Runner'] }) + ';\n' + MAP_ROLE + '\n' + DIRECT, ctx);
  const run = (code) => vm.runInContext(code, ctx);
  const type = (q) => { els.directSearch = els.directSearch || el('input'); els.directSearch.value = q; run('filterDirectNames()'); };
  const shown = () => (els.directSearchResults ? els.directSearchResults.children : []).map((r) => r.children[0].textContent + '|' + r.children[1].textContent);
  return { ctx, els, ls, calls, clock, run, type, shown };
}
const reply = (status, body) => Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });
const P = (o) => Object.assign({ id: null, nickname: null, phone: null, role: 'employee', active: true, positions: [], paychex_id: null, rate: null, since: null, source: 'app' }, o);
const EMPLOYEES = [
  P({ id: 11, name: 'Lauren Jenkinsfield', phone: '(555) 010-0001', positions: ['Busser'], paychex_id: 'PX-9001', rate: 15, source: 'both' }),
  P({ name: 'Jennalyn Weddingham', role: null, paychex_id: 'PX-9002', rate: 18, source: 'payroll' }),
  P({ id: 12, name: 'Kirsten OHarrow', phone: '(555) 010-0003', positions: ['Bartender'] }),
  P({ id: 13, name: 'Prissy La Gacey', positions: ['Bartender'] }),
  P({ id: 14, name: 'Jenson Formerly', active: false, positions: ['Server'], rate: 12.5 }),
  P({ id: 15, name: 'Jenine Newhire', positions: ['Host', 'Server'] }),
  P({ id: 16, name: 'Barry Backbar', positions: ['Barback'] }),
  P({ id: 17, name: '<img src=x onerror=alert(1)>' }),
  P({ id: 18, name: 'Robert "Bobby" Tables' }),
  P({ id: 19, name: 'José Núñez', positions: ['Cook'] }),
  P({ id: 20, name: 'Dana O\u2019Shea' }),
  P({ id: 21, name: '   Spacey    Name  ' }),
  P({ id: 22, name: 42 }),
];
const ALL = { count: EMPLOYEES.length, counts: { app: 11, payroll_only: 1, inactive: 1, no_paychex_id: 10 }, employees: EMPLOYEES };

console.log('\n1. a fresh device: the roster at once, the whole staff list when the scheduler answers');
{
  let release; const pending = new Promise((r) => { release = r; });
  const w = world({ answer: () => pending.then(() => reply(200, ALL)) });
  w.type('jen');
  eq(w.shown(), ['Jenna Rostered|Server', 'Lauren Jenkinsfield|Busser'], 'before the answer: the tip-out roster, as today');
  eq(w.calls.length, 1, 'the first search reads the staff list once');
  ok(w.calls[0] && w.calls[0].url === 'https://schedule.angeliscatering.com/api/roster/all', 'from the scheduler\'s whole roster (/api/roster/all)');
  ok(w.calls[0] && w.calls[0].init && w.calls[0].init.headers && w.calls[0].init.headers['x-api-key'] === 'test-key-not-real', 'with the key this device already holds, in the header (not the address)');
  ok(w.calls[0] && w.calls[0].init && w.calls[0].init.cache === 'no-store', 'marked no-store, so neither the browser nor sw.js keeps the answer');
  w.type('jenn');
  eq(w.calls.length, 1, 'more typing while it is in flight: no second read');
  release(); await flush();
  eq(w.shown(), ['Jenna Rostered|Server', 'Jennalyn Weddingham|Staff'], 'the open list refreshes itself when the answer lands (no retyping)');
  w.type('jen');
  eq(w.shown(), ['Jenna Rostered|Server', 'Lauren Jenkinsfield|Busser', 'Jennalyn Weddingham|Staff', 'Jenine Newhire|Server', 'Jenson Formerly|Server'],
    'after it: the roster first, then the staff list (payroll-only = Staff, a server position = Server), off the schedule last');
  eq(w.calls.length, 1, 'one read per page load: a later search does not read again');
  ok(w.els.directSearchResults.htmlSets === 0, 'result rows are built as elements, never from an HTML string');
  const saved = JSON.parse(w.ls.tipout_staff_dir || '[]');
  ok(saved.length > 0 && saved.every((p) => JSON.stringify(Object.keys(p).sort()) === '["active","name","role"]'), 'the device keeps name, role and active — nothing else');
  const raw = w.ls.tipout_staff_dir || '';
  ok(!/555|PX-9|phone|rate|paychex|since|source|nickname/.test(raw), 'no phone, rate or Paychex id reaches the device');
  eq(saved.map((p) => p.name), ['Lauren Jenkinsfield', 'Jennalyn Weddingham', 'Kirsten OHarrow', 'Prissy La Gacey', 'Jenson Formerly', 'Jenine Newhire', 'Barry Backbar', 'José Núñez', 'Dana O\u2019Shea', 'Spacey Name'],
    'markup, quotes and a non-name are dropped; accents, a curly apostrophe and extra spaces are fine');
  eq(saved.find((p) => p.name === 'Barry Backbar').role, 'Staff', 'a barback is Staff here, never a tipped role');
  w.type('harrow'); eq(w.shown(), ["Kirsten O'Harrow|Bartender"], 'O\'Harrow and OHarrow are one person: the roster\'s spelling and role');
  w.type('gacey'); eq(w.shown(), ['Prissy Lagacey|Bartender'], '"La Gacey" and "Lagacey" are one person too');
  w.type('jennalyn');
  w.els.directSearchResults.children[0].click();
  eq([w.run('directSelectedName'), w.run('directSelectedRole')], ['Jennalyn Weddingham', 'Staff'], 'picking her selects her, as Staff');
  eq(w.els.directSelected.textContent, 'Jennalyn Weddingham (Staff)', 'Selected shows her name');
  ok(w.els.directSelected.htmlSets === 0, 'Selected is written as text, never as HTML');
  w.els.directAmount = w.els.directAmount || el('input'); w.els.directAmount.value = '40';
  w.run('addDirectTip()');
  eq(JSON.parse(w.ls.directTips).slice(-1)[0], { name: 'Jennalyn Weddingham', role: 'Staff', tips: 40 }, 'Add Tip records her direct tip, unchanged in shape');
}

console.log('\n2. a device that read the list before, with no scheduler key here');
{
  const store = { tipout_staff_dir: JSON.stringify([
    { name: 'Jennalyn Weddingham', role: 'Staff', active: true }, { name: '<b>x</b>', role: 'Staff', active: true },
    { name: 'Odd Role', role: 'Admin', active: true }, { name: 'Old Server', role: 'Server', active: false }]) };
  const w = world({ key: '', store, answer: () => reply(200, ALL) });
  eq(w.run('JSON.stringify(staffDirectory)'), JSON.stringify([{ name: 'Jennalyn Weddingham', role: 'Staff', active: true }, { name: 'Old Server', role: 'Server', active: false }]),
    'the kept list is read back, and a bad name or an unknown role in it is ignored');
  w.type('jen');
  eq(w.shown(), ['Jenna Rostered|Server', 'Lauren Jenkinsfield|Busser', 'Jennalyn Weddingham|Staff'], 'she is found from the kept list');
  eq(w.calls.length, 0, 'no key on this device: no read is attempted');
}

console.log('\n3. the scheduler refuses or answers with nothing: the kept list stays, no retry on every keystroke');
{
  const store = { tipout_staff_dir: JSON.stringify([{ name: 'Jennalyn Weddingham', role: 'Staff', active: true }]) };
  const w = world({ store, answer: () => reply(401, { error: 'Unauthorized' }) });
  w.type('jen'); await flush();
  eq(w.calls.length, 1, 'a refused read was tried once');
  eq(JSON.parse(w.ls.tipout_staff_dir).map((p) => p.name), ['Jennalyn Weddingham'], 'the kept list is untouched');
  w.clock.t += 10_000; w.type('jenn'); await flush();
  eq(w.calls.length, 1, 'ten seconds later: no retry yet');
  w.clock.t += 51_000; w.type('jen'); await flush();
  eq(w.calls.length, 2, 'a minute later: it tries again');
  const w2 = world({ store, answer: () => reply(200, { count: 0, counts: {}, employees: [] }) });
  w2.type('jen'); await flush();
  eq(JSON.parse(w2.ls.tipout_staff_dir).map((p) => p.name), ['Jennalyn Weddingham'], 'an empty answer never replaces a good list');
  eq(w2.run('staffDirectory.length'), 1, '…in memory either');
}

console.log('\n4. sw.js: the staff list is never written to the device\'s cache');
{
  const puts = [], deletes = [], handlers = {};
  const ctx = vm.createContext({
    self: { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting() {}, clients: { claim() {} } },
    caches: { open: () => Promise.resolve({ put: (req) => { puts.push(req.url); } }), keys: () => Promise.resolve(['tipout-v4', 'tipout-v5', 'tipout-v6', 'tipout-v7']),
      delete: (k) => { deletes.push(k); return Promise.resolve(true); }, match: () => Promise.resolve(undefined) },
    fetch: () => Promise.resolve({ clone() { return {}; } }), Request: function (r) { return r; }, Promise, console,
  });
  vm.runInContext(SW, ctx);
  const get = async (url, cache) => { let p; handlers.fetch({ request: { url, cache, mode: 'cors', method: 'GET' }, respondWith: (x) => { p = x; } }); await p; await flush(); };
  await get('https://schedule.angeliscatering.com/api/roster/all', 'no-store');
  await get('https://schedule.angeliscatering.com/api/roster/all?inactive=0', 'default');
  await get('https://vinny4567.github.io/tipout/manifest.json', 'default');
  await get('https://schedule.angeliscatering.com/api/roster/employees', 'default');
  eq(puts, ['https://vinny4567.github.io/tipout/manifest.json', 'https://schedule.angeliscatering.com/api/roster/employees'],
    'a no-store read and the staff-list address are not cached; everything else is, as before');
  let w; handlers.activate({ waitUntil: (p) => { w = p; } }); await w;
  eq(deletes, ['tipout-v4', 'tipout-v5', 'tipout-v6'], 'the new worker clears the old caches (anything an older worker kept), and keeps its own');
}

console.log('\n' + (fails ? fails + ' FAIL, ' : '') + oks + ' ok');
process.exit(fails ? 1 : 0);
