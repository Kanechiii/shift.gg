"""Only fictional temporary files are used by these setup checks."""
from pathlib import Path

import pytest
import zstandard

from tests.test_importer import feed, game_row, write_feed, write_indexes


@pytest.fixture
def sample(tmp_path, monkeypatch):
    root = tmp_path / 'invented sample'
    for key in ('CI', 'GITHUB_ACTIONS'):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv('STL_DATA_DIR', str(root))
    series = ['81', '82', '83', '84']
    write_indexes(root, [game_row('lotus', sid) for sid in series] + [game_row('beta', '85')])
    extra = root / 'val-ability-supplements'
    extra.mkdir()
    for sid in series:
        write_feed(root, feed('lotus'), sid)
        (extra / f'{sid}.jsonl.zst').write_bytes(zstandard.ZstdCompressor().compress(b'{}'))
    return root


def test_index_first_header_check_without_enumeration_or_output_files(sample, monkeypatch, capsys):
    from scout import preflight
    opened = []
    original = Path.open

    def observe(path, mode='r', *args, **kwargs):
        assert mode in ('r', 'rb')
        opened.append(path.relative_to(sample).as_posix())
        return original(path, mode, *args, **kwargs)

    for name in ('iterdir', 'rglob', 'glob'):
        monkeypatch.setattr(Path, name, lambda *args: pytest.fail('No file discovery'))
    monkeypatch.setattr(Path, 'open', observe)
    assert preflight.main() == 0
    assert opened[:2] == ['val/series.csv', 'meta/games.csv']
    assert len(opened) == 10 and not any('85' in p for p in opened)
    assert capsys.readouterr().out.strip() == 'Ready. Both indexes and the four reference pairs passed the header check.'


@pytest.mark.parametrize('broken', ['val/series.csv', 'meta/games.csv', 'val/events_81_grid.jsonl.zst',
                                    'val-ability-supplements/83.jsonl.zst'])
def test_missing_or_bad_inputs_do_not_print_paths_or_records(sample, broken, capsys):
    from scout import preflight
    (sample / broken).write_bytes(b'fictional-private-marker')
    assert preflight.main() == 1
    out = capsys.readouterr()
    assert 'Check' in out.out and not out.err
    assert all(part not in out.out for part in (str(sample), broken, 'fictional-private-marker', 'Sky Cup'))


def test_partial_sample_stops_before_reading_feeds(sample, capsys):
    from scout import preflight
    write_indexes(sample, [game_row('lotus', '81')])
    assert preflight.main() == 1
    assert 'four' in capsys.readouterr().out


@pytest.mark.parametrize('key', ['CI', 'GITHUB_ACTIONS'])
@pytest.mark.parametrize('value', ['true', ''])
@pytest.mark.usefixtures('sample')
def test_ci_refuses_even_an_explicit_source_before_reading_any_files(key, value, monkeypatch, capsys):
    from scout import preflight
    monkeypatch.setenv(key, value)
    monkeypatch.setattr(Path, 'open', lambda *args: pytest.fail('CI must never open local files'))
    assert preflight.main() == 1
    assert 'CI' in capsys.readouterr().out


@pytest.mark.usefixtures('sample')
def test_preflight_rejects_expired_access(monkeypatch, capsys):
    from scout import preflight
    monkeypatch.setattr('scout.period.in_period', lambda: False)
    assert preflight.main() == 1
    assert 'closed' in capsys.readouterr().out


def test_preflight_requires_a_separate_absolute_root(sample, monkeypatch):
    from scout import preflight
    monkeypatch.chdir(sample.parent)
    monkeypatch.setenv('STL_DATA_DIR', sample.name)
    assert preflight.main() == 1
    monkeypatch.setenv('STL_DATA_DIR', str(sample))
    monkeypatch.setattr('scout.catalog.PROJECT', sample.parent)
    assert preflight.main() == 1
