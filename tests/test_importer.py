"""Synthetic sessions for exercising the local importer and its two indexes."""
from collections.abc import Mapping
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


def snapshot_state(item: Mapping[str, object]) -> dict:
    """Check the fixture shape before a test changes the original snapshot."""
    state = item.get('seriesState')
    assert isinstance(state, dict), 'Expected a series snapshot'
    return state


def snapshot_games(item: Mapping[str, object]) -> list[dict]:
    games = snapshot_state(item).get('games')
    assert isinstance(games, list) and all(isinstance(g, dict) for g in games), 'Expected a list of games'
    return games


def game(g: str, finished: bool, score: int = 1) -> dict:
    team = {"name": "Cloud9 GC", "id": "X", "score": score, "players": [
        {"id": str(i), "character": {"name": ("Vesper", "Mist", "Lumen", "Dune", "Quartz")[i]}, "inventory": {"items": [{"id": "other", "quantity": 1}]}}
        for i in range(5)]}
    opponent = {"id": "Y", "name": "Skybirds", "score": 0, "players": [
        {"id": f"y{i}", "character": {"name": ("Aurora", "Breeze", "Quartz", "Orbit", "Frost")[i]}} for i in range(5)]}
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
    data = [dict(seriesId=series, sequenceNumber=n + 1, occurredAt=f'2026-08-11T10:00:{n:02}.000Z', events=[e])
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
    snapshot_games(events[-1]).insert(0, game('alpha', True))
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
    snapshot_games(events[-1]).extend([game("void", True), game("bad", True, 2)])
    save(tmp_path, events)
    review = load(tmp_path, ['8'])
    assert [r['map'] for r in review.rounds] == ["fine"]
    assert any('score' in w for w in review.warnings)


def test_two_maps_invalid_session(tmp_path):
    invalid = event('grid-ended-feed', includesFullState=True, seriesState={'valid': False})
    save(tmp_path, feed("bad") + [invalid, event("grid-started-feed")] + feed("fine"))
    assert [r['map'] for r in load(tmp_path, ['8']).rounds] == ['fine']


def player(i: int, op: bool = False) -> dict:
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
    snapshot_games(events[1])[0]['teams'][0]['players'][1] = player(1, True)
    snapshot_games(events[5]).insert(0, game('alpha', True))
    save(tmp_path, events)
    assert [r['inventory'] for r in load(tmp_path, ['8']).rounds] == ['with', 'without']


def test_inventory_conflict(tmp_path):
    events = feed('alpha')
    other = feed('alpha')[1]
    snapshot_games(other)[0]['teams'][0]['players'][0] = player(0, True)
    save(tmp_path, events[:2] + [other] + events[2:])
    assert load(tmp_path, ['8']).rounds[0]['inventory'] == 'unknown'


@pytest.mark.parametrize('bad', [
    None, dict(id='0', inventory='unknown'), dict(id='0', inventory=dict(items=[None])),
    dict(id=12, inventory=dict(items=[dict(id='other', quantity=1)])),
    dict(id='0', inventory=dict(items=[dict(id='operator', quantity=q) for q in (0, 1)])),
])
def test_unusable_inventory_preserves_the_rest_of_the_round(tmp_path, bad):
    events = scored()
    snapshot_games(events[1])[0]['teams'][0]['players'][0] = bad
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert (row['inventory'], row['loadout'], row['won'], row['planted']) == ('unknown', 12345, True, True)


def test_observed_holder_is_enough_but_incomplete_negatives_are_unknown():
    from scout.importer import status
    assert status(dict(players=[player(0, True)])) == 'with'
    assert status(dict(players=[player(0)])) == 'unknown'
    assert status(dict(players=[player(0), player(0, True)])) == 'unknown'


def test_casts_order_and_duplicates():
    from scout.importer import points
    base = dict(agent='vesper', ability='tripwire', second=2, point=[1, 2], quality='ok')
    duplicate_and_late = [dict(base, second=-1), dict(base, second=0, quality='missing_after'), base,
                          dict(base, point=[2, 3]), dict(base, ability='last', second=5)]
    assert len(points(duplicate_and_late, 5)) == 1
    assert points(duplicate_and_late, 5)[0]['point'] == [1, 2]
    assert points(duplicate_and_late, 5)[0]['second'] == 2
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
        review = load(tmp_path, ['8'])
        cast = review.rounds[0]['casts'][0]
        assert cast['point'] == (None if change else [5, -.1])
        assert bool(review.floors) == (not change)


def test_reversed_freeze_and_game_end(tmp_path):
    es = feed('alpha')
    snapshot_games(es[1])[0]['teams'][0]['players'][0]['position'] = dict(x=100, y=200)
    corrected = feed('alpha')[1]
    snapshot_games(corrected)[0]['teams'][0]['players'][0] = player(0, True)
    reverse = event('round-!ended-freezetime', '1')
    save(tmp_path, es[:2] + [reverse, corrected] + es[2:])
    review = load(tmp_path, ['8'])
    assert review.rounds[0]['inventory'] == 'with'
    assert not review.floors
    save(tmp_path, es[:2] + [reverse] + es[2:])
    assert load(tmp_path, ['8']).rounds[0]['inventory'] == 'unknown'
    save(tmp_path, es + [event('series-!ended-game', 'series', 'alpha')])
    with pytest.raises(ValueError, match='no eligible completed rounds'):
        load(tmp_path, ['8'])
    save(tmp_path, es + [event('series-!ended-game', 'series', 'alpha'), es[-1]])
    assert len(load(tmp_path, ['8']).rounds) == 1


def test_distinct_session_game_and_chronology(tmp_path):
    first, second = feed('alpha'), feed('alpha')
    snapshot_games(first[-1])[0]['startedAt'] = '2026-08-11T15:00:00Z'
    snapshot_games(second[-1])[0]['startedAt'] = '2026-08-11T15:45:00Z'
    save(tmp_path, first + [event('grid-started-feed')] + second)
    a, b = load(tmp_path, ['8']).rounds
    assert a['session'] != b['session']
    assert b['startedAt'] - a['startedAt'] == 45 * 60


def test_freeze_requires_active_game(tmp_path):
    old, active = feed('alpha'), feed('beta')
    stale = game('alpha', False)
    stale['teams'][0]['players'][0]['inventory']['items'][0]['id'] = 'operator'
    snapshot_games(active[1]).append(stale)
    snapshot_games(active[-1]).append(game('alpha', True))
    save(tmp_path, old + active)
    assert [r['inventory'] for r in load(tmp_path, ['8']).rounds] == ['without', 'without']


@pytest.mark.parametrize('games', [[], [game('alpha', False)], [game('beta', True)]])
def test_last_full_state_replaces_previous_finals(tmp_path, games):
    save(tmp_path, feed('alpha') + [event('grid-ended-feed', games=games)])
    with pytest.raises(ValueError, match='no eligible completed rounds'):
        load(tmp_path, ['8'])


@pytest.mark.parametrize('valid', [None, False])
def test_last_state_must_confirm_session_validity(tmp_path, valid):
    last = event('grid-ended-feed', games=[game('alpha', True)])
    if valid is None:
        del snapshot_state(last)['valid']
    else:
        snapshot_state(last)['valid'] = valid
    save(tmp_path, feed('alpha') + [last])
    with pytest.raises(ValueError):
        load(tmp_path, ['8'])


def test_game_end_reversal_persists_until_corrected(tmp_path):
    events = feed('alpha') + [event('series-!ended-game', 'series', 'alpha'),
                              event('grid-ended-feed', games=[game('alpha', True)])]
    save(tmp_path, events)
    with pytest.raises(ValueError, match='no eligible completed rounds'):
        load(tmp_path, ['8'])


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
    final_game = snapshot_games(events[-1])[0]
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
    del snapshot_games(events[1])[0]['teams']
    if separate_session:
        events.append(event('grid-started-feed'))
    events.extend(feed('beta'))
    write_feed(tmp_path, events)
    write_indexes(tmp_path, [game_row('beta', session=2 if separate_session else 1)])
    assert [r['game'] for r in load(tmp_path, ['8']).rounds] == ['beta']


def test_game_restart_discards_canceled_windows(tmp_path):
    events = feed('alpha') + [event('series-!started-game', 'series', 'alpha'),
                              event('series-started-game', 'series', 'alpha'), feed('alpha')[-1]]
    snapshot_games(events[1])[0]['teams'][0]['players'][0]['position'] = dict(x=100, y=200)
    write_indexes(tmp_path, [game_row('alpha')])
    write_feed(tmp_path, events)
    review = load(tmp_path, ['8'])
    assert not review.floors
    row = review.rounds[0]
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
    review = load(tmp_path, ['8'])
    a, b = review.rounds
    assert not a['issue']
    assert b['issue'] == 'Missing ability supplement'
    assert review.floors == [dict(map='alpha', games=1, positions=1, cells=[0, 0])]


@pytest.mark.parametrize('same_clock', [False, True])
def test_session_restart_never_reuses_an_ambiguous_position(tmp_path, same_clock):
    from scout.importer import stream

    def compress(records):
        return zstandard.ZstdCompressor().compress('\n'.join(map(json.dumps, records)).encode())

    first = scored()
    first.insert(1, event('player-used-ability', '0', 'echo', id='reused'))
    save(tmp_path, first + [event('grid-started-feed')] + first)
    path = tmp_path / 'val/events_8_grid.jsonl.zst'
    envelopes = list(stream(path))
    restart = len(first) + 1
    if same_clock:
        for previous, replayed in zip(envelopes, envelopes[restart:]):
            replayed['occurredAt'] = previous['occurredAt']
    path.write_bytes(compress(envelopes))
    folder = tmp_path / 'val-ability-supplements'
    folder.mkdir()
    origins = [dict(grid_event_id='reused', game_id='beta', player_id='0', in_grid=True, ability='echo',
                    occurred_at=envelopes[i]['occurredAt'], quality='ok',
                    interpolated=dict(position=dict(x=i * 100, y=0))) for i in (1, restart + 1)]
    (folder / '8.jsonl.zst').write_bytes(compress(origins[:1] if same_clock else origins))
    review = load(tmp_path, ['8'])
    rows = review.rounds
    assert [(r['session'], r['won']) for r in rows] == [(1, True), (2, True)]
    assert [r['casts'][0]['point'] for r in rows] == ([None, None] if same_clock else [[1, 0], [7, 0]])
    assert all(bool(r['issue']) == same_clock for r in rows)
    assert review.floors == ([] if same_clock else [dict(map='beta', games=2, positions=2, cells=[1, 0, 7, 0])])


def scored():
    events = feed('beta')
    final = snapshot_games(events[-1])[0]
    team = final['teams'][0]
    attack, defense = final['segments'][0]['teams']
    attack['won'], defense['won'] = True, False
    for row in (team, attack):
        row['objectives'] = [dict(type='plantBomb', completionCount=1)]
    snapshot_games(events[1])[0]['teams'][0]['loadoutValue'] = 12345
    return events


def test_team_observations_come_from_the_correct_snapshots(tmp_path):
    events = scored()
    snapshot_games(events[-1])[0]['teams'][0]['loadoutValue'] = 0
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert (row['won'], row['planted'], row['loadout']) == (True, True, 12345)
    events = feed('alpha')
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert (row['won'], row['planted'], row['loadout']) == (None, None, None)


@pytest.mark.parametrize('bad', [None, [None], 'unknown', [{}], [dict(type='plantBomb', completionCount=True)]])
def test_damaged_objective_is_not_a_confirmed_zero(tmp_path, bad):
    events = scored()
    final = snapshot_games(events[-1])[0]
    final['teams'][0]['objectives'][0]['completionCount'] = 0
    final['segments'][0]['teams'][0]['objectives'] = bad
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert row['planted'] is None
    assert row['won'] is True and row['loadout'] == 12345


@pytest.mark.parametrize('bad', [None, dict(id='0', character=3), dict(id='0', character=dict(name=3))])
def test_damaged_roster_only_excludes_utility(tmp_path, bad):
    from scout.serve import encode_review

    events = scored()
    snapshot_games(events[-1])[0]['teams'][0]['players'][0] = bad
    save(tmp_path, events)
    row, = json.loads(encode_review(load(tmp_path, ['8'])))['rounds']
    assert row['issue'] == 'Uncertain roster' and row['casts'] == []
    assert (row['inventory'], row['loadout'], row['won'], row['planted']) == ('without', 12345, True, True)


def test_conflicts_are_unknown_and_observed_zero_is_preserved(tmp_path):
    events = scored()
    final = snapshot_games(events[-1])[0]
    attack, defense = final['segments'][0]['teams']
    attack['won'], defense['won'] = False, True
    attack['objectives'] = []
    events.insert(2, feed('beta')[1])
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert (row['won'], row['planted'], row['loadout']) == (None, None, None)
    final['teams'][0]['objectives'][0]['completionCount'] = 0
    snapshot_games(events[2])[0]['teams'][0]['loadoutValue'] = 0
    events.insert(2, event('round-!ended-freezetime', '1'))
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert row['planted'] is False and row['loadout'] == 0


@pytest.mark.parametrize('value', [False, -1, '0', 1.2])
def test_invalid_loadout_is_unknown(tmp_path, value):
    events = scored()
    snapshot_games(events[1])[0]['teams'][0]['loadoutValue'] = value
    save(tmp_path, events)
    assert load(tmp_path, ['8']).rounds[0]['loadout'] is None


@pytest.mark.parametrize('field', ['sequence', 'event'])
def test_invalid_feed_order_or_duplicate_event_is_rejected(tmp_path, field):
    events = feed('alpha')
    if field == 'event':
        events[0]['id'] = events[1]['id'] = 'twice'
    save(tmp_path, events)
    if field == 'sequence':
        path = tmp_path / 'val/events_8_grid.jsonl.zst'
        from scout.importer import stream
        lines = [json.dumps(dict(row, sequenceNumber=n)) for row, n in zip(stream(path), [1, 3, 2, 4])]
        path.write_bytes(zstandard.ZstdCompressor().compress('\n'.join(lines).encode()))
    with pytest.raises(ValueError):
        load(tmp_path, ['8'])


def test_ambiguous_cast_join_is_unavailable(tmp_path):
    events = feed('alpha')
    events.insert(1, event('player-used-ability', '0', 'tripwire', id='cast1'))
    save(tmp_path, events)
    folder = tmp_path / 'val-ability-supplements'
    folder.mkdir()
    row = dict(grid_event_id='cast1', game_id='alpha', player_id='0', in_grid=True, ability='tripwire',
               occurred_at='2026-08-11T10:00:01.000Z', quality='ok', interpolated={'position': {'x': 5, 'y': 0}})
    rows = [row, dict(row, interpolated={'position': {'x': 50, 'y': 0}})]
    (folder / '8.jsonl.zst').write_bytes(zstandard.ZstdCompressor().compress('\n'.join(map(json.dumps, rows)).encode()))
    review = load(tmp_path, ['8'])
    result, = review.rounds
    assert result['casts'][0]['point'] is None and result['issue']
    assert not review.floors


def test_duplicate_round_numbers_do_not_inflate_team_results(tmp_path):
    events = scored()
    final = snapshot_games(events[-1])[0]
    final['teams'][0]['score'] = 2
    final['segments'].append(dict(final['segments'][0], id='again'))
    save(tmp_path, events)
    with pytest.raises(ValueError, match='no eligible completed rounds'):
        load(tmp_path, ['8'])


def test_order_and_event_identity_restart_with_a_new_session(tmp_path):
    from scout.importer import stream
    events = scored()
    events[0]['id'] = 'reused'
    save(tmp_path, events + [event('grid-started-feed')] + events)
    path = tmp_path / 'val/events_8_grid.jsonl.zst'
    lines = [json.dumps(dict(row, sequenceNumber=n)) for row, n in zip(stream(path), [1, 2, 3, 4, 1, 2, 3, 4, 5])]
    path.write_bytes(zstandard.ZstdCompressor().compress('\n'.join(lines).encode()))
    assert [r['session'] for r in load(tmp_path, ['8']).rounds] == [1, 2]


def test_canceled_cast_cannot_supply_coverage(tmp_path):
    events = feed('alpha')
    events[1:1] = [event('player-used-ability', '0', 'tripwire', id='cast1'),
                   event('player-!used-ability', '0', 'tripwire')]
    save(tmp_path, events)
    folder = tmp_path / 'val-ability-supplements'
    folder.mkdir()
    row = dict(grid_event_id='cast1', game_id='alpha', player_id='0', in_grid=True, ability='tripwire',
               occurred_at='2026-08-11T10:00:01.000Z', quality='ok', interpolated={'position': {'x': 5, 'y': 0}})
    (folder / '8.jsonl.zst').write_bytes(zstandard.ZstdCompressor().compress(json.dumps(row).encode()))
    review = load(tmp_path, ['8'])
    result, = review.rounds
    assert result['issue'] == 'Missing ability supplement' and not result['casts']
    assert not review.floors


@pytest.mark.parametrize('actor, index', [('y0', 1), ('0', 2), ('0', 3)])
def test_only_selected_team_casts_before_freeze_can_confirm_coverage(tmp_path, actor, index):
    events = scored()
    events.insert(index, event('player-used-ability', actor, 'echo', id='late'))
    save(tmp_path, events)
    folder = tmp_path / 'val-ability-supplements'
    folder.mkdir()
    row = dict(grid_event_id='late', game_id='beta', player_id=actor, in_grid=True, ability='echo',
               occurred_at=f'2026-08-11T10:00:0{index}Z', quality='ok', interpolated=dict(position=dict(x=0, y=0)))
    (folder / '8.jsonl.zst').write_bytes(zstandard.ZstdCompressor().compress(json.dumps(row).encode()))
    result, = load(tmp_path, ['8']).rounds
    assert result['issue'] == 'Missing ability supplement' and not result['casts']
    assert result['won'] and result['loadout'] == 12345


@pytest.mark.parametrize('problem', ['duplicate', 'wrong_type'])
def test_ambiguous_live_round_cannot_supply_buy_end_observations(tmp_path, problem):
    events = scored()
    segments = snapshot_games(events[1])[0]['segments']
    if problem == 'duplicate':
        segments.append(segments[0].copy())
    else:
        segments[0]['type'] = 'half'
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert row['won'] is True and row['planted'] is True
    assert (row['issue'], row['inventory'], row['loadout']) == ('Missing round boundary', 'unknown', None)


def test_a_second_freeze_cannot_extend_the_cast_window_without_a_reversal(tmp_path):
    events = scored()
    events[2:2] = [event('player-used-ability', '0', 'echo', id='between'), events[1]]
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert row['won'] is True and row['planted'] is True
    assert (row['issue'], row['casts']) == ('Missing round boundary', [])
    assert (row['inventory'], row['loadout']) == ('unknown', None)
    events.insert(3, event('round-!ended-freezetime', '1'))
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert (row['inventory'], row['loadout'], row['casts'][0]['second']) == ('without', 12345, 2)


@pytest.mark.parametrize('kind', ['game-!started-round', 'game-!ended-round'])
def test_unresolved_round_reversal_excludes_stale_final_only(tmp_path, kind):
    events = map_pair()
    events.insert(4, event(kind, 'alpha', '1'))
    save(tmp_path, events)
    assert [row['game'] for row in load(tmp_path, ['8']).rounds] == ['beta']
    correction = feed('alpha')[:3] if kind == 'game-!started-round' else [event('game-ended-round', 'alpha', '1')]
    events[5:5] = correction
    save(tmp_path, events)
    assert [row['game'] for row in load(tmp_path, ['8']).rounds] == ['alpha', 'beta']


def test_inconsistent_sides_cannot_supply_a_round(tmp_path):
    events = scored()
    snapshot_games(events[-1])[0]['segments'][0]['teams'][1]['side'] = 'attacker'
    save(tmp_path, events)
    # Inspect the diagnostic before the public loader rejects an empty selection.
    from scout.catalog import Catalog
    from scout.importer import _load_selected
    catalog = Catalog(tmp_path)
    review = _load_selected(catalog.root, catalog.resolve(catalog.series_keys(['8'], 'Cloud9 GC')))
    assert not review.rounds and review.warnings
    with pytest.raises(ValueError, match='no eligible completed rounds'):
        load(tmp_path, ['8'])


def test_incomplete_game_selection_is_visible(tmp_path):
    events = map_pair()
    snapshot_games(events[-1]).pop(0)
    save(tmp_path, events)
    review = load(tmp_path, ['8'])
    assert len(review.rounds) == 1
    assert any('indexed games' in warning for warning in review.warnings)


def test_boundary_issue_is_not_masked_by_roster_issue(tmp_path):
    events = feed('alpha')
    del events[2]
    snapshot_games(events[-1])[0]['teams'][0]['players'][0]['character'] = {}
    save(tmp_path, events)
    issue = load(tmp_path, ['8']).rounds[0]['issue']
    assert 'Missing round boundary' in issue and 'Uncertain roster' in issue


def test_single_series_selection_rejects_empty_review(tmp_path):
    save(tmp_path, feed('alpha') + [event('series-!ended-game', 'series', 'alpha')])
    with pytest.raises(ValueError, match='no eligible completed rounds'):
        load(tmp_path, ['8'])


def test_partial_snapshot_cannot_confirm_inventory_or_timing(tmp_path):
    events = feed('alpha')
    events[1]['includesFullState'] = False
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert row['inventory'] == 'unknown' and row['loadout'] is None
    assert row['issue'] == 'Missing round boundary'


@pytest.mark.parametrize('problem', ['opponent', 'duplicate', 'round_flag', 'number', 'round_id'])
def test_only_unambiguous_indexed_finals_contribute(tmp_path, problem):
    events = map_pair()
    finals = snapshot_games(events[-1])
    segment = finals[0]['segments'][0]
    if problem == 'opponent':
        finals[0]['teams'][1]['id'] = segment['teams'][1]['id'] = 'unindexed'
    elif problem == 'duplicate':
        finals.append(finals[0])
    elif problem == 'round_flag':
        segment['finished'] = 'false'
    elif problem == 'number':
        segment['sequenceNumber'] = True
    else:
        segment['id'] = None
    save(tmp_path, events)
    review = load(tmp_path, ['8'])
    assert [r['game'] for r in review.rounds] == ['beta']
    assert review.warnings


@pytest.mark.parametrize('field', ['includesFullState', 'started', 'valid'])
def test_ambiguous_freeze_snapshot_cannot_confirm_team_observations(tmp_path, field):
    events = scored()
    freeze = events[1]
    if field == 'started':
        snapshot_games(freeze)[0][field] = 'false'
    elif field == 'valid':
        snapshot_state(freeze)[field] = False
    else:
        freeze[field] = 'false'
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert (row['inventory'], row['loadout'], row['casts']) == ('unknown', None, [])
    assert row['issue'] == 'Missing round boundary'
    assert row['won'] is True and row['planted'] is True


@pytest.mark.parametrize('stamp', ['2026-08-11T10:00:00', 'unusable', 1])
def test_bad_game_clock_cannot_invent_a_date(tmp_path, stamp):
    events = scored()
    snapshot_games(events[-1])[0]['startedAt'] = stamp
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert row['date'] == 'Undated' and row['startedAt'] is None


def test_missing_optional_roster_keeps_independent_team_observations(tmp_path):
    events = scored()
    del snapshot_games(events[-1])[0]['teams'][0]['players']
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert row['issue'] == 'Uncertain roster' and row['casts'] == []
    assert row['won'] is True and row['loadout'] == 12345


def test_reversing_another_game_does_not_erase_the_active_round(tmp_path):
    events = scored()
    events.insert(1, event('game-!started-round', 'other', '1'))
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert row['loadout'] == 12345


@pytest.mark.parametrize('fault', ['time', 'position', 'quality', 'coordinate'])
def test_unreliable_origin_keeps_the_cast_and_explains_the_gap(tmp_path, fault):
    events = scored()
    events.insert(1, event('player-used-ability', '0', 'echo', id='first'))
    save(tmp_path, events)
    position = dict(x=True if fault == 'coordinate' else 0, y=0)
    row = dict(grid_event_id='first', game_id='beta', player_id='0', in_grid=True, ability='echo',
               occurred_at='private-marker' if fault == 'time' else '2026-08-11T10:00:01Z',
               quality='private-marker' if fault == 'quality' else 'ok',
               interpolated='private-marker' if fault == 'position' else dict(position=position))
    folder = tmp_path / 'val-ability-supplements'
    folder.mkdir()
    (folder / '8.jsonl.zst').write_bytes(zstandard.ZstdCompressor().compress(json.dumps(row).encode()))
    review = load(tmp_path, ['8'])
    result, = review.rounds
    cast, = result['casts']
    assert cast['point'] is None and cast['second'] == 1 and result['won'] is True
    assert any('cast origins' in w for w in review.warnings)
    assert 'private-marker' not in repr(review)


def test_quality_warnings_are_distinct_and_explain_unknowns(tmp_path):
    events = map_pair()
    for final in snapshot_games(events[-1]):
        final['startedAt'] = 'no timezone'
    for freeze in (events[1], events[5]):
        snapshot_games(freeze)[0]['teams'][0]['players'] = []
    save(tmp_path, events)
    warnings = load(tmp_path, ['8']).warnings
    assert len(set(warnings)) == len(warnings)
    for topic in ('start time', 'buy-end', 'round results'):
        assert any(topic in w for w in warnings)


def test_clean_game_has_no_quality_warnings(tmp_path):
    events = scored()
    save(tmp_path, events)
    review = load(tmp_path, ['8'])
    # Existing round-level exclusion is independent of team and date diagnostics.
    assert review.rounds[0]['issue'] == 'Missing ability supplement'
    assert not review.warnings


@pytest.mark.parametrize('part', ['checksum', 'next_frame'])
def test_truncated_stream_never_returns_a_plausible_final(tmp_path, part):
    save(tmp_path, scored())
    path = tmp_path / 'val/events_8_grid.jsonl.zst'
    complete = zstandard.ZstdCompressor(write_checksum=True).compress(
        zstandard.ZstdDecompressor().decompress(path.read_bytes()))
    path.write_bytes(complete[:-1] if part == 'checksum' else complete + complete[:6])
    with pytest.raises(ValueError, match='unreadable'):
        load(tmp_path, ['8'])


def test_stream_accepts_split_and_unterminated_utf8_lines(tmp_path):
    from scout.importer import stream
    path = tmp_path / 'fiction.zst'
    message = json.dumps('a' * 5000 + 'é', ensure_ascii=False).encode()
    compressor = zstandard.ZstdCompressor()
    chunks = [b'\n' + message[:-2], message[-2:] + b'\r\n', b'  \n42']
    path.write_bytes(b''.join(compressor.compress(chunk) for chunk in chunks))
    assert list(stream(path)) == ['a' * 5000 + 'é', 42]


def test_ambiguous_freeze_game_keeps_independent_results(tmp_path):
    events = scored()
    games = snapshot_games(events[1])
    games.append(game('beta', False))
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert row['won'] is True and row['inventory'] == 'unknown'
    assert row['loadout'] is None and row['issue'] == 'Missing round boundary'


def test_unrepresentable_loadout_is_not_rounded_for_the_browser(tmp_path):
    events = scored()
    snapshot_games(events[1])[0]['teams'][0]['loadoutValue'] = 2**53 + 1
    save(tmp_path, events)
    assert load(tmp_path, ['8']).rounds[0]['loadout'] is None


@pytest.mark.parametrize('drop', ['score', 'team_id', 'round_teams', 'round_team_id', 'round_type',
                                  'segments', 'teams', 'bad_score', 'bad_team', 'bad_segment'])
def test_damaged_final_keeps_other_games_and_selected_series(tmp_path, drop):
    from scout.importer import Diagnostic

    events = map_pair()
    final = snapshot_games(events[-1])[0]
    segment = final['segments'][0]
    if drop == 'score':
        del final['teams'][0]['score']
    elif drop == 'team_id':
        del final['teams'][1]['id']
    elif drop == 'round_teams':
        del segment['teams']
    elif drop == 'round_team_id':
        del segment['teams'][1]['id']
    elif drop == 'round_type':
        del segment['type']
    elif drop == 'bad_score':
        final['teams'][0]['score'] = True
    elif drop == 'bad_team':
        segment['teams'] = [None, None]
    elif drop == 'bad_segment':
        final['segments'] = [None]
    else:
        del final[drop]
    write_indexes(tmp_path, [game_row('alpha'), game_row('beta'), game_row('gamma', '9')])
    write_feed(tmp_path, events)
    write_feed(tmp_path, feed('gamma'), '9')
    review = load(tmp_path, ['8', '9'])
    assert sorted(r['game'] for r in review.rounds) == ['beta', 'gamma']
    assert Diagnostic.OMITTED in review.warnings
    assert {Diagnostic.SCORE, Diagnostic.TEAMS}.intersection(review.warnings)


@pytest.mark.parametrize('drop', ['teams', 'team_id', 'round_id', 'segments', 'bad_teams', 'wrong_team'])
def test_incomplete_freeze_preserves_only_independent_results(tmp_path, drop):
    events = scored()
    freeze = snapshot_games(events[1])[0]
    if drop == 'team_id':
        del freeze['teams'][0]['id']
    elif drop == 'round_id':
        del freeze['segments'][0]['id']
    elif drop == 'bad_teams':
        freeze['teams'] = None
    elif drop == 'wrong_team':
        freeze['teams'][1]['id'] = 'unindexed'
    else:
        del freeze[drop]
    save(tmp_path, events)
    row, = load(tmp_path, ['8']).rounds
    assert row['won'] is True and row['planted'] is True
    assert row['issue'] == 'Missing round boundary'
    assert (row['inventory'], row['loadout'], row['casts']) == ('unknown', None, [])


@pytest.mark.parametrize('ending', [b'', b'\n'])
def test_line_limit_applies_before_parsing_even_across_frames(tmp_path, ending):
    from scout.importer import stream
    path = tmp_path / 'oversized.zst'
    compress = zstandard.ZstdCompressor().compress
    first = b'"' + b'x' * (1024 * 1024 - 2)
    path.write_bytes(compress(first) + compress(b'x"' + ending))
    with pytest.raises(ValueError, match='line'):
        list(stream(path))
    path.write_bytes(compress(first) + compress(b'"\n42'))
    assert [len(v) if isinstance(v, str) else v for v in stream(path)] == [len(first) - 1, 42]


def test_large_full_state_keeps_both_teams_and_next_envelope(tmp_path):
    from scout.serve import encode_review

    events = scored()
    save(tmp_path, events)
    expected = encode_review(load(tmp_path, ['8']))
    # Extra snapshot fields must not displace the freeze or the later final.
    for item in (events[1], events[-1]):
        snapshot_state(item)['unused'] = 'fictional-only-' * 160_000
    save(tmp_path, events)
    assert encode_review(load(tmp_path, ['8'])) == expected


@pytest.mark.parametrize('ending', [b'', b'\n'])
def test_event_envelope_byte_boundary_spans_frames_and_utf8(tmp_path, ending):
    from scout.importer import stream

    path = tmp_path / 'events.zst'
    compress = zstandard.ZstdCompressor(write_checksum=True).compress
    start = b' {"marker":"'
    end = b'"}'
    limit = 16 * 1024 * 1024
    prefix = compress(start + b'x' * (limit - len(start) - len(end) - 2) + b'\xc3')
    exact = prefix + compress(b'\xa9' + end + ending)
    path.write_bytes(exact)
    row, = stream(path, event_feed=True)
    assert row['marker'].endswith('é')
    del row
    path.write_bytes(prefix + compress(b'\xa9x' + end + ending))
    with pytest.raises(ValueError, match='line'):
        list(stream(path, event_feed=True))
    path.write_bytes(exact[:-1])
    with pytest.raises(ValueError, match='Incomplete'):
        list(stream(path, event_feed=True))


def test_oversized_event_never_reaches_json_decoder(tmp_path, monkeypatch):
    from scout import importer

    save(tmp_path, scored())
    path = tmp_path / 'val/events_8_grid.jsonl.zst'
    compress = zstandard.ZstdCompressor().compress
    # Force the limit crossing in a later frame with otherwise valid JSON.
    frame = compress(b'x' * (1024 * 1024))
    path.write_bytes(compress(b'{"unused":"') + frame * 16 + compress(b'"}'))
    monkeypatch.setattr(importer.json, 'loads', lambda *_: pytest.fail('Parsed oversized event'))
    with pytest.raises(ValueError, match='^Selected files are missing or unreadable[.]$'):
        load(tmp_path, ['8'])


def test_large_supplement_stays_blocked_and_private(tmp_path):
    save(tmp_path, scored())
    folder = tmp_path / 'val-ability-supplements'
    folder.mkdir()
    row = json.dumps({'unused': 'fictional-only-' * 90_000}).encode()
    (folder / '8.jsonl.zst').write_bytes(zstandard.ZstdCompressor().compress(row))
    with pytest.raises(ValueError, match='^Selected files are missing or unreadable[.]$'):
        load(tmp_path, ['8'])


def test_supplement_retains_only_join_and_observation_fields(tmp_path, monkeypatch):
    from scout import importer

    events = scored()
    events.insert(1, event('player-used-ability', '0', 'echo', id='first'))
    save(tmp_path, events)
    row = dict(grid_event_id='first', game_id='beta', player_id='0', in_grid=True, ability='echo',
               occurred_at='2026-08-11T10:00:01Z', quality='ok', unused='discard-me',
               interpolated=dict(unused='discard-me', position=dict(x=100, y=-50, unused='discard-me')))
    folder = tmp_path / 'val-ability-supplements'
    folder.mkdir()
    (folder / '8.jsonl.zst').write_bytes(zstandard.ZstdCompressor().compress(json.dumps(row).encode()))
    sessions = importer._sessions

    def inspect(path, entry, supplement):
        assert 'discard-me' not in repr(supplement)
        yield from sessions(path, entry, supplement)

    monkeypatch.setattr(importer, '_sessions', inspect)
    result, = load(tmp_path, ['8']).rounds
    assert result['casts'][0]['point'] == [1, -.5]


def test_highly_compressed_line_is_stopped_before_full_expansion(tmp_path):
    from scout.importer import iter_blocks, stream

    path = tmp_path / 'repeated.zst'
    path.write_bytes(zstandard.ZstdCompressor().compress(b' ' * (4 * 1024 * 1024)))
    assert len(next(iter_blocks(path))) <= 1024 * 1024
    with pytest.raises(ValueError, match='line'):
        list(stream(path))


def test_oversized_selected_input_has_a_private_error(tmp_path):
    save(tmp_path, feed('alpha'))
    path = tmp_path / 'val/events_8_grid.jsonl.zst'
    path.write_bytes(zstandard.ZstdCompressor().compress(b' ' * (1024 * 1024 + 1)) + path.read_bytes())
    with pytest.raises(ValueError, match='^Selected files are missing or unreadable[.]$'):
        load(tmp_path, ['8'])


def test_game_perspectives_are_paired_without_exposing_individuals(tmp_path):
    from scout.serve import encode_review

    events = feed('alpha')
    events[1:1] = [event('player-used-ability', '0', 'echo'), event('player-used-ability', 'y1', 'gust')]
    final = snapshot_games(events[-1])[0]
    final['teams'].reverse()
    final['teams'][0]['players'][1]['name'] = 'private-handle'
    final['teams'][0]['name'] = 'Unverified label'
    save(tmp_path, events)
    review = load(tmp_path, ['8'])
    home, = review.rounds
    away, = review.opponents
    assert (home['side'], away['side']) == ('defender', 'attacker')
    assert away['team'] == 'Skybirds'
    assert len(set(home['agents'])) == len(set(away['agents'])) == 5
    assert [c['ability'] for c in home['casts']] == ['echo']
    assert [c['ability'] for c in away['casts']] == ['gust']
    assert b'private-handle' not in encode_review(review)
    reverse = load(tmp_path, ['8'], 'Skybirds')
    assert reverse.rounds == review.opponents and reverse.opponents == review.rounds


def test_ambiguous_agent_never_receives_a_teammates_cast(tmp_path):
    events = feed('alpha')
    final = snapshot_games(events[-1])[0]
    team, other = final['teams']
    other['players'][0]['character'] = other['players'][1]['character']
    save(tmp_path, events)
    result = load(tmp_path, ['8'])
    assert len(result.rounds[0]['agents']) == 5
    assert result.opponents[0]['agents'] == []
    other['players'][0]['character'] = dict(name='Other')
    other['players'][0]['id'] = team['players'][0]['id']
    save(tmp_path, events)
    result = load(tmp_path, ['8'])
    assert not any(r['agents'] for r in result.rounds + result.opponents)


def test_incomplete_lineup_cannot_conceal_a_shared_actor(tmp_path):
    events = feed('alpha')
    events.insert(1, event('player-used-ability', '0', 'echo'))
    opponent = snapshot_games(events[-1])[0]['teams'][1]
    opponent['players'].pop()
    opponent['players'][0]['id'] = '0'
    save(tmp_path, events)
    review = load(tmp_path, ['8'])
    assert all(not r['agents'] and not r['casts'] for r in review.rounds + review.opponents)


def kill(shooter, victim, weapon='operator', position=None, **changes):
    row = event('player-killed-player', shooter, victim)
    row['actor'].update(state=dict(game=dict(position=position or dict(x=500, y=-10))),
                        stateDelta=dict(round=dict(weaponKills={weapon: 1}), game=dict(weaponKills={weapon: 1})))
    row['actor'].update(changes)
    return row


def with_kills(tmp_path, *kills, holder=0):
    events = feed('alpha')
    if holder is not None:
        snapshot_games(events[1])[0]['teams'][0]['players'][holder] = player(holder, True)
    save(tmp_path, events[:2] + list(kills) + events[2:])
    return load(tmp_path, ['8'])


def test_operator_holder_and_eliminations_use_agents_and_buy_end(tmp_path):
    review = with_kills(tmp_path, kill('0', 'y1'), kill('1', 'y2', 'other'), kill('y3', '1'), holder=1)
    home, = review.rounds
    away, = review.opponents
    assert (home['inventory'], home['holders']) == ('with', ['Mist'])
    assert home['shots'] == [dict(agent='Vesper', point=[5, -.1], second=1)]
    assert away['shots'] == [dict(agent='Orbit', point=[5, -.1], second=3)]
    # The opponent has no readable inventory in this fixture.
    assert away['holders'] is None


def test_operator_eliminations_follow_reversals_and_round_boundaries(tmp_path):
    reverse = event('player-!killed-player', '0', 'y1')
    review = with_kills(tmp_path, kill('0', 'y1'), reverse)
    assert review.rounds[0]['shots'] == []
    assert not review.floors
    events = feed('alpha')
    save(tmp_path, [events[0], kill('0', 'y1'), *events[1:3], kill('0', 'y2'), events[3]])
    review = load(tmp_path, ['8'])
    assert review.rounds[0]['shots'] == []
    assert not review.floors


def test_teammates_and_other_weapons_are_never_operator_eliminations(tmp_path):
    review = with_kills(tmp_path, kill('0', '1'), kill('0', 'y1', 'other'))
    assert review.rounds[0]['shots'] == []
    assert not any('eliminations' in w for w in review.warnings)


@pytest.mark.parametrize('changes', [
    dict(stateDelta=None), dict(stateDelta=dict(round='other')),
    dict(stateDelta=dict(round=dict(weaponKills=dict(operator=1, other=1)))),
    dict(stateDelta=dict(round=dict(weaponKills=dict(operator=1)), game=dict(weaponKills=dict(other=1)))),
])
def test_an_unread_weapon_is_unknown_even_when_the_shooter_holds_an_operator(tmp_path, changes):
    review = with_kills(tmp_path, kill('0', 'y1', **changes))
    assert review.rounds[0]['shots'] is None
    assert review.rounds[0]['holders'] == ['Vesper']
    assert any('eliminations' in w for w in review.warnings)


@pytest.mark.parametrize('state', [None, dict(game=None), dict(game=dict(position=dict(x=True, y=0)))])
def test_an_elimination_without_a_position_stays_unlocated(tmp_path, state):
    from scout.serve import encode_review

    review = with_kills(tmp_path, kill('0', 'y1', state=state))
    assert review.rounds[0]['shots'] == [dict(agent='Vesper', point=None, second=1)]
    assert any('eliminations' in w for w in review.warnings)
    assert json.loads(encode_review(review))['rounds'][0]['shots'][0]['point'] is None


def test_a_proven_elimination_survives_another_unread_weapon(tmp_path):
    review = with_kills(tmp_path, kill('0', 'y1'), kill('1', 'y2', stateDelta=None))
    assert [shot['agent'] for shot in review.rounds[0]['shots']] == ['Vesper']
    assert any('eliminations' in w for w in review.warnings)


def test_one_readable_holder_does_not_hide_an_unreadable_teammate():
    from scout.importer import carriers

    team = dict(players=[player(i, i < 2) for i in range(5)])
    assert carriers(team) == {'0', '1'}
    team['players'][4]['inventory']['items'] = []
    assert carriers(team) is None
