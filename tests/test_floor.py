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
    target = kill('0', 'y1', position=spot(300, 450))
    save(tmp_path, [*events[:2], target, *events[2:]])
    write_supplement(tmp_path, [cast(700, 800), cast(710, 890), cast(5000, 5000, quality='gap_exceeded'),
                                cast(6000, 6000, game_id='other'), cast(0, 0)])
    review = load(tmp_path, ['8'])
    assert review.floors == [dict(map='alpha', games=1, positions=4, cells=[3, 4, 7, 8, 12, -3])]
    payload = json.loads(encode_review(review))
    assert payload['floors'] == review.floors
    # Nothing in the outline says who stood there or when.
    assert set(payload['floors'][0]) == {'map', 'games', 'positions', 'cells'}


def test_rejected_games_leave_no_ground(tmp_path):
    save(tmp_path, feed('bad', 2) + feed('fine'))
    write_supplement(tmp_path, [cast(700, 800, game_id='bad'), cast(100, 200, game_id='fine')])
    assert [f['map'] for f in load(tmp_path, ['8']).floors] == ['fine']


def test_unusable_positions_are_ignored():
    tracks = Tracks()
    states = [None, [], {'game': None}, {'game': {}}, {'game': {'position': {'x': 1}}},
              {'game': {'position': spot('1', 2)}}, {'game': {'position': spot(1e300, 2)}},
              {'game': {'position': spot(60000, 0)}}, {'game': {'position': spot(True, 2)}}]
    for state in states:
        tracks.event('g', event('player-killed-player') | {'actor': {'id': '0', 'state': state}, 'target': None})
    tracks.event(None, event('player-killed-player') | {'actor': {'state': {'game': {'position': spot(1, 2)}}}})
    tracks.event('g', event('round-started-freezetime', includesFullState=True, seriesState=dict(games=None)))
    tracks.cast({})
    floors = []
    merge(floors, 'north', tracks, 'g')
    assert floors == []


def test_games_on_one_map_share_ground():
    tracks = Tracks()
    for gid, x in (('a', 100), ('a', 150), ('b', 100), ('b', -100)):
        tracks.add(gid, [x / 100, 2.0])
    floors = []
    merge(floors, 'north', tracks, 'a')
    merge(floors, 'north', tracks, 'b')
    assert floors == [dict(map='north', games=2, positions=4, cells=[-1, 2, 1, 2])]
