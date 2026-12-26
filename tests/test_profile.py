"""The developer benchmark runs on its own fictional files and accepts no data path."""
import re
import sys
import tracemalloc

import pytest


def test_profile_ignores_local_configuration_and_reports_only_totals(tmp_path, monkeypatch, capsys):
    from tools import profile_backend
    from scout import catalog

    marker = tmp_path / 'private-marker'
    monkeypatch.setenv('STL_DATA_DIR', str(marker))
    original = catalog.indexed_entries
    load = profile_backend.load
    traced = []

    def check(root):
        assert root != marker and root.name.startswith('shift-gg-fiction-')
        entries = list(original(root))
        assert len({entry.date for entry in entries}) == 8
        return entries

    def track(root, ids, team):
        if tracemalloc.is_tracing():
            traced.append(len(ids))
        return load(root, ids, team)

    monkeypatch.setattr(catalog, 'indexed_entries', check)
    monkeypatch.setattr('tools.profile_backend.load', track)
    monkeypatch.setattr(sys, 'argv', ['tools.profile_backend'])
    profile_backend.main()
    output = capsys.readouterr()
    assert not output.err
    assert not any(word in output.out for word in ('private-marker', 'Comets', 'shift-gg-fiction-', '{'))
    lines = output.out.splitlines()
    assert len(lines) == 4
    for n, line in zip((1, 4, 8), lines[1:], strict=True):
        # One peak measurement, then one starting point and ten repeats.
        assert traced.count(n) == 12
        assert re.fullmatch(
            rf'{n} (match|matches), {24 * n} rounds · import [\d.]+ ms · '
            r'schema [\d.]+ -> [\d.]+ ms · response [\d.]+ ms · total [\d.]+ ms · '
            r'decode peak [\d.]+ MiB · total peak [\d.]+ MiB · 10 more imports [+-]\d+ B', line)


def test_benchmark_failure_discards_partial_results_and_stops_tracing(monkeypatch, capsys):
    from tools import profile_backend

    load = profile_backend.load

    def fail(root, ids, team):
        if len(ids) == 4 and tracemalloc.is_tracing():
            raise ValueError('fixture unavailable')
        return load(root, ids, team)

    monkeypatch.setattr('tools.profile_backend.load', fail)
    monkeypatch.setattr(sys, 'argv', ['tools.profile_backend'])
    with pytest.raises(ValueError, match='fixture unavailable'):
        profile_backend.main()
    assert not tracemalloc.is_tracing()
    assert not capsys.readouterr().out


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

    def expire(*_args):
        monkeypatch.setattr(period, 'now_utc', lambda: period.CLOSE)
        raise ValueError('private-marker')

    monkeypatch.setattr('tools.profile_backend.load', expire)
    monkeypatch.setattr(sys, 'argv', ['tools.profile_backend'])
    with pytest.raises(SystemExit) as stop:
        profile_backend.main()
    assert str(stop.value) == 'The benchmark is closed for this access period.'


def test_desktop_smoke_requires_node_before_preparing_matches(monkeypatch, tmp_path):
    from tools import desktop_smoke
    executable = tmp_path / 'fictional-app'
    executable.touch()
    monkeypatch.setattr(sys, 'argv', ['tools.desktop_smoke', str(executable)])
    monkeypatch.setattr(desktop_smoke.shutil, 'which', lambda _: None)
    monkeypatch.setattr(desktop_smoke, 'prepare_fictional', lambda _: pytest.fail('prepared matches'))
    with pytest.raises(SystemExit, match='Node.js'):
        desktop_smoke.main()
