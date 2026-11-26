#!/usr/bin/env python3
"""从模板复制一个新工程，装好 puppeteer-core，并做一次 3 帧冒烟渲染。

用法：
  python init_project.py <目标目录> [--title "片名"] [--no-npm]

产物：<目标目录>/{index.html, timeline.js, scene.js, render.js, preview.js, srt.js, package.json, node_modules}
随后会抽 3 帧到 preview/，用来确认 Chrome + puppeteer 在本机能跑。
"""
import argparse, os, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
TEMPLATE = os.path.join(os.path.dirname(HERE), 'assets', 'template')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('target')
    ap.add_argument('--title', default=None)
    ap.add_argument('--no-npm', action='store_true')
    ap.add_argument('--no-smoke', action='store_true')
    a = ap.parse_args()

    tgt = os.path.abspath(a.target)
    os.makedirs(tgt, exist_ok=True)
    for f in ['index.html', 'timeline.js', 'scene.js', 'render.js', 'preview.js', 'srt.js', 'package.json']:
        shutil.copy2(os.path.join(TEMPLATE, f), os.path.join(tgt, f))
    print('模板文件已复制 ->', tgt)

    if a.title:
        p = os.path.join(tgt, 'index.html')
        with open(p, encoding='utf8') as h:
            s = h.read().replace('EXTREME ZOOM · TEMPLATE', a.title)
        with open(p, 'w', encoding='utf8') as h:
            h.write(s)

    if not a.no_npm:
        print('安装 puppeteer-core ...')
        subprocess.run(['npm', 'install', '--no-audit', '--no-fund'], cwd=tgt, check=True,
                       shell=(os.name == 'nt'))

    if not a.no_smoke:
        print('冒烟渲染 3 帧 ...')
        subprocess.run(['node', 'preview.js', '0,120,480'], cwd=tgt, check=True,
                       shell=(os.name == 'nt'))
        prev = os.path.join(tgt, 'preview')
        print('检查 %s 里的 p0 / p120 / p480 三张图再开始改场景' % prev)

    print('\n下一步：\n  1) timeline.js 写 beats（切点 = 拍长整数倍）\n'
          '  2) scene.js 只改「场景区」\n  3) node preview.js <帧号> 逐帧验收\n'
          '  4) node render.js 0 <总帧数> frames\n'
          '  5) python <skill>/scripts/encode.py --project . --duration <秒> --out out.mp4')


if __name__ == '__main__':
    main()
