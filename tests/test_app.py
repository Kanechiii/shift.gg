"""The desktop window's local service, on generated inputs only."""
from io import StringIO
import json
from pathlib import Path
import re
import sys
from urllib.request import urlopen

import pytest

from scout import app

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(autouse=True)
def outside_ci(monkeypatch):
    for key in ('CI', 'GITHUB_ACTIONS'):
        monkeypatch.delenv(key, raising=False)


def test_serves_the_chosen_folder_until_the_window_closes(tmp_path, monkeypatch):
    from scout import period
    if not period.in_period():
        pytest.skip('Match data access has closed.')
    from tools.profile_backend import prepare_fictional
    page = tmp_path / 'index.html'
    page.write_text('<html><head><meta name="shift-gg-build" content="2"/></head></html>', encoding='utf-8')
    folder = tmp_path / 'matches'
    folder.mkdir()
    prepare_fictional(folder)
    serve = app.make_server
    monkeypatch.setattr(app, 'make_server', lambda *args, **options: serve(*args, page=page, **options))

    class Window(StringIO):
        """Stands in for the pipe. Reading returns once the window has closed."""
        def read(self, *_args):
            port = int(out.getvalue())
            with urlopen(f'http://127.0.0.1:{port}/catalog.json') as reply:
                seen.update(json.load(reply))
            return ''

    out, seen = StringIO(), {}
    monkeypatch.setattr(sys, 'stdin', Window())
    monkeypatch.setattr(sys, 'stdout', out)
    assert app.main([str(folder)]) == 0
    assert {entry['team'] for entry in seen['entries']} == {'Comets', 'Skybirds'}
    with pytest.raises(OSError):
        urlopen(f'http://127.0.0.1:{int(out.getvalue())}/', timeout=2)


def test_stays_closed_after_judging(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(app, 'in_period', lambda: False)
    monkeypatch.setattr(app, 'Catalog', lambda _: pytest.fail('Opened match data after the cutoff'))
    assert app.main([str(tmp_path)]) == app.CLOSED
    assert capsys.readouterr().out == ''


@pytest.mark.parametrize('folder', ['relative', str(ROOT / 'web'), 'missing'])
def test_unusable_folders_reveal_nothing(folder, tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(app, 'in_period', lambda: True)
    path = str(tmp_path / 'private-name') if folder == 'missing' else folder
    assert app.main([path]) == app.UNREADABLE
    output = capsys.readouterr()
    assert output.out == output.err == ''


@pytest.mark.parametrize('key', ['CI', 'GITHUB_ACTIONS'])
def test_match_data_stays_out_of_ci(key, tmp_path, monkeypatch):
    monkeypatch.setenv(key, 'true')
    monkeypatch.setattr(app, 'Catalog', lambda _: pytest.fail('Opened match data in CI'))
    assert app.main([str(tmp_path)]) == 2


def test_window_explains_every_exit_code():
    window = (ROOT / 'desktop/main.cjs').read_text(encoding='utf-8')
    codes = re.findall(r'^  (\d): \[', window, re.M)
    assert codes == [str(app.CLOSED), str(app.UNREADABLE)]


def test_packaging_workflow_is_read_only_and_pinned():
    workflow = (ROOT / '.github/workflows/desktop.yml').read_text(encoding='utf-8')
    assert 'contents: read' in workflow and 'persist-credentials: false' in workflow
    assert all(re.fullmatch(r'actions/[a-z-]+@[0-9a-f]{40}', action)
               for action in re.findall(r'uses: (\S+)', workflow))
    assert not any(value in workflow for value in ('contents: write', 'STL_DATA_DIR', 'secrets.', 'gh release'))
    assert '--publish never' in (ROOT / 'desktop/package.json').read_text(encoding='utf-8')
