"""Draws site/preview.png: the picture chat apps and social sites show when someone shares a travelsaathi.site link.

It is 1200 x 630 and reuses the home page's own phone picture and styles, so it always matches the site.
Run it after changing the home page's look:  py tools/preview_image.py
It needs Chrome or Edge, like tools/test.py, and the internet for the Geist font.
"""
import pathlib
import sys
import tempfile
import time

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from test import Browser  # noqa: E402  (the same headless browser the checks use)

ARROW = ('<svg width="24" height="24" viewBox="0 0 24 24" fill="none"><path d="M4 12h12.5M12 5.5 18.5 12 12 18.5" stroke="#FFFFFF" '
         'stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>')
PIN = ('<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" '
       'stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>')

TEMPLATE = """<!doctype html>
<html lang="en" data-theme="light"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400..700&display=swap">
<style>
/*CSS*/
*,*::before,*::after{animation:none!important;transition:none!important}
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
body{display:grid;grid-template-columns:700px 500px;background:linear-gradient(180deg,var(--warm-1) 0%,var(--warm-2) 55%,var(--bg) 100%);color:#0B0D12;font-family:var(--f-sans)}  /* the home page top (v36) */
.copy{padding:60px 0 60px 64px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:14px;font-size:30px;font-weight:600;letter-spacing:-.02em}
.mark{width:48px;height:48px;border-radius:13px;background:var(--brand);display:grid;place-items:center}
h1{margin:62px 0 0;font-size:62px;line-height:1.04;letter-spacing:-.045em;font-weight:700}
.sub{margin:22px 0 0;font-size:25px;line-height:1.45;color:#545966;max-width:540px}
.url{margin-top:auto;align-self:flex-start;display:inline-flex;align-items:center;gap:10px;height:58px;padding:0 24px 0 20px;border-radius:14px;
  background:var(--brand);color:#FFFFFF;font-size:26px;font-weight:600;letter-spacing:-.01em}
.panel{position:relative;overflow:hidden;background-color:var(--brand);
  background-image:linear-gradient(rgba(255,255,255,.08) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.08) 1px,transparent 1px);background-size:40px 40px}
.panel .ph-wrap{position:absolute;left:112px;top:58px}
.panel .f2{top:330px}
.panel .ph-tabs{display:none}
</style></head><body>
<div class="copy">
  <div class="brand"><span class="mark">""" + ARROW + """</span>Travel Saathi</div>
  <h1>Going the same way?<br>Share the cab.</h1>
  <p class="sub">Find UPES students heading your way and split one cab fare. Verified students only.</p>
  <span class="url">""" + PIN + """travelsaathi.site</span>
</div>
<div class="panel"><!--PHONE--></div>
</body></html>
"""


def read(rel):
    return (ROOT / rel).read_bytes().decode("utf-8")


def page_html():
    shell = read("src/landing/shell.html")
    start, close = '<div class="ph-wrap">', "\n      </div></div>\n    </div>\n  </section>"
    if shell.count(start) != 1 or shell.count(close) != 1:
        sys.exit("preview_image: the phone picture was not found in src/landing/shell.html")
    a = shell.index(start)
    phone = shell[a:shell.index(close, a)] + "\n      </div>"
    css = read("src/landing/css/000-tokens-base.css") + read("src/landing/css/040-phone.css")
    return TEMPLATE.replace("/*CSS*/", css).replace("<!--PHONE-->", phone)


def main():
    folder = pathlib.Path(tempfile.mkdtemp(prefix="ts-preview-"))
    src = folder / "preview.html"
    src.write_bytes(page_html().encode("utf-8"))
    b = Browser()
    try:
        p = b.page(src.as_uri(), 1200, 630)
        p.wait_loaded()
        time.sleep(0.3)
        out = ROOT / "site" / "preview.png"
        p.shot(out)
        p.close()
    finally:
        b.close()
    print("wrote site/preview.png (%d KB)" % (out.stat().st_size // 1024))


if __name__ == "__main__":
    main()
