// Turns the public GitHub contribution calendar into an animated "circuit board" SVG.
// No dependencies (Node 20+). Usage: node circuit-grid.mjs <user> <outDir> [htmlFile]
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const [user = 'fmatovelle', outDir = 'dist', htmlFile] = process.argv.slice(2);

async function load() {
  if (htmlFile) return readFileSync(htmlFile, 'utf8');
  const res = await fetch(`https://github.com/users/${user}/contributions`, {
    headers: { 'User-Agent': 'circuit-grid-action' },
  });
  if (!res.ok) throw new Error(`contributions page: HTTP ${res.status}`);
  return res.text();
}

function parse(html) {
  const counts = new Map();
  for (const m of html.matchAll(/<tool-tip[^>]*for="(contribution-day-component-\d+-\d+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const n = /^(\d+) contribution/.exec(m[2].trim());
    counts.set(m[1], n ? Number(n[1]) : 0);
  }
  const days = [];
  for (const m of html.matchAll(/<td[^>]*ContributionCalendar-day[^>]*>/g)) {
    const tag = m[0];
    const date = /data-date="([^"]+)"/.exec(tag)?.[1];
    const id = /id="(contribution-day-component-(\d+)-(\d+))"/.exec(tag);
    const level = Number(/data-level="(\d)"/.exec(tag)?.[1] ?? 0);
    if (!date || !id) continue;
    days.push({ date, row: Number(id[2]), col: Number(id[3]), level, count: counts.get(id[1]) ?? 0 });
  }
  if (!days.length) throw new Error('no contribution days found (GitHub markup changed?)');
  const flat = html.replace(/\s+/g, ' ');
  const total = Number(/([\d,]+) contributions? in the last year/.exec(flat)?.[1]?.replace(/,/g, ''))
    || days.reduce((s, d) => s + d.count, 0);
  return { days, total };
}

function streaks(days) {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let best = 0;
  let run = 0;
  for (const d of sorted) {
    run = d.level > 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  let current = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].level > 0) current++;
    else if (i === sorted.length - 1) continue; // today may still be empty
    else break;
  }
  return { best, current, active: sorted.filter((d) => d.level > 0).length };
}

const THEMES = {
  dark: {
    bg: '#0a0c10', border: '#1d232c', grid: '#1a2029', text: '#8b949e', strong: '#e6edf3',
    accent: '#2ef2b3', accent2: '#8b6cff', cell0: '#11161d', cellStroke: '#1f2630',
  },
  light: {
    bg: '#ffffff', border: '#d0d7de', grid: '#e8ecf0', text: '#57606a', strong: '#1f2328',
    accent: '#079a6f', accent2: '#6a48f2', cell0: '#f3f5f7', cellStroke: '#dde2e7',
  },
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const OPACITY = [0, 0.45, 0.65, 0.85, 1];

function render({ days, total }, t) {
  const CELL = 11;
  const GAP = 4;
  const STEP = CELL + GAP;
  const cols = Math.max(...days.map((d) => d.col)) + 1;
  const X0 = 48;
  const Y0 = 72;
  const W = X0 + cols * STEP + 24;
  const H = Y0 + 7 * STEP + 60;
  const LOOP = 10; // seconds per sweep
  const cx = (d) => X0 + d.col * STEP + CELL / 2;
  const cy = (d) => Y0 + d.row * STEP + CELL / 2;
  const { best, active } = streaks(days);
  const f = (n) => n.toFixed(1);

  // Circuit trace: connect active days chronologically, routed along the gaps like PCB tracks.
  const nodes = days.filter((d) => d.level > 0).sort((a, b) => a.date.localeCompare(b.date));
  let path = '';
  const vias = [];
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    if (i === 0) {
      path += `M${f(cx(a))} ${f(cy(a))}`;
      continue;
    }
    const p = nodes[i - 1];
    if (p.col === a.col) {
      path += ` V${f(cy(a))}`;
      continue;
    }
    const near = Math.abs(p.col - a.col) <= 2;
    const laneY = near
      ? Y0 + Math.max(p.row, a.row) * STEP + CELL + GAP / 2
      : Y0 + 7 * STEP + 4 + (i % 3) * 4; // shared bus under the grid
    path += ` V${f(laneY)} H${f(cx(a))} V${f(cy(a))}`;
    vias.push([cx(p), laneY], [cx(a), laneY]);
  }

  const cells = days.map((d) => {
    const x = X0 + d.col * STEP;
    const y = Y0 + d.row * STEP;
    const delay = -(LOOP - (d.col / cols) * LOOP * 0.8);
    const style = `style="animation-delay:${delay.toFixed(2)}s"`;
    if (d.level === 0) return `<rect class="c0" x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="2" ${style}/>`;
    const hot = d.level >= 3 ? ' hot' : '';
    return `<rect class="on${hot}" x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="2" fill-opacity="${OPACITY[d.level]}" ${style}><title>${d.date}: ${d.count}</title></rect>`;
  }).join('\n    ');

  const labels = [];
  let lastMonth = -1;
  for (let c = 0; c < cols - 2; c++) {
    const first = days.filter((d) => d.col === c).sort((a, b) => a.row - b.row)[0];
    if (!first) continue;
    const m = Number(first.date.slice(5, 7)) - 1;
    if (m !== lastMonth) {
      if (lastMonth !== -1 || first.date.slice(8) <= '07') labels.push(`<text class="lbl" x="${X0 + c * STEP}" y="${Y0 - 9}">${MONTHS[m]}</text>`);
      lastMonth = m;
    }
  }
  const dayLabels = [[1, 'Mon'], [3, 'Wed'], [5, 'Fri']]
    .map(([r, s]) => `<text class="lbl" x="${X0 - 34}" y="${Y0 + r * STEP + 9}">${s}</text>`).join('');

  const legendX = W - 24 - 5 * STEP - 74;
  const legend = OPACITY.map((op, l) => {
    const x = legendX + 34 + l * STEP;
    const y = H - 31;
    return l === 0
      ? `<rect class="c0 still" x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="2"/>`
      : `<rect class="on still" x="${x}" y="${y}" width="${CELL}" height="${CELL}" rx="2" fill-opacity="${op}"/>`;
  }).join('');

  const cmd = `~/${user} $ git log --since=1.year --graph`;
  const gridH = 7 * STEP + 20;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${user}: ${total} contributions in the last year">
  <title>${user} · ${total} contributions in the last year</title>
  <defs>
    <filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <linearGradient id="scan" x1="0" x2="1"><stop offset="0" stop-color="${t.accent}" stop-opacity="0"/><stop offset=".85" stop-color="${t.accent}" stop-opacity=".12"/><stop offset="1" stop-color="${t.accent}" stop-opacity=".5"/></linearGradient>
    <pattern id="dots" width="${STEP}" height="${STEP}" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill="${t.grid}"/></pattern>
    <clipPath id="gridClip"><rect x="${X0 - 6}" y="${Y0 - 4}" width="${cols * STEP + 8}" height="${gridH}"/></clipPath>
  </defs>
  <style>
    text{font-family:ui-monospace,SFMono-Regular,'JetBrains Mono',Menlo,Consolas,monospace;fill:${t.text}}
    .lbl{font-size:10px}
    .hd{font-size:12px}
    .p{fill:${t.accent}}
    .s{fill:${t.strong}}
    .c0{fill:${t.cell0};stroke:${t.cellStroke};stroke-width:.6;animation:ping ${LOOP}s linear infinite}
    .on{fill:${t.accent};animation:flash ${LOOP}s linear infinite}
    .hot{filter:url(#glow)}
    .still{animation:none}
    .trace{fill:none;stroke:${t.accent};stroke-opacity:.35;stroke-width:1;stroke-linejoin:round}
    .via{fill:${t.bg};stroke:${t.accent};stroke-opacity:.55;stroke-width:1}
    .packet{fill:none;stroke:${t.accent};stroke-width:2;stroke-linecap:round;stroke-dasharray:26 974;animation:run ${LOOP}s linear infinite;filter:url(#glow)}
    .packet.b{stroke:${t.accent2};stroke-dasharray:12 988;animation-duration:${LOOP * 1.6}s;animation-delay:-${LOOP / 2}s}
    .scan{animation:sweep ${LOOP}s linear infinite}
    .cur{fill:${t.accent};animation:blink 1.1s steps(1) infinite}
    @keyframes flash{0%,100%{fill:${t.accent}}3%{fill:${t.strong}}9%{fill:${t.accent}}}
    @keyframes ping{0%,100%{fill:${t.cell0}}3%{fill:${t.accent};fill-opacity:.3}10%{fill:${t.cell0};fill-opacity:1}}
    @keyframes run{from{stroke-dashoffset:1000}to{stroke-dashoffset:0}}
    @keyframes sweep{from{transform:translateX(${X0 - 76}px)}80%,to{transform:translateX(${X0 + cols * STEP}px)}}
    @keyframes blink{50%{opacity:0}}
    @media (prefers-reduced-motion:reduce){*{animation:none!important}}
  </style>
  <rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="10" fill="${t.bg}" stroke="${t.border}"/>
  <rect x="1" y="41" width="${W - 2}" height="${H - 42}" rx="10" fill="url(#dots)"/>
  <circle cx="20" cy="21" r="4.5" fill="#ff5f57"/><circle cx="35" cy="21" r="4.5" fill="#febc2e"/><circle cx="50" cy="21" r="4.5" fill="#28c840"/>
  <text class="hd" x="68" y="25"><tspan class="p">~/${user}</tspan> $ <tspan class="s">git log --since=1.year --graph</tspan></text>
  <rect class="cur" x="${68 + 7.25 * cmd.length + 4}" y="15" width="7" height="13"/>
  <text class="hd" x="${W - 18}" y="25" text-anchor="end"><tspan class="s">${total}</tspan> contributions <tspan class="p">·</tspan> 365d</text>
  <line x1="1" y1="40.5" x2="${W - 1}" y2="40.5" stroke="${t.border}"/>
  ${labels.join('')}${dayLabels}
  <g clip-path="url(#gridClip)">
    <path class="trace" d="${path}"/>
    ${vias.map(([x, y]) => `<circle class="via" cx="${f(x)}" cy="${f(y)}" r="1.8"/>`).join('')}
    ${cells}
    ${nodes.length > 1 ? `<path class="packet" pathLength="1000" d="${path}"/><path class="packet b" pathLength="1000" d="${path}"/>` : ''}
    <rect class="scan" x="0" y="${Y0 - 4}" width="76" height="${gridH}" fill="url(#scan)"/>
  </g>
  <text class="lbl" x="${X0 - 34}" y="${H - 22}"><tspan class="p">●</tspan> ${active} active days  <tspan class="p">·</tspan>  longest run ${best}d  <tspan class="p">·</tspan>  auto-built daily</text>
  <text class="lbl" x="${legendX}" y="${H - 22}">less</text>${legend}<text class="lbl" x="${legendX + 34 + 5 * STEP + 4}" y="${H - 22}">more</text>
</svg>
`;
}

const data = parse(await load());
mkdirSync(outDir, { recursive: true });
for (const [name, theme] of Object.entries(THEMES)) {
  writeFileSync(join(outDir, `circuit-grid-${name}.svg`), render(data, theme));
}
console.log(`ok: ${data.days.length} days, ${data.total} contributions -> ${outDir}`);
