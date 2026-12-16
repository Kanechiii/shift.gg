"""The developer benchmark runs on its own fictional files and accepts no data path."""
import sys

import pytest


def test_profile_ignores_local_configuration_and_reports_only_totals(tmp_path, monkeypatch, capsys):
    from tools import profile_backend
    from scout import catalog

    marker = tmp_path / 'private-marker'
    monkeypatch.setenv('STL_DATA_DIR', str(marker))
    original = catalog.indexed_entries

    def check(root):
        assert root != marker and root.name.startswith('roundnote-fiction-')
        entries = list(original(root))
        assert len({entry.date for entry in entries}) == 8
        return entries

    monkeypatch.setattr(catalog, 'indexed_entries', check)
    monkeypatch.setattr(sys, 'argv', ['tools.profile_backend'])
    profile_backend.main()
    output = capsys.readouterr()
    assert not output.err
    assert '192 rounds' in output.out and 'ms' in output.out and 'MiB' in output.out
    assert not any(word in output.out for word in ('private-marker', 'Comets', 'roundnote-fiction-', '{'))


def test_profile_refuses_a_custom_path(monkeypatch, capsys):
    from tools import profile_backend
    monkeypatch.setattr(sys, 'argv', ['tools.profile_backend', '--root', 'private-marker'])
    with pytest.raises(SystemExit):
        profile_backend.main()
    assert 'private-marker' not in capsys.readouterr().err


def test_profile_closes_cleanly_at_cutoff(monkeypatch, capsys):
    from scout import period
    from tools import profile_backend

    monkeypatch.setattr(period, 'now_utc', lambda: period.CLOSE)
    monkeypatch.setattr(sys, 'argv', ['tools.profile_backend'])
    with pytest.raises(SystemExit) as stop:
        profile_backend.main()
    assert str(stop.value) == 'The benchmark is closed for this access period.'
    captured = capsys.readouterr()
    assert not captured.out and not captured.err


def test_profile_expiry_during_a_run_does_not_leak_a_path(monkeypatch):
    from scout import period
    from tools import profile_backend

    def expire(*args):
        monkeypatch.setattr(period, 'now_utc', lambda: period.CLOSE)
        raise ValueError('private-marker')

    monkeypatch.setattr(profile_backend, 'load', expire)
    monkeypatch.setattr(sys, 'argv', ['tools.profile_backend'])
    with pytest.raises(SystemExit) as stop:
        profile_backend.main()
    assert str(stop.value) == 'The benchmark is closed for this access period.'
