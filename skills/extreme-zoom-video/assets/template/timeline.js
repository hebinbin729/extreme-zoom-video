/* 时间轴：唯一事实来源。
   规则：
   1) 必须写成 var TIMELINE = {...} 并挂到 window（顺序无关，script 在 head 里加载时也能被 scene.js 读到）。
   2) beats 必须首尾相接、无空档：b[i].end === b[i+1].start，最后一段 end === duration。
   3) 时长与切点全部取音乐拍长的整数倍（见 skills 的 scripts/music_beats.py 输出）。
   4) 字幕字段：cn（单行中文，句末带句号）/ en（全大写英文短句）；zoom 与 hud 是左上角常驻角标。 */
var TIMELINE = {
  fps: 60,
  duration: 12.0,
  title: 'EXTREME ZOOM TEMPLATE',
  beats: [
    { id: 'shot1',   start: 0.0, end: 4.0, zoom: '×1000', hud: '标本 / 示例对象',
      cn: '把镜头推近一千倍。', en: '×1000 · ZOOM IN' },
    { id: 'numbers', start: 4.0, end: 8.0, zoom: '×1',    hud: '关键数据 / 口径与来源',
      cn: '三个数字，看清这件事。', en: 'THREE NUMBERS' },
    { id: 'end',     start: 8.0, end: 12.0, zoom: '×1',   hud: '小结',
      cn: '一个结论，收住全片。', en: 'SUMMARY' }
  ]
};
if (typeof window !== 'undefined') window.TIMELINE = TIMELINE;
if (typeof module !== 'undefined') module.exports = TIMELINE;
