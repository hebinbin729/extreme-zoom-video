---
name: extreme-zoom-video
description: 用纯代码（Canvas 2D 逐帧 → headless Chrome 截帧 → ffmpeg 合成）量产「极限放大」科普短片：1080P / 60fps / 16:9、深色显微图鉴视觉、无旁白、单行中英字幕、按用户 BGM 卡点。用户给出一个选题（如"放大 1000 倍，3D 打印耗材融化冷却成型""植物养分循环"）并希望做成抖音/视频号知识类短片，或要求"用代码写视频/画面和数据都要自己查"，或需要给这类片子配乐卡点、补 SRT 与分镜表时使用。
---

# 极限放大科普片（代码逐帧 + 卡点）

一条流水线，产出五件套：**成片 MP4 / 逐句 SRT / 数据卡 / 分镜表 / 卡点表**。

```
选题 → 查数据(带出处) → 测音乐排拍点 → 建工程 → 写场景(preview 迭代) → 全量渲染 → 编码+双时长校验
```

一次全片成本：60s ≈ 3 分钟渲染；110s ≈ 6 分钟渲染 + 2 分钟编码。

## 0. 环境自检

```bash
node -v && ffmpeg -version | head -1 && python -c "import numpy; print(numpy.__version__)"
```
Chrome 由 `render.js` 自动探测（`CHROME_PATH` 可覆盖）。缺 numpy 时先 `pip install numpy`。

## 1. 定结构与时长

默认 13 段弧线（每段 16 拍 = 2 小节，可按选题增减）：

| 段 | 作用 | 常见字幕句型 |
|---|---|---|
| 1 | 宏观开场，交代实物 | 「一毫米的丝，一层层叠起来。」 |
| 2 | 推近到"界面"，建立放大倍率 | 「放大一千倍，看它怎么黏住。」 |
| 3 | 微观机制（能量/运动） | 「两百度，分子在乱撞。」 |
| 4 | 机制第二步（接触/反应） | 「先贴上，再长出脖子。」 |
| 5 | 时间轴/曲线 | 「不到一秒，它已经定型。」 |
| 6 | 阈值/相变 | 「降到 60 度，链就冻住。」 |
| 7 | 真正的因果 | 「链爬过去，才真正黏住。」 |
| 8 | 慢变量（放在音乐安静段） | 「冷得慢，才长得出晶体。」 |
| 9 | 代价/失败模式（安静段尾） | 「冷得太快，就翘给你看。」 |
| 10 | 量化对比 | 「竖着拉，只剩六成劲。」 |
| 11 | 三条关键数字 | 「三个数字，看清这条缝的代价。」 |
| 12 | 可操作的三旋钮 | 「温度、速度、风，三个旋钮。」 |
| 13 | 一句话收尾 + 来源 | 「温度定黏度，冷决定命。」 |

字幕规矩：中文 ≤18 字、句末带句号、英文全大写短句、**无旁白**（信息全落在画面标注 + 字幕里）。

## 2. 查数据（这一步不能省）

- 每个数字必须有**口径 + 出处**，写进 `数据卡`；片内标注只放数字，来源放结尾卡与数据卡。
- 优先一手资料（期刊/厂商手册/教材/标准），二手博客只用于交叉验证。
- 数字不要"四舍五入到好看"：写 `55–65%`、`<1 s`、`t^1/4` 这类原样区间。
- 至少 8 条可引用数字；同一结论有多个口径时，正文取最保守的一个，差异记在数据卡。

## 3. 测音乐、排拍点

```bash
python scripts/music_beats.py bgm.mp3 --plan 16,16,16,16,16,16,16,16,16,16,16,16,16 --audio-start 18.1
```
输出：一拍秒数、BPM、网格相位、1s 能量段落、每 20s 稳定性、以及每段起止（视频时间 / 音频时间）。
把表里的「视频起/止」直接抄进 `timeline.js`；每段时长必须是一拍的整数倍。WMAP 变体与混音参数见 [references/beat-sync.md](references/beat-sync.md)。

## 4. 建工程

```bash
python scripts/init_project.py "C:/path/to/新工程" --title "片名"
```
生成 `index.html / timeline.js / scene.js / render.js / preview.js / srt.js / package.json`，装好 puppeteer-core，并冒烟渲染 3 帧确认 Chrome 可用。随后把音乐复制成 `bgm.mp3`。

改 `timeline.js`：`fps:60`、`duration`、`beats[]`（`id/start/end/zoom/hud/cn/en`）。**beats 必须首尾相接**。

## 5. 写场景（scene.js 只改「场景区」）

模板已内置：背景、噪点、网格、暗角、callout、HUD、字幕、数字卡、结尾卡。只需要：
1. 定义本片几何常量（坐标写死成常量表，便于整体平移）；
2. 写 `draw<对象>()`，全部用 `p01/easeOut/smooth` 做时间演化；
3. 在 `draw(i)` 里按 `S.<段id>` 编排出场与退场。

验收节奏：`node preview.js 240,540,1050` → Read 图片 → 改 → 再来。每轮 3–6 帧足够判断版式。视觉细则（坐标/字号/材质三规则）见 [references/visual-spec.md](references/visual-spec.md)。

常见返工点：主体"悬浮"（改用贴地扁影）、喷口/支点比例不对（用「针尖锚点 + 相对几何」）、标注压主体（文字与主体留 ≥120px）、冷色段看不见（提 alpha 而不是加粗线）。

## 6. 全量渲染

```bash
node render.js 0 <总帧数> frames       # 总帧数 = round(duration*60)
```
- 110s ≈ 6600 帧 ≈ 6 分钟（JPEG q0.96，中间帧会到 1.5–2GB）。
- 改版后只重渲受影响区间：`node render.js 3571 4230 frames`，再重新编码即可（帧名连续，不用清目录）。
- 渲染中并行写数据卡/分镜表/卡点表。

## 7. 编码 + 验收

```bash
python scripts/encode.py --project . --duration 110.604 --music bgm.mp3 --audio-start 18.1 --out out.mp4
```
脚本自动：帧数核对 → 编码（H.264 High@4.2 / yuv420p / CRF16 / faststart）→ **音轨与画面时长比对**（偏差 >0.05s 直接报错）。
成片目标：1920×1080 / 60fps / mean ≈ −11dB / peak ≈ −1dB / 100s ≈ 12–15MB。

交付前抽 3 帧复核（切点前后、结尾卡），再 `node srt.js` 导出字幕。

## 时轴契约（三条硬规则）

1. `timeline.js` 用 `var TIMELINE = {...}` 并挂 `window.TIMELINE`（否则 scene.js 读不到）。
2. 切点 = 拍长整数倍、首尾相接、总长 = `duration`。
3. 淡入淡出必须写 `Math.max(1 - fadeIn, fadeOut)`，直接相加会让结尾全黑。

## 常见坑

| 现象 | 原因 / 修法 |
|---|---|
| 后半段没音乐 | 音频被二次裁剪：`-ss` 与 `atrim` 同时用了。只留 `-ss`，或用 `encode.py` |
| 画面全黑 | 淡入淡出表达式用了相加；或 `duration` 与帧数不匹配 |
| `renderFrameJpeg is not a function` | scene.js 末尾没挂 `window.renderFrameJpeg` |
| 每帧噪点/颗粒在闪 | 用了 `Math.random()`，必须用 `rndSeed(seed)` |
| 大片纯黑出现色带 | 漏了噪点层或暗角 |
| PowerShell 批量 `-replace` 报内存不足 | 改用 Edit 工具，或分段 `.Replace()` + `Set-Content -Encoding UTF8` |
| 抽帧看全片偏暗 | JPEG q0.96 已够；换 PNG 中间帧不会改变观感，只会让体积 ×8 |

## 资源

- `scripts/music_beats.py` — BPM/拍长/相位/段落能量/卡点规划
- `scripts/encode.py` — 帧序列 + 音乐合成，含音轨时长校验
- `scripts/init_project.py` — 建工程 + 装依赖 + 冒烟渲染
- `assets/template/` — 可直接跑通 12s 样片的工程模板
- `references/visual-spec.md` — 版式与材质规格
- `references/beat-sync.md` — 卡点方法论（含 WMAP 变体与混音参数）
