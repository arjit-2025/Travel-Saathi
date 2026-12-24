# -*- coding: utf-8 -*-
"""Travel Saathi build: glue the small files in src/app/ and src/landing/ back into site/app.html and site/index.html.

    python tools/build.py                 build site/app.html and site/index.html, refresh src/app/MAP.md and src/landing/MAP.md,
                                          and tell site/vercel.json the fingerprints of the pages' own scripts
    python tools/build.py --check         only report whether site/ matches the pieces (exit code 1 if not)
    python tools/build.py --previews --app-version 35 --app-url URL --landing-version 32 --landing-url URL
                                          also write the claude.ai preview copies into previews/ (demo data, no maps, no analytics)
    python tools/build.py --zip update14 --functions
                                          also pack releases/travel-saathi-update14.zip (website/ + supabase/ with the SQL and functions)
    python tools/build.py --zip v35       pack releases/travel-saathi-v35.zip (website/ only)

Never edit site/app.html or site/index.html by hand: edit the pieces, then build.
How it works: each shell.html holds the page with markers like /*@@include js/*.js@@*/; a marker is replaced by the
matching files glued together in file-name order. The numbers in the file names set that order. A piece goes in once, at
the first marker that asks for it: the app's settings and opening piece are asked for by name in the page's head, and the
rest of js/ follows at the end of the page. Comments and indents stay in the pieces: the built page goes without them, so
phones download about a fifth less. A comment behind code needs two spaces before it, or it travels along.
"""
import argparse, base64, hashlib, pathlib, re, shutil, sys, zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
PAGES = [("src/app", "app.html"), ("src/landing", "index.html")]
MARKER = re.compile(r"/\*@@include (.+?)@@\*/")
RULES = SITE / "vercel.json"
INLINE = re.compile(r"<script(?![^>]*(?:\bsrc=|ld\+json))[^>]*>(.*?)</script>", re.S)   # scripts written into the page itself (ld+json is only data, for Google)

ANALYTICS = ('<!-- Vercel Web Analytics: counts visits, no cookies. Switch it on in Vercel > your project > Analytics. -->\n'
             '<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };</script>\n'
             '<script defer src="/_vercel/insights/script.js"></script>\n')
THEME_TAGS = ('<meta name="theme-color" content="#F2E6D6" media="(prefers-color-scheme: light)">\n'
              '<meta name="theme-color" content="#070B24" media="(prefers-color-scheme: dark)">\n')
HEAD_TAGS = (THEME_TAGS +
             '<link rel="manifest" href="/manifest.webmanifest">\n'
             '<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n'
             '<meta name="apple-mobile-web-app-capable" content="yes">\n'
             '<meta name="mobile-web-app-capable" content="yes">\n'
             '<meta name="apple-mobile-web-app-title" content="Travel Saathi">\n'
             '<link rel="canonical" href="https://travelsaathi.site/app.html">\n'
             '<link rel="icon" href="/favicon.ico" sizes="48x48">\n')


SEARCH_APP = ('<meta name="claude:search" content="A working demo of Travel Saathi, a cab-pooling web app for UPES students in Dehradun. '
              'You search for a ride by destination, browse sample pools as cards, join one, start your own and chat with co-riders. '
              'A bold sand-coloured look with chunky navy outlines, electric blue panels and orange buttons, a soft pink one for women, a top bar on laptops and a tab bar on phones. Like a carpool or ride-sharing app.">\n')
SEARCH_LANDING = ('<meta name="claude:search" content="The home page of Travel Saathi, a cab-pooling site for UPES students in Dehradun. '
                  'It explains how pooling a cab works with a scrolling story, safety points and a mascot, with buttons that open the app. '
                  'A student website, like a startup landing page.">\n')


def read(p):
    return p.read_bytes().decode("utf-8")


TAIL = re.compile(r"(?<=\S)\s{2,}(//.*|/\*(?:(?!\*/).)*\*/)$")


def code(line):
    """The line without a comment at its end, which stands two spaces or more behind the code. When the quotes before it don't
    pair up, it may be part of a text, and the line stays as it is."""
    m = TAIL.search(line)
    before = re.sub(r"\\.", "", line[:m.start()]) if m else ""
    return line[:m.start()] if m and not any(before.count(q) % 2 for q in "\"'`") else line


def lean(text):
    """A piece without what only its readers need: comments, indents and empty lines. Everything else stays exactly as
    written. (Pieces don't use `...` strings, the only ones that could span lines.)"""
    out, inside = [], False
    for line in text.split("\n"):
        s = line.strip()
        if inside:                                  # a longer comment ends at the end of a line
            if s.endswith("*/"):
                inside = False
            elif "*/" in s:
                sys.exit("build: put the code after this comment on its own line: " + s[:80])
            continue
        if s.startswith("/*"):
            if "*/" not in s:
                inside = True
                continue
            if s.index("*/") == len(s) - 2:
                continue
        if s and not s.startswith("//"):
            out.append(code(s))
    return "\n".join(out) + "\n"


def assemble(folder):
    """The page built from folder/shell.html and its pieces."""
    shell, used = read(folder / "shell.html"), set()

    def glue(m):
        files = [f for f in sorted(folder.glob(m.group(1))) if f not in used]
        if not files:
            sys.exit("build: no files match %s in %s" % (m.group(1), folder))
        used.update(files)
        return "".join(lean(read(f)) for f in files)
    return MARKER.sub(glue, shell)


def script_rules(pages):
    """site/vercel.json with the fingerprints of the pages' own scripts in script-src (v55). Browsers then run exactly those
    scripts and refuse any other script or onclick="..." in the page, so words that a student typed can't run as code even
    if the app once forgot to escape them. The rest of vercel.json is edited by hand."""
    marks = []
    for html in pages:
        for script in INLINE.findall(html):
            mark = "'sha256-%s'" % base64.b64encode(hashlib.sha256(script.encode("utf-8")).digest()).decode()
            if mark not in marks:
                marks.append(mark)
    text, n = re.subn(r"script-src 'self'(?: 'sha256-[\w+/=]+')*", lambda m: " ".join(["script-src 'self'"] + marks), read(RULES))
    if n != 1:
        sys.exit("build: site/vercel.json should have one script-src that starts with 'self'")
    return text


def must(text, old, new, what):
    if text.count(old) != 1:
        sys.exit("build: preview step '%s' found %d matches, expected 1" % (what, text.count(old)))
    return text.replace(old, new)


def app_preview(html, landing_url):
    """The app as a claude.ai preview: demo data, common places instead of maps, no analytics or install tags."""
    out = must(html, ANALYTICS, "", "analytics")
    out = must(out, HEAD_TAGS, THEME_TAGS, "install tags")
    out = must(out, '<a href="index.html">Home page</a>', '<a href="%s" target="_blank" rel="noopener">Home page</a>' % landing_url, "home link")
    out = must(out, "<title>Travel Saathi | Find or start a cab pool</title>", "<title>Travel Saathi</title>\n" + SEARCH_APP.rstrip("\n"), "title")
    out = must(out, 'LIVE_FALLBACK = "error";', 'LIVE_FALLBACK = "demo";', "demo data")
    out = must(out, 'const MAP_MODE = "osm";', 'const MAP_MODE = "off";', "maps off")
    return out


def landing_preview(html, app_url):
    """The home page as a claude.ai preview: claude.ai supplies the page head; app links open the app preview."""
    if not html.startswith("<!doctype html>"):
        sys.exit("build: index.html should start with <!doctype html>")
    i = html.find('<link rel="icon" type="image/svg+xml"')
    if i < 0:
        sys.exit("build: the icon link was not found in index.html")
    out = '<title>Travel Saathi Home</title>\n' + SEARCH_LANDING + '<meta name="claude:viewport-fit-sides" content="cover">\n' + html[html.index("\n", i) + 1:]
    out = must(out, ANALYTICS + "</head>\n<body>\n", "\n", "analytics and body tag")
    out = re.sub(r'href="app\.html#([\w-]+)"', lambda m: 'href="%s#%s" target="_blank" rel="noopener"' % (app_url, m.group(1)), out)
    out = must(out, "</body>\n</html>\n", "", "closing tags")
    return out


def write_if_changed(path, text):
    data = text.encode("utf-8")
    if path.exists() and path.read_bytes() == data:
        return False
    path.write_bytes(data)
    return True


def page_map(folder, title):
    """A short index of every piece: lines and the names defined at the top level, so nobody needs to open them all."""
    rows = ["# %s map" % title, "",
            "Made by `tools/build.py` on every build; don't edit by hand. Pieces are glued in this order into the page.", ""]
    for sub in ("js", "css"):
        files = sorted((folder / sub).glob("*.*"))
        if not files:
            continue
        rows += ["## %s" % sub, "", "| file | lines | inside |", "| --- | ---: | --- |"]
        for f in files:
            t = read(f)
            n = t.count("\n")
            if sub == "js":
                fns = re.findall(r"^(?:async\s+)?function\s+([\w$]+)", t, re.M)
                vs = []
                for decl in re.findall(r"^(?:let|const)\s+(.+)$", t, re.M):
                    flat = re.sub(r'"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|`[^`]*`', '""', decl)
                    for _ in range(6):   # drop (...), [...] and {...} so only the top-level names are left
                        flat = re.sub(r"\([^()]*\)|\[[^\[\]]*\]|\{[^{}]*\}", "0", flat)
                    vs += re.findall(r"(?:^|,)\s*([A-Za-z_$][\w$]*)\s*=", flat)
                inside = ", ".join(fns) + (("; vars: " + ", ".join(vs)) if vs else "")
            else:
                heads = [h.strip() for h in re.findall(r"^/\*\s*(.+?)\s*\*/", t, re.M)]
                heads = [re.sub(r"^-+\s*|\s*-+$", "", h) for h in heads]
                inside = "; ".join(h for h in heads if h)[:300]
            rows.append("| %s/%s | %d | %s |" % (sub, f.name, n, inside.replace("|", "\\|") or "-"))
        rows.append("")
    return "\n".join(rows)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true", help="only check that site/ matches the pieces")
    ap.add_argument("--previews", action="store_true", help="also write preview copies into previews/")
    ap.add_argument("--app-version", type=int)
    ap.add_argument("--landing-version", type=int)
    ap.add_argument("--app-url", help="claude.ai link of the app preview (the home page preview links to it)")
    ap.add_argument("--landing-url", help="claude.ai link of the home page preview (the app's Home link points to it)")
    ap.add_argument("--zip", help="pack releases/travel-saathi-<name>.zip, e.g. update14 or v35")
    ap.add_argument("--functions", action="store_true", help="put supabase/functions/*.ts in the zip too")
    a = ap.parse_args()

    built = {name: assemble(ROOT / folder) for folder, name in PAGES}
    if a.check:
        stale = [n for n, t in built.items() if not (SITE / n).exists() or read(SITE / n) != t]
        stale += ["vercel.json"] if read(RULES) != script_rules(built.values()) else []
        print("site/ matches the pieces" if not stale else "OUT OF DATE (run tools/build.py): " + ", ".join(stale))
        return 1 if stale else 0

    for (folder, name) in PAGES:
        changed = write_if_changed(SITE / name, built[name])
        write_if_changed(ROOT / folder / "MAP.md", page_map(ROOT / folder, "%s/ (builds site/%s)" % (folder, name)))
        print("site/%s %s (%d KB)" % (name, "updated" if changed else "unchanged", len(built[name].encode("utf-8")) // 1024))
    print("site/vercel.json %s (the pages' own scripts)" % ("updated" if write_if_changed(RULES, script_rules(built.values())) else "unchanged"))

    if a.previews:
        if not (a.app_version and a.landing_version and a.app_url and a.landing_url):
            sys.exit("build: --previews needs --app-version, --landing-version, --app-url and --landing-url")
        prev = ROOT / "previews"
        prev.mkdir(exist_ok=True)
        app_file = prev / ("travel-saathi-v%d.html" % a.app_version)
        land_file = prev / ("travel-saathi-landing-v%d.html" % a.landing_version)
        app_file.write_bytes(app_preview(built["app.html"], a.landing_url).encode("utf-8"))
        land_file.write_bytes(landing_preview(built["index.html"], a.app_url).encode("utf-8"))
        old = ROOT / "archive" / "previews"
        for f in prev.glob("travel-saathi-*.html"):
            if f not in (app_file, land_file):
                old.mkdir(parents=True, exist_ok=True)
                shutil.move(str(f), str(old / f.name))
        for f in (app_file, land_file):
            pics = sorted(set(re.findall(r'["\']([\w-]+\.(?:webp|png|jpg|svg))["\']', read(f))))
            print("preview %s: publish it as index.html, plus %s from site/" % (f.relative_to(ROOT), ", ".join(pics) or "no pictures"))

    if a.zip:
        if not re.fullmatch(r"(update\d+|v\d+)", a.zip):
            sys.exit("build: --zip takes a name like update14 or v35")
        rel = ROOT / "releases"
        rel.mkdir(exist_ok=True)
        out = rel / ("travel-saathi-%s.zip" % a.zip)
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            for f in sorted(SITE.iterdir()):
                if f.is_file() and not f.name.startswith("."):
                    z.write(f, "website/" + f.name)
            m = re.fullmatch(r"update(\d+)", a.zip)
            if m:
                sql = ROOT / "supabase" / "updates" / ("supabase-update-%s.sql" % m.group(1))
                if not sql.exists():
                    sys.exit("build: %s is missing" % sql.relative_to(ROOT))
                z.write(sql, "supabase/" + sql.name)
            if a.functions:
                for f in sorted((ROOT / "supabase" / "functions").glob("*.ts")):
                    z.write(f, "supabase/" + f.name)
            z.write(ROOT / "docs" / "SETUP.md", "SETUP.md")   # the owner's step-by-step guide
        print("zip %s (%d files)" % (out.relative_to(ROOT), len(zipfile.ZipFile(out).namelist())))
    return 0


if __name__ == "__main__":
    sys.exit(main())
