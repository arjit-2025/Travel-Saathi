# -*- coding: utf-8 -*-
"""Travel Saathi checks, all offline:
  1. site/app.html and site/index.html match their pieces (nobody edited the built files by hand), and the security headers
     in site/vercel.json let the browser run the pages' own scripts and the outside files they use
  2. no syntax errors in any JavaScript piece, in the built pages and in the preview copies, no name used for two
     functions of the app, and the same common places in the app and the database
  3. no syntax errors in the Supabase functions (TypeScript)
  4. no syntax errors in the database updates (SQL and PL/pgSQL)

    tools\\.venv\\Scripts\\python tools\\check.py
"""
import json, os, pathlib, re, struct, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
import build  # noqa: E402

problems = []


def say(ok, text):
    print(("ok    " if ok else "FAIL  ") + text)
    if not ok:
        problems.append(text)


TS_URL = "https://cdnjs.cloudflare.com/ajax/libs/typescript/5.6.3/typescript.min.js"
TS_SHA256 = "445955318260181b7da8edacedea3e4b57ab11408933d2f396f33f3f74e52739"


def typescript_compiler():
    """The TypeScript compiler (3 MB), downloaded once into tools/vendor/ and checked against its known fingerprint."""
    import hashlib, urllib.request
    path = ROOT / "tools" / "vendor" / "typescript.min.js"
    if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != TS_SHA256:
        print("      downloading the TypeScript compiler once:", TS_URL)
        data = urllib.request.urlopen(TS_URL, timeout=120).read()
        if hashlib.sha256(data).hexdigest() != TS_SHA256:
            raise SystemExit("check: the downloaded TypeScript compiler doesn't match its fingerprint; not using it")
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    return build.read(path)


def inline_scripts(html):
    return build.INLINE.findall(html)


def header_rules():
    """The Content-Security-Policy in site/vercel.json: {"script-src": ["'self'", ...], ...}"""
    all_pages = json.loads(build.read(build.RULES))["headers"][0]["headers"]
    policy = next(h["value"] for h in all_pages if h["key"] == "Content-Security-Policy")
    return {part.split()[0]: part.split()[1:] for part in policy.split(";") if part.strip()}


def refused_by_headers(html, rules):
    """What the browser would refuse to run or load from this page: outside .js and .css files that aren't in the rules, and
    onclick="..." and the like, which the rules never allow (use addEventListener)."""
    bad = []
    for url in sorted(set(re.findall(r"https://[^\s\"'<>]+?\.(?:js|css)(?=[\"'?])", html))):
        host = re.match(r"https://[^/]+", url).group(0)
        if not {url, host} & set(rules["script-src" if url.endswith(".js") else "style-src"]):
            bad.append(url)
    return bad + sorted(set(re.findall(r"<[a-z]\w*\s[^<>]*?\b(on[a-z]+)\s*=\s*[\"']", html))) + (["javascript: link"] if re.search(r"href=[\"']javascript:", html) else [])


def main():
    # 1. built files are fresh
    for folder, name in build.PAGES:
        fresh = build.assemble(ROOT / folder)
        site = ROOT / "site" / name
        say(site.exists() and build.read(site) == fresh, "site/%s matches %s/ (else run tools/build.py)" % (name, folder))
    site_pages = [build.read(ROOT / "site" / name) for _, name in build.PAGES]
    rules = header_rules()
    say(build.read(build.RULES) == build.script_rules(site_pages) and "'unsafe-inline'" not in rules["script-src"],
        "site/vercel.json allows the pages' own scripts and no others (else run tools/build.py)")
    bad = [b for html in site_pages for b in refused_by_headers(html, rules)]
    doors = [f.name for f in sorted((ROOT / "src" / "app" / "js").glob("*.js")) for _ in re.findall(r"\bcreateClient\s*\(", build.read(f))]
    say(doors == ["400-live-state.js"], "the app connects to the database in one place, makeClient()%s" % ("" if len(doors) == 1 else ": found in " + ", ".join(doors)))
    database = re.search(r'SUPABASE_URL = "(https://[^"]+)"', build.read(ROOT / "src" / "app" / "js" / "000-config.js")).group(1)
    say({database, database.replace("https:", "wss:")} <= set(rules["connect-src"]), "site/vercel.json allows the database that 000-config.js names")
    say(not bad, "site/vercel.json allows every outside file the pages use%s" % ("" if not bad else ": the browser would refuse " + ", ".join(bad)))
    # an outside file in the page's own tags holds up the whole page until it arrives; added by a script, it doesn't (005-opening)
    waits = [tag[:90] for html in site_pages for tag in re.findall(r"<(?:link|script)\b[^>]*>", build.INLINE.sub("", html))
             if re.search(r"(?:href|src)=[\"']https://", tag) and (tag.startswith("<script") or "stylesheet" in tag) and not re.search(r"\b(?:async|defer)\b", tag)]
    say(not waits, "no outside file holds up the pages%s" % ("" if not waits else ": " + ", ".join(waits)))
    named = [h["source"] for h in json.loads(build.read(build.RULES))["headers"] if "(" not in h["source"]]
    pictures = {"/" + f.name for f in (ROOT / "site").iterdir() if f.suffix in (".png", ".webp", ".ico") and f.name != "preview.png"}
    odd = [s for s in named if not (ROOT / "site" / s.lstrip("/")).is_file()] + sorted(pictures - set(named))
    say(not odd, "site/vercel.json tells browsers to keep every picture for a week%s" % ("" if not odd else ": look at " + ", ".join(odd)))

    # what installing the app shows: every picture the manifest names is there in the size it says, and within what Chrome takes
    # for its install box (https://web.dev/articles/web-apps/richer-install-ui); every shortcut opens a page of the app
    app = json.loads(build.read(ROOT / "site" / "manifest.webmanifest"))
    shots, shape, odd = app["screenshots"], {}, []
    for pic in app["icons"] + shots + [i for s in app["shortcuts"] for i in s["icons"]]:
        f = ROOT / "site" / pic["src"].lstrip("/")
        size = struct.unpack(">II", f.read_bytes()[16:24]) if f.is_file() and f.suffix == ".png" else (0, 0)
        fits = pic not in shots or 320 <= min(size) and max(size) <= min(3840, 2.3 * min(size)) and shape.setdefault(pic["form_factor"], size[0] / size[1]) == size[0] / size[1]
        if pic["sizes"] != "%dx%d" % size or not fits:
            odd.append(pic["src"])
    odd += [s["url"] for s in app["shortcuts"] if 'data-view="%s"' % s["url"].partition("/app.html#")[2] not in build.read(ROOT / "src/app/shell.html")]
    say(not odd, "the app's icons, shortcuts and install pictures are as the manifest says%s" % ("" if not odd else ": look at " + ", ".join(odd)))

    # short addresses, such as travelsaathi.site/install: each leads to a file that is there, and a page of the app that it knows
    lead = [r["destination"].partition("#") for r in json.loads(build.read(build.RULES))["redirects"]]
    odd = [path + mark + page for path, mark, page in lead if not (ROOT / "site" / path.lstrip("/")).is_file() or mark and 'data-view="%s"' % page not in build.read(ROOT / "src/app/shell.html")]
    say(not odd, "the short addresses in site/vercel.json lead to pages that are there%s" % ("" if not odd else ": look at " + ", ".join(odd)))

    # what search engines are told: every page names its own address, and the list of pages has exactly those
    own = [re.findall(r'<link rel="canonical" href="([^"]+)"', html) for html in site_pages]
    listed = re.findall(r"<loc>([^<]+)</loc>", build.read(ROOT / "site" / "sitemap.xml"))
    say(all(len(o) == 1 for o in own) and sorted(listed) == sorted(o[0] for o in own) and "Sitemap: https://travelsaathi.site/sitemap.xml" in build.read(ROOT / "site" / "robots.txt"),
        "sitemap.xml lists the pages, and robots.txt names it")
    lost = build.read(ROOT / "site" / "404.html")
    gone = [a for a in re.findall(r"(?:href|src)=[\"'](/[^\"'#]*)", lost) if a != "/" and not (ROOT / "site" / a.lstrip("/")).is_file()]
    say("<script" not in lost and not gone and not refused_by_headers(lost, rules), "404.html has no scripts, and what it points to is there%s" % ("" if not gone else ": not " + ", ".join(gone)))

    from py_mini_racer import MiniRacer
    ctx = MiniRacer()

    def compiles(code):
        try:
            ctx.eval("new Function(%s); 0" % json.dumps(code))
            return None
        except Exception as e:
            return str(e).splitlines()[0][:240]

    # 2. JavaScript: each piece on its own (precise file and line), then each page and preview as a whole
    for f in sorted(list((ROOT / "src" / "app" / "js").glob("*.js")) + list((ROOT / "src" / "landing" / "js").glob("*.js"))):
        err = compiles(build.read(f))
        say(err is None, "%s%s" % (f.relative_to(ROOT).as_posix(), "" if err is None else ": " + err))
    # all pieces of the app share one scope: of two functions with the same name the later one is used everywhere, and nothing says so
    where = {}
    for f in sorted((ROOT / "src" / "app" / "js").glob("*.js")):
        for name in re.findall(r"^(?:async )?function (\w+)", build.read(f), re.M):
            where.setdefault(name, []).append(f.name)
    twice = ["%s (%s)" % (name, ", ".join(files)) for name, files in sorted(where.items()) if len(files) > 1]
    say(not twice, "every function of the app has a name of its own%s" % ("" if not twice else ": twice there are " + "; ".join(twice)))

    # the common places: the app's list, and the database's own for counting the students who wait for a trip (update 21)
    data = build.read(ROOT / "src" / "app" / "js" / "020-data.js")
    ours = json.loads(ctx.eval("(function(){%s; return JSON.stringify(SPOTS.map(function(s){ return [s.name, s.lat, s.lng]; })); })()" % data[:data.index("const SPOTS_SHOWN")]))
    number = lambda f: int("0" + re.sub(r"\D", "", f.stem))
    lists = [m.group(0) for f in sorted((ROOT / "supabase" / "updates").glob("*.sql"), key=number)
             for m in re.finditer(r"create or replace function public\.common_place\(.*?\n\$\$;", build.read(f), re.S)]
    theirs = [[name.strip(), float(lat), float(lng)] for lat, lng, name in re.findall(r"\(([\d.]+), ([\d.]+)\),? *-- (.+)", lists[-1])]
    odd = sorted({p[0] for p in ours + theirs if p not in ours or p not in theirs})
    say(not odd and len(ours) == len(theirs), "the app and the database know the same common places%s" % ("" if not odd else ": look at " + ", ".join(odd)))

    pages = [ROOT / "site" / "app.html", ROOT / "site" / "index.html"] + sorted((ROOT / "previews").glob("*.html"))
    for p in pages:
        if not p.exists():
            continue
        errs = [e for e in (compiles(s) for s in inline_scripts(build.read(p))) if e]
        say(not errs, "%s scripts%s" % (p.relative_to(ROOT).as_posix(), "" if not errs else ": " + "; ".join(errs)))

    # 3. TypeScript functions: the TypeScript compiler reports syntax errors
    ts_files = sorted((ROOT / "supabase" / "functions").glob("*.ts"))
    if ts_files:
        ctx.eval(typescript_compiler())
        for f in ts_files:
            out = ctx.eval("(function(s){ var r = ts.transpileModule(s, {reportDiagnostics: true, compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext}});"
                           " return JSON.stringify((r.diagnostics || []).map(function(d){ return ts.flattenDiagnosticMessageText(d.messageText, ' ') + ' @' + d.start; })); })(%s)"
                           % json.dumps(build.read(f)))
            errs = json.loads(out)
            say(not errs, "%s%s" % (f.relative_to(ROOT).as_posix(), "" if not errs else ": " + "; ".join(errs[:3])))

    # 4. SQL: the PostgreSQL parser, plus the inside of every plpgsql function
    import pglast
    for f in sorted((ROOT / "supabase" / "updates").glob("*.sql")):
        src = build.read(f)
        try:
            stmts = pglast.parse_sql(src)
            bad = []
            for s in stmts:
                node = s.stmt
                if type(node).__name__ == "CreateFunctionStmt":
                    langs = [o.arg.sval for o in (node.options or []) if o.defname == "language"]
                    if langs == ["plpgsql"]:
                        piece = src[s.stmt_location:s.stmt_location + s.stmt_len] if s.stmt_len else src[s.stmt_location:]  # positions count characters
                        try:
                            pglast.parse_plpgsql(piece)
                        except Exception as e:
                            bad.append("%s: %s" % (".".join(x.sval for x in node.funcname), str(e)[:160]))
                    elif langs == ["sql"]:
                        # a plain SQL function's body is a string to the parser above: parse it on its own too
                        body = [o.arg for o in (node.options or []) if o.defname == "as"]
                        text = body[0][0].sval if body and isinstance(body[0], tuple) and body[0] and hasattr(body[0][0], "sval") else None
                        if text:
                            try:
                                pglast.parse_sql(text)
                            except Exception as e:
                                bad.append("%s (SQL body): %s" % (".".join(x.sval for x in node.funcname), str(e)[:160]))
            say(not bad, "%s (%d statements)%s" % (f.relative_to(ROOT).as_posix(), len(stmts), "" if not bad else ": " + "; ".join(bad)))
        except Exception as e:
            say(False, "%s: %s" % (f.relative_to(ROOT).as_posix(), str(e)[:240]))

    print()
    print("ALL CHECKS PASSED" if not problems else "%d PROBLEM(S)" % len(problems))
    return 1 if problems else 0


if __name__ == "__main__":
    code = main()
    sys.stdout.flush()
    os._exit(code)  # the JavaScript engine can hang while Python shuts down on Windows; leave at once
