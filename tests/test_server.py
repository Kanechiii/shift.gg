import json
from http.client import HTTPConnection
from threading import Thread

import pytest

from scout.importer import Review
from scout.serve import make_server


@pytest.fixture()
def server(tmp_path):
    page = tmp_path / 'index.html'
    page.write_text('<html><head></head><body>Fiction</body></html>', encoding='utf-8')
    with make_server(Review(rounds=[{'key': 'sensitive-record'}]), page, 0) as httpd:
        assert httpd.server_address[0] == '127.0.0.1'
        worker = Thread(target=httpd.serve_forever, args=(0.02,), daemon=True)
        worker.start()
        try:
            yield httpd.server_address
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
    assert code == 200 and 'name="roundnote-source" content="local"' in body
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
        make_server(Review(rounds=[{}]), tmp_path / 'absent.html', 0)


class FixtureCatalog:
    def __init__(self):
        self.calls = []

    def entries(self):
        return [dict(key="choice-1", teamId="a", event="Fictional Cup", team="Comets",
                     patch="A", stage="Pool", date="2026-01-01", maps=["North"])]

    def reference_keys(self):
        return ["choice-1"]

    def select(self, keys):
        self.calls.append(keys)
        if keys != ["choice-1"]:
            raise ValueError("local details must not escape")
        return Review(rounds=[{"key": "chosen"}])


@pytest.fixture
def picker(tmp_path):
    page = tmp_path / 'index.html'
    page.write_text('<html><head></head><body>UI</body></html>', encoding='utf-8')
    catalog = FixtureCatalog()
    with make_server(None, page, 0, catalog=catalog) as service:
        worker = Thread(target=service.serve_forever, args=(0.02,), daemon=True)
        worker.start()
        try:
            yield service.server_address, catalog
        finally:
            service.shutdown()
            worker.join()


def post(addr, body, route='/selection.json', **headers):
    default = {'Content-Type': 'application/json', 'Origin': 'http://%s:%d' % addr}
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
    assert 'name="roundnote-picker"' in fetch(addr, '/')[2]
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


def test_review_service_locks_after_judging(picker, monkeypatch):
    import scout.serve as app
    from datetime import datetime, timezone

    addr, catalog = picker
    assert app.in_period(datetime(2027, 2, 3, 22, 59, tzinfo=timezone.utc))
    assert not app.in_period(datetime(2027, 2, 3, 23, 0, tzinfo=timezone.utc))
    monkeypatch.setattr(app, 'in_period', lambda: False)
    assert fetch(addr, '/catalog.json')[0] == 403
    assert post(addr, '{"keys":["choice-1"]}')[0] == 403
    assert not catalog.calls


def test_nonfinite_catalog_rejected(tmp_path):
    bad = FixtureCatalog()
    bad.entries = lambda: [{'patch': float('nan')}]
    page = tmp_path / 'index.html'
    page.write_text('<head></head>', encoding='utf-8')
    with pytest.raises(ValueError):
        with make_server(None, page, 0, catalog=bad):
            pass


@pytest.mark.parametrize('flag', ['CI', 'GITHUB_ACTIONS'])
def test_ci_allows_offline_demo_and_rejects_local_launcher(tmp_path, monkeypatch, capsys, flag):
    from scout import serve
    import sys
    page = tmp_path / 'index.html'
    page.write_text('<head></head>', encoding='utf-8')
    monkeypatch.setattr(serve, 'PAGE', page)
    monkeypatch.setenv(flag, 'true')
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
