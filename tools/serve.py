# -*- coding: utf-8 -*-
"""Run Travel Saathi on your computer.

    py tools/serve.py              sample data, nothing real is touched: http://localhost:8000
    py tools/serve.py --live       the real site, talking to the real database (signing in needs a UPES email)
    py tools/serve.py --port 8080  another port

The two pages are rebuilt from src/app/ and src/landing/ on every reload, so your edits show straight away.
site/ itself isn't changed: run tools/build.py before you commit. Stop with Ctrl+C.
"""
import argparse, functools, http.server, json, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import build  # noqa: E402

PAGES = {"/": ("src/landing", "index.html"), "/index.html": ("src/landing", "index.html"), "/app.html": ("src/app", "app.html")}


class Handler(http.server.SimpleHTTPRequestHandler):
    live = False

    def do_GET(self):
        path = self.path.split("?")[0].split("#")[0]
        short = {r["source"]: r["destination"] for r in json.loads(build.read(build.RULES))["redirects"]}
        if path in short:                        # the short addresses, such as /install
            self.send_response(307)
            self.send_header("Location", short[path])
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        if path not in PAGES:
            return super().do_GET()          # pictures, icons, sw.js, manifest: straight from site/
        folder, name = PAGES[path]
        try:
            html = build.assemble(ROOT / folder)
        except SystemExit as e:
            self.send_error(500, str(e))
            return
        html = html.replace('<script defer src="/_vercel/insights/script.js"></script>', "")
        if name == "app.html" and not self.live:
            html = html.replace('LIVE_FALLBACK = "error";', 'LIVE_FALLBACK = "demo";')   # sample data: the real database isn't asked
        data = html.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def send_error(self, code, message=None, explain=None):
        if code != 404:
            return super().send_error(code, message, explain)
        data = (ROOT / "site" / "404.html").read_bytes()   # the page Vercel shows for an address that doesn't exist
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, fmt, *args):
        pass


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--live", action="store_true", help="use the real database instead of sample data")
    ap.add_argument("--port", type=int, default=8000)
    a = ap.parse_args()
    Handler.live = a.live
    server = http.server.ThreadingHTTPServer(("127.0.0.1", a.port), functools.partial(Handler, directory=str(ROOT / "site")))
    print("Travel Saathi is running %s:" % ("with the REAL database" if a.live else "with sample data"))
    print("  home page  http://localhost:%d/" % a.port)
    print("  app        http://localhost:%d/app.html" % a.port)
    print("  install    http://localhost:%d/install" % a.port)
    print("Stop with Ctrl+C.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
