// Runs every tools/check-*.mjs (with node, from the repo root): one line per file, then "N FAILED" or "all ok".
// A check that exits non-zero without reaching its own summary line CRASHED. That is reported last, as its own line, so
// a crash is never read as a failure by assertion.
//
//     node tools/check-all.mjs
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = readdirSync(path.join(root, 'tools')).filter((f) => /^check-.*\.mjs$/.test(f) && f !== 'check-all.mjs').sort();
const SUMMARY = /^(\d+ FAILED|all ok|all good|\d+ FAIL, \d+ ok|\d+ ok)$/;   // each check's own last line
let red = 0, assertions = 0;
const crashed = [];
for (const f of files) {
  const r = spawnSync(process.execPath, [path.join('tools', f)], { cwd: root, encoding: 'utf8', env: { ...process.env, TZ: 'America/Chicago' } });
  const out = String(r.stdout || '').split('\n');
  const oks = out.filter((l) => /^ {2}ok/.test(l)).length;
  const fails = out.filter((l) => /^ {2}FAIL/.test(l));
  const last = (out.filter((l) => l.trim()).pop() || '').trim();
  assertions += oks + fails.length;
  if (r.status !== 0 && !SUMMARY.test(last)) {
    crashed.push(f);
    console.log(`  CRASH ${f}  ${String(r.stderr || '').trim().split('\n').pop() || last}`);
  } else if (r.status !== 0 || fails.length) {
    red++;
    console.log(`  FAIL  ${f}: ${fails.length} FAIL`);
    fails.slice(0, 3).forEach((l) => console.log(`  FAIL  ${f}: ${l.replace(/^ {2}FAIL\s*/, '')}`));
  } else {
    console.log(`  ok    ${f.padEnd(30)} ${oks} checks`);
  }
}
console.log(`\n${files.length} files, ${assertions} assertions`);
if (crashed.length) { console.log('CRASHED: ' + crashed.join(', ')); process.exit(2); }
console.log(red ? `${red} FAILED` : 'all ok');
process.exit(red ? 1 : 0);
