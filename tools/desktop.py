"""Create private desktop previews from one reviewed, fictional web build."""
import argparse
import gzip
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import plistlib
import struct
import tarfile
from urllib.request import urlopen
import zipfile

ROOT = Path(__file__).resolve().parents[1]
VERSION = '1.0.0'
PREFIX = f'Roundnote-{VERSION}-preview-'
PAGE_HASH = 'e8a8ef650294bd794adac6402c108c57cefdd669954f6692c87ae24b42a670d9'
SCRIPT_HASH = 'h+QSjordTTv0LqSOKSV4TG0pINcGaHlC3bVCRW1zBMo='
CORE_URL = ('https://github.com/neutralinojs/neutralinojs/releases/download/'
            'v6.11.0/neutralinojs-v6.11.0.zip')
CORE_HASH = '6f79cd5ade98a2c8bf0aefcf6f598d33ef8b7a3687fcabbe862f07ccec34c39e'
CORE_SOURCE = ('https://raw.githubusercontent.com/neutralinojs/neutralinojs/'
               '6bb1ec044ae25fa13bc1018fdc8b4ac7d12d3f4b/')
NOTICE_HASH = 'b860f62b9354b256468430e862053c84c40f6de491c02529bf1cf5c40f688ea7'
# Core's combined notice omits hwinfo and lists an older clip copyright.
EXTRA_NOTICES = {
    'lib/hwinfo/LICENSE': 'd57a8bbbf9786567525ca0a8e998551a635762b6091413f4973e0c5abfe57892',
    'lib/clip/LICENSE.txt': '10adc4e9d353d4f640b6150ba70107638bfa89dd3f944b5ded66f6dfd2fa6ad5',
}
BINARIES = {
    'windows-x64': 'neutralino-win_x64.exe',
    'macos-universal': 'neutralino-mac_universal',
    'linux-x64': 'neutralino-linux_x64',
    'linux-arm64': 'neutralino-linux_arm64',
}
APP_ID = 'io.roundnote.offline'
MAC = 'Roundnote.app/Contents/'
POLICY = ("default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; "
          f"connect-src 'none'; script-src 'sha256-{SCRIPT_HASH}'; "
          "style-src 'unsafe-inline'; img-src data:; font-src data:")


def verified(data, digest):
    if sha256(data).hexdigest() != digest:
        raise ValueError('Unexpected digest. Stop and review the input before packaging.')
    return data


def download(url):
    with urlopen(url, timeout=60) as response:
        return response.read(16 * 1024 * 1024)


def resources(page):
    """Encode two files using the ASAR little-endian header read by Neutralino."""
    config = json.dumps({
        'applicationId': APP_ID, 'version': VERSION, 'defaultMode': 'window',
        'port': 0, 'url': '/', 'documentRoot': '/resources/', 'enableServer': True,
        'enableNativeAPI': False, 'nativeBlockList': ['*'], 'enableExtensions': False,
        'exportAuthInfo': False, 'dataLocation': 'system',
        'logging': {'enabled': False, 'writeToLogFile': False},
        'serverHeaders': {'Content-Security-Policy': POLICY, 'Cache-Control': 'no-store',
                          'X-Content-Type-Options': 'nosniff'},
        'modes': {'window': {
            'title': 'Roundnote', 'width': 1240, 'height': 800, 'center': True,
            'resizable': True, 'enableInspector': False, 'exitProcessOnClose': True,
            'useSavedState': False, 'injectGlobals': False, 'injectClientLibrary': False,
        }},
    }).encode()
    index = json.dumps({'files': {
        'neutralino.config.json': {'size': len(config), 'offset': '0'},
        'resources': {'files': {'index.html': {'size': len(page), 'offset': str(len(config))}}},
    }}, separators=(',', ':')).encode()
    padded = index + bytes(-len(index) % 4)
    return struct.pack('<4I', 4, 8 + len(padded), 4 + len(padded), len(index)) + padded + config + page


def archive(path, files, executable=None):
    """Write only named in-memory files. Keep executable bits and stable timestamps."""
    if path.suffix == '.zip':
        with zipfile.ZipFile(path, 'x') as out:
            for name, data in files.items():
                entry = zipfile.ZipInfo('Roundnote/' + name)
                entry.create_system = 3
                entry.external_attr = (0o100755 if name == executable else 0o100644) << 16
                out.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED)
    else:
        with path.open('xb') as raw, gzip.GzipFile(filename='', fileobj=raw, mode='wb', mtime=0) as gz:
            with tarfile.open(mode='w', fileobj=gz) as out:
                for name, data in files.items():
                    member = tarfile.TarInfo('Roundnote/' + name)
                    member.mode = 0o755 if name == executable else 0o644
                    member.size = len(data)
                    out.addfile(member, BytesIO(data))


def instructions(target):
    action = {
        'windows-x64': 'Run Roundnote.exe on Windows x64 with Microsoft Edge WebView2 installed.',
        'macos-universal': 'Open Roundnote.app on macOS (Apple silicon or Intel).',
        'linux-x64': 'Run ./Roundnote on x86-64 Linux with GTK 3 and WebKitGTK 4.1.',
        'linux-arm64': 'Run ./Roundnote on ARM64 Linux with GTK 3 and WebKitGTK 4.1.',
        'portable': 'Open index.html in a current desktop browser. Use the browser for printing.',
    }[target]
    text = (f'Roundnote {VERSION} | Internal preview | {target}\n\n'
            f'Extract the whole archive first. {action}\n'
            'Fictional data only. There is no match importer. Keep notes fictional.\n'
            'Notes are held in memory and disappear when you reload or close the window.\n')
    if target != 'portable':
        text += ('Keep the resources file with the executable. The window serves the example on loopback.\n'
                 'This preview has no publisher signature. Respect operating system warnings.\n'
                 'If blocked or if you need print support, use the portable browser ZIP.\n'
                 'Includes Neutralinojs 6.11.0. See NEUTRALINO-LICENSE.txt for its notices.\n')
    return text.encode()


def build(output):
    page = verified((ROOT / 'web/dist/index.html').read_bytes().replace(b'\r\n', b'\n'), PAGE_HASH)
    legal = {name: (ROOT / name).read_bytes().replace(b'\r\n', b'\n')
             for name in ('LICENSE', 'THIRD_PARTY_NOTICES.txt')}
    notices = b'\n'.join(legal.values()).replace(b'&', b'&amp;').replace(b'<', b'&lt;')
    if b'<template id="licenses">' + notices + b'</template>' not in page:
        raise ValueError('The notices must match the reviewed page.')
    core = verified(download(CORE_URL), CORE_HASH)
    notice = verified(download(CORE_SOURCE + 'LICENSE'), NOTICE_HASH)
    for path, digest in EXTRA_NOTICES.items():
        notice += f'\n\n{path}\n\n'.encode() + verified(download(CORE_SOURCE + path), digest)
    bundle = resources(page)
    output.mkdir(parents=True, exist_ok=False)
    packages = []
    with zipfile.ZipFile(BytesIO(core)) as binaries:
        for target, binary in BINARIES.items():
            folder = MAC + 'MacOS/' if target == 'macos-universal' else ''
            executable = folder + ('Roundnote.exe' if target == 'windows-x64' else 'Roundnote')
            files = {**legal, 'README.txt': instructions(target), 'NEUTRALINO-LICENSE.txt': notice,
                     executable: binaries.read(binary), folder + 'resources.neu': bundle}
            if folder:
                files[MAC + 'Info.plist'] = plistlib.dumps({
                    'CFBundleExecutable': 'Roundnote', 'CFBundleName': 'Roundnote',
                    'CFBundleIdentifier': APP_ID, 'CFBundlePackageType': 'APPL',
                    'CFBundleShortVersionString': VERSION, 'CFBundleVersion': '1',
                    'NSHighResolutionCapable': True,
                })
            suffix = '.tar.gz' if target.startswith('linux') else '.zip'
            path = output / (PREFIX + target + suffix)
            archive(path, files, executable)
            packages.append(path)
    portable = output / (PREFIX + 'portable.zip')
    archive(portable, {**legal, 'README.txt': instructions('portable'), 'index.html': page})
    packages.append(portable)
    sums = ''.join(f'{sha256(path.read_bytes()).hexdigest()}  {path.name}\n' for path in packages)
    (output / 'SHA256SUMS.txt').write_text(sums, encoding='ascii', newline='\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument('output', type=Path, help='A new directory outside the checkout')
    destination = parser.parse_args().output.resolve()
    if destination.is_relative_to(ROOT):
        parser.error('Choose a new directory outside the checkout.')
    build(destination)
