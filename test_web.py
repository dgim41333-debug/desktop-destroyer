#!/usr/bin/env python3
"""웹(GitHub Pages) 배포본 검증 — 실제 HTTP 서버로 띄운 뒤 브라우저로 확인.

- 모바일 뷰포트(412x915, 터치) / PC 뷰포트(1366x768, 마우스) 양쪽에서 로드·조작
- 9종 도구 모두 손상 픽셀 발생
- 일반 브라우저 <input type=file> 사진 불러오기 동작
- 404 리소스·JS 오류 0건, 매니페스트/파비콘 응답 확인
"""
import asyncio, os, threading, functools, json, http.server, socketserver, mimetypes
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.abspath(__file__))
SHOTS = os.path.join(ROOT, "shots-web")
os.makedirs(SHOTS, exist_ok=True)

mimetypes.add_type("text/css", ".css")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("application/json", ".json")

COUNT = """() => { const c=document.getElementById('fxLayer'); const g=c.getContext('2d');
 const d=g.getImageData(0,0,c.width,c.height).data; let n=0;
 for (let i=3;i<d.length;i+=4) if (d[i]>10) n++; return n; }"""
BGCOUNT = """() => { const c=document.getElementById('bgLayer'); const g=c.getContext('2d');
 const d=g.getImageData(0,0,c.width,c.height).data; let n=0;
 for (let i=3;i<d.length;i+=4) if (d[i]<10) n++; return n; }"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(Handler, directory=ROOT)
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


async def run_session(p, port, label, viewport, mobile):
    base = f"http://127.0.0.1:{port}/"
    browser = await p.chromium.launch()
    ctx = await browser.new_context(
        viewport=viewport, has_touch=mobile, is_mobile=mobile,
        device_scale_factor=2 if mobile else 1,
    )
    pg = await ctx.new_page()
    errs, bad = [], []
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
    pg.on("response", lambda r: bad.append(f"{r.status} {r.url}") if r.status >= 400 else None)

    resp = await pg.goto(base, wait_until="load")
    await pg.wait_for_timeout(500)

    out = {"label": label, "status": resp.status, "title": await pg.title()}
    out["viewport_meta"] = await pg.evaluate("document.querySelector('meta[name=viewport]').content")
    out["manifest"] = await pg.evaluate("document.querySelector('link[rel=manifest]').href")
    out["favicon"] = await pg.evaluate("document.querySelector('link[rel=icon]').href")
    out["tool_buttons"] = await pg.evaluate("document.querySelectorAll('.tool').length")
    out["canvases"] = await pg.evaluate("document.querySelectorAll('#world canvas').length")

    async def tool(name):
        await pg.click(f'.tool[data-id="{name}"]')
        await pg.wait_for_timeout(90)

    async def tap(x, y, hold=90):
        await pg.mouse.move(x, y)
        await pg.mouse.down()
        await pg.wait_for_timeout(hold)
        await pg.mouse.up()
        await pg.wait_for_timeout(170)

    async def drag(x1, y1, x2, y2, steps=14):
        await pg.mouse.move(x1, y1)
        await pg.mouse.down()
        await pg.mouse.move(x2, y2, steps=steps)
        await pg.wait_for_timeout(120)
        await pg.mouse.up()
        await pg.wait_for_timeout(160)

    W, H = viewport["width"], viewport["height"]
    cx, cy = W // 2, int(H * 0.45)

    marks = {}
    for name in ["hammer", "saw", "gun", "fire", "paint", "laser", "stamp", "ant", "eraser"]:
        await pg.click("#btnReset")
        await pg.wait_for_timeout(150)
        before = await pg.evaluate(COUNT)
        bg_before = await pg.evaluate(BGCOUNT)
        await tool(name)
        if name == "saw":
            await drag(cx - 90, cy, cx + 90, cy + 70)
        elif name == "gun":
            await tap(cx, cy, 500)
        elif name == "laser":
            await drag(cx - 80, cy - 20, cx + 80, cy + 45)
        elif name == "ant":
            await tap(cx, cy)
            await pg.wait_for_timeout(1400)
        elif name == "eraser":
            await tap(cx, cy)          # nothing damaged: must stay 0
        else:
            await tap(cx, cy)
        await pg.wait_for_timeout(260)
        marks[name] = {
            "fx_px_delta": await pg.evaluate(COUNT) - before,
            "bg_eaten_px": await pg.evaluate(BGCOUNT) - bg_before,
        }
    out["tool_marks"] = marks

    # eraser really restores damage
    await pg.click("#btnReset")
    await pg.wait_for_timeout(120)
    await tool("hammer")
    await tap(cx, cy)
    await pg.wait_for_timeout(200)
    dmg = await pg.evaluate(COUNT)
    await tool("eraser")
    await drag(cx - 70, cy - 30, cx + 70, cy + 30, steps=20)
    await drag(cx + 70, cy + 30, cx - 70, cy - 30, steps=20)
    await pg.wait_for_timeout(250)
    out["eraser"] = {"damaged": dmg, "after": await pg.evaluate(COUNT)}
    await pg.click("#btnReset")
    await pg.wait_for_timeout(200)

    # photo import through a plain browser file input
    photo = os.path.join(ROOT, "_test_photo.png")
    from PIL import Image
    Image.new("RGB", (600, 900), (200, 30, 40)).save(photo)
    await pg.set_input_files("#filePicker", photo)
    await pg.wait_for_timeout(700)
    out["photo"] = await pg.evaluate(
        "() => { const c=document.getElementById('bgLayer'); const g=c.getContext('2d');"
        " const px=g.getImageData(Math.floor(c.width/2), Math.floor(c.height/2), 1, 1).data;"
        " return [px[0],px[1],px[2]]; }"
    )
    out["photo_toast"] = await pg.evaluate("document.getElementById('toast').textContent")
    await tool("hammer")
    await tap(cx, cy)
    await pg.wait_for_timeout(250)
    out["photo_damage_px"] = await pg.evaluate(COUNT)
    await pg.screenshot(path=os.path.join(SHOTS, f"{label}-photo.png"))

    # sound toggle + toolbar scroll survive
    await pg.click("#btnSound")
    await pg.wait_for_timeout(120)
    out["sound_muted_ico"] = await pg.evaluate("document.getElementById('soundIco').textContent")
    await pg.click("#btnSound")
    await pg.wait_for_timeout(120)
    out["sound_on_ico"] = await pg.evaluate("document.getElementById('soundIco').textContent")

    # full reset
    await pg.click("#btnReset")
    await pg.wait_for_timeout(250)
    out["after_reset_fx_px"] = await pg.evaluate(COUNT)

    # no horizontal page scroll / no fixed overflow
    out["doc_size"] = await pg.evaluate("({sw:document.documentElement.scrollWidth, cw:document.documentElement.clientWidth, sh:document.documentElement.scrollHeight, ch:document.documentElement.clientHeight})")

    await pg.screenshot(path=os.path.join(SHOTS, f"{label}-start.png"))
    await tool("fire")
    for i in range(4):
        await tap(cx - 60 + i * 40, cy - 20 + (i % 2) * 30)
    await pg.wait_for_timeout(500)
    await pg.screenshot(path=os.path.join(SHOTS, f"{label}-fire.png"))

    out["errors"] = errs
    out["http_errors"] = bad
    await browser.close()
    os.remove(photo)
    return out


async def main():
    httpd, port = serve()
    results = {}
    try:
        async with async_playwright() as p:
            results["mobile"] = await run_session(p, port, "mobile", {"width": 412, "height": 915}, True)
            results["desktop"] = await run_session(p, port, "desktop", {"width": 1366, "height": 768}, False)
    finally:
        httpd.shutdown()

    # static asset checks
    import urllib.request
    httpd2, port2 = serve()
    assets = {}
    for path in ["", "manifest.json", "icon-32.png", "icon-180.png", "icon-192.png", "icon-512.png",
                 "js/sound.js", "js/engine.js", "js/ants.js", "js/tools.js", "js/ui.js", ".nojekyll"]:
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{port2}/{path}", timeout=5) as r:
                assets[path or "/"] = f"{r.status} {r.headers.get('Content-Type')} {len(r.read())}B"
        except Exception as e:
            assets[path or "/"] = f"ERR {e}"
    httpd2.shutdown()
    results["assets"] = assets

    print(json.dumps(results, ensure_ascii=False, indent=2))


asyncio.run(main())
