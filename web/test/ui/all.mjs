// Runs every browser suite against dist/, a few at a time. Build first: npm run build
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const parts = ['flows', 'people', 'shares', 'final', 'forms', 'diary', 'budget', 'names', 'rename', 'screens'];
const jobs = [['life'], ['sync'], ['cards'], ['reminders'], ['passkey'], ['prices'], ['explore', 'numbers'], ['explore', 'saving'], ['explore', 'growth'], ...parts.map((p) => ['design', p])];
let failed = 0;
const run = ([file, ...args]) =>
  new Promise((done) => {
    let out = '';
    const p = spawn(process.execPath, [fileURLToPath(new URL(file + '.mjs', import.meta.url)), ...args]);
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => (out += d));
    const stuck = setTimeout(() => {
      out += `${file} ${args}: STOPPED, took too long\n`;
      p.kill();
    }, 150_000);
    p.on('close', (code) => {
      clearTimeout(stuck);
      if (code !== 0) failed++;
      process.stdout.write(out);
      done();
    });
  });
const worker = async () => {
  while (jobs.length) await run(jobs.shift());
};
await Promise.all([worker(), worker(), worker(), worker()]);
console.log(failed ? `${failed} suites failed` : 'All suites passed');
process.exit(failed ? 1 : 0);
