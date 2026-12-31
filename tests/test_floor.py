"""Walked ground from made-up feeds. No position here comes from a match."""
import json

import zstandard

from scout.floor import Tracks, merge
from scout.importer import load
from scout.serve import encode_review
from tests.test_importer import event, feed, kill, save, snapshot_games


def spot(x, y):
    return dict(x=x, y=y)


def write_supplement(root, rows):
    folder = root / 'val-ability-supplements'
    folder.mkdir()
    body = '\n'.join(json.dumps(row) for row in rows)
    (folder / '8.jsonl.zst').write_bytes(zstandard.ZstdCompressor().compress(body.encode()))


def cast(x, y, **changes):
    estimate = {'position': spot(x, y)}
    return dict(game_id='alpha', in_grid=False, quality='ok') | {'interpolated': estimate} | changes


def test_ground_combines_casts_eliminations_and_snapshots(tmp_path):
    events = feed('alpha')
    players = snapshot_games(events[1])[0]['teams'][0]['players']
    players[0]['position'] = spot(1250, -250)
    players[1].update(position=spot(9000, 9000), alive=False)
    casts = [event('player-used-ability', '0', 'wire', id='first'),
             event('player-used-ability', 'y2', 'cloud', id='second')]
    target = kill('0', 'y1', position=spot(300, 450))
    target['target']['state'] = dict(game=dict(position=spot(-130, 400)))
    save(tmp_path, [events[0], *casts, events[1], target, *events[2:]])
    write_supplement(tmp_path, [
        cast(700, 800, in_grid=True, grid_event_id='first', player_id='0', ability='wire',
             occurred_at='2026-08-11T10:00:01Z'),
        cast(710, 890, in_grid=True, grid_event_id='second', player_id='y2', ability='cloud',
             occurred_at='2026-08-11T10:00:02Z'),
        cast(5000, 5000, quality='gap_exceeded'), cast(6000, 6000, game_id='other'), cast(0, 0),
        cast(8100, 8200), cast(8300, 8400, in_grid=True, grid_event_id='missing', player_id='0',
                              ability='wire', occurred_at='2026-08-11T10:00:01Z')])
    review = load(tmp_path, ['8'])
    assert review.floors == [dict(map='alpha', games=1, positions=5, cells=[-2, 4, 3, 4, 7, 8, 12, -3])]
    payload = json.loads(encode_review(review))
    assert payload['floors'] == review.floors
    # Nothing in the outline says who stood there or when.
    assert set(payload['floors'][0]) == {'map', 'games', 'positions', 'cells'}


def test_rejected_games_leave_no_ground(tmp_path):
    bad, fine = feed('bad', 2), feed('fine')
    snapshot_games(bad[1])[0]['teams'][0]['players'][0]['position'] = spot(700, 800)
    snapshot_games(fine[1])[0]['teams'][0]['players'][0]['position'] = spot(100, 200)
    snapshot_games(fine[-1]).extend(snapshot_games(bad[-1]))
    save(tmp_path, bad + fine)
    assert load(tmp_path, ['8']).floors == [dict(map='fine', games=1, positions=1, cells=[1, 2])]


def test_reused_ids_exclude_invalid_sessions_and_canceled_rounds(tmp_path):
    previous, canceled, valid = feed('alpha'), feed('alpha'), feed('alpha')
    snapshot_games(previous[1])[0]['teams'][0]['players'][0]['position'] = spot(700, 800)
    snapshot_games(canceled[1])[0]['teams'][1]['players'][0]['position'] = spot(300, 400)
    snapshot_games(valid[1])[0]['teams'][1]['players'][0]['position'] = spot(100, 200)
    invalid = event('grid-ended-feed', includesFullState=True, seriesState={'valid': False})
    save(tmp_path, previous + [invalid, event('grid-started-feed')] + canceled[:2] +
         [event('game-!started-round', 'alpha', '1')] + valid)
    assert load(tmp_path, ['8']).floors == [dict(map='alpha', games=1, positions=1, cells=[1, 2])]


def test_nonmembers_and_missing_boundaries_cannot_draw_ground(tmp_path):
    events = feed('alpha')
    players = snapshot_games(events[1])[0]['teams'][0]['players']
    players[0].update(id='unknown', position=spot(100, 200))
    save(tmp_path, events[:2] + [kill('unknown', 'y1')] + events[2:])
    assert not load(tmp_path, ['8']).floors
    players[0]['id'] = '0'
    save(tmp_path, events[:2] + [kill('0', 'y1')] + events[3:])
    assert not load(tmp_path, ['8']).floors


def test_freeze_for_another_map_or_patch_cannot_supply_ground(tmp_path):
    for field in ('map', 'titleVersion'):
        events = feed('alpha')
        snapshot = snapshot_games(events[1])[0]
        snapshot[field] = dict(name='other')
        snapshot['teams'][0]['players'][0]['position'] = spot(500, 100)
        save(tmp_path, events[:2] + [kill('0', 'y1')] + events[2:])
        assert not load(tmp_path, ['8']).floors


def test_unusable_positions_are_ignored(tmp_path):
    states = [None, [], {'game': None}, {'game': {}}, {'game': {'position': {'x': 1}}},
              {'game': {'position': spot('1', 2)}}, {'game': {'position': spot(1e300, 2)}},
              {'game': {'position': spot(60000, 0)}}, {'game': {'position': spot(True, 2)}},
              {'game': {'position': spot(0, 0)}}]
    events = feed('alpha')
    kills = [kill('0', 'y1', state=state) for state in states]
    save(tmp_path, [kill('0', 'y1'), *events[:2], *kills, *events[2:]])
    write_supplement(tmp_path, [{}])
    assert not load(tmp_path, ['8']).floors


def test_games_on_one_map_share_ground():
    floors = []
    for game in ((100, 150), (100, -100)):
        tracks = Tracks()
        for x in game:
            tracks.add([x / 100, 2.0])
        merge(floors, 'north', tracks)
    assert floors == [dict(map='north', games=2, positions=4, cells=[-1, 2, 1, 2])]
