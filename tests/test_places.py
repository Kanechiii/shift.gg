"""Names a coach types for spots on a map, saved in a temporary folder."""
from http.client import HTTPConnection
import json
from pathlib import Path
from threading import Thread

import pytest

from scout import places
from scout.importer import Review
from scout.places import MAX_SPOTS, Places, default_path
from scout.serve import make_server
from tests.test_server import BUILD_HEAD, example, loopback_address

SPOT = dict(name='A main', x=12, y=-40)


def body(spots, name='north'):
    return json.dumps(dict(map=name, spots=spots)).encode()


def test_names_return_after_a_restart(tmp_path):
    path = tmp_path / 'new' / 'places.json'
    first = Places(path)
    assert first.encode() == b'{}' and not path.parent.exists()
    first.replace(body([SPOT]))
    first.replace(body([dict(name='Garagé', x=0, y=1)], 'south'))
    again = Places(path)
    assert again.maps == {'north': [SPOT], 'south': [dict(name='Garagé', x=0, y=1)]}
    again.replace(body([]))
    assert Places(path).maps.keys() == {'south'}
    assert [p.name for p in path.parent.iterdir()] == ['places.json']


@pytest.mark.parametrize('spots', [
    None, {}, [None], [SPOT | {'note': 'x'}], [SPOT | {'name': ''}], [SPOT | {'name': ' A'}],
    [SPOT | {'name': 'x' * 25}], [SPOT | {'name': 'A\nB'}], [SPOT | {'x': 1.5}], [SPOT | {'x': True}],
    [SPOT | {'y': 501}], [SPOT, SPOT | {'name': 'a MAIN'}],
    [SPOT | {'name': str(i)} for i in range(MAX_SPOTS + 1)],
])
def test_invalid_names_change_nothing(tmp_path, spots):
    path = tmp_path / 'places.json'
    saved = Places(path)
    saved.replace(body([SPOT]))
    before = path.read_bytes()
    with pytest.raises(ValueError):
        saved.replace(body(spots))
    assert path.read_bytes() == before and saved.maps == {'north': [SPOT]}


@pytest.mark.parametrize('text', ['not json', '[]', '{"north": [{"name": 1}]}'])
def test_an_unreadable_file_is_kept_aside(tmp_path, text):
    path = tmp_path / 'places.json'
    path.write_text(text, encoding='utf-8')
    saved = Places(path)
    assert saved.maps == {} and path.read_text(encoding='utf-8') == text
    saved.replace(body([SPOT]))
    assert path.with_suffix('.unreadable').read_text(encoding='utf-8') == text
    assert Places(path).maps == {'north': [SPOT]}


def test_failed_save_keeps_the_previous_names(tmp_path, monkeypatch):
    saved = Places(tmp_path / 'places.json')
    saved.replace(body([SPOT]))

    def full(*_args):
        raise OSError('disk full')

    monkeypatch.setattr(places.os, 'replace', full)
    with pytest.raises(OSError):
        saved.replace(body([]))
    assert saved.maps == {'north': [SPOT]}


def test_file_sits_in_the_users_own_settings_folder():
    path = default_path()
    assert path.is_absolute() and path.parts[-2:] == ('shift.gg', 'places.json')
    assert not path.is_relative_to(Path(__file__).resolve().parents[1])


def test_service_saves_names_only_for_its_own_page(tmp_path):
    page = tmp_path / 'index.html'
    page.write_text(f'<html>{BUILD_HEAD}<body>Fiction</body></html>', encoding='utf-8')
    path = tmp_path / 'names' / 'places.json'
    with make_server(Review(rounds=[example()]), page, 0, places=Places(path)) as service:
        address = loopback_address(service)
        worker = Thread(target=service.serve_forever, args=(0.02,), daemon=True)
        worker.start()

        def send(method, payload=None, origin=None, media='application/json'):
            client = HTTPConnection(*address, timeout=3)
            headers = {'Origin': origin or f'http://127.0.0.1:{address[1]}', 'Content-Type': media} if payload else {}
            try:
                client.request(method, '/places.json', payload, headers)
                response = client.getresponse()
                return response.status, response.read()
            finally:
                client.close()

        try:
            assert send('GET') == (200, b'{}')
            assert send('POST', body([SPOT]), origin='http://example.com')[0] == 403
            assert send('POST', body([SPOT]), media='text/plain')[0] == 415
            assert send('POST', b'{"map": "north"}')[0] == 400
            assert send('POST', b' ' * 8193)[0] == 413
            assert not path.exists()
            status, reply = send('POST', body([SPOT]))
            assert status == 200 and json.loads(reply) == {'north': [SPOT]}
            assert send('GET')[1] == reply
        finally:
            service.shutdown()
            worker.join()
