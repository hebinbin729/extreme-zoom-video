// 从 timeline.js 导出 SRT：按中文逗号切句，按时长比例分配，跳过无字幕的排版段（数字卡/旋钮卡/结尾卡）
// 用法：node srt.js  → 输出 <TL.title>.srt
const fs = require('fs');
const path = require('path');
const T = require('./timeline.js');

const SKIP = ['numbers', 'knobs', 'end'];   // 与 scene.js 里 drawSub 的 show 条件保持一致

const fmt = s => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const ss = Math.floor(sec), ms = Math.round((sec - ss) * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(ss)},${p(ms, 3)}`;
};

let out = '', idx = 1;
for (const b of T.beats) {
  if (SKIP.includes(b.id)) continue;
  const parts = b.cn.split(/(?<=[，、])/).filter(Boolean);
  const total = parts.join('').length;
  let t = b.start + 0.06;
  for (const p of parts) {
    const dur = (b.end - b.start - 0.12) * (p.length / total);
    out += `${idx++}\n${fmt(t)} --> ${fmt(t + dur - 0.04)}\n${p.trim().replace(/[，、]$/, "")}\n\n`;
    t += dur;
  }
}
const name = (T.title || 'subtitle').replace(/[\\/:*?"<>|]/g, '_') + '.srt';
fs.writeFileSync(path.join(__dirname, name), out, 'utf8');
console.log('SRT', idx - 1, '条 ->', name);
