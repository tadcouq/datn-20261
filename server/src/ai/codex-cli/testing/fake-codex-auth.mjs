#!/usr/bin/env node
// Test double for `codex --version`, `codex login status|--device-auth` and `codex logout`.
// Usage: node fake-codex-auth.mjs <state.json> <codex args...>. State: { loggedIn, mode?: 'no-url' | 'fail', sawApiKey? }.
// The device-auth output shape is a best guess (the real flow was not run); the login exits 0 after a short wait.
import { readFileSync, writeFileSync } from 'node:fs';

const [statePath, ...args] = process.argv.slice(2);
const state = JSON.parse(readFileSync(statePath, 'utf8'));
const save = () => writeFileSync(statePath, JSON.stringify(state));

if (args[0] === '--version') {
  process.stdout.write('codex-cli 0.163.0\n');
} else if (args[0] === 'login' && args[1] === 'status') {
  process.stderr.write(state.loggedIn ? 'Logged in using ChatGPT\n' : 'Not logged in\n');
  process.exit(state.loggedIn ? 0 : 1);
} else if (args[0] === 'logout') {
  state.loggedIn = false;
  save();
  process.stderr.write('Successfully logged out\n');
} else if (args[0] === 'login' && args[1] === '--device-auth') {
  state.sawApiKey = Boolean(process.env.OPENAI_API_KEY || process.env.CODEX_API_KEY);
  save();
  if (state.mode === 'no-url') await new Promise(() => setInterval(() => {}, 1000));
  process.stdout.write('\nWelcome to Codex\n\n1. Open this link in your browser and sign in to your account\n   \u001b[94mhttps://auth.openai.com/codex/device\u001b[0m\n\n');
  process.stdout.write('2. Enter this one-time code \u001b[90m(expires in 15 minutes)\u001b[0m\n   \u001b[94mABCD-12345\u001b[0m\n\n');
  await new Promise((resolve) => setTimeout(resolve, 300));
  if (state.mode === 'fail') {
    process.stderr.write('Error logging in with device code: expired\n');
    process.exit(1);
  }
  state.loggedIn = true;
  save();
  process.stdout.write('Successfully logged in\n');
} else {
  process.stderr.write(`unknown command ${args.join(' ')}\n`);
  process.exit(2);
}
