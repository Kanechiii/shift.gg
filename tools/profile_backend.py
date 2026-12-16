"""Measure only a generated fictional workload. Run as python -m tools.profile_backend."""
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
from statistics import median
import sys
from tempfile import TemporaryDirectory
from time import perf_counter
import tracemalloc

import zstandard

from scout.catalog import require_period
from scout.importer import load
from scout.period import in_period
from scout.serve import encode_review
from tests.test_importer import event, game, game_row, series_row, write_indexes


def _compressed(rows):
    return zstandard.ZstdCompressor().compress('\n'.join(map(json.dumps, rows)).encode())


def _prepare(root):
    ids = [str(i) for i in range(1, 9)]
    dates = {sid: datetime(2026, 1, int(sid), tzinfo=timezone.utc) for sid in ids}
    games = [game_row('north', sid, team1_name='Comets', started_at=dates[sid].isoformat()) for sid in ids]
    series = [series_row(sid, teams='Comets vs Skybirds', scheduled_start=dates[sid].isoformat()) for sid in ids]
    write_indexes(root, games, series)
    folder = root / 'val-ability-supplements'
    folder.mkdir()
    for sid in ids:
        events, positions = [], []
        final = game('north', True, 13)
        final['teams'][0]['name'] = 'Comets'
        final['teams'][1]['score'] = 11
        final['segments'] = []
        start = dates[sid]

        def add(item):
            at = (start + timedelta(seconds=len(events))).isoformat()
            events.append(dict(seriesId=sid, sequenceNumber=len(events) + 1, occurredAt=at, events=[item]))
            return at

        for number in range(1, 25):
            rid = str(number)
            live = game('north', False)
            live['teams'][0].update(name='Comets', loadoutValue=100 * number)
            segment = live['segments'][0]
            segment.update(id=rid, sequenceNumber=number)
            for index, team in enumerate(segment['teams']):
                team['won'] = (number <= 13) == (index == 0)
                team['side'] = 'attacker' if (number <= 12) == (index == 0) else 'defender'
            final['segments'].append(dict(segment, finished=True))
            add(event('game-started-round', 'north', rid))
            at = add(event('player-used-ability', '0', 'echo', id=rid))
            positions.append(dict(grid_event_id=rid, game_id='north', player_id='0', in_grid=True, ability='echo',
                                  occurred_at=at, quality='ok', interpolated=dict(position=dict(x=number, y=0))))
            add(event('round-ended-freezetime', rid, games=[live]))
            add(event('game-ended-round', 'north', rid))
        add(event('series-ended-game', 'series', 'north', [final]))
        (root / 'val' / f'events_{sid}_grid.jsonl.zst').write_bytes(_compressed(events))
        (folder / f'{sid}.jsonl.zst').write_bytes(_compressed(positions))
    return ids


def main():
    if len(sys.argv) != 1:
        raise SystemExit('The fictional benchmark accepts no arguments.')
    try:
        require_period()
        _benchmark()
    except ValueError:
        if in_period():
            raise
        raise SystemExit('The benchmark is closed for this access period.') from None


def _benchmark():
    with TemporaryDirectory(prefix='roundnote-fiction-') as folder:
        root = Path(folder)
        ids = _prepare(root)

        def measure():
            start = perf_counter()
            review = load(root, ids, 'Comets')
            loaded = perf_counter()
            encode_review(review)
            done = perf_counter()
            if len(review.rounds) != 192 or review.warnings or any(r['issue'] or not r['casts'] for r in review.rounds):
                raise ValueError('Incomplete fictional benchmark.')
            return (loaded - start) * 1000, (done - loaded) * 1000

        measure()  # Warm up imports, caches and the shared schema.
        imports, responses = zip(*(measure() for _ in range(3)))
        tracemalloc.start()
        try:
            measure()
            peak = tracemalloc.get_traced_memory()[1]
        finally:
            tracemalloc.stop()
    print(f'Fictional benchmark (8 matches, 192 rounds) · median of 3 runs')
    print(f'Import {median(imports):.1f} ms · validate and encode {median(responses):.1f} ms')
    print(f'Peak traced Python allocations in a separate run {peak / 2**20:.2f} MiB')


if __name__ == '__main__':
    main()
