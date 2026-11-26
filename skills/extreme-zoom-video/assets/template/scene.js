/* 极限放大科普片 · 场景模板（可直接渲染 12s 样片，用于验证整条流水线）
   规格：1920×1080 / 60fps / 16:9 / 无旁白 / 单行中英字幕
   风格：近黑底 + 低饱和骨白材质 + 单色强调 + 1px 引线中英标注 + 左上常驻倍率 HUD

   用法：只改「场景区」里的几何与编排，其余（文字、HUD、字幕、暗角、淡入淡出）保持不动。
*/
const W = 1920, H = 1080, FPS = 60;
const TL = window.TIMELINE;
const cv = document.getElementById('c');
cv.width = W; cv.height = H;
const ctx = cv.getContext('2d', { alpha: false });

const F = {
  cn: '"Microsoft YaHei UI","Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif',
  num: '"Segoe UI Light","Segoe UI","Microsoft YaHei",sans-serif'
};
/* 调色板：一个片子最多两个强调色，其余全部走骨白明度阶梯 */
const C = {
  bone: [207, 200, 186],      // 主体材质
  boneLt: [226, 221, 210],
  boneDim: [150, 145, 133],
  ink: [238, 235, 228],       // 文字主色
  melt: [220, 168, 112],      // 强调色 A（热 / 高能）
  cool: [140, 172, 192]       // 强调色 B（冷 / 低能）
};

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, u) => a + (b - a) * u;
const easeOut = u => 1 - Math.pow(1 - u, 3);
const p01 = (t, a, b) => clamp((t - a) / (b - a));
const smooth = u => u * u * (3 - 2 * u);

/* ---------- 文字（唯一入口，禁止直接 fillText） ---------- */
function txt(s, x, y, o = {}) {
  const { size = 32, weight = 400, color = C.ink, alpha = 1, align = 'left', ls = 0, family = F.cn, baseline = 'alphabetic' } = o;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `${weight} ${size}px ${family}`;
  try { ctx.letterSpacing = ls + 'px'; } catch (e) { }
  ctx.fillStyle = rgba(color, 1);
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(s, x, y);
  ctx.restore();
}

/* ---------- 确定性随机：同一个种子每帧一致，否则会闪 ---------- */
const rndSeed = (n) => { let s = n * 16807 % 2147483647; return () => (s = s * 16807 % 2147483647) / 2147483647; };

function makeDot(color, core, size = 96) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  rg.addColorStop(0, core);
  rg.addColorStop(0.25, rgba(color, 0.7));
  rg.addColorStop(0.6, rgba(color, 0.16));
  rg.addColorStop(1, rgba(color, 0));
  g.fillStyle = rg; g.fillRect(0, 0, size, size);
  return c;
}
const SPR = {
  melt: makeDot(C.melt, 'rgba(255,244,226,1)'),
  cool: makeDot(C.cool, 'rgba(236,250,255,1)')
};

/* 颗粒噪点：铺在背景上，避免大面积纯黑出现色带 */
const NOISE = (() => {
  const s = 220, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), id = g.createImageData(s, s), r = rndSeed(7);
  for (let i = 0; i < s * s; i++) { const v = 120 + r() * 135; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
  g.putImageData(id, 0, 0); return c;
})();

/* ============================================================
   通用版式组件（跨片复用，尽量别改）
   ============================================================ */

/* 背景：单点径向渐变 + 噪点 + 极淡网格 */
function drawBG() {
  const g = ctx.createRadialGradient(980, 520, 60, 960, 560, 1240);
  g.addColorStop(0, '#131216'); g.addColorStop(0.52, '#0B0B0E'); g.addColorStop(1, '#060608');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = 0.045; ctx.globalCompositeOperation = 'overlay';
  for (let y = 0; y < H; y += 220) for (let x = 0; x < W; x += 220) ctx.drawImage(NOISE, x, y);
  ctx.restore();
  ctx.save(); ctx.strokeStyle = rgba(C.bone, 0.032); ctx.lineWidth = 1;
  for (let x = 100; x < W; x += 160) { ctx.beginPath(); ctx.moveTo(x, 120); ctx.lineTo(x, 940); ctx.stroke(); }
  for (let y = 160; y < 940; y += 160) { ctx.beginPath(); ctx.moveTo(100, y); ctx.lineTo(1820, y); ctx.stroke(); }
  ctx.restore();
}

/* 引线标注：锚点小圆 → 折线 → 中文（26px 700）+ 英文（11px 疏排） */
function callout(ax, ay, tx, ty, cn, en, alpha, o = {}) {
  if (alpha <= 0.01) return;
  const { side = 'auto', progress = 1, align = 'left', color = C.bone } = o;
  const dx = tx - ax, dy = ty - ay;
  const elbowX = side === 'left' ? tx + 26 : side === 'right' ? tx - 26 : tx;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.strokeStyle = rgba(color, 0.5); ctx.lineWidth = 1;
  const p1 = [ax + dx * 0.35 * progress, ay + dy * 0.35 * progress];
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(elbowX, ty + 16); ctx.stroke();
  ctx.beginPath(); ctx.arc(ax, ay, 4.2, 0, 7); ctx.strokeStyle = rgba(color, 0.75); ctx.lineWidth = 1.2; ctx.stroke();
  ctx.beginPath(); ctx.arc(ax, ay, 1.5, 0, 7); ctx.fillStyle = rgba(color, 0.9); ctx.fill();
  txt(cn, tx, ty, { size: 26, weight: 700, color, alpha: 0.95, align, ls: 1 });
  txt(en, tx, ty + 24, { size: 11, color, alpha: 0.45, align, ls: 3 });
  ctx.restore();
}

/* 常驻 HUD：左上倍率 + 主题、右上片名、四角括号、底部进度条 */
function drawHUD(t, beat, p, o = {}) {
  const { plate = 'PLATE 01', topRight = 'ATLAS SERIES', topRight2 = 'MACRO · CODE-DRAWN' } = o;
  ctx.save(); ctx.globalAlpha = p * 0.9;
  txt(beat.zoom, 96, 74, { size: 27, weight: 300, color: C.bone, alpha: 0.8, family: F.num, ls: 1 });
  txt(beat.hud, 96, 106, { size: 16, weight: 400, color: C.bone, alpha: 0.45, ls: 2 });
  ctx.beginPath(); ctx.moveTo(96, 128); ctx.lineTo(96 + 236, 128);
  ctx.strokeStyle = rgba(C.bone, 0.14); ctx.lineWidth = 1; ctx.stroke();
  txt(plate, 96, 152, { size: 11, color: C.bone, alpha: 0.3, ls: 4 });

  txt(topRight, 1824, 70, { size: 15, color: C.bone, alpha: 0.4, align: 'right', ls: 5 });
  txt(topRight2, 1824, 96, { size: 11, color: C.bone, alpha: 0.22, align: 'right', ls: 4 });

  const b = 22, m = 44; ctx.strokeStyle = rgba(C.bone, 0.12); ctx.lineWidth = 1;
  [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(([x, y, sx, sy]) => {
    ctx.beginPath(); ctx.moveTo(x, y + sy * b); ctx.lineTo(x, y); ctx.lineTo(x + sx * b, y); ctx.stroke();
  });

  const w = 1728, x0 = 96, y0 = 1044;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + w, y0);
  ctx.strokeStyle = rgba(C.bone, 0.10); ctx.lineWidth = 1.4; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + w * (t / TL.duration), y0);
  ctx.strokeStyle = rgba(C.bone, 0.34); ctx.lineWidth = 1.6; ctx.stroke();
  ctx.restore();
}

/* 字幕压暗带 */
function drawScrim(a) {
  const g = ctx.createLinearGradient(0, 880, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(6,6,8,0.55)'); g.addColorStop(1, 'rgba(6,6,8,0.86)');
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(0, 880, W, H - 880); ctx.restore();
}

/* 单行字幕：中文 41px 居中 y=972，英文 11.5px 疏排 y=1014 */
function drawSub(beat, t, show) {
  if (!show) return;
  const local = t - beat.start, dur = beat.end - beat.start;
  const a = Math.min(p01(local, 0, 0.55), p01(dur - local, 0, 0.6));
  if (a <= 0.01) return;
  ctx.save(); ctx.globalAlpha = a;
  txt(beat.cn, W / 2, 972, { size: 41, weight: 500, color: C.ink, alpha: 0.96, align: 'center', ls: 1.5 });
  txt(beat.en, W / 2, 1014, { size: 11.5, weight: 400, color: C.ink, alpha: 0.26, align: 'center', ls: 4 });
  ctx.restore();
}

/* 数字卡：三栏，数字 92–96px 极细 + 细线 + 中文标签 + 来源 + 底部口径
   落位顺序按拍：每栏间隔一拍（BEAT * 2 为两拍，自行按音乐调整） */
const NUMBERS = [
  { v: '55–60', u: '°C', label: '示例标签一', src: '来源一 · 年份' },
  { v: '<1', u: 's', label: '示例标签二', src: '来源二 · 年份' },
  { v: '55–65', u: '%', label: '示例标签三', src: '来源三 · 年份' }
];
function drawNumbers(t, p, beatStart, beatLen = 0.5314) {
  if (p <= 0.01) return;
  ctx.save(); ctx.globalAlpha = p;
  const dy0 = 0;
  txt('关键数字', W / 2, 300 + dy0, { size: 20, weight: 400, color: C.bone, alpha: 0.55, align: 'center', ls: 8 });
  txt('KEY NUMBERS', W / 2, 328 + dy0, { size: 11, color: C.bone, alpha: 0.28, align: 'center', ls: 5 });
  const xs = [400, 960, 1520];
  NUMBERS.forEach((n, i) => {
    const ap = easeOut(p01(t, beatStart + i * beatLen * 2.4, beatStart + i * beatLen * 2.4 + 0.42));
    ctx.save(); ctx.globalAlpha *= ap;
    const dy = (1 - ap) * 14;
    txt(n.v, xs[i] + 30, 546 + dy, { size: 92, weight: 300, color: C.ink, alpha: 0.97, align: 'right', family: F.num, ls: 1 });
    txt(n.u, xs[i] + 44, 532 + dy, { size: 28, weight: 300, color: C.bone, alpha: 0.62, family: F.num });
    ctx.beginPath(); ctx.moveTo(xs[i] - 160, 588 + dy); ctx.lineTo(xs[i] + 160, 588 + dy);
    ctx.strokeStyle = rgba(C.bone, 0.16); ctx.lineWidth = 1; ctx.stroke();
    txt(n.label, xs[i], 636 + dy, { size: 25, weight: 400, color: C.ink, alpha: 0.88, align: 'center', ls: 0.5 });
    txt(n.src, xs[i], 672 + dy, { size: 13, color: C.bone, alpha: 0.42, align: 'center', ls: 0.8 });
    ctx.restore();
  });
  txt('口径：三条数字各自的定义、样本与条件', W / 2, 782,
    { size: 14, color: C.bone, alpha: 0.3, align: 'center', ls: 1.2 });
  ctx.restore();
}

/* 结尾卡：左侧标题 + 三行清单，右侧示意框，底部三行来源 */
function drawEnd(t, p, beatStart, rows, title, sources, beatLen = 0.5314) {
  if (p <= 0.01) return;
  ctx.save(); ctx.globalAlpha = p;
  txt(title, 150, 400, { size: 60, weight: 700, color: C.ink, alpha: 0.96, ls: 2 });
  ctx.beginPath(); ctx.moveTo(152, 448); ctx.lineTo(152 + 470, 448);
  ctx.strokeStyle = rgba(C.bone, 0.18); ctx.lineWidth = 1; ctx.stroke();

  rows.forEach((r, i) => {
    const ap = easeOut(p01(t, beatStart + 0.3 + i * beatLen, beatStart + 0.3 + i * beatLen + 0.5));
    ctx.save(); ctx.globalAlpha *= ap;
    txt(r, 150, 540 + i * 86, { size: 30, weight: 400, color: C.ink, alpha: 0.92, ls: 0.5 });
    ctx.restore();
  });

  ctx.save(); ctx.globalAlpha *= easeOut(p01(t, beatStart + 0.9, beatStart + 1.6));
  const bx = 1300, by = 286, bw = 470, bh = 386;
  ctx.strokeStyle = rgba(C.bone, 0.12); ctx.lineWidth = 1; ctx.strokeRect(bx, by, bw, bh);
  const ly = [by + 250, by + 310, by + 370];
  ly.forEach((y, i) => {
    const g = ctx.createLinearGradient(bx + 40, y, bx + bw - 40, y + 52);
    g.addColorStop(0, rgba(C.bone, 0.30)); g.addColorStop(0.5, rgba(C.boneLt, 0.42)); g.addColorStop(1, rgba(C.bone, 0.26));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(bx + 40, y, bw - 80, 52, 26); ctx.fill();
    if (i === 0) txt('界面 · INTERFACE', bx + 108, y - 14, { size: 12, color: C.melt, alpha: 0.62, ls: 2 });
  });
  ctx.restore();

  ctx.save(); ctx.globalAlpha *= 0.9;
  sources.forEach((s, i) => txt(s, 150, 856 + i * 28, { size: 14.5, color: C.bone, alpha: 0.5, ls: 0.3 }));
  txt('科普内容，不构成工艺建议　·　逐句字幕见随片 SRT 文件', 150, 940, { size: 13, color: C.bone, alpha: 0.26, ls: 1 });
  ctx.restore();
  ctx.restore();
}

/* ============================================================
   场景区：只改这一段（示例为一块"标本"，替换成你的对象）
   ============================================================ */
const S = TL.beats.reduce((m, b) => (m[b.id] = b.start, m), {});

/* 示例标本：一块圆角板 + 同心环 + 追针刻度 */
const SPEC = { cx: 960, cy: 600, w: 760, h: 150 };

function drawSpecimen(t) {
  const a = easeOut(p01(t, 0.2, 1.5)) * (1 - p01(t, S.numbers - 0.6, S.numbers - 0.15));
  if (a <= 0.01) return;
  const { cx, cy, w, h } = SPEC;
  ctx.save(); ctx.globalAlpha = a;
  // 贴底扁影（不要用大 blur，会显得悬浮）
  ctx.save(); ctx.globalAlpha *= 0.5; ctx.filter = 'blur(10px)';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.ellipse(cx, cy + h / 2 + 14, w / 2 - 18, 16, 0, 0, 7); ctx.fill();
  ctx.restore();
  // 本体
  const g = ctx.createLinearGradient(cx, cy - h / 2, cx, cy + h / 2);
  g.addColorStop(0, rgba(C.boneLt, 0.55)); g.addColorStop(0.35, rgba(C.bone, 0.46)); g.addColorStop(1, rgba(C.boneDim, 0.34));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); ctx.fill();
  // 高光边
  ctx.strokeStyle = rgba(C.boneLt, 0.5); ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); ctx.stroke();
  ctx.restore();

  // 放大环：从核心向外扩散，配合"推近"的语义
  const ring = easeOut(p01(t, 0.9, 3.2));
  if (ring > 0.01) {
    ctx.save(); ctx.globalAlpha = 0.55;
    for (let k = 0; k < 3; k++) {
      const rr = 60 + k * 78 + ring * 120;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7);
      ctx.strokeStyle = rgba(C.melt, 0.34 * (1 - k / 4) * ring); ctx.lineWidth = 1.2; ctx.stroke();
      for (let i = 0; i < 36; i++) {
        const ang = i / 36 * Math.PI * 2 + t * 0.08;
        const r0 = rr - 6, r1 = rr + 6;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.strokeStyle = rgba(C.bone, 0.18 * ring); ctx.lineWidth = 1; ctx.stroke();
      }
    }
    ctx.restore();
  }
  // 核心亮点
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const s = 120 * (0.9 + 0.1 * Math.sin(t * 2.4));
  ctx.globalAlpha = 0.5 * a;
  ctx.drawImage(SPR.melt, cx - s / 2, cy - s / 2, s, s);
  ctx.restore();
}

/* ---------- 主渲染 ---------- */
function draw(i) {
  const nt = i / FPS;
  const beat = TL.beats.find(b => nt >= b.start && nt < b.end) || TL.beats[TL.beats.length - 1];

  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  drawBG();
  drawSpecimen(nt);

  callout(SPEC.cx + SPEC.w / 2 - 40, SPEC.cy, SPEC.cx + SPEC.w / 2 + 120, SPEC.cy - 150,
    '标本', 'SPECIMEN',
    Math.min(easeOut(p01(nt, 1.4, 2.4)), 1 - p01(nt, 3.4, 3.9)), { side: 'right' });

  drawScrim(1);
  drawSub(beat, nt, beat.id !== 'end');
  drawNumbers(nt, Math.min(p01(nt, S.numbers, S.numbers + 0.28), 1 - p01(nt, S.numbers + 3.5, S.numbers + 3.9)), S.numbers + 0.4);
  drawEnd(nt, easeOut(p01(nt, S.end, S.end + 0.5)), S.end + 0.3,
    ['一行结论，说清机制', '一行结论，说清代价', '一行结论，说清能改什么'],
    '一句话收住全片',
    ['数据来源：来源一（年份）；来源二（年份）', '来源三（年份）', '来源四（年份）']);
  drawHUD(nt, beat, p01(nt, 0.1, 1.1));

  // 暗角
  const vg = ctx.createRadialGradient(W / 2, H / 2, 500, W / 2, H / 2, 1180);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.58)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  // 淡入淡出：end 必须 max，否则会全黑
  ctx.globalAlpha = Math.max(1 - p01(nt, 0, 0.55), p01(nt, TL.duration - 1.0, TL.duration - 0.1));
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
}

window.drawFrame = draw;
window.renderFrame = i => { draw(i); return cv.toDataURL('image/png'); };
window.renderFrameJpeg = i => { draw(i); return cv.toDataURL('image/jpeg', 0.96); };

const q = new URLSearchParams(location.search);
if (q.has('frame')) draw(parseInt(q.get('frame'), 10));

