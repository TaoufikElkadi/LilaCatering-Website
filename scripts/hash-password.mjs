#!/usr/bin/env node
// Make a password hash for ADMIN_USERS.
//
//   node scripts/hash-password.mjs              (asks for the password, hidden)
//   printf '%s' "$PW" | node scripts/hash-password.mjs   (reads it from stdin)
//
// The password is never accepted as a command-line argument (it would end up in
// shell history and the process list). Output: scrypt$<salt>$<hash>
// Keep the parameters in sync with lib/admin-auth.ts.

import { randomBytes, scrypt } from 'node:crypto';

const SCRYPT_OPTS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEYLEN = 64;

if (process.argv.length > 2) {
  console.error('Geef het wachtwoord niet als argument mee. Start zonder argumenten (of via stdin).');
  process.exit(2);
}

function readHidden(prompt) {
  return new Promise((resolve, reject) => {
    const { stdin, stderr } = process;
    stderr.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let pw = '';
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n' || ch === '\u0004') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stderr.write('\n');
          return resolve(pw);
        }
        if (ch === '\u0003') {
          stdin.setRawMode(false);
          stderr.write('\n');
          return reject(new Error('Afgebroken.'));
        }
        if (ch === '\u007f' || ch === '\b') pw = pw.slice(0, -1);
        else pw += ch;
      }
    };
    stdin.on('data', onData);
  });
}

async function readStdin() {
  let data = '';
  for await (const chunk of process.stdin) data += chunk;
  return data.replace(/\r?\n$/, '');
}

let password;
if (process.stdin.isTTY) {
  password = await readHidden('Wachtwoord: ');
  const again = await readHidden('Nogmaals: ');
  if (password !== again) {
    console.error('De wachtwoorden komen niet overeen.');
    process.exit(1);
  }
} else {
  password = await readStdin();
}

if (password.length < 12) {
  console.error('Kies een wachtwoord van minstens 12 tekens.');
  process.exit(1);
}

const salt = randomBytes(16);
const hash = await new Promise((resolve, reject) =>
  scrypt(password.normalize('NFKC'), salt, KEYLEN, SCRYPT_OPTS, (err, key) => (err ? reject(err) : resolve(key))),
);
const out = `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
process.stdout.write(out + '\n');
if (process.stdout.isTTY) {
  console.error('\nPlak dit in ADMIN_USERS, bijv. {"taoufik":"<hash>","yassine":"<hash>"}.');
  console.error('In een .env-bestand: zet elke $ als \\$ (Next.js vult anders $... in als variabele).');
}
