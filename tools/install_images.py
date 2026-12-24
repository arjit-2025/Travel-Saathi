"""Draws what a phone or computer shows when someone installs the app: the pictures in Chrome's install box (site/install-*.png)
and the small icons of the shortcuts under a long press on the app's icon (site/shortcut-*.png). site/manifest.webmanifest names them.

They are the app's real screens with its sample students, so they match the site. Run it after changing the app's look:
    py tools/install_images.py
It needs Chrome or Edge, like tools/test.py, and the internet for the Bricolage Grotesque font. Browsers keep these pictures for a
week, which does no harm here. tools/check.py knows Chrome's rules for them (320 to 3840 px, at most 2.3 times as high as wide).
"""
import base64
import collections
import pathlib
import re
import shutil
import struct
import sys
import tempfile
import time
import zlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
sys.path.insert(0, str(ROOT / "tools"))
import test as checks  # noqa: E402  (the same headless browser and sample copy of the app that the checks use)

# file name: the page of the app, the page's colour, the words above it (the second line gets the marker), the words' colour, the marker
POSTERS = {
    "install-home": ("explore", "#1F4BFF", "Going the same way?", "Share the cab.", "#FFFBF5", "#FF8133"),
    "install-search": ("find", "#F2E6D6", "See who’s leaving", "and what it costs", "#0A1033", "#FF8133"),
    "install-chat": ("board", "#FF8133", "Plan it together", "in the pool’s chat", "#0A1033", "#FFFBF5"),
}
SHORTCUTS = {"shortcut-find": "search", "shortcut-start": "plus", "shortcut-chat": "chat", "shortcut-rides": "ticket"}   # icons from 010-icons.js

# The pictures always show the same Friday at 2 pm, whenever they are drawn: the sample rides count their times from now.
CLOCK = """(() => { const D = Date, late = new D(2027, 0, 15, 14, 0) - D.now(), now = () => D.now() + late;
  window.Date = class extends D { constructor(...a){ if (a.length) super(...a); else super(now()); } static now(){ return now(); } }; })();"""
STUDENT = checks.SIGN_IN.replace("Test Student", "Aarav Sharma") % "man"   # a made-up name, like everyone in the samples

# One ride of your own to the station, with a short chat, so that every screen has something to show.
SAMPLE = """(() => {
  const T = window.__ts, mine = T.pools.find(p => !T.isDeparted(p) && !p.women && p.members.length === 2 && T.free(p) > 0 && !p.members.includes("me"));
  const at = m => new Date(Date.now() - m * 60000), say = (from, text, m) => ({type:"msg", from:from, text:text, at:at(m)});
  mine.members.push("me");
  mine.messages.push({type:"sys", text:"You joined the pool.", at:at(42)}, say("me", "Hi! I have one big bag, is that fine?", 40), say(mine.host, "Yes, a sedan has room for all of us.", 37),
    say("me", "Great. Shall we book the cab for 8:30?", 35), say(mine.members[1], "Works for me. I’ll book it and share the fare here.", 33));
  T.state.boardPool = mine.id; T.state.boardTab = "chat";
})(); 1"""
TIDY = """document.head.insertAdjacentHTML("beforeend", "<style>#toasts,.demo-note,[data-demo-note]{display:none!important}*{caret-color:transparent!important}</style>"); 1"""

POSTER = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,300..800&display=swap">
<style>
html,body{margin:0;width:390px;height:800px;overflow:hidden}
body{background:%(page)s;color:%(ink)s;font-family:"Bricolage Grotesque",system-ui,sans-serif}
h1{margin:44px 34px 0;font-size:37px;line-height:1.12;letter-spacing:-.04em;font-weight:800;font-stretch:88%%}
span{position:relative;display:inline-block;z-index:0;padding:0 .12em;margin:4px -.12em 0;color:#0A1033}
span::before{content:"";position:absolute;inset:.06em 0 .02em;background:%(marker)s;border-radius:.14em;transform:rotate(-1.6deg);z-index:-1}
div{position:absolute;left:35px;top:168px;width:316px;height:760px;border:3px solid #0A1033;border-radius:34px;overflow:hidden;box-shadow:7px 7px 0 #0A1033;background:#F2E6D6}
img{width:316px;display:block}
</style><h1>%(first)s<br><span>%(second)s</span></h1><div><img src="%(screen)s" alt=""></div></html>"""

ICON = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>html,body{margin:0;background:transparent}
div{box-sizing:border-box;width:192px;height:192px;border-radius:50%%;background:#FF8133;border:11px solid #0A1033;display:grid;place-items:center}</style>
<div><svg width="98" height="98" viewBox="0 0 24 24" fill="none" stroke="#0A1033" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">%s</svg></div></html>"""


def pixels(png):
    """A browser's screenshot as (width, height, one bytes object per pixel): 8 bits a colour, with or without transparency."""
    width, height, _, kind = struct.unpack(">IIBB", png[16:26])
    n, at, packed = {2: 3, 6: 4}[kind], 8, b""
    while at < len(png):
        size, name = struct.unpack(">I4s", png[at:at + 8])
        packed += png[at + 8:at + 8 + size] if name == b"IDAT" else b""
        at += size + 12
    raw, row, above, out = zlib.decompress(packed), width * n, bytearray(width * n), []
    for y in range(height):
        how, line = raw[y * (row + 1)], bytearray(raw[y * (row + 1) + 1:(y + 1) * (row + 1)])
        for i in range(row) if how else ():
            left, up, corner = line[i - n] if i >= n else 0, above[i], above[i - n] if i >= n else 0
            if how == 4:
                p = left + up - corner
                guess = min((abs(p - left), 0, left), (abs(p - up), 1, up), (abs(p - corner), 2, corner))[2]
            else:
                guess = (0, left, up, (left + up) // 2)[how]
            line[i] = (line[i] + guess) & 255
        out += [bytes(line[i:i + n]) for i in range(0, row, n)]
        above = line
    return width, height, out


def lean(png):
    """The same picture with its 256 best colours, about a third of the size: these screens are mostly flat colour."""
    width, height, dots = pixels(png)
    count = collections.Counter(dots)
    keep = [c for c, _ in count.most_common(48)]                       # the look's own colours stay exactly as they are
    boxes = [[c for c in count if c not in set(keep)]]
    spread = lambda box, k: max(c[k] for c in box) - min(c[k] for c in box)
    while boxes[0] and len(boxes) < 256 - len(keep):                   # the others share: the widest group is split in two, again and again
        boxes.sort(key=lambda box: max(spread(box, k) for k in range(len(box[0]))) * sum(count[c] for c in box) ** .5 if len(box) > 1 else 0)
        box = boxes.pop()
        if len(box) < 2:
            boxes.append(box)
            break
        side = max(range(len(box[0])), key=lambda k: spread(box, k))
        box.sort(key=lambda c: c[side])
        boxes += [box[:len(box) // 2], box[len(box) // 2:]]
    place = {c: i for i, c in enumerate(keep)}
    for box in filter(None, boxes):
        all_of = sum(count[c] for c in box)
        place.update((c, len(keep)) for c in box)
        keep.append(bytes(round(sum(c[k] * count[c] for c in box) / all_of) for k in range(len(box[0]))))
    rows = b"".join(b"\0" + bytes(place[c] for c in dots[y * width:(y + 1) * width]) for y in range(height))
    part = lambda name, data: struct.pack(">I", len(data)) + name + data + struct.pack(">I", zlib.crc32(name + data))
    return (b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 3, 0, 0, 0)) + part(b"PLTE", b"".join(c[:3] for c in keep)) +
            (part(b"tRNS", bytes(c[3] for c in keep)) if len(keep[0]) == 4 else b"") + part(b"IDAT", zlib.compress(rows, 9)) + part(b"IEND", b""))


def save(page, name, **more):
    out = SITE / (name + ".png")
    out.write_bytes(lean(base64.b64decode(page.call("Page.captureScreenshot", format="png", **more)["data"])))
    print("wrote site/%s (%d KB)" % (out.name, out.stat().st_size // 1024))


def sharp(page, width, height, scale):
    page.call("Emulation.setDeviceMetricsOverride", width=width, height=height, deviceScaleFactor=scale, mobile=width < 600)


def app_screen(browser, folder, view, width, height, scale):
    """One page of the app as a signed-in student sees it, with a ride of their own."""
    page = browser.page("about:blank", width, height, True)
    sharp(page, width, height, scale)
    page.call("Page.addScriptToEvaluateOnNewDocument", source=CLOCK)
    page.call("Page.navigate", url=(folder / "test.html").as_uri() + "?s=none#explore")
    time.sleep(0.3)
    page.wait_loaded()
    page.ev(STUDENT)
    page.ev(SAMPLE)
    page.ev(TIDY)
    page.ev('window.__ts.go("%s"); 1' % view)
    time.sleep(0.8)
    page.ev('document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); 1')
    time.sleep(0.3)
    if page.errors:
        sys.exit("install_images: the app's page has an error: " + page.errors[0])
    return page


def main():
    folder = pathlib.Path(tempfile.mkdtemp(prefix="ts-install-"))
    icons = (ROOT / "src/app/js/010-icons.js").read_bytes().decode("utf-8")
    browser = None
    try:
        checks.make_test_copy(folder)
        browser = checks.Browser(["--host-resolver-rules=MAP *.supabase.co ~NOTFOUND"])
        for name, (view, colour, first, second, ink, marker) in POSTERS.items():
            page = app_screen(browser, folder, view, 390, 844, 2)
            shot = folder / (name + "-screen.png")
            page.shot(shot)
            page.close()
            src = folder / (name + ".html")
            src.write_bytes((POSTER % {"page": colour, "ink": ink, "marker": marker, "first": first, "second": second, "screen": shot.as_uri()}).encode("utf-8"))
            page = browser.page(src.as_uri(), 390, 800, True)
            sharp(page, 390, 800, 2)
            page.wait_loaded()
            save(page, name)
            page.close()
        page = app_screen(browser, folder, "explore", 1280, 800, 1)
        save(page, "install-laptop")
        page.close()
        for name, icon in SHORTCUTS.items():
            src = folder / (name + ".html")
            src.write_bytes((ICON % re.search(r"^  %s:'(.+)',$" % icon, icons, re.M).group(1)).encode("utf-8"))
            page = browser.page(src.as_uri(), 192, 192, True)
            page.wait_loaded()
            page.call("Emulation.setDefaultBackgroundColorOverride", color={"r": 0, "g": 0, "b": 0, "a": 0})
            save(page, name, clip={"x": 0, "y": 0, "width": 192, "height": 192, "scale": 1})
            page.close()
    finally:
        if browser:
            browser.close()
        shutil.rmtree(folder, ignore_errors=True)


if __name__ == "__main__":
    main()
