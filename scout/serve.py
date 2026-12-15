"""Serve a local, index-driven review. The static build is always fictional."""
import argparse
import json
import os
import webbrowser
from dataclasses import asdict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import BoundedSemaphore

from zstandard import ZstdError

from .importer import Review, load
from .period import in_period

PROJECT = Path(__file__).resolve().parents[1]
PAGE = PROJECT / 'web' / 'dist' / 'index.html'
DEFAULT_ROOT = PROJECT.parent / 'stl-hackathon-2026-grid-starter'
POLICY = ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
          "img-src data:; font-src data:; connect-src 'self'; base-uri 'none'; "
          "form-action 'none'; frame-ancestors 'none'")
INPUT_ERRORS = (OSError, ValueError, ZstdError, KeyError, TypeError, AttributeError, OverflowError)


def encode_review(review: Review):
    if review.source != 'local':
        raise ValueError('The review service requires a local source.')
    if not review.rounds:
        raise ValueError('No completed rounds for this team. Check the dataset and series.')
    return json.dumps(asdict(review), allow_nan=False).encode()


def selection_keys(body):
    query = json.loads(body)
    if not isinstance(query, dict) or set(query) != {'keys'}:
        raise ValueError
    keys = query['keys']
    if not (isinstance(keys, list) and 1 <= len(keys) <= 8
            and all(isinstance(k, str) and 0 < len(k) <= 128 for k in keys)
            and len(keys) == len(set(keys))):
        raise ValueError
    return keys


def make_server(review: Review | None, page: Path = PAGE, port: int = 8765, *, catalog=None) -> ThreadingHTTPServer:
    if not in_period():
        raise ValueError('Local review is closed. The fictional demo remains available.')
    if (review is None) == (catalog is None):
        raise ValueError('Choose a single local source.')
    meta = b'<head><meta name="roundnote-source" content="local">'
    payload = encode_review(review) if review is not None else None
    choices = None
    if catalog is not None:
        entries = catalog.entries()
        if not entries:
            raise ValueError('No completed games in the authorized indexes.')
        choices = json.dumps(dict(entries=entries, reference=catalog.reference_keys()), allow_nan=False).encode()
        meta += b'<meta name="roundnote-picker" content="enabled">'
    template = page.read_bytes()
    if b'<head>' not in template:
        raise ValueError('Rebuild the application to restore its source switch.')
    html = template.replace(b'<head>', meta, 1)
    slot = BoundedSemaphore(1)

    class Handler(BaseHTTPRequestHandler):
        server: ThreadingHTTPServer

        def log_message(self, *args):
            pass

        def send(self, status, body=b'', media='text/plain'):
            self.send_response(status)
            self.send_header('Content-Type', media + '; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Security-Policy', POLICY)
            self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.end_headers()
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def allowed(self):
            host = f'127.0.0.1:{self.server.server_port}'
            origin = self.headers.get('Origin')
            return (in_period() and self.headers.get_all('Host') == [host]
                    and (origin == 'http://' + host or (origin is None and self.command == 'GET'))
                    and self.headers.get('Sec-Fetch-Site') in (None, 'same-origin', 'none'))

        # noinspection PyPep8Naming
        def do_GET(self):
            if not self.allowed():
                return self.send(403)
            if self.path == '/':
                return self.send(200, html, 'text/html')
            if self.path == '/review.json' and payload is not None:
                return self.send(200, payload, 'application/json')
            if self.path == '/catalog.json' and choices is not None:
                return self.send(200, choices, 'application/json')
            return self.send(404)

        # noinspection PyPep8Naming
        def do_POST(self):
            if not self.allowed():
                return self.send(403)
            if self.path != '/selection.json' or catalog is None:
                return self.send(404)
            if self.headers.get_content_type() != 'application/json':
                return self.send(415)
            if 'Transfer-Encoding' in self.headers or len(self.headers.get_all('Content-Length', [])) != 1:
                return self.send(400)
            try:
                length = int(self.headers['Content-Length'])
                if not 0 < length <= 4096:
                    return self.send(413)
                self.connection.settimeout(10)
                keys = selection_keys(self.rfile.read(length))
            except (OSError, ValueError, RecursionError):
                return self.send(400)
            if not slot.acquire(blocking=False):
                return self.send(409)
            try:
                reply = encode_review(catalog.select(keys))
            except INPUT_ERRORS:
                return self.send(422)
            finally:
                slot.release()
            if not in_period():
                return self.send(403)
            return self.send(200, reply, 'application/json')

    return ThreadingHTTPServer(('127.0.0.1', port), Handler)


def serve(review: Review | None, port: int = 8765, launch: bool = True, *, catalog=None) -> None:
    with make_server(review, PAGE, port, catalog=catalog) as httpd:
        url = f'http://127.0.0.1:{httpd.server_port}/'
        print(f'Local review at {url}  Press Ctrl+C to stop.', flush=True)
        if launch:
            webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=os.environ.get('STL_DATA_DIR') or DEFAULT_ROOT)
    parser.add_argument('--team', help='Exact team name, used only with --series')
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--series', nargs='+', help='Choose specific indexed series instead of the picker.')
    group.add_argument('--reference', action='store_true', help='Open the original four-series review.')
    group.add_argument('--demo', action='store_true', help='Open the standalone fictional HTML without a server.')
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--no-browser', action='store_true')
    args = parser.parse_args()
    if not PAGE.is_file():
        parser.error('Run npm --prefix web run build first.')
    if args.team and not args.series:
        parser.error('Use --team with --series or select a team in the browser.')
    if not 0 <= args.port <= 65535:
        parser.error('Use a port between 0 and 65535.')
    if args.demo:
        if args.no_browser:
            print('Fictional preview ready in web/dist/index.html')
        else:
            webbrowser.open(PAGE.as_uri())
        return
    if os.environ.get('CI') or os.environ.get('GITHUB_ACTIONS'):
        parser.error('Local inputs are disabled in CI. Use --demo.')
    if not in_period():
        parser.error('The scheduled judging period has closed. Use --demo.')
    if not (args.root / 'val' / 'series.csv').is_file() or not (args.root / 'meta' / 'games.csv').is_file():
        parser.error('Missing indexes. Set STL_DATA_DIR to a separate authorized checkout containing both indexes.')
    try:
        if args.reference or args.series:
            serve(load(args.root, args.series, args.team or 'Cloud9 GC'), args.port, not args.no_browser)
        else:
            from .catalog import Catalog
            serve(None, args.port, not args.no_browser, catalog=Catalog(args.root))
    except INPUT_ERRORS:
        parser.error('Review unavailable. Check the external checkout, completed selections and local port.')


if __name__ == '__main__':
    main()
