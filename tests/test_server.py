import json
import socket
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection, HTTPResponse, IncompleteRead
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Event, Thread
from unittest import mock

import pytest

from scout.importer import Review
from scout.serve import encode_review, make_server
from tests.test_importer import game_row, write_indexes


BUILD_HEAD = '<head><meta name="shift-gg-build" content="2"></head>'


def example_cast(*, agent='Vesper', second=0, point=None):
    return dict(agent=agent, ability='Echo', point=[1.5, -2] if point is None else point, second=second)


def example(key='chosen', *, casts=None, planted=None):
    return dict(key=key, team='Comets', teamId='a', match='sample', session=1, game='g',
                map='North', date='2026-01-01', patch='A', side='defender', number=1,
                agents=['Vesper'], inventory='unknown', casts=[example_cast()] if casts is None else casts, issue='',
                won=None, planted=planted, loadout=0)


def loopback_address(service: ThreadingHTTPServer) -> tuple[str, int]:
    """Check the actual IPv4 endpoint before opening a test connection."""
    address = service.server_address
    assert len(address) == 2
    host, port = address
    assert isinstance(host, str) and host == '127.0.0.1'
    assert isinstance(port, int) and 0 < port <= 65535
    return host, port


@pytest.fixture()
def server(tmp_path):
    page = tmp_path / 'index.html'
    page.write_text(f'<html>{BUILD_HEAD}<body>Fiction</body></html>', encoding='utf-8')
    with make_server(Review(rounds=[example('sensitive-record')]), page, 0) as httpd:
        addr = loopback_address(httpd)
        worker = Thread(target=httpd.serve_forever, args=(0.02,), daemon=True)
        worker.start()
        try:
            yield addr
        finally:
            httpd.shutdown()
            worker.join()


def fetch(server, route, **headers):
    client = HTTPConnection(*server, timeout=3)
    try:
        client.request('GET', route, headers=headers)
        response = client.getresponse()
        return response.status, response.headers, response.read().decode()
    finally:
        client.close()


def test_local_mode_injects_only_source_switch(server):
    code, headers, body = fetch(server, '/')
    assert code == 200 and 'name="shift-gg-source" content="local"' in body
    assert 'sensitive-record' not in body
    assert "connect-src 'self'" in headers['Content-Security-Policy']
    code, headers, body = fetch(server, '/review.json')
    assert code == 200 and json.loads(body)['source'] == "local"
    assert json.loads(body)['rounds'][0]['key'] == 'sensitive-record'
    assert 'no-store' in headers['Cache-Control']
    assert 'Access-Control-Allow-Origin' not in headers


def test_local_files_never_served(server):
    for route in ['/../scout/importer.py', '/val', '/.env', '/review.json?test']:
        assert fetch(server, route)[0] == 404
    assert fetch(server, '/review.json', Host='example.com')[0] == 403
    assert fetch(server, '/review.json', Origin='https://example.com')[0] == 403
    assert fetch(server, '/review.json', **{'Sec-Fetch-Site': 'cross-site'})[0] == 403


def test_no_silent_fallback(tmp_path):
    with pytest.raises(ValueError, match='rounds'):
        make_server(Review(), tmp_path / 'absent.html', 0)
    with pytest.raises(ValueError, match='local'):
        make_server(Review(source='synthetic', rounds=[{}]), tmp_path / 'absent.html', 0)
    with pytest.raises(FileNotFoundError):
        make_server(Review(rounds=[example()]), tmp_path / 'absent.html', 0)


class FixtureCatalog:
    def __init__(self, rows=None):
        self.calls = []
        self.rows = rows

    def entries(self):
        if self.rows is not None:
            return self.rows
        return [dict(key="choice-1", teamId="a", event="Fictional Cup", team="Comets",
                     patch="A", stage="Pool", date="2026-01-01", maps=["North"])]

    @staticmethod
    def reference_keys():
        return ["choice-1"]

    def select(self, keys):
        self.calls.append(keys)
        if keys != ["choice-1"]:
            raise ValueError("local details must not escape")
        return Review(rounds=[example()])


@pytest.fixture
def picker_service(tmp_path):
    page = tmp_path / 'index.html'
    page.write_text(f'<html>{BUILD_HEAD}<body>UI</body></html>', encoding='utf-8')
    catalog = FixtureCatalog()
    with make_server(None, page, 0, catalog=catalog) as service:
        worker = Thread(target=service.serve_forever, args=(0.02,), daemon=True)
        worker.start()
        try:
            yield service, catalog
        finally:
            service.shutdown()
            worker.join()


def request_handler(service) -> type[BaseHTTPRequestHandler]:
    handler = service.RequestHandlerClass
    assert isinstance(handler, type) and issubclass(handler, BaseHTTPRequestHandler)
    return handler


@pytest.fixture
def picker(picker_service):
    service, catalog = picker_service
    return loopback_address(service), catalog


def host_port(address: tuple[str, int]) -> str:
    host, port = address
    return f'{host}:{port:d}'


def origin(address: tuple[str, int]) -> str:
    host, port = address
    assert host == '127.0.0.1'
    return f'http://127.0.0.1:{port:d}'


def post(addr, body, route='/selection.json', **headers):
    default = {'Content-Type': 'application/json', 'Origin': origin(addr)}
    client = HTTPConnection(*addr, timeout=3)
    try:
        client.request('POST', route, body=body, headers=default | headers)
        response = client.getresponse()
        assert response.headers.get("Cache-Control") == "no-store"
        return response.status, response.read().decode()
    finally:
        client.close()


def test_index_only_until_deliberate_selection(picker):
    addr, catalog = picker
    assert 'name="shift-gg-picker"' in fetch(addr, '/')[2]
    assert fetch(addr, '/review.json')[0] == 404
    result = json.loads(fetch(addr, '/catalog.json')[2])
    assert result == {'entries': catalog.entries(), 'reference': ['choice-1']}
    assert not catalog.calls
    code, payload = post(addr, '{"keys":["choice-1"]}')
    assert code == 200 and json.loads(payload)['rounds'][0]['key'] == 'chosen'
    assert catalog.calls == [['choice-1']]
    assert 'chosen' not in fetch(addr, '/')[2]


def test_invalid_selections_do_not_touch_feeds(picker):
    addr, catalog = picker
    body = '{"keys":["choice-1"]}'
    assert post(addr, body, Origin='https://example.org')[0] == 403
    assert post(addr, body, Host='example.org')[0] == 403
    assert post(addr, body, **{'Content-Type': 'text/plain'})[0] == 415
    assert post(addr, body, route='/data')[0] == 404
    assert post(addr, 'x' * 4097)[0] == 413
    for bad in ['bad', 'null', '{}', '{"keys":[]}', '{"keys":[0]}', '{"keys":["a","a"]}',
                '{"keys":["a"],"root":"other"}', json.dumps({'keys': list('123456789')})]:
        assert post(addr, bad)[0] == 400
    assert not catalog.calls
    code, payload = post(addr, '{"keys":["bad"]}')
    assert code == 422 and "local details" not in payload


@pytest.mark.parametrize('length, status', [
    ('+21', 400), ('2_1', 400), ('-1', 400), ('21, 21', 400), ('', 400),
    ('0', 413), ('4097', 413), ('9' * 5000, 413),
], ids=['signed', 'separator', 'negative', 'combined', 'empty', 'zero', 'oversize', 'many-digits'])
def test_invalid_length_never_selects_a_sample(picker, length, status):
    addr, catalog = picker
    assert post(addr, '{"keys":["choice-1"]}', **{'Content-Length': length}) == (status, '')
    assert not catalog.calls


def test_selection_size_boundary_and_leading_zeroes(picker):
    addr, catalog = picker
    body = '{"keys":["choice-1"]}'.ljust(4096)
    assert post(addr, body, **{'Content-Length': '0' * 5000 + '4096'})[0] == 200
    assert catalog.calls == [['choice-1']]


def test_rejection_arrives_before_late_body_and_drains_it(picker, monkeypatch):
    addr, catalog = picker
    received = Event()
    recv = socket.socket.recv

    def observe(sock, size, *args):
        chunk = recv(sock, size, *args)
        if chunk and sock.getsockname() == addr:
            received.set()
        return chunk

    monkeypatch.setattr(socket.socket, recv.__name__, observe)
    with socket.create_connection(addr, timeout=3) as client:
        # The client waits for a decision before sending any payload.
        client.sendall(b'POST /selection.json HTTP/1.1\r\nHost: example.org\r\n'
                       b'Content-Length: 3\r\nExpect: 100-continue\r\n\r\n')
        with HTTPResponse(client) as response:
            response.begin()
            assert response.status == 403 and response.read() == b''
            assert response.headers['Cache-Control'] == 'no-store'
        assert client.recv(1) == b''
        client.sendall(b'abc')
        assert received.wait(2)
    assert not catalog.calls


def test_repeated_rejections_keep_their_status_and_allow_retry(picker):
    addr, catalog = picker
    body = '{"keys":["choice-1"]}'
    for _ in range(25):
        assert post(addr, body, Origin='https://example.org') == (403, '')
        assert post(addr, body, **{'Content-Type': 'text/plain'}) == (415, '')
        assert post(addr, body, route='/data') == (404, '')
        assert post(addr, 'x' * 4097) == (413, '')
    assert not catalog.calls
    assert post(addr, body)[0] == 200
    assert catalog.calls == [['choice-1']]


@pytest.mark.parametrize('headers', [
    [], [('Content-Length', '21'), ('Content-Length', '21')],
    [('Content-Length', '21'), ('Transfer-Encoding', 'chunked')],
])
def test_missing_or_ambiguous_length_rejected_before_selection(picker, headers):
    addr, catalog = picker
    client = HTTPConnection(*addr, timeout=3)
    try:
        client.putrequest('POST', '/selection.json')
        client.putheader('Origin', origin(addr))
        client.putheader('Content-Type', 'application/json')
        for header, value in headers:
            client.putheader(header, value)
        client.endheaders(b'{"keys":["choice-1"]}')
        response = client.getresponse()
        assert response.status == 400 and response.read() == b''
        assert not catalog.calls
    finally:
        client.close()


def test_incomplete_post_and_idle_header_recover(picker_service):
    service, catalog = picker_service
    addr = loopback_address(service)
    handler = request_handler(service)
    timeout = handler.timeout
    assert timeout is not None and 0 < timeout <= 10
    with mock.patch.multiple(handler, timeout=0.2):
        with socket.create_connection(addr, timeout=3) as client:
            client.sendall(b'POST /selection.json HTTP/1.1\r\nHost: ')
            assert client.recv(1) == b''
        for early_eof in [False, True]:
            with socket.create_connection(addr, timeout=3) as client:
                host = host_port(addr).encode()
                client.sendall(b'POST /selection.json HTTP/1.1\r\nHost: ' + host +
                               b'\r\nOrigin: ' + origin(addr).encode() + b'\r\nContent-Type: application/json'
                               b'\r\nContent-Length: 21\r\n\r\n{"keys":')
                if early_eof:
                    client.shutdown(socket.SHUT_WR)
                with HTTPResponse(client) as response:
                    response.begin()
                    assert response.status == 400 and response.read() == b''
    assert handler.timeout == timeout
    assert not catalog.calls
    assert post(addr, '{"keys":["choice-1"]}')[0] == 200


@pytest.mark.parametrize('step', ['handle_one_request', 'end_headers', 'write'])
def test_peer_abort_does_not_print_tracebacks(picker_service, monkeypatch, capsys, step):
    service, _ = picker_service
    handler = request_handler(service)
    addr = loopback_address(service)

    def abort(*_args):
        raise ConnectionAbortedError('private-marker')

    with monkeypatch.context() as patch:
        if step == 'write':
            original = handler.end_headers

            def interrupt_body(self):
                original(self)
                self.wfile.write = abort

            patch.setattr(handler, 'end_headers', interrupt_body)
        else:
            patch.setattr(handler, step, abort)
        errors: tuple[type[Exception], ...] = (ConnectionError, IncompleteRead)
        with pytest.raises(errors):
            fetch(addr, '/')
    assert fetch(addr, '/')[0] == 200
    captured = capsys.readouterr()
    assert not captured.out and not captured.err


def test_overlapping_selection_stays_busy_then_recovers(picker, monkeypatch):
    addr, catalog = picker
    started, resume = Event(), Event()
    select = catalog.select
    body = '{"keys":["choice-1"]}'

    def wait_for_release(keys):
        started.set()
        assert resume.wait(5)
        return select(keys)

    monkeypatch.setattr(catalog, 'select', wait_for_release)
    with ThreadPoolExecutor(max_workers=1) as pool:
        first = pool.submit(post, addr, body)
        try:
            assert started.wait(2)
            assert post(addr, body) == (409, '')
            assert fetch(addr, '/catalog.json')[0] == 200
        finally:
            resume.set()
        assert first.result()[0] == 200
    assert post(addr, body)[0] == 200
    assert catalog.calls == [['choice-1'], ['choice-1']]


def test_picker_restarts_on_the_same_loopback_port(tmp_path):
    page = tmp_path / 'index.html'
    page.write_text(BUILD_HEAD, encoding='utf-8')
    port = 0
    for _ in range(3):
        with make_server(None, page, port, catalog=FixtureCatalog()) as service:
            port = service.server_port
            worker = Thread(target=service.serve_forever, args=(0.02,), daemon=True)
            worker.start()
            try:
                assert fetch(('127.0.0.1', port), '/catalog.json')[0] == 200
            finally:
                service.shutdown()
                worker.join(timeout=3)
        assert not worker.is_alive()
        assert service.socket.fileno() == -1


def test_second_launch_never_shares_a_port_and_explains_why(tmp_path, monkeypatch, capsys):
    # Windows lets two listeners share an address unless reuse is off. A second
    # launch could then answer the page with another sample's data.
    import scout.serve as app
    page = tmp_path / 'index.html'
    page.write_text(BUILD_HEAD, encoding='utf-8')
    root = tmp_path / 'checkout'
    write_indexes(root, [game_row('alpha')])
    monkeypatch.setattr(app, 'PAGE', page)
    monkeypatch.delenv('CI', raising=False)
    monkeypatch.delenv('GITHUB_ACTIONS', raising=False)
    with make_server(None, page, 0, catalog=FixtureCatalog()) as first:
        port = first.server_port
        with pytest.raises(OSError):
            make_server(None, page, port, catalog=FixtureCatalog()).server_close()
        monkeypatch.setattr('sys.argv', ['serve', '--root', str(root), '--port', str(port), '--no-browser'])
        with pytest.raises(SystemExit):
            app.main()
    error = capsys.readouterr().err
    assert f'Port {port} is already in use' in error and str(root) not in error


def test_review_service_locks_after_judging(picker, monkeypatch):
    import scout.serve as app
    from datetime import datetime, timezone

    addr, catalog = picker
    assert app.in_period(datetime(2027, 2, 3, 22, 59, tzinfo=timezone.utc))
    assert not app.in_period(datetime(2027, 2, 3, 23, 0, tzinfo=timezone.utc))
    monkeypatch.setattr('scout.serve.in_period', lambda: False)
    assert fetch(addr, '/catalog.json')[0] == 403
    assert post(addr, '{"keys":["choice-1"]}')[0] == 403
    assert not catalog.calls


def test_nonfinite_catalog_rejected(tmp_path):
    bad = FixtureCatalog([{'patch': float('nan')}])
    page = tmp_path / 'index.html'
    page.write_text(BUILD_HEAD, encoding='utf-8')
    with pytest.raises(ValueError):
        with make_server(None, page, 0, catalog=bad):
            pass


@pytest.mark.parametrize('flag', ['CI', 'GITHUB_ACTIONS'])
@pytest.mark.parametrize('value', ['true', ''])
def test_ci_allows_offline_demo_and_rejects_local_launcher(tmp_path, monkeypatch, capsys, flag, value):
    from scout import serve
    import sys
    page = tmp_path / 'index.html'
    from scout.demo import marker
    page.write_text(BUILD_HEAD.replace('</head>', marker() + '</head>'), encoding='utf-8')
    monkeypatch.setattr(serve, 'PAGE', page)
    for name in ('CI', 'GITHUB_ACTIONS'):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv(flag, value)
    monkeypatch.setenv('STL_DATA_DIR', str(tmp_path / 'private-folder'))
    monkeypatch.setattr(sys, 'argv', ['scout.serve', '--demo', '--no-browser'])
    serve.main()
    assert 'Fictional preview ready' in capsys.readouterr().out
    monkeypatch.setattr(sys, 'argv', ['scout.serve', '--no-browser'])
    with pytest.raises(SystemExit):
        serve.main()
    message = capsys.readouterr().err
    assert 'disabled in CI' in message
    assert 'private-folder' not in message


@pytest.mark.parametrize('change', [
    dict(extra='private-marker'), dict(inventory='invalid'), dict(loadout=False), dict(won=1),
    dict(casts=[example_cast(point=[0])]),
    dict(casts=[dict(example_cast(), raw='private-marker')]),
    dict(casts=[example_cast(second=-1)]), dict(date=''),
])
def test_invalid_review_never_served_or_echoed(change, picker, monkeypatch):
    addr, catalog = picker
    bad = Review(rounds=[example() | change])
    with pytest.raises(ValueError) as error:
        encode_review(bad)
    assert 'private-marker' not in str(error.value)
    monkeypatch.setattr(catalog, 'select', lambda keys: bad)
    assert post(addr, '{"keys":["choice-1"]}') == (422, '')


@pytest.mark.parametrize('other', [
    dict(number=2), dict(key='different'), dict(key='different', number=2, patch='B'),
    dict(key='different', number=2, teamId='b'),
])
def test_keys_and_round_numbers_are_unique_for_one_team_and_patch(other):
    with pytest.raises(ValueError):
        encode_review(Review(rounds=[example(), example() | other]))


def test_session_is_part_of_round_identity_and_zero_is_known():
    rows = [example(), dict(example('second'), session=2)]
    assert json.loads(encode_review(Review(rounds=rows)))['rounds'] == rows


@pytest.mark.parametrize('conflict', ['duplicate_cast', 'absent_agent', 'defender_plant'])
def test_conflicting_observations_cannot_reach_the_dashboard(conflict, picker, monkeypatch):
    addr, catalog = picker
    if conflict == 'duplicate_cast':
        row = example(casts=[example_cast(), example_cast(second=6)])
    elif conflict == 'absent_agent':
        row = example(casts=[example_cast(agent='Different')])
    else:
        row = example(planted=True)
    review = Review(rounds=[row])
    monkeypatch.setattr(catalog, 'select', lambda keys: review)
    assert post(addr, '{"keys":["choice-1"]}') == (422, '')
    with pytest.raises(ValueError):
        encode_review(review)


@pytest.mark.parametrize('extra', [dict(path='private-marker'), dict(maps='North'), dict(teamId=None)])
def test_reject_unexpected_catalog_fields_before_binding(tmp_path, extra):
    row, = FixtureCatalog().entries()
    catalog = FixtureCatalog([row | extra])
    page = tmp_path / 'index.html'
    page.write_text(BUILD_HEAD, encoding='utf-8')
    with pytest.raises(ValueError) as error:
        with make_server(None, page, 0, catalog=catalog):
            pass
    assert 'private-marker' not in str(error.value)


@pytest.mark.parametrize('field', ['issue', 'warnings'])
def test_diagnostics_never_echo_arbitrary_input(field, picker, monkeypatch):
    addr, catalog = picker
    review = Review(rounds=[example()])
    if field == 'issue':
        review.rounds[0]['issue'] = 'private-marker'
    else:
        review.warnings = ['private-marker']
    monkeypatch.setattr(catalog, 'select', lambda keys: review)
    assert post(addr, '{"keys":["choice-1"]}') == (422, '')


def test_duplicate_selection_fields_are_rejected_before_import(picker):
    addr, catalog = picker
    assert post(addr, '{"keys":["other"],"keys":["choice-1"]}') == (400, '')
    assert not catalog.calls


@pytest.mark.parametrize('header', ['Origin', 'Sec-Fetch-Site', 'Content-Type'])
def test_ambiguous_headers_never_select_a_sample(picker, header):
    addr, catalog = picker
    client = HTTPConnection(*addr, timeout=3)
    try:
        body = b'{"keys":["choice-1"]}'
        client.putrequest('POST', '/selection.json')
        client.putheader('Origin', origin(addr))
        client.putheader('Sec-Fetch-Site', 'same-origin')
        client.putheader('Content-Type', 'application/json')
        client.putheader(header, 'unexpected')
        client.putheader('Content-Length', str(len(body)))
        client.endheaders(body)
        response = client.getresponse()
        assert response.status in (400, 403, 415) and response.read() == b''
        assert not catalog.calls
    finally:
        client.close()


@pytest.mark.parametrize('failure, expected', [(KeyError, ValueError), (LookupError, RuntimeError)])
def test_selection_failure_discards_private_details(failure, expected):
    from scout.serve import selection_payload

    class UnavailableCatalog:
        @staticmethod
        def select(_keys):
            raise failure('private-marker')

    with pytest.raises(expected) as caught:
        selection_payload(UnavailableCatalog(), ['choice-1'])
    assert 'private-marker' not in str(caught.value)
    assert caught.value.__suppress_context__


@pytest.mark.parametrize('error, status', [(ValueError, 422), (RuntimeError, 500), (LookupError, 500)])
def test_import_failure_is_private_and_releases_picker(picker_service, capsys, error, status: int):
    service, catalog = picker_service
    addr = loopback_address(service)
    handler = request_handler(service)
    send = getattr(handler, 'send')
    assert callable(send)
    sent, resume = Event(), Event()

    def broken(_keys):
        raise error('private-marker')

    def pause_after_error(self, code: int, *args):
        send(self, code, *args)
        if code == status:
            # Retry after the client sees the error but before send() returns.
            sent.set()
            resume.wait(5)

    body = '{"keys":["choice-1"]}'
    with mock.patch.multiple(handler, send=pause_after_error):
        try:
            with mock.patch.multiple(catalog, select=broken):
                assert post(addr, body) == (status, '')
            assert sent.wait(2)
            assert post(addr, body)[0] == 200
        finally:
            resume.set()
    assert getattr(handler, 'send') is send
    output = capsys.readouterr()
    assert 'private-marker' not in output.out + output.err


def test_invalid_method_is_never_reflected_or_cached(server):
    client = HTTPConnection(*server, timeout=3)
    try:
        client.request('private-marker', '/review.json')
        response = client.getresponse()
        assert response.status == 501
        assert response.read() == b'' and response.headers['Cache-Control'] == 'no-store'
    finally:
        client.close()


def test_picker_rechecks_expiration_after_selection(picker, monkeypatch):
    addr, catalog = picker

    def close(_keys):
        monkeypatch.setattr('scout.serve.in_period', lambda: False)
        return Review(rounds=[example()])

    monkeypatch.setattr(catalog, 'select', close)
    assert post(addr, '{"keys":["choice-1"]}') == (403, '')


def test_optional_session_defaults_to_one_like_the_browser():
    earlier = example('earlier')
    del earlier['session']
    with pytest.raises(ValueError):
        encode_review(Review(rounds=[earlier, example()]))


@pytest.mark.parametrize('change', [dict(map='South'), dict(date='Undated'), dict(startedAt=12)])
def test_one_game_cannot_have_conflicting_labels_or_clocks(change):
    other = dict(example('second'), number=2)
    with pytest.raises(ValueError):
        encode_review(Review(rounds=[example(), other | change]))


@pytest.mark.parametrize('field', ['session', 'number', 'loadout'])
def test_browser_cannot_silently_round_a_large_integer(field):
    row = example()
    row[field] = 2**53 + 1
    with pytest.raises(ValueError):
        encode_review(Review(rounds=[row]))


@pytest.mark.parametrize('damage', ['corrupt', 'truncated'])
def test_picker_import_retry_matches_direct_review(tmp_path, capsys, damage):
    from scout.catalog import Catalog
    from scout.importer import load
    from tests.test_importer import save, scored, write_feed

    page = tmp_path / 'index.html'
    page.write_text(BUILD_HEAD, encoding='utf-8')
    root = tmp_path / 'invented'
    save(root, scored())
    feed = root / 'val/events_8_grid.jsonl.zst'
    feed.write_bytes(b'private-marker' if damage == 'corrupt' else feed.read_bytes()[:-1])
    with make_server(None, page, 0, catalog=Catalog(root)) as service:
        worker = Thread(target=service.serve_forever, args=(0.02,), daemon=True)
        worker.start()
        try:
            addr = loopback_address(service)
            choices = json.loads(fetch(addr, '/catalog.json')[2])
            key = next(e['key'] for e in choices['entries'] if e['teamId'] == 'X')
            request = json.dumps(dict(keys=[key]))
            assert post(addr, request) == (422, '')
            write_feed(root, scored())
            code, body = post(addr, request)
            assert code == 200 and body.encode() == encode_review(load(root, ['8']))
            row, = json.loads(body)['rounds']
            assert row['issue'] and row['won'] is True and row['loadout'] == 12345
            assert all(value not in body for value in ('private-marker', 'players', 'seriesState', str(root)))
        finally:
            service.shutdown()
            worker.join()
    output = capsys.readouterr()
    assert not output.out and not output.err


def test_review_reuses_schema_work_but_rechecks_mutated_casts(monkeypatch):
    from scout.serve import review_schema

    point = [1.5, -2]
    row = example(casts=[example_cast(point=point)])
    review = Review(rounds=[row])
    encode_review(review)
    # Building a validator for each scalar again would scale with the round count.
    built = 0
    validator = type(review_schema())
    evolve = validator.evolve

    def track(self, **changes):
        nonlocal built
        built += 1
        return evolve(self, **changes)

    monkeypatch.setattr(validator, 'evolve', track)
    assert review_schema().is_valid(vars(review))
    point[1] = False
    with pytest.raises(ValueError, match='Invalid review structure'):
        encode_review(review)
    assert built == 0


def test_review_validation_agrees_with_draft7_for_every_field():
    from jsonschema import Draft7Validator
    from scout.serve import PROJECT, review_schema

    original = Draft7Validator(json.loads((PROJECT / 'schema/review.json').read_text(encoding='utf-8')))
    payload = vars(Review(rounds=[example(), dict(example('second'), number=2, startedAt=42)]))
    row = payload['rounds'][1]
    check = review_schema().is_valid
    assert check(payload)
    for obj in (payload, row, row['casts'][0]):
        for field in [*obj, 'unexpected']:
            saved = obj.copy()
            obj.pop(field, None)
            assert check(payload) == original.is_valid(payload)
            for replacement in (None, True, -1, 0, 1.5, '', 'unknown', {}, [], [1], [1, 2], [1, 2, 3]):
                obj[field] = replacement
                assert check(payload) == original.is_valid(payload)
            obj.clear()
            obj.update(saved)
    assert check(payload)


def test_repeated_reviews_release_response_objects():
    import gc
    import weakref

    class Row(dict):
        pass

    def send_one():
        row = Row(example())
        encode_review(Review(rounds=[row]))
        return weakref.ref(row)

    rows = [send_one() for _ in range(20)]
    gc.collect()
    assert all(ref() is None for ref in rows)


def test_future_schema_references_and_tuple_items_use_standard_traversal():
    from jsonschema import Draft7Validator
    from scout.serve import _prepare_schema

    schema = dict(type='array', definitions=dict(label=dict(type='string')),
                  items=[{'$ref': '#/definitions/label'}, dict(type='integer')])
    validator = _prepare_schema(schema)
    assert type(validator) is Draft7Validator
    assert validator.is_valid(['sample', 1])
    assert not validator.is_valid([1, 'sample'])


@pytest.mark.parametrize('headers', [
    {'Sec-Fetch-Site': 'none'},
    {'Sec-Fetch-Site': 'same-origin', 'Sec-Fetch-Dest': 'document'},
    {'Sec-Fetch-Dest': 'iframe'},
])
def test_browser_navigation_cannot_display_private_json(server, picker, headers):
    addr, catalog = picker
    for target, path in [(server, '/review.json'), (addr, '/catalog.json')]:
        status, result, body = fetch(target, path, **headers)
        assert (status, body) == (403, '')
        assert result['Cache-Control'] == 'no-store'
    assert post(addr, '{"keys":["choice-1"]}', **headers) == (403, '')
    assert not catalog.calls
    assert fetch(server, '/', **{'Sec-Fetch-Site': 'none', 'Sec-Fetch-Dest': 'document'})[0] == 200
    assert fetch(server, '/review.json', **{'Sec-Fetch-Site': 'same-origin', 'Sec-Fetch-Dest': 'empty'})[0] == 200


def test_request_logger_accepts_standard_keyword_without_output(picker_service, capsys):
    service, _ = picker_service
    handler = request_handler(service)
    request = object.__new__(handler)
    request.log_message(format='fictional-private-marker')
    request.log_message('%s', 'fictional-private-marker')
    output = capsys.readouterr()
    assert not output.out and not output.err


def test_unexpected_handler_error_never_logs_request_or_traceback(picker_service, capsys):
    service, _ = picker_service
    addr = loopback_address(service)

    def unavailable(_request):
        raise RuntimeError('fictional-private-marker')

    with mock.patch.multiple(request_handler(service), do_GET=unavailable):
        with pytest.raises(ConnectionError):
            fetch(addr, '/catalog.json')
    assert fetch(addr, '/catalog.json')[0] == 200
    output = capsys.readouterr()
    for text in ('fictional-private-marker', 'Traceback', __file__):
        assert text not in output.out + output.err


@pytest.mark.parametrize('args', [['--port', 'fictional-private-marker'], ['--no-browser', 'fictional-private-marker']])
def test_launcher_rejects_invalid_arguments_without_repeating_them(args, monkeypatch, capsys):
    import sys
    from scout import serve

    monkeypatch.setattr(sys, 'argv', ['scout.serve', *args])
    with pytest.raises(SystemExit) as stop:
        serve.main()
    assert stop.value.code == 2
    assert 'fictional-private-marker' not in capsys.readouterr().err


@pytest.mark.parametrize('head', ['<head></head>', '<head><meta name="shift-gg-build" content="1"></head>'])
def test_incompatible_build_cannot_silently_show_the_fictional_app(tmp_path, head):
    page = tmp_path / 'index.html'
    page.write_text(f'<html>{head}<body>Stale UI</body></html>', encoding='utf-8')
    with pytest.raises(ValueError, match='Rebuild'):
        with make_server(Review(rounds=[example('example')]), page, 0):
            pass


def test_both_teams_share_exactly_one_timeline_and_no_player_fields():
    left = example()
    left['agents'].extend(['Mist', 'Lumen', 'Dune', 'Quartz'])
    right = dict(left, key='rival', teamId='b', team='Skybirds', side='attacker')
    pair = Review(rounds=[left], opponents=[right])
    assert json.loads(encode_review(pair))['opponents'] == [right]
    for patch in [dict(teamId='a'), dict(key='chosen'), dict(side='defender'), dict(map='East'),
                  dict(session=2), dict(number=2), dict(game='wrong'), dict(player='private-marker'),
                  dict(agents=['Vesper'] * 5), dict(casts=[example_cast(agent='Unknown')])]:
        with pytest.raises(ValueError):
            encode_review(Review(rounds=[left], opponents=[right | patch]))
    with pytest.raises(ValueError):
        encode_review(Review(rounds=[left], opponents=[right, right]))


@pytest.mark.parametrize('changes', [
    dict(holders=['Absent']), dict(holders=['Vesper', 'Vesper']), dict(holders=[]),
    dict(inventory='without', holders=['Vesper']),
    dict(shots=[dict(agent='Absent', point=None, second=1)]),
])
def test_conflicting_operator_evidence_is_rejected(tmp_path, changes):
    from tests.test_importer import kill, with_kills

    review = with_kills(tmp_path, kill('0', 'y1'))
    encode_review(review)
    review.rounds[0].update(changes)
    with pytest.raises(ValueError, match='Operator holders|elimination evidence'):
        encode_review(review)


@pytest.mark.parametrize('cells', [[-501, 1], [10, 500], [1], [1, 2.5]])
def test_outline_axes_rejected_without_echoing_coordinates(cells):
    review = Review(rounds=[example()], floors=[dict(map='North', games=1, positions=1, cells=cells)])
    with pytest.raises(ValueError, match=r'^Invalid (review structure|map outline)\.$'):
        encode_review(review)
    review.floors[0]['cells'] = [-500, 499]
    assert json.loads(encode_review(review))['floors'] == review.floors
