"""Exercise the archive boundaries with a tiny fake runtime, offline."""
import io
import json
import plistlib
import struct
import tarfile
import zipfile
from hashlib import sha256

import pytest

from tools import desktop


HTML = b'<html>Fictional example<template id="licenses">test notice\ntest notice</template></html>'


@pytest.fixture
def inputs(tmp_path, monkeypatch):
    monkeypatch.setattr(desktop, 'ROOT', tmp_path)
    dist = tmp_path / 'web/dist'
    dist.mkdir(parents=True)
    (dist / 'index.html').write_bytes(HTML)
    (dist / 'other.html').write_bytes(b'unrelated')
    for name in ('LICENSE', 'THIRD_PARTY_NOTICES.txt'):
        (tmp_path / name).write_text('test notice')
    monkeypatch.setattr(desktop, 'PAGE_HASH', sha256(HTML).hexdigest())
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w') as archive:
        for binary in desktop.BINARIES.values():
            archive.writestr(binary, binary.encode())
        archive.writestr('../unrelated', b'ignored')
    monkeypatch.setattr(desktop, 'CORE_HASH', sha256(buf.getvalue()).hexdigest())
    monkeypatch.setattr(desktop, 'NOTICE_HASH', sha256(b'notice').hexdigest())
    monkeypatch.setattr(desktop, 'EXTRA_NOTICES', {'lib/test': sha256(b'notice').hexdigest()})
    monkeypatch.setattr(desktop, 'download', lambda url: (
        buf.getvalue() if url.endswith('.zip') else b'notice'))
    return tmp_path


def test_only_offline_page_and_restricted_configuration_in_bundle():
    data = desktop.resources(HTML)
    magic, header, length, size = struct.unpack_from('<4I', data)
    assert magic == 4 and header == length + 4 and header % 4 == 0
    files = json.loads(data[16:16 + size])['files']
    assert set(files) == {'neutralino.config.json', 'resources'}
    assert set(files['resources']['files']) == {'index.html'}
    config_file = files['neutralino.config.json']
    page = files['resources']['files']['index.html']
    payload = data[8 + header:]
    assert config_file['offset'] == '0' and int(page['offset']) == config_file['size']
    assert payload[config_file['size']:] == HTML and page['size'] == len(HTML)
    config = json.loads(payload[:config_file['size']])
    assert config['port'] == 0 and config['defaultMode'] == 'window'
    assert config['documentRoot'] == '/resources/'
    for flag in ('enableNativeAPI', 'enableExtensions', 'exportAuthInfo'):
        assert config[flag] is False
    assert config['logging']['enabled'] is False
    assert config['modes']['window']['injectClientLibrary'] is False
    assert "connect-src 'none'" in config['serverHeaders']['Content-Security-Policy']


@pytest.mark.parametrize('pin', ['PAGE_HASH', 'CORE_HASH', 'NOTICE_HASH'])
def test_unreviewed_inputs_produce_no_archives(inputs, monkeypatch, pin):
    monkeypatch.setattr(desktop, pin, '0' * 64)
    with pytest.raises(ValueError, match='digest'):
        desktop.build(inputs / 'out')
    assert not (inputs / 'out').exists()


def test_all_platforms_have_exact_files_and_valid_checksums(inputs):
    output = inputs / 'out'
    desktop.build(output)
    files = list(output.iterdir())
    sums = (output / 'SHA256SUMS.txt').read_text().splitlines()
    assert len(files) == 6 and len(sums) == 5
    common = {'README.txt', 'LICENSE', 'THIRD_PARTY_NOTICES.txt'}
    for package in files:
        if package.suffix == '.txt':
            continue
        assert f'{sha256(package.read_bytes()).hexdigest()}  {package.name}' in sums
        target = package.name.removeprefix(desktop.PREFIX).split('.')[0]
        if target.startswith('linux'):
            with tarfile.open(package) as archive:
                assert all(item.isfile() for item in archive)
                assert archive.getmember('Roundnote/Roundnote').mode == 0o755
                contents = {item.name: archive.extractfile(item).read() for item in archive}
        else:
            with zipfile.ZipFile(package) as archive:
                contents = {name: archive.read(name) for name in archive.namelist()}
                if target == 'macos-universal':
                    item = archive.getinfo('Roundnote/Roundnote.app/Contents/MacOS/Roundnote')
                    assert item.external_attr >> 16 & 0o777 == 0o755
        assert all(name.startswith('Roundnote/') for name in contents)
        contents = {name[10:]: value for name, value in contents.items()}
        if target == 'portable':
            assert set(contents) == common | {'index.html'}
            assert contents['index.html'] == HTML
            continue
        expected = common | {'NEUTRALINO-LICENSE.txt'}
        prefix = ''
        if target == 'macos-universal':
            plist = 'Roundnote.app/Contents/Info.plist'
            expected.add(plist)
            prefix = 'Roundnote.app/Contents/MacOS/'
            assert plistlib.loads(contents[plist])['CFBundleExecutable'] == 'Roundnote'
        entry = prefix + ('Roundnote.exe' if target == 'windows-x64' else 'Roundnote')
        assert set(contents) == expected | {entry, prefix + 'resources.neu'}
        assert contents[entry] == desktop.BINARIES[target].encode()
        assert contents[prefix + 'resources.neu'] == desktop.resources(HTML)
        assert contents['NEUTRALINO-LICENSE.txt'].count(b'notice') == 2
    with pytest.raises(FileExistsError):
        desktop.build(output)


@pytest.mark.parametrize('text', ['replaced', 'test'])
def test_missing_or_changed_license_blocks_packaging(inputs, text):
    (inputs / 'LICENSE').write_text(text)
    with pytest.raises(ValueError, match='notices'):
        desktop.build(inputs / 'out')
    assert not (inputs / 'out').exists()


@pytest.mark.parametrize(('system', 'arch', 'target'), [
    ('Darwin', 'x86_64', 'macos-universal'),
    ('Darwin', 'arm64', 'macos-universal'),
    ('Linux', 'x86_64', 'linux-x64'),
    ('Linux', 'aarch64', 'linux-arm64'),
    ('Windows', 'AMD64', 'windows-x64'),
])
def test_native_smoke_uses_the_actual_archive(inputs, system, arch, target):
    from tools import desktop_smoke
    output = inputs / 'out'
    desktop.build(output)
    executable = desktop_smoke.unpack(output, inputs / 'test path', system, arch)
    assert executable.read_bytes() == desktop.BINARIES[target].encode()
    assert executable.with_name('resources.neu').read_bytes() == desktop.resources(HTML)


def test_native_checks_cover_supported_architectures_without_publishing():
    workflow = (desktop.ROOT / '.github/workflows/guard.yml').read_text()
    job = workflow.partition('  desktop-preview:')[2].partition('  windows-backend:')[0]
    for label in ('windows-2025', 'macos-15-intel', 'macos-15', 'ubuntu-24.04', 'ubuntu-24.04-arm'):
        assert label in job
    assert 'python -m tools.desktop_smoke' in job
    assert 'persist-credentials: false' in job
    assert 'continue-on-error' not in job and 'upload-artifact' not in job
