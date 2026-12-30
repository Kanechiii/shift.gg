"""Serve a local, index-driven review. The static build is always fictional."""
import argparse
import errno
import json
import os
import socket
import sys
import webbrowser
from functools import cache
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import BoundedSemaphore
from time import monotonic

from jsonschema import Draft7Validator, validators
from zstandard import ZstdError

from .catalog import BATCH_LIMIT, Catalog
from .importer import ISSUES, MAX_SAFE_INTEGER, ROSTER, Diagnostic, Review, load
from .period import in_period
from .places import MAX_BYTES as MAX_PLACES_BYTES, Places, default_path

PROJECT = Path(__file__).resolve().parents[1]
PAGE = PROJECT / 'web' / 'dist' / 'index.html'
DEFAULT_ROOT = PROJECT.parent / 'stl-hackathon-2026-grid-starter'
POLICY = ("default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
          "img-src data:; font-src data:; connect-src 'self'; base-uri 'none'; "
          "form-action 'none'; frame-ancestors 'none'")
INPUT_ERRORS = (OSError, ValueError, ZstdError, KeyError, TypeError, AttributeError, OverflowError)
MAX_SELECTION_BYTES = 4096
MAX_DISCARD_BYTES = 64 * 1024
DISCARD_SECONDS = 0.5


def _prepare_schema(schema):
    """Prepare inline child validators once. Never retain payloads or validation results."""
    # Restrict the shortcut to the current inline vocabulary. References, tuple
    # items and other future keywords need the library's normal resolution.
    keywords = {'type', 'enum', 'minimum', 'minLength', 'minItems', 'maxItems', 'required',
                'properties', 'additionalProperties', 'items', 'description'}
    pending = [schema]
    nodes = []
    while pending:
        rule = pending.pop()
        if (not isinstance(rule, dict) or not rule.keys() <= keywords
                or not isinstance(rule.get('additionalProperties', True), bool)):
            return Draft7Validator(schema)
        nodes.append(rule)
        pending.extend(rule.get('properties', {}).values())
        if 'items' in rule:
            pending.append(rule['items'])

    # Only replace descent through properties and homogeneous arrays. Draft 7
    # still checks every constraint, including required and additional fields.
    def properties(validator, fields, value, _schema):
        if validator.is_type(value, 'object'):
            for name, child in fields.items():
                if name in value:
                    yield from prepared[id(child)].iter_errors(value[name])

    def items(validator, child, value, _schema):
        if validator.is_type(value, 'array'):
            check = prepared[id(child)].iter_errors
            for item in value:
                yield from check(item)

    # Each validator holds its schema node, keeping that identity stable.
    inline = validators.extend(Draft7Validator, {'properties': properties, 'items': items})
    prepared = {id(rule): inline(rule) for rule in nodes}
    return prepared[id(schema)]


@cache
def review_schema():
    schema = json.loads((PROJECT / 'schema' / 'review.json').read_text(encoding='utf-8'))
    # Both arrays use exactly the same round contract. Inline this single local
    # alias before preparing validators, leaving any other references to Draft 7.
    fields = schema['properties']
    if fields.get('opponents') == {'$ref': '#/properties/rounds'}:
        fields['opponents'] = fields['rounds']
    return _prepare_schema(schema)


def encode_review(review: Review) -> bytes:
    if review.source != 'local':
        raise ValueError('The review service requires a local source.')
    if not review.rounds:
        raise ValueError('No completed rounds for this team. Check the dataset and series.')
    payload: dict[str, object] = dict(source=review.source, rounds=review.rounds, warnings=review.warnings)
    if review.opponents:
        payload['opponents'] = review.opponents
    if review.floors:
        payload['floors'] = review.floors
    # Schema exceptions include the offending values. Never surface those details.
    if not review_schema().is_valid(payload):
        raise ValueError('Invalid review structure.')
    if not set(review.warnings).issubset(Diagnostic):
        raise ValueError('Invalid review warning.')
    _check_floors(review)
    paired = bool(review.opponents)
    if paired and len(review.opponents) != len(review.rounds):
        raise ValueError('Incomplete game perspectives.')
    _check_rows(review.rounds, paired)
    if len({(r['teamId'], r['patch']) for r in review.rounds}) != 1:
        raise ValueError('Ambiguous review selection.')
    if paired:
        _check_rows(review.opponents, True)
        keys = {r['key'] for r in review.rounds}
        for home, away in zip(review.rounds, review.opponents, strict=True):
            if (away['key'] in keys or home['teamId'] == away['teamId'] or home['side'] == away['side']
                    or home.get('session', 1) != away.get('session', 1)
                    or any(home.get(k) != away.get(k) for k in
                           ('match', 'game', 'number', 'patch', 'map', 'date', 'startedAt'))
                    or (home.get('won') is None) != (away.get('won') is None)
                    or home.get('won') is not None and home['won'] == away['won']):
                raise ValueError('Conflicting game perspectives.')
    return json.dumps(payload, allow_nan=False, separators=(',', ':')).encode()


def _check_floors(review: Review):
    maps = [floor['map'] for floor in review.floors]
    if (len(set(maps)) != len(maps) or not set(maps) <= {row['map'] for row in review.rounds}
            or any(len(floor['cells']) % 2 for floor in review.floors)):
        raise ValueError('Invalid map outline.')


def _check_operator(row: dict):
    agents = row['agents']
    holders = row.get('holders')
    if isinstance(holders, list):
        distinct = len({name for name in holders if name in agents})
        if distinct != len(holders) or bool(holders) != (row['inventory'] == 'with'):
            raise ValueError('Conflicting Operator holders.')
    shots = row.get('shots')
    if isinstance(shots, list) and any(shot['agent'] not in agents for shot in shots):
        raise ValueError('Ambiguous elimination evidence.')


def _check_rows(rows: list[dict], paired: bool):
    keys = set()
    numbers = set()
    labels = {}
    for row in rows:
        if row['issue'] not in ISSUES:
            raise ValueError('Invalid round diagnostic.')
        if row['side'] == 'defender' and row.get('planted') is not None:
            raise ValueError('Unexpected objective on defense.')
        # The dashboard counts one observation per agent and ability in a round.
        abilities = {(cast['agent'], cast['ability']) for cast in row['casts']}
        if len(abilities) != len(row['casts']) or any(agent not in row['agents'] for agent, _ in abilities):
            raise ValueError('Ambiguous cast evidence.')
        _check_operator(row)
        session = row.get('session', 1)
        if max(session, row['number'], row.get('loadout') or 0) > MAX_SAFE_INTEGER:
            raise ValueError('Integer outside the supported range.')
        game = row['match'], session, row['game']
        label = row['map'], row['date'], row.get('startedAt'), row['teamId'], row['team']
        if paired:
            agents = [name.strip().casefold() for name in row['agents']]
            if (agents and (len(agents) != 5 or len(set(agents)) != 5 or '' in agents)
                    or not agents and ROSTER not in row['issue']):
                raise ValueError('Invalid game lineup.')
            label += (tuple(agents),)
        if labels.setdefault(game, label) != label:
            raise ValueError('Inconsistent game metadata.')
        keys.add(row['key'])
        numbers.add((game, row['number']))
    if len(keys) != len(rows) or len(numbers) != len(keys):
        raise ValueError('Ambiguous review selection.')


def encode_catalog(catalog: Catalog) -> bytes:
    entries = catalog.entries()
    if not entries:
        raise ValueError('No completed games in the authorized indexes.')
    fields = {'key', 'event', 'teamId', 'team', 'date', 'patch'}
    keys = set()
    for item in entries:
        if (not isinstance(item, dict) or set(item) != fields | {'maps', 'stage'}
                or not all(isinstance(item[k], str) and item[k] for k in fields)
                or not isinstance(item['stage'], str) or not isinstance(item['maps'], list)
                or not item['maps'] or not all(isinstance(m, str) and m for m in item['maps'])
                or item['key'] in keys):
            raise ValueError('Invalid index entry.')
        keys.add(item['key'])
    reference = catalog.reference_keys()
    if (not isinstance(reference, list) or len(reference) > BATCH_LIMIT
            or not all(isinstance(k, str) and k in keys for k in reference)
            or len(set(reference)) != len(reference)):
        raise ValueError('Invalid reference selection.')
    return json.dumps(dict(entries=entries, reference=reference), allow_nan=False).encode()


def selection_keys(body):
    def unique_fields(pairs):
        fields = dict(pairs)
        if len(fields) != len(pairs):
            raise ValueError
        return fields

    query = json.loads(body, object_pairs_hook=unique_fields)
    if not isinstance(query, dict) or set(query) != {'keys'}:
        raise ValueError
    keys = query['keys']
    if not (isinstance(keys, list) and 1 <= len(keys) <= BATCH_LIMIT
            and all(isinstance(k, str) and 0 < len(k) <= 128 for k in keys)
            and len(keys) == len(set(keys))):
        raise ValueError
    return keys


def selection_payload(catalog, keys: list[str]) -> bytes:
    """Translate provider failures to fixed messages before returning to HTTP handling."""
    try:
        return encode_review(catalog.select(keys))
    except INPUT_ERRORS:
        raise ValueError('Invalid review selection.') from None
    except Exception:
        # Provider exceptions may include local paths, identifiers or records.
        raise RuntimeError('Review unavailable.') from None


def _loopback_origin(port: int) -> str:
    return f'http://127.0.0.1:{port}'


class _LocalServer(ThreadingHTTPServer):
    # Address reuse lets two Windows processes answer on one port, so a second
    # launch could show another sample. Elsewhere, it only permits quick restarts.
    allow_reuse_address = os.name != 'nt'
    allow_reuse_port = False

    def handle_error(self, request, client_address):
        # The default handler prints a traceback with local paths and values.
        print('Local request failed.', file=sys.stderr)


def make_server(review: Review | None, page: Path = PAGE, port: int = 8765, *, catalog=None,
                places: Places | None = None) -> ThreadingHTTPServer:
    if not in_period():
        raise ValueError('Local review is closed. The fictional demo remains available.')
    if (review is None) == (catalog is None):
        raise ValueError('Choose a single local source.')
    meta = b'<head><meta name="shift-gg-source" content="local">'
    payload = encode_review(review) if review is not None else None
    choices = None
    if catalog is not None:
        choices = encode_catalog(catalog)
        meta += b'<meta name="shift-gg-picker" content="enabled">'
    template = page.read_bytes()
    # Reject a stale HTML bundle before it can silently display the fictional source.
    if b'<head>' not in template or b'<meta name="shift-gg-build" content="2"' not in template:
        raise ValueError('Rebuild the application to support paired local lineups.')
    html = template.replace(b'<head>', meta, 1)
    slot = BoundedSemaphore(1)
    names = places or Places()

    class Handler(BaseHTTPRequestHandler):
        timeout = 10  # Socket inactivity limit, including the request line and headers.

        def log_message(self, *_args: object, **_kwargs: object) -> None:
            """Never emit local request text, even through the standard logging hook."""

        def handle(self):
            try:
                super().handle()
            except ConnectionError:
                # A disconnect can interrupt the request, headers or body. Do
                # not retry a partial response or log a traceback with local paths.
                self.close_connection = True

        def send(self, status, body=b'', media='text/plain') -> None:
            self.send_response(status)
            self.send_header('Content-Type', media + '; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Security-Policy', POLICY)
            self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
            self.send_header('Referrer-Policy', 'no-referrer')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.end_headers()
            self.wfile.write(body)

        def send_error(self, code, message=None, explain=None) -> None:
            # The standard HTML response can include the original request text.
            self.close_connection = True
            if self.command == 'POST':
                self.reject_post(code)
            else:
                self.send(code)

        def reject_post(self, status) -> None:
            # Closing with unread bytes can reset a Windows connection. Send the
            # rejection first, even when the client is waiting for 100 Continue.
            self.close_connection = True
            self.send(status)
            try:
                self.connection.shutdown(socket.SHUT_WR)
                # Buffered bytes have already left the socket. Discard only what
                # is still arriving, without relying on the rejected headers.
                deadline = monotonic() + DISCARD_SECONDS
                remaining = MAX_DISCARD_BYTES
                while remaining:
                    wait = deadline - monotonic()
                    if wait <= 0:
                        break
                    self.connection.settimeout(wait)
                    chunk = self.connection.recv(min(remaining, 8192))
                    if not chunk:
                        break
                    remaining -= len(chunk)
            except OSError:
                pass  # The peer closed or the discard deadline expired.

        def allowed(self):
            if not isinstance(self.server, ThreadingHTTPServer):
                return False
            host = f'127.0.0.1:{self.server.server_port}'
            origins = self.headers.get_all('Origin', [])
            sites = self.headers.get_all('Sec-Fetch-Site', [])
            # Browsers may navigate to the app. Only fetches need private JSON.
            if self.path != '/' and (sites == ['none'] or
                                     self.headers.get_all('Sec-Fetch-Dest', []) not in ([], ['empty'])):
                return False
            return (in_period() and self.headers.get_all('Host') == [host]
                    and (origins == [_loopback_origin(self.server.server_port)] or (not origins and self.command == 'GET'))
                    and sites in ([], ['same-origin'], ['none']))

        # noinspection PyPep8Naming
        def do_GET(self) -> None:
            if not self.allowed():
                self.send(403)
            elif self.path == '/':
                self.send(200, html, 'text/html')
            elif self.path == '/review.json' and payload is not None:
                self.send(200, payload, 'application/json')
            elif self.path == '/catalog.json' and choices is not None:
                self.send(200, choices, 'application/json')
            elif self.path == '/places.json':
                self.send(200, names.encode(), 'application/json')
            else:
                self.send(404)

        def read_body(self, limit: int) -> bytes | None:
            """Read one bounded JSON body. Answers the request itself when the headers are unusable."""
            if (len(self.headers.get_all('Content-Type', [])) != 1
                    or self.headers.get_content_type() != 'application/json'):
                self.reject_post(415)
                return None
            lengths = self.headers.get_all('Content-Length', [])
            if 'Transfer-Encoding' in self.headers or len(lengths) != 1:
                self.reject_post(400)
                return None
            raw = lengths[0].strip(' \t')
            if not raw.isascii() or not raw.isdigit():
                self.reject_post(400)
                return None
            # Bound the conversion before int() sees a potentially very long header.
            digits = raw.lstrip('0')
            if not digits or len(digits) > len(str(limit)):
                self.reject_post(413)
                return None
            length = int(digits)
            if length > limit:
                self.reject_post(413)
                return None
            try:
                body = self.rfile.read(length)
            except OSError:
                self.reject_post(400)
                return None
            if len(body) != length:
                self.reject_post(400)
                return None
            return body

        def save_places(self) -> None:
            body = self.read_body(MAX_PLACES_BYTES)
            if body is None:
                return
            try:
                reply = names.replace(body)
            except (ValueError, RecursionError):
                self.send(400)
                return
            except OSError:
                self.send(500)
                return
            self.send(200, reply, 'application/json')

        # noinspection PyPep8Naming
        def do_POST(self) -> None:
            if not self.allowed():
                self.reject_post(403)
                return
            if self.path == '/places.json':
                self.save_places()
                return
            if self.path != '/selection.json' or catalog is None:
                self.reject_post(404)
                return
            body = self.read_body(MAX_SELECTION_BYTES)
            if body is None:
                return
            try:
                keys = selection_keys(body)
            except (ValueError, RecursionError):
                self.send(400)
                return
            if not slot.acquire(blocking=False):
                self.send(409)
                return
            try:
                try:
                    reply = selection_payload(catalog, keys)
                finally:
                    # A client can retry as soon as it receives the error headers.
                    slot.release()
            except ValueError:
                self.send(422 if in_period() else 403)
                return
            except RuntimeError:
                self.send(500)
                return
            if not in_period():
                self.send(403)
                return
            self.send(200, reply, 'application/json')

    return _LocalServer(('127.0.0.1', port), Handler)


def serve(review: Review | None, port: int = 8765, launch: bool = True, *, catalog=None) -> None:
    with make_server(review, PAGE, port, catalog=catalog, places=Places(default_path())) as httpd:
        url = _loopback_origin(httpd.server_port) + '/'
        print(f'Local review at {url}  Press Ctrl+C to stop.', flush=True)
        if launch:
            webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False, exit_on_error=False)
    parser.add_argument('--root', type=Path, default=os.environ.get('STL_DATA_DIR') or DEFAULT_ROOT)
    parser.add_argument('--team', help='Exact team name, used only with --series')
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--series', nargs='+', help='Choose specific indexed series instead of the picker.')
    group.add_argument('--reference', action='store_true', help='Open the original four-series review.')
    group.add_argument('--demo', action='store_true', help='Open the standalone fictional HTML without a server.')
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--no-browser', action='store_true')
    try:
        args, extra = parser.parse_known_args()
    except argparse.ArgumentError:
        return parser.error('Invalid option or value. See --help.')
    if extra:
        parser.error('Unexpected arguments. See --help.')
    if not PAGE.is_file():
        parser.error('Run npm --prefix web run build first.')
    if args.team and not args.series:
        parser.error('Use --team with --series or select a team in the browser.')
    if not 0 <= args.port <= 65535:
        parser.error('Use a port between 0 and 65535.')
    if args.demo:
        from .demo import verify
        try:
            verify(PAGE)
        except INPUT_ERRORS:
            parser.error('Demo data and build disagree. Check the fictional fixtures and rebuild the web app.')
        if args.no_browser:
            print('Fictional preview ready in web/dist/index.html')
        else:
            webbrowser.open(PAGE.as_uri())
        return
    if 'CI' in os.environ or 'GITHUB_ACTIONS' in os.environ:
        parser.error('Local inputs are disabled in CI. Use --demo.')
    if not in_period():
        parser.error('The scheduled judging period has closed. Use --demo.')
    try:
        if not args.root.is_absolute() or args.root.resolve().is_relative_to(PROJECT):
            parser.error('Use an absolute path to a separate authorized checkout.')
        if not (args.root / 'val' / 'series.csv').is_file() or not (args.root / 'meta' / 'games.csv').is_file():
            parser.error('Missing indexes. Set STL_DATA_DIR to a separate authorized checkout containing both indexes.')
        if args.reference or args.series:
            serve(load(args.root, args.series, args.team or 'Cloud9 GC'), args.port, not args.no_browser)
        else:
            serve(None, args.port, not args.no_browser, catalog=Catalog(args.root))
    except INPUT_ERRORS + (RuntimeError,) as error:
        if isinstance(error, OSError) and error.errno == errno.EADDRINUSE:
            parser.error(f'Port {args.port} is already in use. Close the other review or choose another --port.')
        parser.error('Review unavailable. Check the external checkout, completed selections and local port.')


if __name__ == '__main__':
    main()
