// npm run admin:password
// Asks for a new admin password and saves it as ADMIN_PASSWORD, here and on Vercel.
// Nothing is printed and nothing ends up in the shell history.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const ask = (label) => new Promise((resolve) => {
  process.stdout.write(label);
  const { stdin } = process;
  let v = '';
  stdin.setRawMode?.(true); stdin.resume(); stdin.setEncoding('utf8');
  const onData = (chunk) => {
    for (const c of chunk) {
      if (c === '\u0003') process.exit(1);
      if (c === '\r' || c === '\n') { stdin.off('data', onData); stdin.setRawMode?.(false); stdin.pause(); process.stdout.write('\n'); return resolve(v); }
      v = c === '\u007f' ? v.slice(0, -1) : v + c;
    }
  };
  stdin.on('data', onData);
});

if (!process.stdin.isTTY) { console.error('Run this in a terminal.'); process.exit(1); }
const pw = await ask('New admin password (at least 8 characters): ');
if (!/^[A-Za-z0-9!@%^*_+=.-]{8,}$/.test(pw)) { console.error('Use at least 8 letters, numbers or ! @ % ^ * _ + = . - with no spaces. Nothing was changed.'); process.exit(1); }
if ((await ask('Type it again: ')) !== pw) { console.error('The two did not match. Nothing was changed.'); process.exit(1); }

const file = new URL('../.env.local', import.meta.url);
const rest = fs.readFileSync(file, 'utf8').split('\n').filter((l) => !l.startsWith('ADMIN_PASSWORD='));
fs.writeFileSync(file, `ADMIN_PASSWORD=${pw}\n${rest.join('\n')}`, { mode: 0o600 });
console.log('Saved on this Mac. Restart the local app to use it.');

const r = spawnSync('vercel', ['env', 'add', 'ADMIN_PASSWORD', 'production', '--force'], { input: pw, encoding: 'utf8' });
console.log(r.status === 0 ? 'Saved on Vercel. Run "vercel deploy --prod" to use it on the live site.' : 'Could not reach Vercel, so the live site still has the old password. Run this again on another network.');
process.exit(r.status === 0 ? 0 : 1);
