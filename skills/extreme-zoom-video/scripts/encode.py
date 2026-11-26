#!/usr/bin/env python3
"""把帧序列 + 音乐合成成片（H.264 High@4.2 / yuv420p / faststart）。

关键约束（踩过的坑）：
  * 音乐只允许"一次"截窗口。用 `-ss START -t DUR -i music.mp3` 就够，**禁止**再加 atrim，
    否则音频会被二次裁剪，片子后半段直接没声音。
  * 帧序列必须从 f_00000.jpg 连续到 f_(N-1)，N = round(duration*fps)。
  * 尾帧不足时用 -t 精确截断，不要靠 -shortest 兜底。

用法：
  python encode.py --project <工程目录> --duration 110.604 --out out.mp4
  python encode.py --project . --duration 60 --music bgm.mp3 --audio-start 18.1 --out a.mp4
  python encode.py --project . --duration 60 --out v.mp4 --no-audio
"""
import argparse, json, os, subprocess, sys

FFMPEG = os.environ.get('FFMPEG', 'ffmpeg')
FFPROBE = os.environ.get('FFPROBE', 'ffprobe')


def probe(path, entries):
    cmd = [FFPROBE, '-v', 'error', '-show_entries', entries, '-of', 'json', path]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode != 0:
        print(r.stderr.strip(), file=sys.stderr)
        return {}
    return json.loads(r.stdout or '{}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--project', default='.')
    ap.add_argument('--duration', type=float, required=True, help='成片时长（秒）')
    ap.add_argument('--fps', type=int, default=60)
    ap.add_argument('--frames', default='frames')
    ap.add_argument('--music', default='bgm.mp3')
    ap.add_argument('--audio-start', type=float, default=0.0, help='音乐入点（秒）')
    ap.add_argument('--volume', default='-2.5dB')
    ap.add_argument('--fade-in', type=float, default=0.5)
    ap.add_argument('--fade-out', type=float, default=2.0)
    ap.add_argument('--crf', default='16')
    ap.add_argument('--preset', default='slow')
    ap.add_argument('--no-audio', action='store_true')
    ap.add_argument('--out', required=True)
    a = ap.parse_args()

    proj = os.path.abspath(a.project)
    frames_dir = os.path.join(proj, a.frames)
    need = round(a.duration * a.fps)
    have = len([f for f in os.listdir(frames_dir) if f.endswith('.jpg')]) if os.path.isdir(frames_dir) else 0
    print('帧数 需要 %d / 现有 %d' % (need, have))
    if have < need:
        print('!! 帧数不足，先跑 render.js', file=sys.stderr)
        sys.exit(1)
    if not os.path.exists(os.path.join(frames_dir, 'f_00000.jpg')):
        print('!! 起始帧 f_00000.jpg 不存在', file=sys.stderr)
        sys.exit(1)

    music = os.path.join(proj, a.music) if not os.path.isabs(a.music) else a.music
    out_path = os.path.join(proj, a.out)
    cmd = [FFMPEG, '-y', '-hide_banner', '-loglevel', 'error',
           '-framerate', str(a.fps), '-i', os.path.join(frames_dir, 'f_%05d.jpg')]
    if a.no_audio:
        cmd += ['-c:v', 'libx264', '-preset', a.preset, '-crf', a.crf,
                '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.2',
                '-movflags', '+faststart', '-t', '%.3f' % a.duration, out_path]
    else:
        if not os.path.exists(music):
            print('!! 找不到音乐 %s（或用 --no-audio）' % music, file=sys.stderr)
            sys.exit(1)
        cmd += ['-ss', '%.3f' % a.audio_start, '-t', '%.3f' % (a.duration + 0.1), '-i', music]
        fade_out_at = max(0.0, a.duration - a.fade_out)
        af = ('volume=%s,afade=t=in:st=0:d=%.2f,afade=t=out:st=%.2f:d=%.2f'
              % (a.volume, a.fade_in, fade_out_at, a.fade_out))
        cmd += ['-map', '0:v', '-map', '1:a',
                '-c:v', 'libx264', '-preset', a.preset, '-crf', a.crf,
                '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-level', '4.2',
                '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-af', af,
                '-movflags', '+faststart', '-t', '%.3f' % a.duration, out_path]

    print(' '.join(cmd))
    subprocess.run(cmd, check=True)

    # ---- 复核：视频帧数、时长、音轨长度必须与 duration 一致（偏差 < 0.05s）
    info = probe(out_path, 'stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames,duration:format=duration,size')
    v = next((s for s in info.get('streams', []) if s.get('codec_type') == 'video'), {})
    au = next((s for s in info.get('streams', []) if s.get('codec_type') == 'audio'), None)
    print('视频 %s×%s %s fps  %s 帧  %.3fs' % (v.get('width'), v.get('height'),
          v.get('r_frame_rate'), v.get('nb_frames'), float(v.get('duration', 0) or 0)))
    print('体积 %.1f MB' % (float(info.get('format', {}).get('size', 0) or 0) / 1e6))
    bad = False
    if au:
        ad = float(au.get('duration', 0) or 0)
        print('音频 %s %.3fs' % (au.get('codec_name'), ad))
        if abs(ad - a.duration) > 0.05:
            print('!! 音轨 %.3fs 与画面 %.3fs 不一致，检查 -ss / atrim 是否重复裁剪' % (ad, a.duration))
            bad = True
    if not au and not a.no_audio:
        print('!! 没有音轨')
        bad = True
    if abs(float(v.get('duration', 0) or 0) - a.duration) > 0.1:
        print('!! 视频时长偏差过大')
        bad = True
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
