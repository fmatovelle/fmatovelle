// Builds the static-but-animated hero banner (assets/hero-{dark,light}.svg). Run once after editing.
import { writeFileSync, mkdirSync } from 'node:fs';

const THEMES = {
  dark: { bg: '#0a0c10', border: '#1d232c', grid: '#1a2029', text: '#8b949e', strong: '#f0f6fc', accent: '#2ef2b3', accent2: '#8b6cff' },
  light: { bg: '#ffffff', border: '#d0d7de', grid: '#e8ecf0', text: '#57606a', strong: '#1f2328', accent: '#079a6f', accent2: '#6a48f2' },
};

const LINES = [
  'agents that answer WhatsApp 24/7',
  'LLM workflows wired into real APIs',
  'automations that remove busywork',
];

// A small neural net on the right: 3 layers, signals travel along the edges.
const layers = [[60, 110, 160], [40, 85, 130, 175], [85, 130]].map((ys, i) => ys.map((y) => [650 + i * 85, y]));

function render(t) {
  const W = 880;
  const H = 220;
  const edges = [];
  for (let l = 0; l < layers.length - 1; l++) {
    for (const a of layers[l]) for (const b of layers[l + 1]) edges.push([a, b]);
  }
  const edgeSvg = edges.map(([a, b], i) => {
    const d = `M${a[0]} ${a[1]} L${b[0]} ${b[1]}`;
    const dur = 2.6 + (i % 5) * 0.45;
    const delay = -((i * 0.37) % dur).toFixed(2);
    return `<path class="e" d="${d}"/><path class="sig${i % 4 === 0 ? ' b' : ''}" pathLength="100" d="${d}" style="animation-duration:${dur.toFixed(2)}s;animation-delay:${delay}s"/>`;
  }).join('');
  const nodeSvg = layers.flat().map(([x, y], i) =>
    `<circle class="n" cx="${x}" cy="${y}" r="5" style="animation-delay:-${(i * 0.31).toFixed(2)}s"/>`).join('');
  const N = LINES.length;
  const per = 3.2;
  const typed = LINES.map((s, i) => {
    return `<g class="ln" style="animation-delay:${(i * per).toFixed(1)}s"><text class="type" x="64" y="161">${s}</text><rect class="cur" x="${64 + s.length * 10.45 + 8}" y="143" width="10" height="21"/></g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Federico Matovelle — AI automations, agents and WhatsApp bots with Node.js and TypeScript">
  <title>Federico Matovelle — AI automations · agents · WhatsApp bots</title>
  <defs>
    <filter id="glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <pattern id="dots" width="15" height="15" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="${t.grid}"/></pattern>
    <linearGradient id="fade" x1="0" x2="1"><stop offset="0" stop-color="${t.bg}"/><stop offset=".55" stop-color="${t.bg}" stop-opacity=".85"/><stop offset="1" stop-color="${t.bg}" stop-opacity="0"/></linearGradient>
  </defs>
  <style>
    text{font-family:ui-monospace,SFMono-Regular,'JetBrains Mono',Menlo,Consolas,monospace;fill:${t.text}}
    .name{font-family:ui-sans-serif,-apple-system,'Segoe UI',Inter,Helvetica,Arial,sans-serif;font-size:48px;font-weight:700;letter-spacing:-.5px;fill:${t.strong}}
    .tag{font-size:15px;letter-spacing:.2px}
    .p{fill:${t.accent}}
    .type{font-size:19px;fill:${t.strong}}
    .ln{opacity:0;animation:show ${(N * per).toFixed(1)}s steps(1) infinite}
    .cur{fill:${t.accent};animation:blink 1s steps(1) infinite}
    .e{stroke:${t.text};stroke-opacity:.18;stroke-width:1}
    .sig{fill:none;stroke:${t.accent};stroke-width:2;stroke-linecap:round;stroke-dasharray:10 90;animation:run 3s linear infinite;filter:url(#glow)}
    .sig.b{stroke:${t.accent2}}
    .n{fill:${t.bg};stroke:${t.accent};stroke-width:1.5;animation:pulse 2.8s ease-in-out infinite}
    @keyframes show{0%{opacity:1}${(100 / N).toFixed(2)}%{opacity:0}}
    @keyframes blink{50%{opacity:0}}
    @keyframes run{from{stroke-dashoffset:100}to{stroke-dashoffset:0}}
    @keyframes pulse{0%,100%{fill:${t.bg}}50%{fill:${t.accent};fill-opacity:.35}}
    @media (prefers-reduced-motion:reduce){*{animation:none!important}.ln:first-of-type{opacity:1}}
  </style>
  <rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="12" fill="${t.bg}" stroke="${t.border}"/>
  <rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="12" fill="url(#dots)"/>
  <g>${edgeSvg}${nodeSvg}</g>
  <rect x="1" y="1" width="640" height="${H - 2}" rx="12" fill="url(#fade)"/>
  <text class="tag" x="40" y="52"><tspan class="p">●</tspan> now building AI automations · Barcelona ⇄ Quito</text>
  <text class="name" x="37" y="112">Federico Matovelle</text>
  <text class="type" x="40" y="161"><tspan class="p">&gt;</tspan></text>
  ${typed}
  <text class="tag" x="40" y="196">LLM agents · WhatsApp bots · Node.js · TypeScript</text>
</svg>
`;
}

mkdirSync('assets', { recursive: true });
for (const [name, t] of Object.entries(THEMES)) writeFileSync(`assets/hero-${name}.svg`, render(t));
console.log('hero ok');
