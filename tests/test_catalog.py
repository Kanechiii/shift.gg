"""Exercise metadata-only selection against temporary, invented inputs."""
from pathlib import Path
from typing import Any

import pytest

from scout import period
from scout.catalog import Catalog
from scout.importer import load
from tests.test_importer import (
    event, feed, game, game_row, map_pair, save, series_row, snapshot_games, write_feed, write_indexes,
)


def test_no_directory_discovery_and_both_indexes_required(tmp_path, monkeypatch):
    def forbidden(*_args, **_kwargs):
        pytest.fail('Data directories must not be enumerated')

    for name in ('glob', 'rglob', 'iterdir'):
        monkeypatch.setattr(Path, name, forbidden)
    for index in ('val/series.csv', 'meta/games.csv'):
        save(tmp_path, feed('lotus'))
        (tmp_path / index).unlink()
        for requested in (None, ['8']):
            with pytest.raises(ValueError):
                load(tmp_path, requested)


@pytest.mark.parametrize('ids', [[], ['9'], ['8', '9'], ['../8'], [8], '8'])
def test_explicit_ids_must_exist_in_both_indexes(tmp_path, ids):
    save(tmp_path, feed('lotus'))
    write_feed(tmp_path, feed('lotus'), '9')
    with pytest.raises(ValueError):
        load(tmp_path, ids)


@pytest.mark.parametrize('changes', [
    dict(session_valid=False), dict(finished=False), dict(title='unrelated'), dict(session=0),
    dict(game_id=''), dict(patch=''), dict(team1_id=''),
])
def test_invalid_index_rows_cannot_authorize_a_series(tmp_path, changes):
    write_feed(tmp_path, feed('lotus'))
    write_indexes(tmp_path, [game_row('lotus') | changes])
    with pytest.raises(ValueError):
        load(tmp_path, ['8'])


@pytest.mark.parametrize('bad', [
    dict(file='../elsewhere.zst'), dict(file='val/events_9_grid.jsonl.zst'),
    dict(ability_supplement='val-ability-supplements/9.jsonl.zst'),
])
def test_index_must_name_the_canonical_files(tmp_path, bad):
    write_feed(tmp_path, feed('lotus'))
    write_indexes(tmp_path, [game_row('lotus')], [series_row(**bad)])
    with pytest.raises(ValueError):
        load(tmp_path, ['8'])


def make_test_link(path, target, **options):
    try:
        path.symlink_to(target, **options)
    except OSError as error:
        if getattr(error, 'winerror', None) == 1314:
            pytest.skip('This Windows account cannot create test symlinks.')
        raise


@pytest.mark.parametrize('relative', [
    'val/series.csv', 'meta/games.csv', 'val/events_8_grid.jsonl.zst', 'val-ability-supplements/8.jsonl.zst',
])
def test_no_files_can_escape_via_symlinks(tmp_path, relative):
    root = tmp_path / 'data'
    save(root, feed('lotus'))
    path = root / relative
    outside = tmp_path / 'elsewhere'
    if path.exists():
        path.rename(outside)
    else:
        path.parent.mkdir()
        outside.touch()
    make_test_link(path, outside)
    with pytest.raises(ValueError):
        load(root, ['8'])


def test_project_root_and_nested_checkout_rejected(tmp_path, monkeypatch):
    project = tmp_path / 'project'
    monkeypatch.setattr('scout.catalog.PROJECT', project)
    save(project, feed('lotus'))
    save(project / 'nested', feed('lotus'))
    for root in (project, project / 'nested'):
        with pytest.raises(ValueError):
            load(root, ['8'])


@pytest.mark.parametrize('root', [None, ''])
def test_missing_external_root_rejected(root: Any):
    # Deliberately exercise invalid inputs without widening the public Path contract.
    with pytest.raises(ValueError):
        load(root, ['8'])


def test_alias_of_project_root_rejected(tmp_path, monkeypatch):
    project = tmp_path / 'project'
    monkeypatch.setattr('scout.catalog.PROJECT', project)
    save(project, feed('lotus'))
    alias = tmp_path / 'alias'
    make_test_link(alias, project, target_is_directory=True)
    with pytest.raises(ValueError):
        load(alias, ['8'])


def test_reference_opens_only_lotus_series_but_includes_their_other_maps(tmp_path):
    selected = ['81', '82', '83', '84']
    rows = [game_row('lotus', '85', patch='13.03'), game_row('beta', '86')]
    for series in selected:
        events = feed('lotus') + feed('beta')
        snapshot_games(events[-1]).append(game('lotus', True))
        write_feed(tmp_path, events, series)
        rows.extend([game_row('lotus', series), game_row('beta', series)])
    write_indexes(tmp_path, rows)
    review = load(tmp_path)
    assert len(review.rounds) == 8
    assert {r['match'] for r in review.rounds} == set(selected)
    assert {r['map'] for r in review.rounds} == {'lotus', 'beta'}


def test_reference_does_not_fall_back_when_missing(tmp_path):
    save(tmp_path, feed('alpha'))
    with pytest.raises(ValueError):
        load(tmp_path)


def test_unavailable_selection_never_discloses_input(tmp_path):
    write_indexes(tmp_path, [game_row('lotus')])
    for broken in (None, b'private-label'):
        if broken is not None:
            (tmp_path / 'val/events_8_grid.jsonl.zst').write_bytes(broken)
        with pytest.raises(ValueError) as exc:
            load(tmp_path, ['8'])
        assert all(value not in str(exc.value) for value in ('private-label', str(tmp_path), 'events_8', 'Cloud9 GC'))


def test_only_public_metadata_for_valid_indexed_choices(tmp_path):
    # No compressed files are present or needed to build this menu.
    write_indexes(tmp_path, [
        game_row('alpha'), game_row('beta'), game_row('alpha', session=2),
        game_row('lotus', '9'), game_row('void', session_valid=False), game_row('open', finished=False),
        game_row('elsewhere', title='unrelated'), game_row('gamma', patch='13.03'),
    ], [series_row()])
    catalog = Catalog(tmp_path)
    rows = catalog.entries()
    assert len(rows) == len({r['key'] for r in rows}) == 4
    for row in rows:
        assert isinstance(row['key'], str) and row['key'] and row['key'] != '8'
        assert row == dict(key=row['key'], event='Sky Cup', stage='Playoffs', date='2026-08-11',
                           team={'X': 'Cloud9 GC', 'Y': 'Skybirds'}[row['teamId']], teamId=row['teamId'],
                           patch=row['patch'], maps={'13.02': ['alpha', 'beta'], '13.03': ['gamma']}[row['patch']])
    assert catalog.entries() == rows and catalog.reference_keys() == []


def test_picker_uses_id_for_identical_display_names(tmp_path):
    events = feed('lotus')
    for e in (events[1], events[-1]):
        snapshot_games(e)[0]['teams'][1]['name'] = 'Cloud9 GC'
    write_feed(tmp_path, events)
    write_indexes(tmp_path, [game_row('lotus', team2_name='Cloud9 GC')])
    catalog = Catalog(tmp_path)
    assert {r['teamId'] for r in catalog.entries()} == {'X', 'Y'}
    for row in catalog.entries():
        review = catalog.select([row['key']])
        assert [r['teamId'] for r in review.rounds] == [row['teamId']]
    assert catalog.reference_keys() == []
    with pytest.raises(ValueError):
        load(tmp_path, ['8'])


def test_picker_selects_only_one_patch_and_only_opens_selected_series(tmp_path):
    events = map_pair()
    snapshot_games(events[-1])[1]['titleVersion']['name'] = '13.03'
    write_feed(tmp_path, events)
    write_indexes(tmp_path, [game_row('alpha'), game_row('beta', patch='13.03'), game_row('lotus', '9')])
    catalog = Catalog(tmp_path)
    for row in catalog.entries():
        if row['maps'] == ['lotus']:
            continue
        review = catalog.select([row['key']])
        assert [(r['match'], r['teamId'], r['patch'], r['map']) for r in review.rounds] == [
            ('8', row['teamId'], row['patch'], row['maps'][0])
        ]


@pytest.mark.parametrize('attribute', ['event', 'team', 'patch'])
def test_groups_are_not_interchangeable(tmp_path, attribute):
    write_feed(tmp_path, feed('lotus'))
    other = feed('lotus')
    game_changes = {}
    series_changes = {}
    if attribute == 'event':
        series_changes['event'] = 'Night Cup'
    elif attribute == 'patch':
        game_changes['patch'] = '13.03'
        snapshot_games(other[-1])[0]['titleVersion']['name'] = '13.03'
    else:
        game_changes['team1_id'] = 'Z'
        for e in (other[1], other[-1]):
            final = snapshot_games(e)[0]
            final['teams'][0]['id'] = final['segments'][0]['teams'][0]['id'] = 'Z'
    write_feed(tmp_path, other, '9')
    write_indexes(tmp_path, [game_row('lotus'), game_row('lotus', '9', **game_changes)],
                  [series_row(), series_row('9', **series_changes)])
    catalog = Catalog(tmp_path)
    keys = [r['key'] for r in catalog.entries() if r['team'] == 'Cloud9 GC']
    assert len(keys) == 2
    assert all(catalog.select([key]).rounds for key in keys)
    with pytest.raises(ValueError):
        catalog.select(keys)
    if attribute != 'patch':
        assert catalog.reference_keys() == []


def test_unique_keys_from_this_catalog_and_eight_series_limit(tmp_path):
    series = [str(i) for i in range(1, 10)]
    write_indexes(tmp_path, [game_row('lotus', s) for s in series])
    for s in series:
        write_feed(tmp_path, feed('lotus'), s)
    catalog = Catalog(tmp_path)
    keys = [r['key'] for r in catalog.entries() if r['teamId'] == 'X']
    assert catalog.reference_keys() == []
    assert len(catalog.select(keys[:8]).rounds) == 8
    foreign = Catalog(tmp_path).entries()[0]['key']
    for invalid in ([], keys, [keys[0], keys[0]], [foreign], ['1']):
        with pytest.raises(ValueError):
            catalog.select(invalid)


@pytest.mark.parametrize('invalid', [[None], [[]], None, 'single-key'])
def test_catalog_rejects_malformed_selection(tmp_path, invalid: Any):
    # Exercise values outside the declared list[str] contract.
    save(tmp_path, feed('lotus'))
    catalog = Catalog(tmp_path)
    if invalid == 'single-key':
        invalid = catalog.entries()[0]['key']
    with pytest.raises(ValueError):
        catalog.select(invalid)


def test_reference_keys_available_without_opening_feeds(tmp_path):
    write_indexes(tmp_path, [game_row('lotus'), game_row('alpha'), game_row('lotus', '9'),
                             game_row('lotus', '10', patch='13.03')])
    catalog = Catalog(tmp_path)
    keys = catalog.reference_keys()
    assert len(keys) == 2
    assert {r['key'] for r in catalog.entries() if r['teamId'] == 'X' and r['patch'] == '13.02'} == set(keys)


def test_invalidated_selection_cannot_be_reviewed(tmp_path):
    save(tmp_path, feed('lotus') + [event('grid-ended-feed', games=[])])
    catalog = Catalog(tmp_path)
    with pytest.raises(ValueError):
        catalog.select(catalog.reference_keys())


def test_cutoff_applies_to_open_catalog_and_new_imports(tmp_path, monkeypatch):
    save(tmp_path, feed('lotus'))
    catalog = Catalog(tmp_path)
    keys = catalog.reference_keys()
    monkeypatch.setattr(period, 'now_utc', lambda: period.CLOSE)
    with pytest.raises(ValueError):
        catalog.select(keys)
    with pytest.raises(ValueError):
        Catalog(tmp_path)
    with pytest.raises(ValueError):
        load(tmp_path)


def test_repeated_series_in_cli_is_an_error(tmp_path):
    save(tmp_path, feed('alpha'))
    with pytest.raises(ValueError):
        load(tmp_path, ['8', '8'])


def test_multi_series_cli_rejects_silent_partial_results(tmp_path):
    write_feed(tmp_path, feed('alpha'))
    write_feed(tmp_path, feed('alpha') + [event('grid-ended-feed', games=[])], '9')
    write_indexes(tmp_path, [game_row('alpha'), game_row('alpha', series='9')])
    with pytest.raises(ValueError):
        load(tmp_path, ['8', '9'])


@pytest.mark.parametrize('number', [1314, 5])
def test_only_missing_windows_symlink_privilege_can_skip(tmp_path, monkeypatch, number):
    class WindowsRefusal(OSError):
        winerror = number

    def denied(*_args, **_kwargs):
        raise WindowsRefusal('Synthetic refusal')

    monkeypatch.setattr(Path, 'symlink_to', denied)
    with pytest.raises(pytest.skip.Exception if number == 1314 else OSError):
        make_test_link(tmp_path / 'stub', tmp_path / 'target')


@pytest.mark.parametrize('conflict', ['series', 'game'])
def test_conflicting_index_rows_are_never_resolved_by_file_order(tmp_path, conflict):
    games = [game_row('alpha')]
    series = [series_row()]
    if conflict == 'series':
        series.append(series_row(event='Other event'))
    else:
        games.append(game_row('alpha', map='beta'))
    for order in (1, -1):
        write_indexes(tmp_path, games[::order], series[::order])
        with pytest.raises(ValueError):
            Catalog(tmp_path)


def test_expiry_during_an_import_discards_the_result(tmp_path, monkeypatch):
    from scout import importer
    save(tmp_path, feed('alpha'))
    original = importer.Session.finish

    def expire(session, review):
        original(session, review)
        monkeypatch.setattr(period, 'now_utc', lambda: period.CLOSE)

    monkeypatch.setattr(importer.Session, 'finish', expire)
    with pytest.raises(ValueError, match='closed'):
        load(tmp_path, ['8'])


@pytest.mark.parametrize('flag', ['session_valid', 'finished'])
def test_conflicting_index_flags_cannot_authorize_a_game(tmp_path, flag):
    row = game_row('alpha')
    write_indexes(tmp_path, [row, row | {flag: False}])
    with pytest.raises(ValueError):
        Catalog(tmp_path)
