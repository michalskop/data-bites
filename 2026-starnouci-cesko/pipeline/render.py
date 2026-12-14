"""Render stills or the video from renderer/ with headless Chromium.

  python3 pipeline/render.py still 1869 1940 2100     -> out/still_<year>.png
  python3 pipeline/render.py video                    -> out/cz_pulsing.mp4

Timing: a 1 s hold on 1869, then 8 years per second, slowed to 3 years per
second over 1936–1950 so the wartime peak and the expulsion of Germans can
be followed, then a 3.5 s hold on 2100 (about 36 s at 30 fps).
Set CHROMIUM=/path/to/chrome to use an installed browser instead of
Playwright's bundled one.
"""

import argparse
import functools
import http.server
import os
import subprocess
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
RENDERER = ROOT / "renderer"
OUT = ROOT / "out"

FPS = 30
HOLD_START, HOLD_END = 1.0, 3.5
# (from year, to year, years per second)
PACE = [(1869, 1936, 8.0), (1936, 1950, 3.0), (1950, 2100, 8.0)]
Y0, Y1 = PACE[0][0], PACE[-1][1]
RUN = sum((b - a) / v for a, b, v in PACE)


def year_at(sec):
    s = sec - HOLD_START
    if s <= 0:
        return Y0
    for a, b, v in PACE:
        d = (b - a) / v
        if s <= d:
            return a + s * v
        s -= d
    return Y1


def serve():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(RENDERER))
    handler.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def open_page(p, port, size, theme, legend):
    kw = {"executable_path": os.environ["CHROMIUM"]} if os.environ.get("CHROMIUM") else {}
    browser = p.chromium.launch(**kw)
    page = browser.new_page(viewport={"width": size, "height": size})
    page.goto(f"http://127.0.0.1:{port}/index.html?w={size}&h={size}&theme={theme}&legend={legend}")
    page.wait_for_function("window.READY === true", timeout=30_000)
    return browser, page


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["still", "video"])
    ap.add_argument("years", nargs="*", type=float)
    ap.add_argument("--size", type=int, default=1080)
    ap.add_argument("--out", type=Path)
    ap.add_argument("--legend", default="age", choices=["age", "dependency"])
    ap.add_argument("--theme", default="newsprint", choices=["midnight", "newsprint", "newsprint_blue", "original"])
    args = ap.parse_args()
    OUT.mkdir(exist_ok=True)
    srv = serve()
    port = srv.server_address[1]
    with sync_playwright() as p:
        browser, page = open_page(p, port, args.size, args.theme, args.legend)
        canvas = page.locator("#c")
        if args.mode == "still":
            for y in args.years or [Y0, 1940, 1947, 2025, Y1]:
                page.evaluate(f"window.renderAt({y})")
                path = OUT / f"still_{args.theme}_{args.legend}_{y:g}.png"
                canvas.screenshot(path=str(path))
                print(path)
        else:
            out = args.out or OUT / f"cz_pulsing_{args.theme}_{args.legend}.mp4"
            n = round((HOLD_START + RUN + HOLD_END) * FPS)
            ff = subprocess.Popen(
                ["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", str(FPS), "-i", "-",
                 "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "slow",
                 "-movflags", "+faststart", str(out)],
                stdin=subprocess.PIPE)
            for f in range(n):
                page.evaluate(f"window.renderAt({year_at(f / FPS)})")
                ff.stdin.write(canvas.screenshot(type="png"))
                if f % 60 == 0:
                    print(f"frame {f}/{n}", flush=True)
            ff.stdin.close()
            ff.wait()
            print(out)
        browser.close()
    srv.shutdown()


if __name__ == "__main__":
    main()
