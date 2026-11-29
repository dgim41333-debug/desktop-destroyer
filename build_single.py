#!/usr/bin/env python3
"""index.html + js/*.js 를 하나의 HTML 파일로 합칩니다(호스팅 없이 파일만 열어도 실행).

결과: ../../downloads/desktop-destroyer-web.html (약 100KB)
"""
import base64, os, re

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(ROOT, "../../downloads/desktop-destroyer-web.html"))

html = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()

# 파비콘/매니페스트는 단일 파일에서 의미가 없으므로 32px 아이콘만 data URI 로 심는다.
icon_b64 = base64.b64encode(open(os.path.join(ROOT, "icon-32.png"), "rb").read()).decode()
head_links = re.search(r'<link rel="icon".*?<link rel="manifest"[^>]*>\n', html, re.S)
assert head_links, "head links not found"
html = html.replace(head_links.group(0),
                    f'<link rel="icon" type="image/png" href="data:image/png;base64,{icon_b64}">\n')

def inline(match):
    src = match.group(1)
    code = open(os.path.join(ROOT, src), encoding="utf-8").read()
    return "<script>\n/* ---- %s ---- */\n%s\n</script>" % (src, code)

html, n = re.subn(r'<script src="([^"]+)"></script>', inline, html)
assert n == 5, n

open(OUT, "w", encoding="utf-8").write(html)
print(f"{OUT}  ({os.path.getsize(OUT):,} bytes)")
