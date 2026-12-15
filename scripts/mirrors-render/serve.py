# Local bench for the LED mirror pictures: serves the pages, the shop photos (/src/), the site images (/img/), saves POSTs to out/.
import os, sys, http.server, socketserver, urllib.parse
ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "..", "..", "..", "tools-ext", "src-photos")   # the shop photos (outside the repository)
IMG = os.path.join(ROOT, "..", "..", "src", "assets", "img")
ROOMS = os.path.join(ROOT, "..", "..", "src", "assets", "exp", "rooms")   # the prepared room photos of the wall studio
OUT = os.path.join(ROOT, "out")
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, p):
        p = urllib.parse.unquote(urllib.parse.urlparse(p).path)
        if p.startswith("/src/"): return os.path.join(SRC, *p[5:].split("/"))
        if p.startswith("/img/"): return os.path.join(IMG, *p[5:].split("/"))
        if p.startswith("/rooms/"): return os.path.join(ROOMS, *p[7:].split("/"))
        return os.path.join(ROOT, *p.lstrip("/").split("/"))
    def end_headers(self):
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "credentialless")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()
    def do_POST(self):
        p = urllib.parse.unquote(urllib.parse.urlparse(self.path).path)
        if not p.startswith("/save/") or ".." in p: self.send_error(400); return
        dst = os.path.join(OUT, *p[6:].split("/")); os.makedirs(os.path.dirname(dst), exist_ok=True)
        n = int(self.headers.get("Content-Length", 0))
        with open(dst, "wb") as f: f.write(self.rfile.read(n))
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
    def log_message(self, *a): pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8791), H) as s: s.serve_forever()
