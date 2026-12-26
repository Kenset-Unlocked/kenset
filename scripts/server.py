import http.server
import os
from functools import partial
from pathlib import Path

WEB_ROOT = Path(__file__).resolve().parents[1] / "web"
PORT = 8080

SECURITY_HEADERS = {
    'X-Frame-Options': 'SAMEORIGIN',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
    'Cache-Control': 'no-store, must-revalidate',
}

class CleanURLHandler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        local_path = super().translate_path(path)

        # Exact file exists — serve it
        if os.path.exists(local_path) and not os.path.isdir(local_path):
            return local_path

        base_name = os.path.basename(os.path.normpath(local_path)) or 'index'
        if base_name.endswith('.html'):
            base_name = base_name[:-5]

        # 1. Try appending .html at root level (e.g. /index → index.html)
        html_path = local_path + '.html'
        if os.path.exists(html_path):
            return html_path

        # 2. Try pages/<name>.html (e.g. /browse → pages/browse.html)
        pages_path = os.path.join(self.directory, 'pages', base_name + '.html')
        if os.path.exists(pages_path):
            return pages_path

        # 3. Directory — let standard handler take it
        if os.path.isdir(local_path):
            return local_path

        return local_path

    def end_headers(self):
        for header, value in SECURITY_HEADERS.items():
            self.send_header(header, value)
        super().end_headers()

    def log_message(self, format, *args):
        pass  # Suppress verbose logs

Handler = partial(CleanURLHandler, directory=str(WEB_ROOT))

class ReusableTCPServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True

with ReusableTCPServer(("127.0.0.1", PORT), Handler) as httpd:
    print(f"Serving at http://localhost:{PORT}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
