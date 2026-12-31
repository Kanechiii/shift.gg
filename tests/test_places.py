"""Team labels and their locations must never reach a persistence endpoint."""
from http.client import HTTPConnection
from threading import Thread

import pytest

from scout.importer import Review
from scout.serve import make_server
from tests.test_server import BUILD_HEAD, example, loopback_address


@pytest.mark.parametrize('method', ['GET', 'POST'])
def test_names_are_browser_only(tmp_path, method):
    page = tmp_path / 'index.html'
    page.write_text(f'<html>{BUILD_HEAD}<body>Fiction</body></html>', encoding='utf-8')
    with make_server(Review(rounds=[example()]), page, 0) as service:
        address = loopback_address(service)
        worker = Thread(target=service.serve_forever, args=(0.02,), daemon=True)
        worker.start()
        client = HTTPConnection(*address, timeout=3)
        try:
            headers = {'Origin': f'http://127.0.0.1:{address[1]}', 'Content-Type': 'application/json'}
            body = b'{"map":"north","spots":[{"name":"Test","x":1,"y":0}]}' if method == 'POST' else None
            client.request(method, '/places.json', body, headers)
            response = client.getresponse()
            assert response.status == 404
            assert response.read() == b''
        finally:
            client.close()
            service.shutdown()
            worker.join()
