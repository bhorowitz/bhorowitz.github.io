"""Rebuild the animated blog-card thumbnails in assets/img/ from the posts themselves.

    python3 tools/make_cards.py [tree] [distill] [fluid]        # default: all three

tree     assets/img/treepm_card.*   the cover animation of blog/gravity-backwards (js/cover.js), drawn with its own seek()
distill  assets/img/distill_card.*  the right-hand (on-policy) panel of the opening sketch of blog/distillation (js/sketch.js)
fluid    assets/img/fluid_card.*    made here from blog/fluid-backwards/media/flow_rt_1.webp: a patch grid, each frame filled in
                                    tile by tile from black, a highlighted patch and its 4x4 attention window

tree and distill record the live page, so they need the preview server (python3 -m http.server 8000, from the repository root)
and headless Chrome with remote debugging on port 9333:

    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --remote-debugging-port=9333 \
        --user-data-dir=/tmp/cards-chrome about:blank

Needs Pillow and websocket-client. fluid needs neither the server nor Chrome.
"""
import base64, glob, io, json, sys, tempfile, time, urllib.request
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]; IMG = ROOT / "assets" / "img"; SITE = "http://localhost:8000"


def browser():
    import websocket
    tab = [t for t in json.load(urllib.request.urlopen("http://localhost:9333/json")) if t["type"] == "page"][0]
    ws = websocket.create_connection(tab["webSocketDebuggerUrl"], timeout=60, suppress_origin=True); n = [0]
    def cmd(m, **p):
        n[0] += 1; ws.send(json.dumps({"id": n[0], "method": m, "params": p}))
        while True:
            r = json.loads(ws.recv())
            if r.get("id") == n[0]: return r.get("result", {})
    def js(e):
        r = cmd("Runtime.evaluate", expression=e, returnByValue=True)
        if "exceptionDetails" in r: raise SystemExit(json.dumps(r["exceptionDetails"])[:500])
        return r["result"].get("value")
    cmd("Page.enable"); cmd("Network.enable"); cmd("Network.setCacheDisabled", cacheDisabled=True)
    return cmd, js


def png(data_url): return Image.open(io.BytesIO(base64.b64decode(data_url.split(",", 1)[1]))).convert("RGB")


def tree():
    cmd, js = browser(); cmd("Emulation.setDeviceMetricsOverride", width=1300, height=900, deviceScaleFactor=1, mobile=False)
    cmd("Page.navigate", url=SITE + "/blog/gravity-backwards/"); time.sleep(4)
    js("""window.__cv = document.createElement('canvas'); __cv.style.cssText = 'position:fixed;left:0;top:0;width:440px;height:440px;z-index:99';
          document.body.appendChild(__cv); window.__rec = Cover.mount(__cv, document.createElement('button'))"""); time.sleep(.5)
    total, step = js("__rec.TOTAL"), 80
    fr = [png(js(f"__rec.seek({t}); __cv.toDataURL('image/png')")).resize((360, 360), Image.LANCZOS) for t in range(0, total, step)]
    fr[0].save(IMG / "treepm_card.webp", save_all=True, append_images=fr[1:], duration=step, loop=0, quality=65, method=6)
    fr[(total - 900 - 1) // step].save(IMG / "treepm_card.jpg", quality=88)            # the still the post shows for reduced motion
    print("tree", len(fr), "frames")


def distill(css_width=210, dpr=2.5):
    """The sketch's text and line widths are fixed in CSS pixels: a narrower canvas makes them larger relative to the picture."""
    cmd, js = browser(); cmd("Emulation.setDeviceMetricsOverride", width=1300, height=900, deviceScaleFactor=dpr, mobile=False)
    cmd("Page.addScriptToEvaluateOnNewDocument", source="window.__q=[];window.__now=1000;window.requestAnimationFrame=cb=>{__q.push(cb);return __q.length};"
        "window.cancelAnimationFrame=()=>{};window.__step=ms=>{__now+=ms;const q=__q;__q=[];q.forEach(cb=>cb(__now));};")   # a clock we step by hand
    cmd("Page.navigate", url=SITE + "/blog/distillation/"); time.sleep(4)
    js(f"var s=document.createElement('style'); s.textContent='#lesson canvas{{width:{css_width}px!important}}'; document.head.appendChild(s)"); time.sleep(.5)
    js("__step(16); __step(16)")
    total, step = (2600 + 1300 + 1500 + 500) * 4 + 2600, 80                               # LESSON * 4 + END in js/sketch.js
    fr = [png(js(f"__step({step}); document.querySelectorAll('#lesson canvas')[1].toDataURL('image/png')")) for _ in range(0, total, step)]
    w, h = fr[0].size; H = int(w * .9)                                                     # pad to nearly square, in the sketch's background
    def pad(im): c = Image.new("RGB", (w, H), (7, 8, 12)); c.paste(im, (0, (H - h) // 2)); return c.resize((400, round(H * 400 / w)), Image.LANCZOS)
    fr = [pad(f) for f in fr]
    fr[0].save(IMG / "distill_card.webp", save_all=True, append_images=fr[1:], duration=step, loop=0, quality=68, method=6)
    fr[-1].save(IMG / "distill_card.jpg", quality=88); print("distill", len(fr), "frames", fr[0].size)


def fluid():
    A = Image.open(ROOT / "blog/fluid-backwards/media/flow_rt_1.webp").convert("RGB")   # 7 x 7 atlas of 128 px frames
    S, G = 360, 12; C = S // G; BOX = (4, 0, 124, 120)
    def frame(k): return A.crop((128 * (k % 7), 128 * (k // 7), 128 * (k % 7) + 128, 128 * (k // 7) + 128)).crop(BOX).resize((S, S), Image.BICUBIC)
    KS = list(range(18, 49, 3)); F = {k: frame(k) for k in KS}
    order = sorted(((i, j) for i in range(G) for j in range(G)), key=lambda t: (t[0] + t[1], t[1]))  # a diagonal wave
    CHUNK = 12
    def overlay(im, q=None):
        d = ImageDraw.Draw(im, "RGBA")
        for a in range(1, G): d.line([(a * C, 0), (a * C, S)], fill=(255, 255, 255, 46)); d.line([(0, a * C), (S, a * C)], fill=(255, 255, 255, 46))
        if q:
            i, j = q; wi, wj = (i // 4) * 4, (j // 4) * 4
            d.rectangle([wj * C, wi * C, (wj + 4) * C - 1, (wi + 4) * C - 1], outline=(255, 255, 255, 150), width=2)
            d.rectangle([j * C + 1, i * C + 1, (j + 1) * C - 2, (i + 1) * C - 2], outline=(232, 80, 91, 255), width=4)
        return im
    fr, dur = [overlay(F[KS[0]].copy())], [500]
    for a, b in zip(KS, KS[1:]):
        cur = Image.new("RGB", (S, S))                                                 # tiles not yet made: black
        for s in range(len(order) // CHUNK):
            for i, j in order[s * CHUNK:(s + 1) * CHUNK]: cur.paste(F[b].crop((j * C, i * C, (j + 1) * C, (i + 1) * C)), (j * C, i * C))
            fr.append(overlay(cur.copy(), order[(s + 1) * CHUNK - 1])); dur.append(100)
        fr.append(overlay(F[b].copy())); dur.append(650)
    dur[-1] = 2000
    fr[0].save(IMG / "fluid_card.webp", save_all=True, append_images=fr[1:], duration=dur, loop=0, quality=72, method=6)
    overlay(F[KS[-1]].copy(), (6, 7)).save(IMG / "fluid_card.jpg", quality=88); print("fluid", len(fr), "frames")


if __name__ == "__main__":
    for name in sys.argv[1:] or ["tree", "distill", "fluid"]: {"tree": tree, "distill": distill, "fluid": fluid}[name]()
