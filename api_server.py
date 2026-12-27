#!/usr/bin/env python3
"""
Brew & Byte Cafe — API bridge
A tiny stdlib-only HTTP server that lets the static frontend read/write the
same three JSON files the console app (cafe_management.py) uses:
    menu_inventory.json
    customers.json
    sales.json

Run it in this folder (the folder that holds the three .json files):
    python api_server.py            # one command starts everything

It does two things on http://localhost:8100:
    /               -> the cafe website (index.html + css/ + js/, copied
                       into this folder)
    /api/data       -> {"menu": [...], "customers": [...], "sales": [...]}
    /api/push       <- body {"menu":?, "customers":?, "sales":?}
                       writes whichever collections are present,
                       atomically (write temp file, then replace).

No third-party packages are needed. The console app and this server share the
same files, so a sale made in the web UI shows up here (and in Excel export)
and vice-versa.
"""

import json
import os
import sys
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# collection name -> filename, mirroring the console app's StorageManager
FILES = {
    "menu": "menu_inventory.json",
    "customers": "customers.json",
    "sales": "sales.json",
}

PORT = 8100


def fpath(name):
    return os.path.join(BASE_DIR, FILES[name])


def read_collection(name):
    p = fpath(name)
    if not os.path.exists(p):
        return []
    try:
        with open(p, "r", encoding="utf-8") as fh:
            data = json.load(fh)
        return data if isinstance(data, list) else []
    except Exception as e:
        print(f"[api] warning: could not read {name}: {e}", file=sys.stderr)
        return []


def write_collection(name, data):
    """Atomic write: dump to a temp file in the same dir, then replace."""
    if not isinstance(data, list):
        raise ValueError(f"{name} must be a JSON list")
    p = fpath(name)
    fd, tmp = tempfile.mkstemp(dir=BASE_DIR, suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=4)
        os.replace(tmp, p)
    except Exception:
        if os.path.exists(tmp):
            os.remove(tmp)
        raise


class Handler(BaseHTTPRequestHandler):
    # ---- response helpers -------------------------------------------------
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, status, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self._cors()
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):  # keep the console quiet
        pass

    # ---- HTTP verbs -------------------------------------------------------
    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path.rstrip("/").split("?")[0] == "/api/data":
            try:
                payload = {
                    "menu": read_collection("menu"),
                    "customers": read_collection("customers"),
                    "sales": read_collection("sales"),
                }
                self._json(200, payload)
            except Exception as e:
                self._json(500, {"error": str(e)})
            return
        self.serve_static()

    def serve_static(self):
        import urllib.parse
        path = urllib.parse.unquote(self.path.split("?")[0])
        if path in ("/", ""):
            path = "/index.html"
        # resolve and make sure the request stays inside BASE_DIR
        candidate = os.path.normpath(os.path.join(BASE_DIR, "." + path))
        if not candidate.startswith(BASE_DIR + os.sep) and candidate != BASE_DIR:
            self._json(403, {"error": "forbidden"})
            return
        if os.path.isdir(candidate):
            candidate = os.path.join(candidate, "index.html")
        if not os.path.isfile(candidate):
            self._json(404, {"error": "not found"})
            return
        ctype = {
            ".html": "text/html; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".js": "text/javascript; charset=utf-8",
            ".json": "application/json",
            ".svg": "image/svg+xml",
            ".png": "image/png",
            ".ico": "image/x-icon",
        }.get(os.path.splitext(candidate)[1].lower(), "application/octet-stream")
        with open(candidate, "rb") as fh:
            body = fh.read()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path.rstrip("/").split("?")[0] != "/api/push":
            self._json(404, {"error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length", 0))
            raw = self.rfile.read(length) if length else b"{}"
            body = json.loads(raw.decode("utf-8") or "{}")
        except Exception as e:
            self._json(400, {"error": f"bad JSON body: {e}"})
            return
        if not isinstance(body, dict):
            self._json(400, {"error": "body must be a JSON object"})
            return
        wrote = []
        try:
            for key, val in body.items():
                if key not in FILES:
                    continue
                write_collection(key, val)
                wrote.append(key)
            self._json(200, {"ok": True, "written": wrote})
        except Exception as e:
            self._json(500, {"error": str(e)})


def main():
    for name in FILES:
        p = fpath(name)
        if not os.path.exists(p):
            write_collection(name, [])
            print(f"[api] created empty {FILES[name]}")
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print(f"[api] serving cafe data from: {BASE_DIR}")
    print(f"[api] open http://localhost:{PORT}  (the cafe website)")
    print(f"      (the raw API is at http://localhost:{PORT}/api/data)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[api] stopped")


if __name__ == "__main__":
    main()
