import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Keep the two independent runs separate. Stop on changed table structure,
// missing observations, or a new timeout rather than guessing a value.
function observations(markdown) {
  const rows = markdown.split('## npm 双源对照')[1].split('## Git Clone')[0].split(/\r?\n/);
  function row(label, columns) {
    const matches = rows.filter(line => line.startsWith(`| ${label} |`));
    const cells = matches[0]?.split('|').slice(2, -1).map(s => s.trim());
    if (matches.length !== 1 || cells.length !== columns) throw Error(`Check ${label} row`);
    return cells;
  }
  const [official, timeout] = row('npm 官方源', 2);
  const [a, b, c, d, version] = row('Claude Code', 5);
  if (timeout !== '120 s 超时' || !version.startsWith('2.1.358 /')) throw Error('Check version and timeout');
  const times = [official, null, ...row('npmmirror', 2), a, b, c, d].map(v => v?.replace(/ s$/, '') ?? null);
  if (times.some(v => v !== null && (!/^\d+\.\d{3}$/.test(v) || Number(v) > 45))) throw Error('Check data and scale');
  return times;
}

export function chart(markdown, lang) {
  const values = observations(markdown);
  const t = (zh, en) => lang === 'zh' ? zh : en;
  const title = t('Claude Code 冷安装耗时', 'Claude Code cold install times');
  const note = t('两次独立单轮，不排名。按请求参数分组，不代表实际出站。',
    'Two independent single rounds, no ranking. Settings do not prove actual egress.');
  const colors = ['#c0f968', '#88caff'];
  const svg = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 528" role="img" aria-labelledby="title note">`,
    `<title id="title">${title}</title>`, '<rect width="1000" height="528" rx="20" fill="#101314"/>',
    '<g fill="#f5f8fa" font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="19">',
    `<text x="36" y="52" font-weight="700" font-size="30">${title}</text>`,
    '<text x="36" y="85" fill="#b8c4c5">2.1.358　·　Windows x64　·　2026-12-27</text>'];
  [t('直连', 'Direct'), t('本地代理', 'Local proxy')].forEach((label, i) => {
    const x = 680 + 125*i;
    svg.push(`<circle cx="${x}" cy="60" r="7" fill="${colors[i]}"/><text x="${x+16}" y="66">${label}</text>`);
  });
  for (let n = 0; n <= 45; n += 15) {
    const x = 270 + n*13;
    svg.push(`<path d="M${x} 140V457" stroke="#333b3e"/><text x="${x}" y="128" text-anchor="middle" fill="#aab8bb" font-size="17">${n}s</text>`);
  }
  for (const [i, value] of values.entries()) {
    const y = 162 + 79*Math.floor(i/2) + 30*(i%2) + (i >= 4 ? 15 : 0);
    if (i%2 === 0) {
      const source = i%4 === 0 ? t('npm 官方源', 'npm official') : 'npmmirror';
      svg.push(`<text x="36" y="${y+22}" fill="#aab8bb">${i < 4 ? 'A' : 'B'}</text><text x="85" y="${y+22}" font-weight="600">${source}</text>`);
    }
    if (value === null) {
      svg.push(`<text x="283" y="${y+7}" fill="#ffbe86">×　${t('本地代理：120 s 超时', 'Local proxy: 120 s timeout')}</text>`);
    } else {
      const width = Math.round(Number(value)*13);
      svg.push(`<rect x="270" y="${y-8}" width="${width}" height="16" rx="4" fill="${colors[i%2]}"/><text x="${284+width}" y="${y+7}">${value} s</text>`);
    }
  }
  svg.push('<path d="M36 298H964" stroke="#374045"/>', `<text id="note" x="36" y="498" fill="#c0cccf">${note}</text>`, '</g></svg>');
  return svg.join('\n') + '\n';
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = readFileSync(new URL('../docs/BENCHMARK.md', import.meta.url), 'utf8');
  for (const lang of ['zh', 'en']) writeFileSync(new URL(`../docs/images/npm-${lang}.svg`, import.meta.url), chart(source, lang));
}
