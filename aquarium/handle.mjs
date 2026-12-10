// Turns an "aquarium:" issue into a change to state.json and writes the bot's reply.
// Inputs come from env so the issue title never touches a shell.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, 'state.json');
const state = JSON.parse(readFileSync(file, 'utf8'));

const title = (process.env.TITLE || '').trim().toLowerCase();
const author = process.env.AUTHOR || '';
const replyFile = process.env.REPLY_FILE;
const now = new Date();
const DAY = 24 * 60 * 60 * 1000;
const FEEDS_PER_DAY = 3;
const MAX_STORED = 500;

let reply;

if (!author || author.endsWith('[bot]')) {
  reply = 'Bots stay out of the water. Sorry!';
} else if (title.startsWith('aquarium: add my fish')) {
  const login = author.toLowerCase();
  if (login === state.owner.toLowerCase()) {
    reply = "You're already in there. You're the gold one.";
  } else if (state.fish.some((f) => f.login.toLowerCase() === login)) {
    reply = `@${author} your fish is already swimming. Go find it!`;
  } else {
    state.fish.push({ login: author, joined: now.toISOString() });
    if (state.fish.length > MAX_STORED) state.fish = state.fish.slice(-MAX_STORED);
    reply = `Welcome to the tank, @${author}! Your fish just hatched. Give it a minute, then refresh the profile to find it.`;
  }
} else if (title.startsWith('aquarium: feed')) {
  const mine = state.feeds.filter((f) => f.login === author && now - Date.parse(f.at) < DAY).length;
  if (mine >= FEEDS_PER_DAY) {
    reply = `Thanks @${author}, but they're stuffed. Come back tomorrow.`;
  } else {
    state.feeds.push({ login: author, at: now.toISOString() });
    reply = `Flakes are falling. Thanks for feeding them, @${author}!`;
  }
} else {
  reply = "I couldn't tell what you wanted the fish to do. Use the buttons on the profile and just press Submit.";
}

// Keep a week of feeds at most.
state.feeds = state.feeds.filter((f) => now - Date.parse(f.at) < 7 * DAY);

writeFileSync(file, JSON.stringify(state, null, 2) + '\n');
if (replyFile) writeFileSync(replyFile, reply + '\n');
console.log(reply);
