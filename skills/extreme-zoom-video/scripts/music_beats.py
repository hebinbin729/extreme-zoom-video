#!/usr/bin/env python3
"""音乐结构分析：BPM / 拍长 / 网格相位 / 段落能量 / 卡点规划。

依赖：ffmpeg（命令行）、numpy。

用法：
  python music_beats.py bgm.mp3                      # 打印报告并写 bgm.beats.json
  python music_beats.py bgm.mp3 --json out.json
  python music_beats.py bgm.mp3 --plan 16,16,16 --audio-start 18.1
        # 按"每段 16 拍"规划切点，输出视频时间与音频时间的对照表

输出的 period（一拍秒数）是所有后续工作的基准：每段时长必须是它的整数倍。
"""
import argparse, json, os, subprocess, sys, tempfile, wave

import numpy as np


def decode(path):
    tmp = os.path.join(tempfile.gettempdir(), 'beats_%d.wav' % abs(hash(path)))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path,
                    '-ac', '1', '-ar', '16000', tmp], check=True)
    w = wave.open(tmp)
    n, sr = w.getnframes(), w.getframerate()
    x = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768.0
    w.close()
    try:
        os.remove(tmp)
    except OSError:
        pass
    return x, sr


def envelope(x, sr, hop=160, win=512):
    nf = (len(x) - win) // hop
    frames = np.stack([x[i * hop:i * hop + win] for i in range(nf)]) * np.hanning(win)
    mag = np.abs(np.fft.rfft(frames, axis=1))
    flux = np.maximum(0, np.diff(mag, axis=0)).sum(axis=1)
    flux = flux / (flux.max() + 1e-9)
    env = np.convolve(flux, np.ones(3) / 3, mode='same')
    t = np.arange(nf - 1) * hop / sr
    env = env[:len(t)]
    rms = np.sqrt((frames ** 2).mean(axis=1))
    db = 20 * np.log10(rms + 1e-9)
    return env, db, t


def grid_score(env, t, P, off):
    g = np.arange(off, t[-1], P)
    idx = np.round(g * 100).astype(int)
    idx = idx[(idx >= 0) & (idx < len(env))]
    return float(env[idx].mean()) if len(idx) > 8 else 0.0


def tempo(env, t):
    """自相关取候选周期 → 消除倍频/半频（octave error）→ 相位细化。

    关键：ACF 经常给出"整小节"而不是"一拍"（这里是 1.0628s / 56.5 BPM，真实拍长 0.5314s）。
    做法是同时评估 {0.25, 0.5, 1, 2} 倍的候选周期，取"最快的、且网格得分不低于最高分 82%"的那个。
    """
    e = env - env.mean()
    ac = np.correlate(e, e, 'full')[len(e) - 1:]
    lags = np.arange(len(ac)) / 100.0            # 10ms 帧
    band = (lags > 0.30) & (lags < 1.30)
    top = np.argsort(ac[band])[::-1][:6]
    cands = [(float(lags[band][i]), float(60 / lags[band][i]), float(ac[band][i])) for i in top]

    fam = set()
    for P, _, _ in cands:
        for m in (0.25, 0.5, 1.0, 2.0):
            p = P * m
            b = 60 / p
            if 68 <= b <= 200:
                fam.add(round(p, 3))

    results = []
    for P in sorted(fam):
        best = (0.0, P, 0.0)
        for pp in np.arange(P * 0.985, P * 1.015, 0.002):
            for off in np.arange(0, pp, 0.01):
                sc = grid_score(env, t, pp, off)
                if sc > best[0]:
                    best = (sc, float(pp), float(off))
        sc, pp, off = best
        for p2 in np.arange(pp * 0.992, pp * 1.008, 0.0005):
            for o2 in np.arange(max(0, off - 0.01), off + 0.011, 0.001):
                s2 = grid_score(env, t, p2, o2)
                if s2 > sc:
                    sc, pp, off = float(s2), float(p2), float(o2)
        results.append((sc, pp, off))

    top_score = max(r[0] for r in results)
    chosen = min((r for r in results if r[0] >= 0.82 * top_score), key=lambda r: r[1])
    P, off = refine_fit(env, t, chosen[1], chosen[2])
    return P, off, cands, results



def refine_fit(env, t, P, off, win=0.06):
    """用"网格点吸附到附近 onset 峰 + 线性回归"把拍长与相位校到毫秒级。

    网格打分只能给到 ±0.002s 的量级，跨 200 拍就会累积成 0.4s 的漂移；
    这里对每个网格点取局部峰，再对 (索引, 峰时间) 做最小二乘，斜率即真实拍长。
    """
    for _ in range(2):
        g = np.arange(off, t[-1], P)
        idx = np.round(g * 100).astype(int)
        pts = []
        for i, k in enumerate(idx):
            if k < 5 or k >= len(env) - 5:
                continue
            lo, hi = max(0, k - int(win * 100)), min(len(env), k + int(win * 100) + 1)
            k2 = lo + int(np.argmax(env[lo:hi]))
            if env[k2] > 0.02:
                pts.append((i, k2 / 100.0))
        if len(pts) < 20:
            break
        ii = np.array([p[0] for p in pts], dtype=float)
        tt = np.array([p[1] for p in pts], dtype=float)
        slope, icpt = np.polyfit(ii, tt, 1)
        if abs(slope - P) / P > 0.02:
            break
        P, off = float(slope), float(icpt)
    return P, off


def sections(db, t, step=1.0, jump=2.5):
    rows, prev = [], None
    for s in range(0, int(t[-1])):
        seg = db[int(s * 100):int(min(s + step, t[-1]) * 100)]
        m = float(seg.mean())
        chg = prev is not None and abs(m - prev) > jump
        rows.append({'t': s, 'db': round(m, 1), 'change': bool(chg)})
        prev = m
    return rows


def drift(env, t, period, chunk=20):
    out = []
    for a in range(0, int(t[-1]) - chunk, chunk):
        g = np.arange(a, a + chunk, period)
        idx = np.round(g * 100).astype(int)
        idx = idx[(idx >= 0) & (idx < len(env))]
        out.append({'from': a, 'to': a + chunk, 'onset': round(float(env[idx].mean()), 3)})
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('music')
    ap.add_argument('--json', default=None)
    ap.add_argument('--plan', default=None, help='每段拍数，逗号分隔，如 16,16,16,8')
    ap.add_argument('--audio-start', type=float, default=0.0, help='音乐入点（秒）')
    a = ap.parse_args()

    x, sr = decode(a.music)
    env, db, t = envelope(x, sr)
    period, offset, cands, fam = tempo(env, t)
    dur = len(x) / sr
    bpm = 60 / period

    print('文件      %s' % a.music)
    print('时长      %.2f s' % dur)
    print('一拍      %.4f s   → BPM %.1f' % (period, bpm))
    print('一小节    %.4f s (4 拍)' % (period * 4))
    print('网格相位  %.3f s' % offset)
    print('候选周期  ' + ', '.join('%.3f(%.1f)' % (c[0], c[1]) for c in cands[:4]))
    print('倍频评估  ' + '  '.join('%.3fs(%.1f) %.2f' % (f[1], 60 / f[1], f[0]) for f in sorted(fam, key=lambda r: r[1])))

    secs = sections(db, t)
    print('\n== 1s 能量 ==')
    for r in secs:
        bar = '#' * int(max(0, (r['db'] + 60) / 2))
        print('%4ds %6.1fdB %s%s' % (r['t'], r['db'], bar, '  <== 段落变化' if r['change'] else ''))

    dr = drift(env, t, period)
    print('\n== 节拍稳定性（每 20s 网格 onset 均值，越接近且平稳越好）==')
    for r in dr:
        print('  %3d-%3ds  %.3f' % (r['from'], r['to'], r['onset']))

    data = {'file': os.path.abspath(a.music), 'duration': round(dur, 3),
            'period': round(period, 4), 'bpm': round(bpm, 1),
            'bar': round(period * 4, 4), 'offset': round(offset, 3),
            'candidates': [{'period': round(c[0], 3), 'bpm': round(c[1], 1)} for c in cands],
            'sections': secs, 'drift': dr}

    if a.plan:
        segs = [int(s) for s in a.plan.split(',') if s.strip()]
        print('\n== 卡点规划（每段拍数 %s，一拍 %.4fs）==' % (a.plan, period))
        print('  段  视频起   视频止   音频起   音频止   累计拍')
        v, b = 0.0, 0
        for i, s in enumerate(segs):
            d = s * period
            print('  %-2d %7.3f  %7.3f  %7.3f  %7.3f  %5d' % (i + 1, v, v + d,
                  a.audio_start + v, a.audio_start + v + d, b))
            v += d
            b += s
        total = v
        print('  合计 %.3fs = %d 拍｜音频窗口 %.3f–%.3f' % (total, b, a.audio_start, a.audio_start + total))
        if a.audio_start + total > dur:
            print('!! 警告：音频窗口 %.2f–%.2f 超出音乐时长 %.2f' % (a.audio_start, a.audio_start + total, dur))
        data['plan'] = {'segments_beats': segs, 'duration': round(total, 3),
                        'audio_start': a.audio_start, 'audio_end': round(a.audio_start + total, 3)}

    out = a.json or (os.path.splitext(a.music)[0] + '.beats.json')
    with open(out, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print('\nJSON -> %s' % out)


if __name__ == '__main__':
    try:
        main()
    except FileNotFoundError as e:
        print('缺少依赖：%s（需要 ffmpeg 与 numpy）' % e, file=sys.stderr)
        sys.exit(1)
