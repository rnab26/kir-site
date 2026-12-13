# Local test server: serves the harness + the site's prepared rooms, saves results POSTed by the page.
import os, sys, http.server, socketserver, urllib.parse
ROOT = os.path.dirname(os.path.abspath(__file__))
ROOMS = os.path.join(ROOT, "..", "..", "src", "assets", "exp", "rooms")
OUT = os.path.join(ROOT, "out")

class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, p):
        p = urllib.parse.unquote(urllib.parse.urlparse(p).path)
        if p.startswith("/rooms/"):
            return os.path.join(ROOMS, *p[len("/rooms/"):].split("/"))
        return os.path.join(ROOT, *p.lstrip("/").split("/"))
    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "credentialless")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()
    def do_POST(self):
        p = urllib.parse.unquote(urllib.parse.urlparse(self.path).path)
        if not p.startswith("/save/") or ".." in p:
            self.send_error(400); return
        dst = os.path.join(OUT, *p[len("/save/"):].split("/"))
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        n = int(self.headers.get("Content-Length", 0))
        with open(dst, "wb") as f: f.write(self.rfile.read(n))
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
    def log_message(self, *a): pass

socketserver.ThreadingTCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8790), H) as s:
    s.serve_forever()
