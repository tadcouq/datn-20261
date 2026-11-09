#!/usr/bin/env node
// Test double for `claude auth login|status|logout`. Usage: node fake-claude-auth.mjs <state.json> auth <command> [flags...]
// State: { loggedIn, mode?: 'no-url' | 'reprompt', sawToken? }. Login accepts the code "good".
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const [statePath, , command] = process.argv.slice(2);
const state = JSON.parse(readFileSync(statePath, 'utf8'));
const save = () => writeFileSync(statePath, JSON.stringify(state));

if (command === 'status') {
  process.stdout.write(JSON.stringify(state.loggedIn
    ? { loggedIn: true, authMethod: 'claude.ai', email: 'owner@example.com', orgName: 'Owner Org', subscriptionType: 'pro' }
    : { loggedIn: false }, null, 2) + '\n');
  process.exit(state.loggedIn ? 0 : 1);
}

if (command === 'logout') {
  state.loggedIn = false;
  save();
  process.stdout.write('Successfully logged out from your Anthropic account.\n');
  process.exit(0);
}

if (command === 'login') {
  state.sawToken = Boolean(process.env.CLAUDE_CODE_OAUTH_TOKEN || process.env.ANTHROPIC_API_KEY);
  state.browser = process.env.BROWSER ?? null;
  save();
  if (state.mode === 'no-url') await new Promise(() => setInterval(() => {}, 1000));
  process.stdout.write('Opening browser to sign in…\n');
  process.stdout.write('If the browser didn\'t open, visit: \u001b[1mhttps://claude.com/cai/oauth/authorize?code=true&client_id=fake&state=xyz\u001b[22m\n');
  process.stdout.write('Paste code here if prompted > ');
  createInterface({ input: process.stdin }).on('line', (line) => {
    if (state.mode === 'reprompt') {
      process.stdout.write('\nInvalid code. Paste code here if prompted > ');
      return;
    }
    if (line.trim() === 'good') {
      state.loggedIn = true;
      save();
      process.stdout.write('\nLogin successful.\n');
      process.exit(0);
    }
    process.stderr.write('OAuth error: invalid_grant\n');
    process.exit(1);
  });
} else {
  process.stderr.write(`unknown command ${command}\n`);
  process.exit(2);
}
