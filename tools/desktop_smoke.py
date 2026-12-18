"""Exercise the host webview with a newly built fictional preview. No separate input archive."""
import base64
from hashlib import sha256
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import platform
import secrets
import socket
import subprocess
import tarfile
from tempfile import TemporaryDirectory
import time
import zipfile

from tools import desktop

TARGETS = {
    ('Windows', 'amd64'): 'windows-x64',
    ('Darwin', 'x86_64'): 'macos-universal',
    ('Darwin', 'arm64'): 'macos-universal',
    ('Linux', 'x86_64'): 'linux-x64',
    ('Linux', 'aarch64'): 'linux-arm64',
}
HOST = '127.0.0.1'


def unpack(output, destination, system, arch):
    target = TARGETS[system, arch.lower()]
    name = desktop.PREFIX + target
    root = destination / 'Roundnote'
    if system == 'Linux':
        with tarfile.open(output / (name + '.tar.gz')) as package:
            package.extractall(destination, filter='data')
        return root / 'Roundnote'
    with zipfile.ZipFile(output / (name + '.zip')) as package:
        package.extractall(destination)
        if system == 'Darwin':
            # zipfile does not restore Unix permissions during extraction.
            binary = root / desktop.MAC / 'MacOS/Roundnote'
            entry = package.getinfo(binary.relative_to(destination).as_posix())
            binary.chmod(entry.external_attr >> 16 & 0o777)
            return binary
    return root / 'Roundnote.exe'


def probe(port):
    # The native window requests the test page after its own server has started.
    # Refuse redirects, proxy settings, unrelated listeners and modified content.
    connection = HTTPConnection(HOST, port, timeout=5)
    try:
        connection.request('GET', '/')
        response = connection.getresponse()
        if response.status != 200 or response.getheader('Content-Security-Policy') != desktop.POLICY:
            raise RuntimeError('Unexpected response or content policy.')
        return desktop.verified(response.read(8 * 1024 * 1024), desktop.PAGE_HASH)
    finally:
        connection.close()


def launch(executable):
    with socket.socket() as reservation:
        reservation.bind((HOST, 0))
        port = reservation.getsockname()[1]
    success = '/' + secrets.token_hex(16)
    script = b"""
    addEventListener('load', async () => {
      const waitFor = async (fn) => {
        for (let i = 0; i < 100; i++) {
          if (fn()) return
          await new Promise(resolve => setTimeout(resolve, 50))
        }
        throw Error('View did not render')
      }
      const visible = node => node.getBoundingClientRect().width > 0
      const heading = text => waitFor(() => [...document.querySelectorAll('h1,h2')]
        .some(node => visible(node) && node.textContent.trim() === text))
      await heading('Utility review')
      if (document.documentElement.dataset.source !== 'synthetic') return
      for (const [name, title] of [['Team', 'Team overview'], ['Operator', 'Operator profile'],
                                   ['Compare', 'Compare utility'], ['Utility', 'Utility review']]) {
        const button = [...document.querySelectorAll('button')]
          .find(node => visible(node) && node.textContent.trim() === name)
        button.click()
        await heading(title)
      }
      location.replace('RESULT_PATH')
    })
    """.replace(b'RESULT_PATH', success.encode())
    proof = base64.b64encode(sha256(script).digest()).decode()
    passed = False

    class Check(BaseHTTPRequestHandler):
        # Bound idle connections opened speculatively by the system browser.
        timeout = 5

        def log_message(self, *args):
            pass

        def do_GET(self):
            nonlocal passed
            if self.path == success:
                passed = True
                self.send_response(204)
                self.end_headers()
            elif self.path == '/':
                # Add only the test script to the response in memory. Never change the archive.
                page = probe(port) + b'<script>' + script + b'</script>'
                policy = desktop.POLICY.replace('script-src ', f"script-src 'sha256-{proof}' ")
                self.send_response(200)
                self.send_header('Content-Type', 'text/html; charset=utf-8')
                self.send_header('Content-Security-Policy', policy)
                self.send_header('Cache-Control', 'no-store')
                self.end_headers()
                self.wfile.write(page)
            else:
                self.send_error(404)

    with HTTPServer((HOST, 0), Check) as server:
        server.timeout = 0.25
        url = f'http://{HOST}:{server.server_port}/'
        process = subprocess.Popen([executable, f'--port={port}', f'--url={url}'])
        try:
            deadline = time.monotonic() + 40
            while not passed and process.poll() is None and time.monotonic() < deadline:
                server.handle_request()
            if not passed:
                raise RuntimeError('The native window did not complete the fictional review.')
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait()


def main():
    with TemporaryDirectory(prefix='Roundnote QA ') as work:
        output = Path(work) / 'build'
        desktop.build(output)
        executable = unpack(output, Path(work) / 'app', platform.system(), platform.machine())
        launch(executable)
        print('Native fictional review passed across all four views.')


if __name__ == '__main__':
    main()
