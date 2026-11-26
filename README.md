# extreme-zoom-video

用**纯代码**量产「极限放大」科普短片：Canvas 2D 逐帧绘制 → headless Chrome 截帧 → ffmpeg 合成。
输出 1080P / 60fps / 16:9，深色「显微图鉴」视觉，无旁白、单行中英字幕，按你给的 BGM 卡点。

这是一个给 AI Agent 用的 [Skill](https://docs.claude.com/en/docs/claude-code/skills)：给一个选题，它会自己查数据、排拍点、写画面、渲染出片。

![macro](docs/still-01-macro.png)
![crystal](docs/still-02-crystal.png)
![numbers](docs/still-03-numbers.png)

## 为什么不用剪辑软件

一帧都不是 AE 里拖出来的。整片是 `canvas` 的一次次重绘：

- 改一处时间常量 → 重渲那一段 → 立刻看到结果，成本是秒级；
- 同一条流水线能套任意选题，第二支片从选题到成片约 20 分钟；
- 每个数字都有出处，画面里的标注和结尾卡可以逐条对齐（做知识类内容，这点是硬要求）。

## 装到你的 Agent

```bash
git clone https://github.com/heibinbin729/extreme-zoom-video.git
cp -r extreme-zoom-video/skills/extreme-zoom-video <你的 agent>/workspace/.user_skills/
```

Windows（豆包办公模式）：

```powershell
Copy-Item -Recurse .\extreme-zoom-video\skills\extreme-zoom-video "$env:LOCALAPPDATA\Doubao\User Data\Default\.doubao\agent_mode\workspace\.user_skills\"
```

装好后对它说一句：

> 做个极限放大视频，选题：放大 1000 倍，3D 打印耗材融化冷却成型

## 它包含什么

```
skills/extreme-zoom-video/
├── SKILL.md                  # 7 步流程 + 13 段叙事弧线 + 常见坑
├── scripts/
│   ├── music_beats.py        # BPM / 拍长 / 网格相位 / 段落能量 / 卡点规划
│   ├── encode.py             # 帧序列 + 音乐合成，自动校验音轨时长
│   └── init_project.py       # 建工程 + 装依赖 + 冒烟渲染
├── assets/template/          # 能直接跑出 12s 样片的完整工程
│   ├── index.html  timeline.js  scene.js
│   └── render.js   preview.js   srt.js
└── references/
    ├── visual-spec.md        # 版式坐标 / 字号 / 材质三规则
    └── beat-sync.md          # 卡点方法论（含 WMAP 变速变体与混音参数）
```

## 快速跑通（不需要 Agent）

```bash
python scripts/init_project.py ./demo --title "DEMO"       # 建工程，装 puppeteer-core，渲染 3 帧
cd demo
node render.js 0 720 frames                                # 12s × 60fps
python ../scripts/encode.py --project . --duration 12 --out demo.mp4
```

需要的环境：Node 18+、ffmpeg、Python 3.10+（numpy）、本机 Chrome。Chrome 路径可用 `CHROME_PATH` 覆盖。

## 拍点是怎么卡上的

`music_beats.py` 先测出一拍的长度（含 octave-error 修正——自相关常给出整小节而不是一拍），然后把每一段时长取成拍长的整数倍，切点就天然落在小节线上。段落还会刻意对位音乐的能量：慢动作内容进安静段，结论和数字进强段。

然后画面里还有段内次级落位（三栏数字、三根指针、三行清单），各自间隔一拍。

## 版权与素材

仓库里**不含**任何音乐文件和成片。BGM 需自备（注意商用授权）。字体用的是系统字体（微软雅黑 / Segoe UI），未打包。

## License

MIT
