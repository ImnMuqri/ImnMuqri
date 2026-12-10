// Draws aquarium.svg from aquarium/state.json.
// Every visitor is a fish spelt from their GitHub name. Pure CSS animation, no JS,
// so GitHub renders it straight from the README.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const state = JSON.parse(readFileSync(join(here, 'state.json'), 'utf8'));

const W = 840;
const H = 440;
const SAND = 392;
const MAX_VISITORS = 39;
const DAY = 24 * 60 * 60 * 1000;
const now = Date.now();
const FONT = "'Trebuchet MS','Segoe UI',Verdana,'DejaVu Sans',sans-serif";

const PALETTE = [
  ['#fdba74', '#fb923c'], ['#a5f3fc', '#22d3ee'], ['#f9a8d4', '#ec4899'],
  ['#d9f99d', '#84cc16'], ['#f0f9ff', '#93c5fd'], ['#fb923c', '#ffffff'],
  ['#ddd6fe', '#a78bfa'], ['#fde047', '#eab308'], ['#fecdd3', '#fb7185'],
  ['#99f6e4', '#14b8a6'], ['#fed7aa', '#f97316'], ['#e9d5ff', '#c084fc'],
];
const OWNER_COLORS = ['#fcd34d', '#f59e0b'];

// Stable pseudo-randomness per name, so a fish keeps its colour and lane forever.
function hash(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r1 = (n) => Math.round(n * 10) / 10;
const CHAR = 0.56; // rough average glyph width of a bold sans, in em

function letterSizes(name, base, faceRight) {
  const n = name.length;
  return [...name].map((ch, i) => {
    let t = n === 1 ? 1 : i / (n - 1);
    if (!faceRight) t = 1 - t;
    const shape = Math.sin(Math.PI * (0.14 + 0.74 * t));
    return { ch, size: Math.round(base * (0.5 + 0.55 * shape)) };
  });
}

// One facing of a fish. The name is a single <text> with one <tspan> per letter, so the
// browser spaces the letters itself; the tail is its own <text> so it can wag.
// Returns the svg plus an estimated width, used only to keep the fish inside the tank.
function facing(name, base, color, fin, faceRight) {
  const tailSize = Math.round(base * 1.25);
  const eyeSize = Math.round(base * 0.8);
  const letters = letterSizes(name, base, faceRight);
  const bodyW = letters.reduce((s, l) => s + l.size * CHAR, 0);
  const tailW = tailSize * CHAR;
  const eyeW = eyeSize * CHAR * 2;
  const span = (size, ch, fill) => `<tspan font-size="${size}"${fill ? ` fill="${fill}"` : ''}>${ch}</tspan>`;
  const word = letters.map((l) => span(l.size, l.ch)).join('');
  const finSize = Math.round(base * 0.7);
  const finY = r1(-base * 0.62);
  let svg;
  if (faceRight) {
    // tail | name | 0>
    svg =
      `<text x="${r1(tailW)}" y="0" font-size="${tailSize}" fill="${fin}" text-anchor="end" class="wag">&gt;</text>` +
      `<text x="${r1(tailW - 1)}" y="0" fill="${color}">${word}${span(eyeSize, '0', '#ffffff')}${span(eyeSize, '&gt;')}</text>` +
      `<text x="${r1(tailW + bodyW * 0.42)}" y="${finY}" font-size="${finSize}" fill="${fin}">^</text>`;
  } else {
    // <0 | name | tail
    const end = eyeW + bodyW;
    svg =
      `<text x="${r1(end)}" y="0" fill="${color}" text-anchor="end">${span(eyeSize, '&lt;')}${span(eyeSize, '0', '#ffffff')}${word}</text>` +
      `<text x="${r1(end - 1)}" y="0" font-size="${tailSize}" fill="${fin}" class="wag">&lt;</text>` +
      `<text x="${r1(end - bodyW * 0.54)}" y="${finY}" font-size="${finSize}" fill="${fin}">^</text>`;
  }
  return { svg, width: tailW + bodyW + eyeW };
}

function baseSize(name, isOwner) {
  if (isOwner) return 26;
  const n = name.length;
  return Math.max(12, Math.min(19, Math.round(19 - Math.max(0, n - 8) * 0.6)));
}

// ---- who is in the tank
const owner = state.owner.toLowerCase();
const visitors = state.fish.slice(-MAX_VISITORS);
const feedsToday = state.feeds.filter((f) => now - Date.parse(f.at) < DAY).length;
const sleeper = visitors.length >= 3 ? visitors[0].login : null;
// New routes each time the tank is redrawn (a visitor, a feed, or the nightly refresh).
const routeKey = `${new Date(now).toISOString().slice(0, 13)}|${state.fish.length}|${state.feeds.length}`;

const keyframes = [];
const fishSvg = [];

const all = [{ login: owner, isOwner: true }, ...visitors.map((v) => ({ login: v.login, isOwner: false }))];
all.forEach((f, i) => {
  const name = f.login.toLowerCase();
  const seed = hash(name);
  const rand = rng(seed);
  const [color, fin] = f.isOwner ? OWNER_COLORS : PALETTE[seed % PALETTE.length];
  const base = baseSize(name, f.isOwner);
  const right = facing(name, base, color, fin, true);
  const left = facing(name, base, color, fin, false);
  const fw = Math.max(right.width, left.width);
  const bobDelay = r1(-rand() * 3);

  if (name === sleeper) {
    const x = 210, y = SAND - 10;
    fishSvg.push(
      `<g transform="translate(${x} ${y})"><g class="bob" style="animation-duration:5s;animation-delay:${bobDelay}s">${right.svg}</g>` +
      `<text class="zzz" x="${r1(fw - 4)}" y="-14" font-size="13" fill="#e0f2fe">z</text>` +
      `<text class="zzz" x="${r1(fw + 6)}" y="-14" font-size="10" fill="#e0f2fe" style="animation-delay:-1.3s">z</text></g>`
    );
    return;
  }

  // A wandering route: random waypoints around the tank, looping back to the start.
  // Re-rolled whenever the tank is redrawn, so the fish never settle into one path.
  const route = rng(hash(`${name}|${routeKey}`));
  const minX = 14, maxX = Math.max(minX + 80, W - 14 - fw);
  const minY = 74, maxY = SAND - 40;
  const speed = 26 + route() * 22; // px per second
  const legs = 5 + Math.floor(route() * 4);
  const pts = [{ x: minX + route() * (maxX - minX), y: minY + route() * (maxY - minY) }];
  for (let k = 1; k < legs; k++) {
    const prev = pts[k - 1];
    let x;
    do { x = minX + route() * (maxX - minX); } while (Math.abs(x - prev.x) < 90);
    const y = Math.min(maxY, Math.max(minY, prev.y + (route() - 0.5) * 180));
    pts.push({ x, y });
  }
  // Make sure the swim home is a real swim too, not a backwards shuffle.
  const first = pts[0], last = pts[pts.length - 1];
  if (Math.abs(last.x - first.x) < 90) last.x = first.x + (first.x < (minX + maxX) / 2 ? 140 : -140);

  // Each leg: swim to the next point, sometimes hover there for a moment.
  const steps = []; // { x, y, t, right }
  let t = 0, facingRight = pts[1].x > pts[0].x;
  steps.push({ ...pts[0], t: 0, right: facingRight });
  for (let k = 1; k <= pts.length; k++) {
    const from = pts[k - 1], to = pts[k % pts.length];
    facingRight = to.x > from.x;
    t += Math.hypot(to.x - from.x, to.y - from.y) / speed;
    steps.push({ ...to, t, right: facingRight, arrive: true });
    if (k < pts.length && route() < 0.35) {
      t += 0.8 + route() * 1.8;
      steps.push({ ...to, t, right: facingRight });
    }
  }
  const total = t;
  const pct = (v) => r1((v / total) * 1000) / 10;
  const move = steps.map((st) =>
    `${pct(st.t)}%{transform:translate(${r1(st.x)}px,${r1(st.y)}px);animation-timing-function:ease-in-out}`
  ).join('');
  // Facing flips the instant a new leg starts and holds through a hover.
  const facings = [];
  let current = steps[1].x > steps[0].x;
  for (let k = 0; k < steps.length; k++) {
    const next = steps[k + 1];
    if (next && next.x !== steps[k].x) current = next.x > steps[k].x;
    facings.push(current);
  }
  const face = (wantRight) => steps.map((st, k) => `${pct(st.t)}%{opacity:${facings[k] === wantRight ? 1 : 0}}`).join('');
  keyframes.push(`@keyframes m${i}{${move}}`, `@keyframes r${i}{${face(true)}}`, `@keyframes l${i}{${face(false)}}`);

  const dur = r1(total);
  const delay = r1(-route() * total);
  const timing = `animation-duration:${dur}s;animation-delay:${delay}s`;
  fishSvg.push(
    `<g class="swim" style="animation-name:m${i};${timing}"><g class="bob" style="animation-delay:${bobDelay}s">` +
    `<g class="face" style="animation-name:r${i};${timing}">${right.svg}</g>` +
    `<g class="face alt" style="animation-name:l${i};${timing}">${left.svg}</g>` +
    `</g></g>`
  );
});

// ---- scenery
const scene = rng(hash('scenery'));
const bubbles = Array.from({ length: 12 }, (_, i) => {
  const x = Math.round(30 + scene() * 780), s = r1(2.5 + scene() * 4), d = r1(5 + scene() * 5);
  return `<circle class="rise" cx="${x}" cy="${SAND}" r="${s}" style="animation-duration:${d}s;animation-delay:${r1(-i * 0.9)}s"/>`;
}).join('');
const flakeCount = feedsToday ? Math.min(16, 3 + feedsToday * 2) : 0;
const flakeColors = ['#fbbf24', '#f97316', '#fde68a'];
const flakes = Array.from({ length: flakeCount }, (_, i) => {
  const x = Math.round(140 + scene() * 560);
  return `<rect class="sink" x="${x}" y="8" width="5" height="5" rx="1" fill="${flakeColors[i % 3]}" style="animation-delay:${r1(-scene() * 9)}s"/>`;
}).join('');
const rays = [90, 280, 470, 660].map((x, i) =>
  `<rect class="ray" x="${x}" y="-60" width="${40 + (i % 2) * 30}" height="${H + 60}" fill="#ffffff" transform="skewX(-14)" style="animation-delay:${-i * 1.5}s"/>`
).join('');
const weeds = [[40, 150, '#16a34a', 0], [60, 110, '#15803d', -1.2], [770, 170, '#16a34a', -0.6], [794, 100, '#15803d', -2]]
  .map(([x, h, c, d]) => `<rect class="sway" x="${x}" y="${SAND + 14 - h}" width="11" height="${h}" rx="5.5" fill="${c}" style="animation-delay:${d}s"/>`).join('');

const fishCount = visitors.length + 1;
const status = `${fishCount} fish · fed ${feedsToday}× today`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="An aquarium with ${fishCount} fish, each spelt from a visitor's GitHub name">
<title>Iman's aquarium: ${fishCount} fish</title>
<style>
text{font-family:${FONT};font-weight:700;dominant-baseline:central}
.swim{animation-timing-function:linear;animation-iteration-count:infinite}
.bob{animation:bob 2.6s ease-in-out infinite}
.face{animation-timing-function:step-end;animation-iteration-count:infinite}
.alt{opacity:0}
.wag{transform-box:fill-box;transform-origin:center;animation:wag .4s ease-in-out infinite alternate}
.rise{fill:none;stroke:rgba(255,255,255,.7);stroke-width:1.5;animation:rise 7s ease-in infinite}
.sink{animation:sink 9s linear infinite}
.sway{transform-box:fill-box;transform-origin:bottom center;animation:sway 4s ease-in-out infinite}
.ray{opacity:.06;animation:ray 6s ease-in-out infinite}
.surface{animation:surf 3s linear infinite}
.zzz{animation:zzz 2.6s ease-out infinite}
@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
@keyframes wag{from{transform:scaleY(.75)}to{transform:scaleY(1.1)}}
@keyframes rise{0%{transform:translate(0,0);opacity:0}10%{opacity:1}100%{transform:translate(-4px,-${SAND}px);opacity:0}}
@keyframes sink{0%{transform:translate(0,0) rotate(0);opacity:0}8%{opacity:1}90%{opacity:1}100%{transform:translate(-4px,${SAND - 30}px);opacity:0}}
@keyframes sway{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}}
@keyframes ray{0%,100%{opacity:.04}50%{opacity:.12}}
@keyframes surf{from{transform:translateX(0)}to{transform:translateX(-60px)}}
@keyframes zzz{0%{transform:translate(0,0);opacity:0}20%{opacity:1}100%{transform:translate(10px,-36px);opacity:0}}
${keyframes.join('\n')}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<defs>
<linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#4cc3f0"/><stop offset=".3" stop-color="#1d8fd6"/><stop offset=".65" stop-color="#0b5ea8"/><stop offset="1" stop-color="#073d75"/>
</linearGradient>
<clipPath id="tank"><rect width="${W}" height="${H}" rx="22"/></clipPath>
</defs>
<g clip-path="url(#tank)">
<rect width="${W}" height="${H}" fill="url(#water)"/>
${rays}
<path class="surface" d="M-20 10 ${Array.from({ length: 16 }, (_, i) => `Q ${i * 60 + 10} 0 ${i * 60 + 40} 10`).join(' ')} V 0 H -20 Z" fill="rgba(255,255,255,.35)"/>
${flakes}
<path d="M0 ${SAND} C 120 ${SAND - 18} 240 ${SAND + 12} 400 ${SAND - 4} C 560 ${SAND - 20} 680 ${SAND + 10} ${W} ${SAND - 8} V ${H} H 0 Z" fill="#f2dfa8"/>
<path d="M0 ${SAND + 22} C 160 ${SAND + 10} 300 ${SAND + 32} 440 ${SAND + 20} C 600 ${SAND + 8} 720 ${SAND + 30} ${W} ${SAND + 18} V ${H} H 0 Z" fill="#e6cf8f"/>
${weeds}
<path d="M650 ${SAND + 16} V ${SAND - 14} M650 ${SAND - 10} L 633 ${SAND - 30} M650 ${SAND - 14} L 667 ${SAND - 34} M633 ${SAND - 30} V ${SAND - 42} M667 ${SAND - 34} L 677 ${SAND - 40}" stroke="#fb7185" stroke-width="7" stroke-linecap="round" fill="none"/>
<path transform="translate(330 ${SAND + 6})" d="M16 0 L20 11 L32 11 L22 18 L26 30 L16 23 L6 30 L10 18 L0 11 L12 11 Z" fill="#fb923c"/>
${bubbles}
${fishSvg.join('\n')}
<rect x="14" y="14" width="${Math.round(status.length * 7.4 + 24)}" height="26" rx="13" fill="rgba(7,61,117,.75)"/>
<text x="26" y="27" font-size="12" fill="#f0f9ff" style="font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:600">${status}</text>
</g>
<rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" rx="21" fill="none" stroke="#0c4a6e" stroke-width="3"/>
</svg>
`;

writeFileSync(join(root, 'aquarium.svg'), svg);
console.log(`aquarium.svg drawn: ${status}`);
