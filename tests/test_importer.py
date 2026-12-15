"""Synthetic sessions for exercising the local importer and its two indexes."""
import csv
import json

import pytest
import zstandard
from scout.importer import load


def event(kind, actor="", target="", games=None, **extra):
    row = {"type": kind, "actor": {"id": actor}, "target": {"id": target}, **extra}
    if games is not None:
        row.update(includesFullState=True, seriesState={"games": games, "valid": True})
    return row


def game(g, finished, score=1):
    team = {"name": "Cloud9 GC", "id": "X", "score": score, "players": [
        {"id": str(i), "character": {"name": "Vesper"}, "inventory": {"items": [{"id": "other", "quantity": 1}]}}
        for i in range(5)]}
    opponent = {"id": "Y", "name": "Skybirds", "score": 0, "players": [
        {"id": f"y{i}", "character": {"name": "Aurora"}} for i in range(5)]}
    return {"id": g, "started": True, "finished": finished, "map": {"name": g},
            "titleVersion": {"name": "13.02"}, "teams": [team, opponent],
            "segments": [{"id": "1", "type": "round", "sequenceNumber": 1, "finished": finished,
                          "teams": [{"id": "X", "side": "defender" if g == "alpha" else "attacker"},
                                    {"id": "Y", "side": "attacker" if g == "alpha" else "defender"}]}]}


def feed(g, score=1):
    return [event("game-started-round", g, "1"), event("round-ended-freezetime", "1", games=[game(g, False)]),
            event("game-ended-round", g, "1"), event("series-ended-game", "series", g, [game(g, True, score)])]


def series_row(series='8', **changes):
    return dict(series_id=series, event='Sky Cup', stage='Playoffs', scheduled_start='2026-08-11T09:00:00Z',
                teams='Cloud9 GC vs Skybirds', file=f'val/events_{series}_grid.jsonl.zst',
                ability_supplement=f'val-ability-supplements/{series}.jsonl.zst') | changes


def game_row(game_id, series='8', session=1, **changes):
    return dict(title='val', series_id=series, game_id=game_id, session=session, session_valid=True,
                finished=True, patch='13.02', map=game_id, started_at='2026-08-11T10:00:00Z',
                team1_id='X', team2_id='Y', team1_name='Cloud9 GC', team2_name='Skybirds') | changes


def write_indexes(root, games, series=None):
    if series is None:
        series = [series_row(s) for s in dict.fromkeys(g['series_id'] for g in games)]
    for path, rows, columns in [(root / 'val/series.csv', series, series_row()),
                                (root / 'meta/games.csv', games, game_row('alpha'))]:
        path.parent.mkdir(exist_ok=True, parents=True)
        with path.open('w', newline='', encoding='utf-8-sig') as f:
            writer = csv.DictWriter(f, fieldnames=list(columns))
            writer.writeheader()
            writer.writerows(rows)


def write_feed(root, events, series='8'):
    folder = root / 'val'
    folder.mkdir(exist_ok=True, parents=True)
    data = [dict(seriesId=series, occurredAt=f'2026-08-11T10:00:{n:02}.000Z', events=[e])
            for n, e in enumerate(events)]
    (folder / f'events_{series}_grid.jsonl.zst').write_bytes(zstandard.ZstdCompressor().compress(
        "\n".join(map(json.dumps, data)).encode()))


def save(root, events):
    games = []
    session = 1
    for n, e in enumerate(events):
        if n and e['type'] == 'grid-started-feed':
            session += 1
        if e['type'] == 'series-ended-game':
            games.append(game_row(e['target']['id'], session=session))
    write_indexes(root, games)
    write_feed(root, events)


def map_pair():
    events = feed('alpha') + feed('beta')
    events[-1]['seriesState']['games'].insert(0, game('alpha', True))
    return events


@pytest.fixture
def two_maps(tmp_path):
    save(tmp_path, [event('grid-started-feed')] + map_pair())
    return tmp_path


def test_two_maps(two_maps):
    rows = load(two_maps, ['8']).rounds
    assert len(rows) == 2
    assert len({r['key'] for r in rows}) == 2
    assert [r['side'] for r in rows] == ['defender', 'attacker']


def test_two_maps_invalid_and_rollback(tmp_path):
    events = feed("void") + [event("series-!started-game", "series", "void")] + feed("bad", 2) + feed("fine")
    events[-1]["seriesState"]["games"].extend([game("void", True), game("bad", True, 2)])
    save(tmp_path, events)
    review = load(tmp_path, ['8'])
    assert [r['map'] for r in review.rounds] == ["fine"]
    assert any('score' in w for w in review.warnings)


def test_two_maps_invalid_session(tmp_path):
    invalid = event('grid-ended-feed', includesFullState=True, seriesState={'valid': False})
    save(tmp_path, feed("bad") + [invalid, event("grid-started-feed")] + feed("fine"))
    assert [r['map'] for r in load(tmp_path, ['8']).rounds] == ['fine']


def player(i, op=False):
    return {'id': str(i), 'inventory': {'items': [{'id': 'operator' if op else 'other', 'quantity': 1}]}}


def test_inventory():
    from scout.importer import status
    incomplete = {'players': [player(i) for i in range(4)]}
    two_holders = {'players': [player(i, i < 2) for i in range(5)]}
    assert status(incomplete) == 'unknown'
    assert status(two_holders) == 'with'
    complete = {'players': [player(i) for i in range(5)]}
    assert status(complete) == 'without'
    assert status({'players': [player(1)] * 5}) == 'unknown'
    for invalid in [[], [{'id': 'other'}], [{'id': 'operator', 'quantity': -1}]]:
        complete['players'][0]['inventory']['items'] = invalid
        assert status(complete) == 'unknown'


def test_inventory_scope(tmp_path):
    events = map_pair()
    events[1]['seriesState']['games'][0]['teams'][0]['players'][1] = player(1, True)
    events[5]['seriesState']['games'].insert(0, game('alpha', True))
    save(tmp_path, events)
    assert [r['inventory'] for r in load(tmp_path, ['8']).rounds] == ['with', 'without']


def test_inventory_conflict(tmp_path):
    events = feed('alpha')
    other = feed('alpha')[1]
    other['seriesState']['games'][0]['teams'][0]['players'][0] = player(0, True)
    save(tmp_path, events[:2] + [other] + events[2:])
    assert load(tmp_path, ['8']).rounds[0]['inventory'] == 'unknown'


def test_casts_order_and_duplicates():
    from scout.importer import points
    base = dict(agent='vesper', ability='tripwire', second=2, point=[1, 2], quality='ok')
    duplicate_and_late = [dict(base, second=-1), dict(base, second=0, quality='missing_after'), base,
                          dict(base, point=[2, 3]), dict(base, ability='last', second=5)]
    assert len(points(duplicate_and_late, 5)) == 1
    assert points(duplicate_and_late, 5)[0]['point'] == [1, 2]
    assert points([dict(base, quality="gap_exceeded")], 5)[0]['point'] is None


def test_casts_join(tmp_path):
    es = feed("alpha")
    es.insert(1, event("player-used-ability", "0", "tripwire", id="cast1"))
    save(tmp_path, es)
    d = tmp_path / 'val-ability-supplements'
    d.mkdir()
    row = dict(grid_event_id='cast1', game_id='alpha', player_id='0', in_grid=True, ability='tripwire',
               occurred_at='2026-08-11T10:00:01.000Z', quality='ok', interpolated={'position': {'x': 500, 'y': -10}})
    for change in ({}, {'player_id': '1'}, {'game_id': 'beta'}, {'occurred_at': '2026-08-11T10:00:00Z'}):
        (d / '8.jsonl.zst').write_bytes(zstandard.ZstdCompressor().compress(json.dumps(row | change).encode()))
        cast = load(tmp_path, ['8']).rounds[0]['casts'][0]
        assert cast['point'] == (None if change else [5, -.1])


def test_reversed_freeze_and_game_end(tmp_path):
    es = feed('alpha')
    corrected = feed('alpha')[1]
    corrected['seriesState']['games'][0]['teams'][0]['players'][0] = player(0, True)
    reverse = event('round-!ended-freezetime', '1')
    save(tmp_path, es[:2] + [reverse, corrected] + es[2:])
    assert load(tmp_path, ['8']).rounds[0]['inventory'] == 'with'
    save(tmp_path, es[:2] + [reverse] + es[2:])
    assert load(tmp_path, ['8']).rounds[0]['inventory'] == 'unknown'
    save(tmp_path, es + [event('series-!ended-game', 'series', 'alpha')])
    assert not load(tmp_path, ['8']).rounds
    save(tmp_path, es + [event('series-!ended-game', 'series', 'alpha'), es[-1]])
    assert len(load(tmp_path, ['8']).rounds) == 1


def test_distinct_session_game_and_chronology(tmp_path):
    first, second = feed('alpha'), feed('alpha')
    first[-1]['seriesState']['games'][0]['startedAt'] = '2026-08-11T15:00:00Z'
    second[-1]['seriesState']['games'][0]['startedAt'] = '2026-08-11T15:45:00Z'
    save(tmp_path, first + [event('grid-started-feed')] + second)
    a, b = load(tmp_path, ['8']).rounds
    assert a['session'] != b['session']
    assert b['startedAt'] - a['startedAt'] == 45 * 60


def test_freeze_requires_active_game(tmp_path):
    old, active = feed('alpha'), feed('beta')
    stale = game('alpha', False)
    stale['teams'][0]['players'][0]['inventory']['items'][0]['id'] = 'operator'
    active[1]['seriesState']['games'].append(stale)
    active[-1]['seriesState']['games'].append(game('alpha', True))
    save(tmp_path, old + active)
    assert [r['inventory'] for r in load(tmp_path, ['8']).rounds] == ['without', 'without']


@pytest.mark.parametrize('games', [[], [game('alpha', False)], [game('beta', True)]])
def test_last_full_state_replaces_previous_finals(tmp_path, games):
    save(tmp_path, feed('alpha') + [event('grid-ended-feed', games=games)])
    assert not load(tmp_path, ['8']).rounds


@pytest.mark.parametrize('valid', [None, False])
def test_last_state_must_confirm_session_validity(tmp_path, valid):
    last = event('grid-ended-feed', games=[game('alpha', True)])
    if valid is None:
        del last['seriesState']['valid']
    else:
        last['seriesState']['valid'] = valid
    save(tmp_path, feed('alpha') + [last])
    with pytest.raises(ValueError):
        load(tmp_path, ['8'])


def test_game_end_reversal_persists_until_corrected(tmp_path):
    events = feed('alpha') + [event('series-!ended-game', 'series', 'alpha'),
                              event('grid-ended-feed', games=[game('alpha', True)])]
    save(tmp_path, events)
    assert not load(tmp_path, ['8']).rounds


def test_only_indexed_sessions_and_valid_games(tmp_path):
    events = map_pair() + [event('grid-started-feed')] + map_pair()
    write_feed(tmp_path, events)
    write_indexes(tmp_path, [game_row('alpha', session_valid=False), game_row('beta', finished=False),
                             game_row('beta', session=2)])
    rows = load(tmp_path, ['8']).rounds
    assert [(r['session'], r['game']) for r in rows] == [(2, 'beta')]


@pytest.mark.parametrize('field', ['patch', 'team', 'map'])
def test_last_state_must_match_indexed_game(tmp_path, field):
    events = map_pair()
    final_game = events[-1]['seriesState']['games'][0]
    if field == 'team':
        final_game['teams'][0]['id'] = 'Z'
    elif field == 'patch':
        final_game['titleVersion']['name'] = '13.03'
    else:
        final_game['map']['name'] = 'gamma'
    save(tmp_path, events)
    assert [r['game'] for r in load(tmp_path, ['8']).rounds] == ['beta']


def test_missing_indexed_session_is_not_replaced_by_another(tmp_path):
    write_feed(tmp_path, feed('alpha'))
    write_indexes(tmp_path, [game_row('alpha', session=2)])
    with pytest.raises(ValueError):
        load(tmp_path, ['8'])


def test_unindexed_supplement_is_never_loaded(tmp_path):
    write_feed(tmp_path, feed('alpha'))
    write_indexes(tmp_path, [game_row('alpha')], [series_row(ability_supplement='')])
    folder = tmp_path / 'val-ability-supplements'
    folder.mkdir()
    (folder / '8.jsonl.zst').write_bytes(b'not compressed')
    assert load(tmp_path, ['8']).rounds[0]['issue'] == 'Missing ability supplement'


@pytest.mark.parametrize('changes', [{}, dict(seriesState=None), dict(seriesState={})])
def test_full_flag_without_series_state_keeps_previous_snapshot(tmp_path, changes):
    tail = event('grid-ended-feed', includesFullState=True, **changes)
    save(tmp_path, map_pair() + [tail])
    assert [r['game'] for r in load(tmp_path, ['8']).rounds] == ['alpha', 'beta']


@pytest.mark.parametrize('separate_session', [False, True])
def test_unselected_freeze_data_cannot_invalidate_selected_game(tmp_path, separate_session):
    events = feed('beta' if separate_session else 'alpha')
    del events[1]['seriesState']['games'][0]['teams']
    if separate_session:
        events.append(event('grid-started-feed'))
    events.extend(feed('beta'))
    write_feed(tmp_path, events)
    write_indexes(tmp_path, [game_row('beta', session=2 if separate_session else 1)])
    assert [r['game'] for r in load(tmp_path, ['8']).rounds] == ['beta']


def test_game_restart_discards_canceled_windows(tmp_path):
    events = feed('alpha') + [event('series-!started-game', 'series', 'alpha'),
                              event('series-started-game', 'series', 'alpha'), feed('alpha')[-1]]
    write_indexes(tmp_path, [game_row('alpha')])
    write_feed(tmp_path, events)
    row = load(tmp_path, ['8']).rounds[0]
    assert row['inventory'] == 'unknown'
    assert row['issue'] == 'Missing round boundary'


def test_repeated_game_id_needs_supplement_from_its_own_session(tmp_path):
    first = feed('alpha')
    first.insert(1, event('player-used-ability', '0', 'tripwire', id='cast1'))
    save(tmp_path, first + [event('grid-started-feed')] + feed('alpha'))
    d = tmp_path / 'val-ability-supplements'
    d.mkdir()
    row = dict(grid_event_id='cast1', game_id='alpha', player_id='0', in_grid=True, ability='tripwire',
               occurred_at='2026-08-11T10:00:01.000Z', quality='ok', interpolated={'position': {'x': 5, 'y': 0}})
    (d / '8.jsonl.zst').write_bytes(zstandard.ZstdCompressor().compress(json.dumps(row).encode()))
    a, b = load(tmp_path, ['8']).rounds
    assert not a['issue']
    assert b['issue'] == 'Missing ability supplement'
