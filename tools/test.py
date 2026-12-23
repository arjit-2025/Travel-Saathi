# -*- coding: utf-8 -*-
"""Travel Saathi browser checks in headless Chrome or Edge (sample data, no real database).

    tools\\.venv\\Scripts\\python tools\\test.py              run every check
    tools\\.venv\\Scripts\\python tools\\test.py wrap home    run only checks whose name contains "wrap" or "home"
    tools\\.venv\\Scripts\\python tools\\test.py --shots      also save screenshots of the main pages (phone and laptop)

App checks live in tools/tests/app-scenarios.js and run in a demo-mode copy of site/app.html.
Home page checks (the scroll story) are written below in Python. Results: "ok" or "FAIL" per check.
"""
import base64, functools, http.server, json, os, pathlib, re, shutil, subprocess, sys, tempfile, threading, time, traceback, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = ROOT / "site"


def find_browser():
    """Chrome, Edge or Chromium on this computer; TS_BROWSER=<path> picks one by hand."""
    if os.environ.get("TS_BROWSER"):   # a wrong path stops here: quietly testing another browser would mislead
        if os.path.exists(os.environ["TS_BROWSER"]):
            return os.environ["TS_BROWSER"]
        sys.exit("test: TS_BROWSER is not a file: " + os.environ["TS_BROWSER"])
    picks = []
    if sys.platform.startswith("win"):
        picks += [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
                  r"C:\Program Files\Google\Chrome\Application\chrome.exe", r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"]
    elif sys.platform == "darwin":
        picks += ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
                  "/Applications/Chromium.app/Contents/MacOS/Chromium"]
    else:
        picks += [shutil.which(n) for n in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge")]
    for p in picks:
        if p and os.path.exists(p):
            return p
    sys.exit("test: no Chrome or Edge found. Install one, or set TS_BROWSER to its full path.")
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

# What the checks can reach inside the app. Getters, so a name that no longer exists just reads as undefined.
HOOK_FUNCTIONS = ["go", "show", "renderView", "finishSignIn", "openWrap", "closeWrap", "wrapStats", "demoRides", "wrapGo",
                  "celebrateFull", "closeArisPop", "checkNewlyFull", "dialogBusy", "openDialog", "closeDialog", "isDeparted",
                  "free", "findPool", "isMember", "myPools", "loadMyRides", "syncPickers", "renderProfile",
                  "renderExplore", "toast", "makeStory", "makeWrapImage", "tickLeftWords", "poolCard", "liveLoad", "liveSendCode",
                  "liveAdminCheck", "joinPool", "canThank", "thanksStrip", "thanksLine", "liveThanksLoad", "liveThank", "liveSignOut",
                  "initLive", "requireSignIn", "liveAfterAuth", "paintLook", "makeClient", "openSafety", "openContacts", "leavePool", "openSharedPool"]
HOOK_VARIABLES = ["LIVE", "pools", "state", "me", "wrapState", "arisPopPool", "arisWaiting", "fullSeen", "fullSeenUid",
                  "ridesCache", "sharedPool", "dlgTicket", "TURNSTILE_SITE_KEY", "BOT", "lookPick", "lookTold", "SESSION", "sharedReady"]
READABLE = (ROOT / "tools" / "tests" / "readable.js").read_bytes().decode("utf-8")   # faint-words finder, shared by app and home checks
HOOK_LINE = re.compile(r'if \(location\.hostname === "localhost" \|\| location\.hostname === "127\.0\.0\.1"\) window\.__ts = \{.*?\};')

RUNNER = r'''<script>
(async function(){
  const name = new URLSearchParams(location.search).get("s");
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const R = window.__R = {};   // read by tools/test.py when a check runs out of time
  try {
    for (let i = 0; i < 80 && !window.__ts; i++) await wait(100);
    const T = window.__ts; if (!T) throw new Error("the test hook was not found in the app");
    await wait(600);
    const fn = (window.__SCENARIOS__ || {})[name]; if (!fn) throw new Error("unknown check " + name);
    await fn(T, R, {wait: wait});
  } catch (e) { R.error = String(e && e.stack || e); }
  document.title = "RESULT " + JSON.stringify(R);
})();
</script>
'''


def make_test_copy(folder):
    t = (SITE / "app.html").read_bytes().decode("utf-8")
    t = re.sub(r'<script src="https://cdn\.jsdelivr\.net/npm/@supabase/[^>]*></script>', "", t)   # no real database
    t = t.replace('<script defer src="/_vercel/insights/script.js"></script>', "")
    t = t.replace('LIVE_FALLBACK = "error";', 'LIVE_FALLBACK = "demo";').replace('const MAP_MODE = "osm";', 'const MAP_MODE = "off";')
    parts = ['get %s(){ return typeof %s === "function" ? %s : undefined; }' % (n, n, n) for n in HOOK_FUNCTIONS]
    parts += ['get %s(){ return typeof %s !== "undefined" ? %s : undefined; }, set %s(v){ %s = v; }' % (n, n, n, n, n) for n in HOOK_VARIABLES]
    hook = "window.__ts = {" + ", ".join(parts) + "};"
    if not HOOK_LINE.search(t):
        sys.exit("test: the test hook line (window.__ts, in src/app/js/490-live-startup.js) was not found")
    t = HOOK_LINE.sub(lambda m: hook, t, count=1)
    scen = (ROOT / "tools" / "tests" / "app-scenarios.js").read_bytes().decode("utf-8")
    t = t.replace("</body>", "<script>\n" + READABLE + "\n" + scen + "\n</script>\n" + RUNNER + "</body>", 1)
    (folder / "test.html").write_bytes(t.encode("utf-8"))
    for f in SITE.iterdir():
        if f.suffix in (".webp", ".png") and f.is_file():
            shutil.copyfile(f, folder / f.name)
    shutil.copyfile(SITE / "index.html", folder / "index.html")
    names = re.findall(r"^\s*S\.([\w$]+)\s*=", scen, re.M)
    return names


class Browser:
    """A headless browser of its own for each run: a temporary profile, and a free port that the browser picks itself.
    (With a fixed port, a run could meet a browser left open by an earlier one, with that one's saved settings.)"""
    def __init__(self, extra=()):
        import websocket  # noqa: F401  (fails early with a clear message if the tools' Python isn't used)
        program = find_browser()
        self.profile = tempfile.mkdtemp(prefix="ts-browser-")
        flags = ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=0", "--user-data-dir=" + self.profile,
                 "--allow-file-access-from-files", "--no-first-run", "--no-default-browser-check"]
        if sys.platform.startswith("linux"):
            flags.append("--no-sandbox")   # needed on most Linux build machines, such as GitHub's
        self.proc = subprocess.Popen([program] + flags + list(extra) + ["about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.door = None
        for _ in range(80):
            try:   # the browser writes its port here once it is up
                port, path = (pathlib.Path(self.profile) / "DevToolsActivePort").read_text().split()
                self.http = "http://127.0.0.1:%d" % int(port)
                urllib.request.urlopen(self.http + "/json/version", timeout=1)
                self.door = "ws://127.0.0.1:%d%s" % (int(port), path)
                return
            except Exception:
                time.sleep(0.3)
        self.close()
        raise SystemExit("test: the browser did not start")

    def page(self, url, w, h, reduce=False, dark=False):
        return Page(self, url, w, h, reduce, dark)

    def close(self):
        """Asks the browser itself to close. Ending the process started above isn't enough: on Windows, Edge can hand over
        to a new one as it starts, which then stayed open after every run."""
        import websocket
        try:
            ws = websocket.create_connection(self.door, timeout=10)
            ws.send(json.dumps({"id": 1, "method": "Browser.close"}))
            ws.recv()
            ws.close()
        except Exception:
            self.proc.terminate()
        try:
            self.proc.wait(timeout=10)
        except Exception:
            self.proc.kill()
        for _ in range(40):   # its files stay in use for a moment
            shutil.rmtree(self.profile, ignore_errors=True)
            if not pathlib.Path(self.profile).exists():
                break
            time.sleep(0.25)


class Page:
    def __init__(self, b, url, w, h, reduce, dark):
        import websocket
        self.http = b.http
        req = urllib.request.Request(self.http + "/json/new?about:blank", method="PUT")
        self.tgt = json.loads(urllib.request.urlopen(req, timeout=5).read())
        self.ws = websocket.create_connection(self.tgt["webSocketDebuggerUrl"], timeout=60)
        self.mid = 0
        self.errors = []
        self.call("Runtime.enable")
        self.call("Emulation.setDeviceMetricsOverride", width=w, height=h, deviceScaleFactor=1, mobile=w < 600)
        feats = []
        if reduce:
            feats.append({"name": "prefers-reduced-motion", "value": "reduce"})
        if dark:
            feats.append({"name": "prefers-color-scheme", "value": "dark"})
        if feats:
            self.call("Emulation.setEmulatedMedia", features=feats)
        self.call("Page.enable")
        self.call("Page.navigate", url=url)

    def call(self, method, **params):
        self.mid += 1
        self.ws.send(json.dumps({"id": self.mid, "method": method, "params": params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("method") == "Runtime.exceptionThrown":
                self.errors.append(m["params"]["exceptionDetails"].get("exception", {}).get("description", "")[:300])
            if m.get("id") == self.mid:
                return m.get("result", {})

    def ev(self, expr):
        return self.call("Runtime.evaluate", expression=expr, returnByValue=True, awaitPromise=True).get("result", {}).get("value")

    def wait_loaded(self):
        for _ in range(80):
            time.sleep(0.2)
            if self.ev("document.readyState") == "complete":
                break
        self.ev("document.fonts ? document.fonts.ready.then(function(){return 1}) : 1")
        time.sleep(0.6)

    def shot(self, path):
        path.write_bytes(base64.b64decode(self.call("Page.captureScreenshot", format="png")["data"]))

    def close(self):
        self.ws.close()
        urllib.request.urlopen(self.http + "/json/close/" + self.tgt["id"], timeout=5)


def tell_github(title, words):
    """On GitHub, puts a line on the run's own page, which anyone can read: the full log is only for signed-in people."""
    if os.environ.get("GITHUB_ACTIONS"):
        print("::error title=%s::%s" % (title, words.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")))


def report(name, res, errors):
    bad = [k for k, v in res.items() if v is False or k == "error"]
    print(("FAIL  " if bad else "ok    ") + name + "  " + json.dumps(res, ensure_ascii=False)[:600] + (("  page errors: %s" % errors) if errors else ""))
    if bad:
        why = {k: v for k, v in res.items() if v is not True}
        tell_github(name + " failed", json.dumps(why, ensure_ascii=False)[:1500] + (("  page errors: %s" % errors) if errors else ""))
    return not bad


def landing_checks(b, folder, wanted):
    """The home page's scroll story on a laptop, a phone and with animations off."""
    results = []
    url = (folder / "index.html").as_uri()
    story = """(function(){var s=document.getElementById('how'), a=document.querySelector('.story-step.is-active');
      return {cls:s.className, active:a?a.querySelector('h3').textContent:null, lit:document.querySelectorAll('.sr-pin.lit').length,
              cta:getComputedStyle(document.querySelector('.story-cta')).opacity};})()"""
    to = "(function(p){var s=document.getElementById('how');var top=s.getBoundingClientRect().top+scrollY;window.scrollTo({top:top+p*(s.offsetHeight-innerHeight),behavior:'instant'});return 1})(%s)"
    if any(w in "storyLaptop" for w in wanted) or not wanted:
        p = b.page(url, 1280, 800); p.wait_loaded()
        R = {}
        for frac, key in [(0.1, "step1"), (0.42, "step2"), (0.62, "step3"), (0.95, "arrived")]:
            p.ev(to % frac); time.sleep(0.8)
            s = p.ev(story)
            if key == "step1":
                R["step1Active"] = s["active"] == "Find or start a pool" and s["lit"] == 1 and s["cta"] == "0"
            elif key == "step2":
                R["step2Active"] = s["active"] == "Plan in the pool chat" and s["lit"] == 2
                p.ev("document.querySelector('.story-cta a').focus(); 1"); time.sleep(0.6)
                R["buttonsShowWhenFocused"] = p.ev(story)["cta"] == "1"
                p.ev("document.activeElement.blur(); 1"); time.sleep(0.5)
            elif key == "step3":
                R["step3Active"] = s["active"] == "Book one cab, ride together" and s["lit"] == 3
            else:
                R["arrivedAndCheering"] = "is-arrived" in s["cls"] and "is-cheer" in s["cls"] and s["cta"] == "1"
        results.append(report("storyLaptop", R, p.errors)); p.close()
    if any(w in "storyPhone" for w in wanted) or not wanted:
        p = b.page(url, 390, 844); p.wait_loaded()
        R = {}
        p.ev("(function(){var t=document.querySelector('.story-track');var r=t.getBoundingClientRect();window.scrollTo({top:r.top+scrollY+340-0.55*innerHeight,behavior:'instant'});return 1})()")
        time.sleep(0.8)
        s = p.ev(story)
        R["followsScroll"] = s["active"] == "Plan in the pool chat"
        R["cabOnRoad"] = p.ev("getComputedStyle(document.querySelector('.story-cab-m')).display") == "block"
        p.ev("(function(){var t=document.querySelector('.story-scene');var r=t.getBoundingClientRect();window.scrollTo({top:r.top+scrollY-0.3*innerHeight,behavior:'instant'});return 1})()")
        time.sleep(0.8)
        s = p.ev(story)
        R["endSceneCheers"] = "is-arrived" in s["cls"] and "is-cheer" in s["cls"]
        results.append(report("storyPhone", R, p.errors)); p.close()
    if any(w in "storyStill" for w in wanted) or not wanted:
        p = b.page(url, 1280, 800, reduce=True); p.wait_loaded()
        s = p.ev(story)
        R = {"finishedPicture": "is-static" in s["cls"] and "is-live" not in s["cls"] and s["cta"] == "1"}
        results.append(report("storyStill", R, p.errors)); p.close()
    if any(w in "homeSearchBack" for w in wanted) or not wanted:
        # v39: a browser that reloads the home page on Back puts the student's picks back into the boxes;
        # the Search link must match the boxes, whatever they show. (Pages opened from files are always reloaded.)
        p = b.page(url, 1280, 800); p.wait_loaded()
        p.ev('var t=document.getElementById("hsTo"); t.value="airport"; t.dispatchEvent(new Event("change")); 1')
        p.ev('location.href = "aris-peace.webp"; 1'); time.sleep(1.5)
        p.ev("history.back(); 1"); time.sleep(2.0)
        match = ('(function(){var f=document.getElementById("hsFrom").value, t=document.getElementById("hsTo").value, '
                 'w=document.getElementById("hsWhen").value; return document.getElementById("hsGo").getAttribute("href")'
                 '.slice(-("#find-"+f+"-"+t+(w?"-"+w:"")).length) === "#find-"+f+"-"+t+(w?"-"+w:"");})()')
        results.append(report("homeSearchBack", {"linkMatchesBoxes": p.ev(match)}, p.errors)); p.close()
    if any(w in "homeReadable" for w in wanted) or not wanted:
        # v37: no words too faint for what is behind them (dark mode once hid the route cards' place names)
        R, errors = {}, []
        for w, h in ((1280, 800), (390, 844)):
            for theme in ("light", "dark"):
                p = b.page(url, w, h, reduce=True); p.wait_loaded()
                p.ev(READABLE + '; document.documentElement.setAttribute("data-theme", "%s"); 1' % theme)
                time.sleep(0.8)   # colours fade over when the theme changes: measure after
                found = p.ev("window.__readable(document.body)")
                R["%s%d" % (theme, w)] = found == []
                if found != []:
                    R["%s%dFaint" % (theme, w)] = " | ".join(found or ["the check did not run"])[:400]
                errors += p.errors; p.close()
        results.append(report("homeReadable", R, errors))
    return results


def header_checks(b, wanted):
    """Both pages exactly as Vercel serves them, with the headers from site/vercel.json (v55): the browser runs the pages' own
    scripts, may load the libraries they use, and refuses everything else. The other checks open files, without headers, so
    they can't notice a script that the headers refuse, which would leave the live site blank."""
    results = []
    names = [n for n in ("headersApp", "headersHome") if not wanted or any(w.lower() in n.lower() for w in wanted)]
    if not names:
        return results
    extra = [(h["key"], h["value"]) for h in json.loads((SITE / "vercel.json").read_bytes().decode("utf-8"))["headers"][0]["headers"]]

    class AsVercel(http.server.SimpleHTTPRequestHandler):
        def end_headers(self):
            for k, v in extra:
                self.send_header(k, v)
            super().end_headers()

        def log_message(self, *a):
            pass
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(AsVercel, directory=str(SITE)))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    listen = 'window.__no = []; addEventListener("securitypolicyviolation", function(e){ window.__no.push(e.effectiveDirective + " " + e.blockedURI); });'
    # adds one script or style from an address: "refused" by the headers, or "allowed" (loaded, or only the network failed)
    load = '''(function(url){ return new Promise(function(done){
      var js = /\\.js$/.test(url), el = document.createElement(js ? "script" : "link");
      addEventListener("securitypolicyviolation", function(e){ if (e.blockedURI === url) done("refused"); });
      el.onload = function(){ done("allowed"); }; el.onerror = function(){ setTimeout(function(){ done("allowed"); }, 200); };
      if (js) el.src = url; else { el.rel = "stylesheet"; el.href = url; } document.head.appendChild(el); }); })(%s)'''
    # tries to run code the way an attack would, through words the app forgot to escape
    attack = '''(async function(){ var d = document.createElement("div"); document.body.appendChild(d);
      d.innerHTML = '<img src="x" onerror="window.__ran = 1"><button onclick="window.__ran = 2"></button>'; d.querySelector("button").click();
      var s = document.createElement("script"); s.textContent = "window.__ran = 3"; document.body.appendChild(s);
      await new Promise(function(r){ setTimeout(r, 600); }); d.remove(); return window.__ran === undefined; })()'''
    try:
        for name in names:
            page = "app.html" if name == "headersApp" else "index.html"
            p = b.page("about:blank", 390, 844)
            p.call("Page.addScriptToEvaluateOnNewDocument", source=listen)
            p.call("Page.navigate", url="http://127.0.0.1:%d/%s" % (server.server_port, page)); p.wait_loaded()
            if page == "app.html":   # it can't reach the database here, says so, and still draws the page
                ran = 'getComputedStyle(document.body).visibility !== "hidden" && !document.documentElement.classList.contains("booting") && !!document.getElementById("signInTop")'
            else:
                ran = '/is-live|is-static/.test(document.getElementById("how").className) && document.getElementById("hsGo").getAttribute("href").indexOf("#find-") > 0'
            for _ in range(60):
                if p.ev(ran):
                    break
                time.sleep(0.2)
            R = {"scriptsRun": p.ev(ran) is True, "nothingRefused": p.ev("window.__no") == []}
            if not R["nothingRefused"]:
                R["refused"] = " | ".join(p.ev("window.__no") or ["the listener did not run"])[:400]
            files = sorted(set(re.findall(r"https://(?:cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com)/[^\s\"'<>]+?\.(?:js|css)(?=[\"'?])", (SITE / page).read_bytes().decode("utf-8"))))
            R["librariesAllowed"] = all(p.ev(load % json.dumps(f)) == "allowed" for f in files)
            R["otherFilesRefused"] = all(p.ev(load % json.dumps(f)) == "refused" for f in (
                "https://cdnjs.cloudflare.com/ajax/libs/jquery/3.7.1/jquery.min.js", "https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js", "https://example.com/x.js"))
            R["typedCodeRefused"] = p.ev(attack) is True
            results.append(report(name, R, p.errors)); p.close()
    finally:
        server.shutdown()
    return results


SIGN_IN = ('window.__ts.finishSignIn({name:"Test Student", email:"test.student@stu.upes.ac.in", campus:"bidholi", gender:"%s", '
           'phone:"+91 90000 00000"}); 1')
LOOKS = (("", "man"), ("blush-", "woman"))   # the usual look, and the one women see (345-look)


def screenshots(b, folder):
    """Whole-page pictures of each screen in both looks, signed in with a test student, on a phone and a laptop."""
    out = pathlib.Path(tempfile.mkdtemp(prefix="ts-shots-"))
    pages = [(look, g, v, w, h) for look, g in LOOKS for v in ("explore", "find", "start", "rides", "board", "profile") for (w, h) in ((390, 844), (1280, 800))]
    for look, gender, view, w, h in pages:
        p = b.page((folder / "test.html").as_uri() + "?s=none#explore", w, h); p.wait_loaded(); time.sleep(0.6)
        p.ev(SIGN_IN % gender); p.ev('window.__ts.go("%s"); 1' % view); time.sleep(1.0)
        p.ev("window.scrollTo(0, 0); 1"); time.sleep(0.2)
        height = min(int(p.ev("document.documentElement.scrollHeight") or h), 7000)
        data = p.call("Page.captureScreenshot", format="png", captureBeyondViewport=True,
                      clip={"x": 0, "y": 0, "width": w, "height": height, "scale": 1})["data"]
        (out / ("app-%s%s-%d.png" % (look, view, w))).write_bytes(base64.b64decode(data)); p.close()
    # Pop-up boxes (join, share) and dark mode, at the size of the screen
    extras = [("join", 'document.querySelector(\'[data-act="join"]\').click()'),
              ("share", 'document.querySelector(\'[data-act="share"]\').click()'),
              ("dark", 'document.documentElement.setAttribute("data-theme","dark")')]
    join_then = ('document.querySelector(\'[data-act="join"]\').click(); setTimeout(function(){ document.getElementById("confirmJoin").click(); '
                 'setTimeout(function(){ window.__ts.go("%s"); window.scrollTo(0, 0); }, 2500); }, 300)')
    extras += [("chat", join_then % "board"), ("next-ride", join_then % "explore")]
    for look, gender in LOOKS:
        for name, js in extras:
            for w, h in ((390, 844), (1280, 800)):
                p = b.page((folder / "test.html").as_uri() + "?s=none#explore", w, h); p.wait_loaded(); time.sleep(0.6)
                p.ev(SIGN_IN % gender); time.sleep(3.2)  # let the welcome toast go
                p.ev(js + "; 1"); time.sleep(4.0 if "confirmJoin" in js else 1.2)
                p.shot(out / ("app-%s%s-%d.png" % (look, name, w))); p.close()
    # The two story pictures students share: a pool (and a women-only pool) and Saathi Wrapped
    p = b.page((folder / "test.html").as_uri() + "?s=none#explore", 390, 844); p.wait_loaded(); time.sleep(0.6)
    p.ev(SIGN_IN % "woman")
    to_data = "(%s).then(function(b){return new Promise(function(r){var f=new FileReader();f.onload=function(){r(f.result)};f.readAsDataURL(b);});})"
    open_pool = "window.__ts.pools.find(function(x){return !x.cancelled && !window.__ts.isDeparted(x) && %s;})"
    for name, js in (("story-pool", "window.__ts.makeStory(%s)" % (open_pool % "!x.women")),
                     ("story-pool-women", "window.__ts.makeStory(%s)" % (open_pool % "x.women")),
                     ("story-wrapped", "window.__ts.makeWrapImage(window.__ts.wrapStats(window.__ts.demoRides()))")):
        data = p.ev(to_data % js)
        if data:
            (out / ("%s.png" % name)).write_bytes(base64.b64decode(data.split(",", 1)[1]))
    p.close()
    # The whole home page (animations off, so the story shows its finished picture), light and dark
    for w, h in ((390, 844), (1280, 800)):
        for theme in ("light", "dark"):
            p = b.page((folder / "index.html").as_uri(), w, h, reduce=True); p.wait_loaded(); time.sleep(0.8)
            p.ev('document.documentElement.setAttribute("data-theme", "%s"); window.scrollTo(0, 0); 1' % theme); time.sleep(0.3)
            height = min(int(p.ev("document.documentElement.scrollHeight") or h), 9000)
            data = p.call("Page.captureScreenshot", format="png", captureBeyondViewport=True,
                          clip={"x": 0, "y": 0, "width": w, "height": height, "scale": 1})["data"]
            (out / ("home-%s-%d.png" % (theme, w))).write_bytes(base64.b64decode(data)); p.close()
    for frac, w, h in [(0.0, 1280, 800), (0.5, 1280, 800), (0.95, 1280, 800), (0.0, 390, 844)]:
        p = b.page((folder / "index.html").as_uri(), w, h); p.wait_loaded()
        p.ev("(function(p){var s=document.getElementById('how');var top=s.getBoundingClientRect().top+scrollY;window.scrollTo({top:top+p*Math.max(0,s.offsetHeight-innerHeight),behavior:'instant'});return 1})(%s)" % frac)
        time.sleep(0.9)
        p.shot(out / ("home-story-%d-%s.png" % (w, frac))); p.close()
    print("screenshots in:", out)


def main():
    args = [x for x in sys.argv[1:] if not x.startswith("--")]
    folder = pathlib.Path(tempfile.mkdtemp(prefix="ts-test-"))
    b, ok = None, []
    try:
        names = make_test_copy(folder)
        chosen = [n for n in names if not args or any(a.lower() in n.lower() for a in args)]
        b = Browser(["--host-resolver-rules=MAP *.supabase.co ~NOTFOUND"])   # no check ever reaches the real database
        for n in chosen:
            p = b.page((folder / "test.html").as_uri() + "?s=" + n + "#explore", *((1280, 800) if n.endswith("Laptop") else (390, 844)))
            title = ""
            for _ in range(150):
                time.sleep(0.2)
                title = p.ev("document.title") or ""
                if title.startswith("RESULT"):
                    break
            if title.startswith("RESULT"):
                res = json.loads(title[7:])
            else:   # out of time: say how far it got
                res = p.ev("window.__R") or {}
                res["error"] = "out of time after: %s (page title: %s)" % (", ".join(res) or "nothing", title[:80])
            ok.append(report(n, res, p.errors)); p.close()
        ok += landing_checks(b, folder, args)
        ok += header_checks(b, args)
        if "--shots" in sys.argv:
            screenshots(b, folder)
    finally:
        if b:
            b.close()
        shutil.rmtree(folder, ignore_errors=True)
    print()
    print("ALL %d CHECKS PASSED" % len(ok) if all(ok) else "%d OF %d CHECKS FAILED" % (ok.count(False), len(ok)))
    return 0 if all(ok) else 1


if __name__ == "__main__":
    try:
        code = main()
    except Exception:
        tell_github("tools/test.py stopped", traceback.format_exc()[-1500:])
        raise
    sys.exit(code)
