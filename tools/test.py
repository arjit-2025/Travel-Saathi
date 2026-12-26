# -*- coding: utf-8 -*-
"""Travel Saathi browser checks in headless Chrome or Edge (sample data, no real database).

    tools\\.venv\\Scripts\\python tools\\test.py              run every check
    tools\\.venv\\Scripts\\python tools\\test.py wrap home    run only checks whose name contains "wrap" or "home"
    tools\\.venv\\Scripts\\python tools\\test.py 2/3          run the second of three equal parts (GitHub runs them side by side)
    tools\\.venv\\Scripts\\python tools\\test.py --shots      also save screenshots of the main pages (phone and laptop)

App checks live in tools/tests/app-scenarios.js and run in a demo-mode copy of site/app.html; the ones about how the app opens
and behaves on the real site are in tools/tests/live-scenarios.js. The checks of the home page, the security headers, wrong
addresses, the www address and a page that gets stuck on its way are written below in Python. Results: "ok" or "FAIL" per check.
"""
import base64, functools, hashlib, http.server, json, os, pathlib, re, shutil, socket, subprocess, sys, tempfile, threading, time, traceback, urllib.request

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
                  "renderExplore", "toast", "makeStory", "makeWrapImage", "redraw", "sendMsg", "poolCard", "liveLoad", "liveSendCode",
                  "liveAdminCheck", "joinPool", "canThank", "thanksStrip", "thanksLine", "liveThanksLoad", "liveThank", "liveSignOut",
                  "initLive", "requireSignIn", "liveAfterAuth", "paintLook", "makeClient", "openSafety", "openContacts", "leavePool", "openSharedPool", "liveRefresh",
                  "openNotify", "sharePool", "signOut", "liveErr", "openPool", "openMove", "moveHere", "askedMe", "simulateMove", "fromWorker",
                  "rideDay", "saysWhere", "savedRide", "savedNumber", "retry", "installWay", "renderInstall", "renderAppCard", "payState"]
HOOK_VARIABLES = ["LIVE", "pools", "state", "me", "CHAT", "wrapState", "arisPopPool", "arisWaiting", "fullSeen", "fullSeenUid",
                  "ridesCache", "sharedPool", "dlgTicket", "TURNSTILE_SITE_KEY", "BOT", "lookPick", "lookTold", "SESSION", "OPENING", "startForm", "users", "MAPS", "TOUCH", "PUSH", "INSTALL", "HEARTS"]
READABLE = (ROOT / "tools" / "tests" / "readable.js").read_bytes().decode("utf-8")   # faint-words finder, shared by app and home checks
HOOK_LINE = re.compile(r'if \(location\.hostname === "localhost" \|\| location\.hostname === "127\.0\.0\.1"\) window\.__ts = \{.*?\};')

RUNNER = r'''<script>
(async function(){
  const name = new URLSearchParams(location.search).get("s"), live = (window.__LIVE__ || {})[name];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const until = async (ready, ms) => { const end = Date.now() + (ms || 5000); for (;;){ if (ready()) return true; if (Date.now() > end) return false; await wait(20); } };
  // everything is drawn and no entrance or other one-time movement is under way: places and sizes can be measured
  const still = async () => { const drawn = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); await drawn(); await until(() => !document.getAnimations().some(a => a.playState === "running" && a.effect.getComputedTiming().endTime !== Infinity)); await drawn(); };
  // the page's own font is here: it comes from outside, so on a slow line later than the page. Before measuring something to the pixel
  const font = () => until(() => Array.from(document.fonts).some(f => /^.?Bricolage G/.test(f.family) && f.status === "loaded"), 15000);   // not its stand-ins, "Roboto as Bricolage"
  const helpers = {wait: wait, until: until, still: still, font: font};
  const R = window.__R = {};   // read by tools/test.py when a check runs out of time
  try {
    for (let i = 0; i < 80 && !window.__ts; i++) await wait(100);
    const T = window.__ts; if (!T) throw new Error("the test hook was not found in the app");
    if (live){ await live.run(T, R, helpers, window.__net); window.__DONE = JSON.stringify(R); return; }
    await wait(600);
    const fn = (window.__SCENARIOS__ || {})[name]; if (!fn) throw new Error("unknown check " + name);
    await fn(T, R, helpers);
  } catch (e) { R.error = String(e && e.stack || e); }
  window.__DONE = JSON.stringify(R);
})();
</script>
'''


# Every check starts right after a full minute. "in 38 min" on a card changes with each one, and a check that looks at the same card before and
# after a refresh took that for a mistake when a minute ended just then (GitHub's run of version 61). No check takes a minute, so no hour and no day
# ends in the middle of one either.
CLOCK = """(() => { const now = Date.now, late = now() % 60000; Date.now = () => now() - late;
window.Date = new Proxy(Date, {construct: (D, a, n) => Reflect.construct(D, a.length ? a : [now() - late], n)}); })();
"""


def hook():
    parts = ['get %s(){ return typeof %s === "function" ? %s : undefined; }' % (n, n, n) for n in HOOK_FUNCTIONS]
    parts += ['get %s(){ return typeof %s !== "undefined" ? %s : undefined; }, set %s(v){ %s = v; }' % (n, n, n, n, n) for n in HOOK_VARIABLES]
    return "window.__ts = {" + ", ".join(parts) + "};"


def swap(text, old, new):
    if text.count(old) != 1:
        sys.exit("test: site/app.html should have this exactly once: " + old)
    return text.replace(old, new)


def make_live_copy(folder):
    """live.html: the page as it is on the real site, with the pretend network of live-scenarios.js at the very top. The Supabase
    library is a line of our own, with its own fingerprint, at the addresses the check picked."""
    scen = (ROOT / "tools" / "tests" / "live-scenarios.js").read_bytes().decode("utf-8")
    t = (SITE / "app.html").read_bytes().decode("utf-8").replace('<script defer src="/_vercel/insights/script.js"></script>', "")
    t = swap(t, 'const MAP_MODE = "osm";', 'const MAP_MODE = "off";')
    t = swap(t, re.search(r'const LIBRARY = \[.*?\];', t, re.S).group(0), "const LIBRARY = window.__net.library;")
    t = swap(t, re.search(r'const LIBRARY_MARK = ".*?";', t).group(0), 'const LIBRARY_MARK = "sha384-%s";' % base64.b64encode(hashlib.sha384(LIBRARY).digest()).decode())
    t = swap(t, "\ninitLive();", "\n" + hook() + "\ninitLive();")   # here from the first moment, not only once the start is over
    t = HOOK_LINE.sub("", t, count=1)
    t = swap(t, "<head>", "<head><script>\n" + CLOCK + scen + "\n</script>")
    (folder / "live.html").write_bytes(t.replace("</body>", RUNNER + "</body>", 1).encode("utf-8"))
    return re.findall(r"^\s*L\.([\w$]+)\s*=", scen, re.M)


LIBRARY = b"window.supabase = window.__net.sdk;\n"


def serve_live(folder):
    """The live copy over http, with the library at /lib/here.js, nothing at /lib/missing.js, and no answer at /lib/never.js."""
    class Site(http.server.SimpleHTTPRequestHandler):
        # as Vercel sends it: the checks stand before the page's own <meta charset>, and without this a busy computer read "’" as "â€™"
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".html": "text/html; charset=utf-8"}

        def do_GET(self):
            path = self.path.split("?")[0]
            if path == "/lib/never.js":
                time.sleep(60)
                return
            if path != "/lib/here.js":
                return super().do_GET()
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript")
            self.send_header("Content-Length", str(len(LIBRARY)))
            self.end_headers()
            self.wfile.write(LIBRARY)

        def log_message(self, *a):
            pass
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Site, directory=str(folder)))
    server.daemon_threads = True
    server.handle_error = lambda *a: None   # a page that closes stops its downloads halfway: nothing to report
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def make_test_copy(folder):
    t = (SITE / "app.html").read_bytes().decode("utf-8")
    t = t.replace('<script defer src="/_vercel/insights/script.js"></script>', "")
    t = t.replace('LIVE_FALLBACK = "error";', 'LIVE_FALLBACK = "demo";').replace('const MAP_MODE = "osm";', 'const MAP_MODE = "off";')   # sample data: nothing outside is asked
    if not HOOK_LINE.search(t):
        sys.exit("test: the test hook line (window.__ts, in src/app/js/490-live-startup.js) was not found")
    t = HOOK_LINE.sub(lambda m: hook(), t, count=1)
    t = swap(t, "<head>", "<head><script>\n" + CLOCK + "</script>")
    scen = (ROOT / "tools" / "tests" / "app-scenarios.js").read_bytes().decode("utf-8")
    worker = json.dumps((SITE / "sw.js").read_bytes().decode("utf-8"))   # its own code, for the check "worker"
    t = t.replace("</body>", "<script>\nwindow.__WORKER = " + worker + ";\n" + READABLE + "\n" + scen + "\n</script>\n" + RUNNER + "</body>", 1)
    (folder / "test.html").write_bytes(t.encode("utf-8"))
    for f in SITE.iterdir():
        if f.suffix in (".webp", ".png") and f.is_file():
            shutil.copyfile(f, folder / f.name)
    shutil.copyfile(SITE / "index.html", folder / "index.html")
    names = re.findall(r"^\s*S\.([\w$]+)\s*=", scen, re.M)
    return names


class Browser:
    """A headless browser of its own for each run: a temporary profile, and a free port that the browser picks itself.
    (With a fixed port, a run could meet a browser left open by an earlier one, with that one's saved settings.)
    It gets no extensions and no updates, and keeps its temporary files in the profile, which goes at the end. Before, every
    new browser unpacked Chrome's own extensions once more and left them behind: 8 GB in two days, until the disk was full."""
    def __init__(self, extra=()):
        import websocket  # noqa: F401  (fails early with a clear message if the tools' Python isn't used)
        program = find_browser()
        self.profile = tempfile.mkdtemp(prefix="ts-browser-")
        its = os.path.join(self.profile, "tmp"); os.mkdir(its)
        flags = ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--remote-debugging-port=0", "--user-data-dir=" + self.profile,
                 "--allow-file-access-from-files", "--no-first-run", "--no-default-browser-check",
                 "--disable-extensions", "--disable-default-apps", "--disable-component-update", "--disable-sync"]
        if sys.platform.startswith("linux"):
            flags.append("--no-sandbox")   # needed on most Linux build machines, such as GitHub's
        self.proc = subprocess.Popen([program] + flags + list(extra) + ["about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                     env=dict(os.environ, TMP=its, TEMP=its, TMPDIR=its))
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
        self.tgt = json.loads(urllib.request.urlopen(req, timeout=30).read())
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
        urllib.request.urlopen(self.http + "/json/close/" + self.tgt["id"], timeout=30)


def tell_github(title, words):
    """On GitHub, puts a line on the run's own page, which anyone can read: the full log is only for signed-in people."""
    if os.environ.get("GITHUB_ACTIONS"):
        print("::error title=%s::%s" % (title, words.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")))


# The size of the screen comes from the end of a check's name; a "Narrow" one runs twice, on the narrowest phones still in use and
# at the most common width of an Android phone.
SIZES = {"Laptop": [(1280, 800)], "Narrow": [(320, 640), (360, 670)]}


def run_check(b, url, name):
    """Opens the page of one check, at each of its sizes, and waits for the result."""
    sizes = next((s for end, s in SIZES.items() if name.endswith(end)), [(390, 844)])
    return all([run_at(b, url, name if len(sizes) == 1 else "%s-%d" % (name, w), w, h) for w, h in sizes])


def run_at(b, url, name, w, h):
    p = b.page(url, w, h)
    done = None
    for _ in range(150):
        time.sleep(0.2)
        done = p.ev("window.__DONE")
        if done:
            break
    if done:
        res = json.loads(done)
    else:   # out of time: say how far it got
        res = p.ev("window.__R") or {}
        res["error"] = "out of time after: %s" % (", ".join(res) or "nothing")
    good = report(name, res, p.errors)
    p.close()
    return good


def report(name, res, errors):
    bad = [k for k, v in res.items() if v is False or k == "error"] + ["page errors"] * bool(errors)
    print(("FAIL  " if bad else "ok    ") + name + "  " + json.dumps(res, ensure_ascii=False)[:600] + (("  page errors: %s" % errors) if errors else ""))
    if bad:
        why = {k: v for k, v in res.items() if v is not True}
        tell_github(name + " failed", json.dumps(why, ensure_ascii=False)[:1500] + (("  page errors: %s" % errors) if errors else ""))
    return not bad


# what on the home page is smaller than 40 by 40 px to tap; links in the middle of a sentence don't count (in the app: tapTargets)
SMALL_TO_TAP = """(function(){
  var css = document.createElement("style"); css.textContent = "*{content-visibility:visible!important}"; document.head.appendChild(css);
  var small = [], seen = 0;
  document.querySelectorAll("a[href],button,input,select,summary").forEach(function(e){
    var r = e.getBoundingClientRect(), c = getComputedStyle(e); if (!r.width || c.display === "inline" || c.visibility === "hidden") return;
    seen++; if (r.width < 39.5 || r.height < 39.5) small.push((e.textContent.trim() || e.getAttribute("aria-label") || e.tagName).slice(0, 24) + " " + Math.round(r.width) + "x" + Math.round(r.height));
  });
  css.remove(); return seen < 20 ? "only " + seen + " things to tap were found" : small.join("; ");
})()"""
HOME_CHECKS = ("storyLaptop", "storyPhone", "storyStill", "homeSearchBack", "homeSections", "homeNarrow", "homeReadable")
HEADER_CHECKS = ("headersApp", "headersHome", "wrongAddress", "wwwMovesOn", "shortAddress")
STUCK_CHECKS = ("stuckPage", "stuckLine", "stuckNewer", "stuckBack", "slowPage")


def landing_checks(b, folder, wanted):
    """The home page's scroll story on a laptop, a phone and with animations off."""
    results = []
    url = (folder / "index.html").as_uri()
    story = """(function(){var s=document.getElementById('how'), a=document.querySelector('.story-step.is-active');
      return {cls:s.className, active:a?a.querySelector('h3').textContent:null, lit:document.querySelectorAll('.sr-pin.lit').length,
              cta:getComputedStyle(document.querySelector('.story-cta')).opacity};})()"""
    to = "(function(p){var s=document.getElementById('how');var top=s.getBoundingClientRect().top+scrollY;window.scrollTo({top:top+p*(s.offsetHeight-innerHeight),behavior:'instant'});return 1})(%s)"
    if "storyLaptop" in wanted:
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
    if "storyPhone" in wanted:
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
    if "storyStill" in wanted:
        p = b.page(url, 1280, 800, reduce=True); p.wait_loaded()
        s = p.ev(story)
        R = {"finishedPicture": "is-static" in s["cls"] and "is-live" not in s["cls"] and s["cta"] == "1"}
        results.append(report("storyStill", R, p.errors)); p.close()
    if "homeSearchBack" in wanted:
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
    if "homeSections" in wanted:
        # v40: on phones, what is far down the page is measured only when someone gets near it. Links to it must still arrive
        # there, and the page mustn't grow or shrink much while it's read.
        R, errors, end = {}, [], "scrollTo({top:1e6,behavior:'instant'});1"
        there = "(function(){var r=document.querySelector('#%s h2').getBoundingClientRect();return r.top>60&&r.bottom<innerHeight*.75;})()"
        for part in ("safety", "routes", "faq"):
            p = b.page(url + "#" + part, 390, 844); p.wait_loaded(); time.sleep(1.2)
            R["opensAt_" + part] = p.ev(there % part); errors += p.errors; p.close()
        p = b.page(url, 390, 844); p.wait_loaded(); long = p.ev("document.documentElement.scrollHeight")
        p.ev(end); time.sleep(0.5)
        # v63: "Is there an app?" and the link at the bottom lead to the page that puts it on the phone
        p.ev("(function(){var d=[].slice.call(document.querySelectorAll('#faq details')).filter(function(x){return /Is there an app/.test(x.textContent)})[0];if(d)d.querySelector('summary').click()})();1"); time.sleep(0.4)
        R["isThereAnApp"] = p.ev("(function(){var a=document.querySelector('#faq details[open] a[href$=\"app.html#install\"]');return !!a&&a.getBoundingClientRect().height>0&&a.textContent==='travelsaathi.site/install'})()") is True
        R["linkAtTheBottom"] = p.ev("(function(){var a=document.querySelector('footer a[href$=\"app.html#install\"]');return !!a&&a.textContent==='Get the app'})()") is True
        p.ev("[].slice.call(document.querySelectorAll('#faq details[open] summary')).forEach(function(s){s.click()});1"); time.sleep(0.4); p.ev(end); time.sleep(0.4)
        for part in ("faq", "safety", "how"):
            p.ev("document.querySelector('footer a[href=\"#%s\"]').click();1" % part); time.sleep(1.4)
            R["footerTo_" + part] = p.ev(there % part); p.ev(end); time.sleep(0.4)
        R["sameLength"] = abs(p.ev("document.documentElement.scrollHeight") - long) < 0.08 * long
        errors += p.errors; p.close()
        results.append(report("homeSections", R, errors))
    if "homeNarrow" in wanted:
        # v41: nothing sticks out on a small phone, also not when its owner reads with letters half as big again; and everything
        # is easy to tap
        R, errors = {}, []
        for w in (320, 360):
            p = b.page(url, w, 640, reduce=True); p.wait_loaded(); wide = "document.documentElement.scrollWidth-document.documentElement.clientWidth"
            R["fits%d" % w] = p.ev(wide) <= 0
            small = p.ev(SMALL_TO_TAP); R["easyToTap%d" % w] = small == ""
            if small:
                R["small%d" % w] = small
            p.ev("(function(){var e=[].slice.call(document.querySelectorAll('body *')).filter(function(x){return !x.closest('svg')}),s=e.map(function(x){return parseFloat(getComputedStyle(x).fontSize)});e.forEach(function(x,i){x.style.fontSize=s[i]*1.5+'px'})})();1")
            time.sleep(0.2); R["largeText%d" % w] = p.ev(wide) <= 0; errors += p.errors; p.close()
        results.append(report("homeNarrow", R, errors))
    if "homeReadable" in wanted:
        # v37: no words too faint for what is behind them (dark mode once hid the route cards' place names)
        R, errors = {}, []
        for w, h in ((1280, 800), (390, 844)):
            for theme in ("light", "dark"):
                p = b.page(url, w, h, reduce=True); p.wait_loaded()
                p.ev(READABLE + '; document.documentElement.setAttribute("data-theme", "%s"); 1' % theme)
                for _ in range(50):   # colours fade over when the theme changes: measure after, also on a busy computer
                    time.sleep(0.2)
                    if p.ev("!document.getAnimations().some(function(a){ return a instanceof CSSTransition && a.playState === 'running'; })"):
                        break
                found = p.ev("window.__readable(document.body)")
                R["%s%d" % (theme, w)] = found == []
                if found != []:
                    R["%s%dFaint" % (theme, w)] = " | ".join(found or ["the check did not run"])[:400]
                errors += p.errors; p.close()
        results.append(report("homeReadable", R, errors))
    return results


# what the security headers refuse, kept in the page
LISTEN = 'window.__no = []; addEventListener("securitypolicyviolation", function(e){ window.__no.push(e.effectiveDirective + " " + e.blockedURI); });'


def as_vercel(line=None):
    """A server that sends the site as Vercel does, with the headers and the short addresses of site/vercel.json. line: see Line."""
    rules = json.loads((SITE / "vercel.json").read_bytes().decode("utf-8"))
    extra = [(h["key"], h["value"]) for h in rules["headers"][0]["headers"]]
    short = {r["source"]: r["destination"] for r in rules["redirects"]}

    class AsVercel(http.server.SimpleHTTPRequestHandler):
        mark = None   # (old, new): another fingerprint in the headers, for a newer page

        def do_GET(self):   # a short address leads on, and hands over what stands behind it
            path, mark, more = self.path.partition("?")
            if line and line.answers(self, path):
                return None
            if path not in short:
                return super().do_GET()
            page, hash_, view = short[path].partition("#")
            self.send_response(307)
            self.send_header("Location", short[path] + mark + more if "last" in more else page + mark + more + hash_ + view)
            self.send_header("Content-Length", "0")
            self.end_headers()

        def end_headers(self):
            self.send_header("Cache-Control", "public, max-age=0, must-revalidate")
            for k, v in extra:
                self.send_header(k, v.replace(*self.mark) if self.mark else v)
            super().end_headers()

        def send_error(self, code, message=None, explain=None):   # an address that doesn't exist
            if code != 404:
                return super().send_error(code, message, explain)
            page = (SITE / "404.html").read_bytes()
            self.send_response(404)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(page)))
            self.end_headers()
            self.wfile.write(page)

        def log_message(self, *a):
            pass
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(AsVercel, directory=str(SITE)))
    server.daemon_threads = True
    server.handle_error = lambda *a: None   # a page that moves on stops its downloads halfway: nothing to report
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


def header_checks(b, wanted):
    """Both pages exactly as Vercel serves them, with the headers from site/vercel.json (v55): the browser runs the pages' own
    scripts, may load the libraries they use, and refuses everything else. The other checks open files, without headers, so
    they can't notice a script that the headers refuse, which would leave the live site blank."""
    results = []
    names = [n for n in HEADER_CHECKS if n in wanted]
    if not names:
        return results
    server = as_vercel()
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
            if name == "wrongAddress":
                results.append(wrong_address(b, server.server_port))
                continue
            if name == "wwwMovesOn":
                results.append(www_moves_on(b, server.server_port))
                continue
            if name == "shortAddress":
                results.append(short_address(b, server.server_port))
                continue
            page = "app.html" if name == "headersApp" else "index.html"
            p = b.page("about:blank", 390, 844)
            p.call("Page.addScriptToEvaluateOnNewDocument", source=LISTEN)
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
            files = sorted(set(re.findall(r"https://(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com)/[^\s\"'<>]+?\.(?:js|css)(?=[\"'?])", (SITE / page).read_bytes().decode("utf-8"))))
            R["librariesAllowed"] = all(p.ev(load % json.dumps(f)) == "allowed" for f in files)
            R["otherFilesRefused"] = all(p.ev(load % json.dumps(f)) == "refused" for f in (
                "https://cdnjs.cloudflare.com/ajax/libs/jquery/3.7.1/jquery.min.js", "https://cdn.jsdelivr.net/npm/jquery@3.7.1/dist/jquery.min.js", "https://unpkg.com/jquery@3.7.1/dist/jquery.min.js", "https://example.com/x.js"))
            R["typedCodeRefused"] = p.ev(attack) is True
            results.append(report(name, R, p.errors)); p.close()
    finally:
        server.shutdown()
    return results


def wrong_address(b, port):
    """404.html, for an address that doesn't exist (v56): it fits every screen, is easy to read in light and dark, and leads back."""
    R, errors = {}, []
    for w, h in ((320, 640), (390, 844), (1280, 800)):
        for dark in (False, True):
            p = b.page("about:blank", w, h, dark=dark)
            p.call("Page.addScriptToEvaluateOnNewDocument", source=LISTEN)
            p.call("Page.navigate", url="http://127.0.0.1:%d/no/such-page" % port); p.wait_loaded()
            p.ev(READABLE + "; 1")
            size = "%s%d" % ("dark" if dark else "light", w)
            R[size] = p.ev("window.__readable(document.body)") == [] and p.ev(
                "document.querySelector('img').naturalWidth > 0 && window.__no.length === 0 && document.documentElement.scrollWidth <= document.documentElement.clientWidth && "
                "Array.from(document.querySelectorAll('h1, p, a')).every(function(e){ return e.getBoundingClientRect().right <= document.documentElement.clientWidth - 16; })") is True
            if w == 390 and not dark:
                R["says404"] = p.ev("fetch(location.href).then(function(r){ return r.status; })") == 404
                R["leadsBack"] = p.ev("Promise.all(['/', '/app.html'].map(function(a){ var e = document.querySelector('.go a[href=\"' + a + '\"]'); "
                                      "return e ? fetch(e.href).then(function(r){ return r.status; }) : 0; })).then(String)") == "200,200"
                R["easyToTap"] = p.ev("Array.from(document.querySelectorAll('a')).every(function(a){ return a.getBoundingClientRect().height >= 40; })") is True
            errors += p.errors; p.close()
    return report("wrongAddress", R, errors)


def short_address(b, port):
    """travelsaathi.site/install (v63), typed, from the code, or tapped in Instagram, which puts something behind it. What stood behind may
    come before the page's name or after it: the app opens the page all the same, with only the logo above."""
    R, errors = {}, []
    for name, more in (("typed", ""), ("fromInstagram", "?fbclid=IwZXh0bgNhZW0"), ("theOtherWay", "?fbclid=IwZXh0bgNhZW0&last")):
        p = b.page("about:blank", 390, 844)
        p.call("Page.addScriptToEvaluateOnNewDocument", source=LISTEN)
        p.call("Page.navigate", url="http://127.0.0.1:%d/install%s" % (port, more)); p.wait_loaded()
        there = ("location.pathname === '/app.html' && location.hash === '#install' && !!document.querySelector('.in-head h1') && getComputedStyle(document.body).visibility !== 'hidden' && "
                 "document.title.indexOf('Get the app') === 0 && document.querySelector('.top-end').offsetParent === null && window.__no.length === 0")
        for _ in range(40):
            if p.ev(there) is True:
                break
            time.sleep(0.2)
        R[name] = p.ev(there) is True
        if not R[name]:
            R[name + "Saw"] = p.ev("location.href + ' ' + document.title + ' ' + window.__no.join()")
        errors += p.errors; p.close()
    return report("shortAddress", R, errors)


class Line:
    """The app's page over a line that a check holds in its hand (v64). cuts: for each time the page is asked for, how much of it comes
    before the line goes silent, in bytes (0: no answer at all). Every time after these brings the whole page. go(n) lets the rest of the
    nth answer through. ends: the first one ends there, as if that were all. newer: from that answer on it's a newer version, with headers
    of its own. gone: from that one on the server can't be reached. worker: the site's service worker is there; without it a page never
    meets one."""
    PAGE = (SITE / "app.html").read_bytes()
    NEWER = PAGE.replace(b"PAGE.runs = true;", b"PAGE.runs = true; window.__newer = 1;")

    def __init__(self, *cuts, ends=False, newer=99, gone=99, worker=False):
        self.upto, self.ends, self.newer, self.gone, self.worker, self.asked = dict(enumerate(cuts)), ends, newer, gone, worker, []

    def go(self, n, upto=None):
        self.upto[n] = upto or len(self.NEWER)

    def answers(self, h, path):
        if path == "/sw.js" and not self.worker:
            h.send_error(404)
            return True
        if path != "/app.html":
            return False
        if "sw.js" in (h.headers.get("Referer") or ""):   # the worker fetches its copy: not the page's own question
            return False
        n = len(self.asked)
        self.asked.append(h.headers.get("Sec-Fetch-Mode"))
        if n >= self.gone:
            h.connection.shutdown(socket.SHUT_RDWR)
            return True
        page = self.NEWER if n >= self.newer else self.PAGE
        if page is self.NEWER:
            mark = lambda t: base64.b64encode(hashlib.sha256(INLINE.findall(t.decode("utf-8"))[-1].encode("utf-8")).digest()).decode()
            h.mark = (mark(self.PAGE), mark(page))
        sent, until = 0, time.time() + 60
        while sent < len(page) and time.time() < until:
            upto = min(self.upto.get(n, len(page)), len(page))
            if upto <= sent:
                time.sleep(0.01)
                continue
            if not sent:
                h.send_response(200)
                h.send_header("Content-Type", "text/html; charset=utf-8")
                h.send_header(*(("Connection", "close") if self.ends and not n else ("Content-Length", str(len(page)))))
                h.send_header("ETag", '"newer"' if page is self.NEWER else '"page"')
                h.end_headers()
            h.wfile.write(page[sent:upto])
            h.wfile.flush()
            sent = upto
            if self.ends and not n:
                h.close_connection = True
                return True
        return True


INLINE = re.compile(r"<script(?![^>]*(?:\bsrc=|ld\+json))[^>]*>(.*?)</script>", re.S)   # as in build.py
# In these checks a second passes when the check says so: 006-stuck-page is the only one that counts them. __starts: how often the app has
# started, __ready: how often the page was told that it's complete.
SECONDS = """(function(){ var real = window.setInterval; window.__starts = window.__ready = 0; window.__second = null;
document.addEventListener("DOMContentLoaded", function(){ window.__ready++; });
window.setInterval = function(f, ms){ if (ms === 1000){ window.__second = f; return -1; } if (ms === 60000) window.__starts++; return real.apply(window, arguments); }; })();"""
STUCK_IN = {"script": Line.PAGE.index(b'<script id="app">') + 150000, "markup": Line.PAGE.index(b"<main>") + 3000, "styles": Line.PAGE.index(b"<style>") + 50000}
APP_RUNS = "PAGE.runs === true && window.__starts === 1 && !!document.getElementById('signInTop') && document.querySelectorAll('body').length === 1 && !document.getElementById('stuck') && window.__no.length === 0"
LINE_SHOWS = "(function(){ var n = document.getElementById('stuck'); return !!n && !n.hidden && n.getBoundingClientRect().height > 0; })()"
DRAWN = "performance.getEntriesByName('first-contentful-paint').length === 1"


def stuck_checks(b, wanted):
    """The app's page gets stuck on its way (v64, 006-stuck-page), with the real security headers. A second passes only when a check says so,
    and a line brings only what it's told to: nothing here depends on how fast the computer is."""
    results = []

    def opened(line, hash_=""):
        p = b.page("about:blank", 390, 844)
        p.call("Network.enable")
        p.call("Network.setBlockedURLs", urls=["*://*.googleapis.com/*", "*://cdn.jsdelivr.net/*", "*://unpkg.com/*"])   # nothing may depend on them
        p.call("Page.addScriptToEvaluateOnNewDocument", source=LISTEN + SECONDS)
        p.server = as_vercel(line)
        p.address = "http://127.0.0.1:%d/app.html%s" % (p.server.server_port, hash_)
        p.call("Page.navigate", url=p.address)
        return p

    def until(p, js, ms=10000):
        end = time.time() + ms / 1000
        while time.time() < end:
            if (js() if callable(js) else p.ev(js)) is True:
                return True
            time.sleep(0.03)
        return False

    def arrived(p, place):
        """What was sent is on the page: it's there, and has stopped growing."""
        there = {"script": "!!document.getElementById('app')", "markup": "!!document.querySelector('main')", "styles": "!!document.querySelector('style')"}[place]
        until(p, there)
        size, same = 0, 0
        while same < 4:
            now = p.ev("document.documentElement.textContent.length")
            size, same = now, same + 1 if now == size else 0
            time.sleep(0.05)

    def seconds(p, ready, most=30):
        """Lets seconds pass, one by one, until something happens. Says how many it took."""
        for n in range(1, most + 1):
            p.ev("window.__second && window.__second(); 1")
            if until(p, ready, 150):
                return n
        return 0

    def closed(p):
        p.server.shutdown()
        bad = p.errors
        p.close()
        return bad

    if "stuckPage" in wanted:
        # in the script (then the page around it stays as it is), in the markup and in the styles. Later the old line wakes up: nothing starts twice
        R, errors = {}, []
        for place, cut in STUCK_IN.items():
            line = Line(cut)
            p = opened(line, "#find")
            arrived(p, place)
            p.ev("if (document.body) document.body.same = 1; 1")
            n = seconds(p, lambda: len(line.asked) == 2)
            R[place] = until(p, APP_RUNS) and n >= 5 and p.ev("location.hash") == "#find"   # one second of growth, four of silence
            R[place + "Drawn"] = until(p, DRAWN)
            R[place + "TellsWhoWaits"] = p.ev("window.__ready") == 1   # 005: on a slow line a visitor's font and library wait for the page
            if place == "script":
                R["staysAsItIs"] = p.ev("document.body.same") == 1
            line.go(0)
            R[place + "WakesUp"] = until(p, "document.readyState === 'complete'") and p.ev(APP_RUNS) is True and len(line.asked) == 2
            errors += closed(p)
            if not all(R.values()):   # whatever is wrong takes long to wait for: once is enough
                break
        else:   # an answer that ends too early leaves an empty page with half of the styles: both come anew
            p = opened(Line(STUCK_IN["styles"], ends=True))
            until(p, "document.readyState !== 'loading'")
            seconds(p, "PAGE.runs")
            full = Line.PAGE[Line.PAGE.index(b"<style>") + 7:Line.PAGE.index(b"</style>")].decode("utf-8")
            R["endsTooEarly"] = until(p, APP_RUNS) and p.ev("Array.from(document.querySelectorAll('style')).filter(function(s){ return s.textContent === %s; }).length" % json.dumps(full)) == 1
            errors += closed(p)
        results.append(report("stuckPage", R, errors))
    if "stuckLine" in wanted:
        # nothing answers any more: after ten seconds a line says so. The tap asks once more; and when the rest comes by itself, the line goes
        R, errors = {}, []
        big = "(function(){ var r = document.querySelector('#stuck button').getBoundingClientRect(), n = document.getElementById('stuck').getBoundingClientRect(); return r.width >= 40 && r.height >= 40 && n.top >= 0 && r.bottom < 250 && r.right <= innerWidth; })()"
        for place, how in (("script", "tap"), ("styles", "tap"), ("markup", "byItself")):
            line = Line(STUCK_IN[place], 0, gone=2 if how == "byItself" else 99)
            p = opened(line)
            arrived(p, place)
            n = seconds(p, LINE_SHOWS)
            R[place] = n >= 11 and len(line.asked) == 2 and "got stuck while loading" in (p.ev("document.getElementById('stuck').innerText") or "") and until(p, DRAWN)
            R[place + "EasyToTap"] = p.ev(big) is True
            if place != "styles":
                p.ev(READABLE + "; 1")
                faint = p.ev("window.__readable(document.getElementById('stuck'))")
                R[place + "Readable"] = faint == []
            if how == "tap":
                p.ev("document.querySelector('#stuck button').click(); 1")
                R[place + "Tap"] = until(p, APP_RUNS) and len(line.asked) == 3
            else:   # without a connection the tap changes nothing, and the button can be tapped again
                R["saysLoading"] = p.ev("(function(){ var b = document.querySelector('#stuck button'), w = b.offsetWidth; b.click(); return b.innerText + ' ' + b.disabled + ' ' + (b.offsetWidth - w); })()") == "Loading… true 0"
                R["tapAgain"] = until(p, "document.querySelector('#stuck button').innerText === 'Load it again' && !document.querySelector('#stuck button').disabled")
                line.go(0)
                until(p, "PAGE.runs")
                p.ev("window.__second(); 1")
                R[place + "ComesByItself"] = until(p, APP_RUNS)
            errors += closed(p)
            if not all(R.values()):
                break
        results.append(report("stuckLine", R, errors))
    if "stuckNewer" in wanted:
        # the second answer is a newer version, whose script may not run in this page: the page is loaded anew, at the same place
        line = Line(STUCK_IN["script"], newer=1)
        p = opened(line, "#start")
        arrived(p, "script")
        seconds(p, lambda: len(line.asked) >= 2)
        R = {"newerPage": until(p, "window.__newer === 1 && " + APP_RUNS), "samePlace": p.ev("location.hash") == "#start", "askedThreeTimes": line.asked == ["navigate", "cors", "navigate"]}
        results.append(report("stuckNewer", R, closed(p)))
    if "stuckBack" in wanted:
        # a phone that was here before: its worker has a page. A newer one gets stuck, and then there's no signal at all: the tap opens the page it has
        line = Line(worker=True)
        p = opened(line)
        until(p, "PAGE.runs")
        p.ev("navigator.serviceWorker.register('/sw.js').then(function(){ return 1; })")   # the app does that as soon as the database has answered
        R = {"keepsAPage": until(p, "!!navigator.serviceWorker.controller && caches.open('app').then(function(c){ return c.match('/app.html'); }).then(Boolean)")}
        line.upto, line.newer, line.gone = {1: STUCK_IN["script"]}, 1, 2
        p.call("Page.navigate", url="about:blank")
        p.call("Page.navigate", url=p.address)
        until(p, lambda: len(line.asked) == 2)
        arrived(p, "script")
        R["stuck"] = seconds(p, LINE_SHOWS) >= 11 and p.ev("PAGE.runs") is False
        p.ev("document.querySelector('#stuck button').click(); 1")
        R["opensThePageItHas"] = until(p, "window.__newer === undefined && " + APP_RUNS)
        results.append(report("stuckBack", R, closed(p)))
    if "slowPage" in wanted:
        # a slow line with pauses: whoever waits for the page doesn't make it slower still by asking for it again at every one of them
        here = "document.documentElement.textContent.length"
        line, R, said = Line(STUCK_IN["styles"], 0), {}, []
        p = opened(line)

        def pause(n):   # a second in which more has come, and n without
            arrived(p, "styles")
            for _ in range(n + 1):
                p.ev("window.__second(); 1")
                said.append(p.ev(LINE_SHOWS))
            until(p, lambda: len(line.asked) == 2, 150)   # it has asked by now, if it does
            before, sent = p.ev(here), line.upto[0]
            while p.ev(here) == before and sent < len(Line.PAGE) - 9000:   # Chrome puts a long script into the page in steps, up to two seconds apart
                sent += 500
                line.go(0, sent)
                time.sleep(0.05)
        pause(3)
        pause(3)
        R["leavesItAlone"] = len(line.asked) == 1
        pause(7)
        R["asksOnce"] = until(p, lambda: len(line.asked) == 2)   # on a slow computer the question takes a moment to get here
        pause(9)   # not clearly longer than seven
        R["learnsFromThat"] = len(line.asked) == 2 and not any(said)
        line.go(0)
        R["runs"] = until(p, APP_RUNS) and len(line.asked) == 2
        results.append(report("slowPage", R, closed(p)))
    return results


def www_moves_on(b, port):
    """www.travelsaathi.site shows the same site, but the browser keeps a separate sign-in for it (v56): whoever isn't signed in
    there moves on to the main address, to the same page. Someone who is stays, so nobody loses anything."""
    R, errors = {}, []
    www, main = "http://www.travelsaathi.site:%d" % port, "http://travelsaathi.site:%d" % port
    for name, page in (("app", "/app.html#find"), ("home", "/?from=poster#faq")):
        p = b.page(www + page, 390, 844); p.wait_loaded()
        R[name + "MovesOn"] = p.ev("location.href") == main + page
        p.call("Page.navigate", url=www + "/robots.txt"); p.wait_loaded()
        R[name + "Kept"] = p.ev("localStorage.setItem('sb-test-auth-token', '{}'); location.hostname") == "www.travelsaathi.site"
        p.call("Page.navigate", url=www + page); p.wait_loaded()
        R[name + "SignedInStays"] = p.ev("location.href") == www + page
        p.ev("localStorage.clear(); 1")
        errors += p.errors; p.close()
    return report("wwwMovesOn", R, errors)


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
    odd = [x for x in sys.argv[1:] if x.startswith("-") and x != "--shots"]
    if odd:   # a slip of the finger shouldn't start every check
        print(__doc__ if set(odd) <= {"--help", "-h"} else "test: no option %s (see --help)" % odd[0])
        return 0 if set(odd) <= {"--help", "-h"} else 2
    args = [x for x in sys.argv[1:] if not x.startswith("--")]
    part = next((x for x in args if re.fullmatch(r"\d+/\d+", x)), None)
    if part:
        args.remove(part)
        nth, parts = map(int, part.split("/"))
        if not 1 <= nth <= parts:
            print("test: there is no part " + part)
            return 2
    folder = pathlib.Path(tempfile.mkdtemp(prefix="ts-test-"))
    b, ok = None, []
    try:
        picked = lambda names: [n for n in names if not args or any(a.lower() in n.lower() for a in args)]
        kinds = [picked(make_test_copy(folder)), picked(make_live_copy(folder)), picked(HOME_CHECKS + HEADER_CHECKS + STUCK_CHECKS)]
        if part:   # every third check, for example, so that each part has its share of the long ones
            mine = sum(kinds, [])[nth - 1::parts]
            kinds = [[n for n in names if n in mine] for names in kinds]
        chosen, live, pages = kinds
        # no check ever reaches the real database, and travelsaathi.site is this computer
        b = Browser(["--host-resolver-rules=MAP *.supabase.co ~NOTFOUND,MAP www.travelsaathi.site 127.0.0.1,MAP travelsaathi.site 127.0.0.1"])
        for n in chosen:
            ok.append(run_check(b, (folder / "test.html").as_uri() + "?s=" + n + "#explore", n))
        if live:
            server = serve_live(folder)
            for n in live:
                ok.append(run_check(b, "http://127.0.0.1:%d/live.html?s=%s#explore" % (server.server_port, n), n))
            server.shutdown()
        ok += landing_checks(b, folder, pages)
        ok += header_checks(b, pages)
        ok += stuck_checks(b, pages)
        if "--shots" in sys.argv:
            screenshots(b, folder)
    finally:
        if b:
            b.close()
        shutil.rmtree(folder, ignore_errors=True)
    print()
    print(("ALL %d CHECKS PASSED" % len(ok) if all(ok) else "%d OF %d CHECKS FAILED" % (ok.count(False), len(ok))) + (" (part %s)" % part if part else ""))
    return 0 if all(ok) else 1


if __name__ == "__main__":
    try:
        code = main()
    except Exception:
        tell_github("tools/test.py stopped", traceback.format_exc()[-1500:])
        raise
    sys.exit(code)
