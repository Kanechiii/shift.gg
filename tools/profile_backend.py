"""Measure only a generated fictional workload. Run as python -m tools.profile_backend."""
from datetime import datetime, timedelta, timezone
import gc
import json
from pathlib import Path
from statistics import median
import sys
from tempfile import TemporaryDirectory
from time import perf_counter
import tracemalloc

import zstandard
from jsonschema import Draft7Validator

from scout.catalog import Catalog, data_path, require_period
from scout.importer import iter_blocks, load
from scout.period import in_period
from scout.serve import encode_review, review_schema
from tests.test_importer import event, game, game_row, kill, player, series_row, write_indexes


def _compressed(rows):
    return zstandard.ZstdCompressor().compress('\n'.join(map(json.dumps, rows)).encode())


def _fictional_series(sid: str, start: datetime):
    events, positions = [], []
    final = game('north', True, 13)
    final['teams'][0]['name'] = 'Comets'
    final['teams'][1]['score'] = 11
    final['segments'] = []

    def add(item):
        stamp = (start + timedelta(seconds=len(events))).isoformat()
        events.append(dict(seriesId=sid, sequenceNumber=len(events) + 1, occurredAt=stamp, events=[item]))
        return stamp

    for number in range(1, 25):
        rid = str(number)
        live = game('north', False)
        live['teams'][0].update(name='Comets', loadoutValue=100 * number)
        if number % 2 == 0:
            live['teams'][0]['players'][0] = player(0, True)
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
        away = add(event('player-used-ability', 'y1', 'gust', id='away-' + rid))
        positions.append(dict(grid_event_id='away-' + rid, game_id='north', player_id='y1', in_grid=True,
                              ability='gust', occurred_at=away, quality='ok',
                              interpolated=dict(position=dict(x=-100 * number, y=500 + (number % 4) * 200))))
        add(event('round-ended-freezetime', rid, games=[live]))
        if number % 2 == 0:
            add(kill('0', 'y1', position=dict(x=1200 + 10 * number, y=-800)))
        add(event('game-ended-round', 'north', rid))
    add(event('series-ended-game', 'series', 'north', [final]))
    return events, positions


def prepare_fictional(root: Path) -> list[str]:
    ids = [str(i) for i in range(1, 9)]
    dates = {sid: datetime(2026, 1, int(sid), tzinfo=timezone.utc) for sid in ids}
    games = [game_row('north', sid, team1_name='Comets', started_at=dates[sid].isoformat()) for sid in ids]
    series = [series_row(sid, teams='Comets vs Skybirds', scheduled_start=dates[sid].isoformat()) for sid in ids]
    write_indexes(root, games, series)
    folder = root / 'val-ability-supplements'
    folder.mkdir()
    for sid in ids:
        events, positions = _fictional_series(sid, dates[sid])
        (root / 'val' / f'events_{sid}_grid.jsonl.zst').write_bytes(_compressed(events))
        (folder / f'{sid}.jsonl.zst').write_bytes(_compressed(positions))
    return ids


# The cross-language scouting test also imports this fixture by its original name.
_prepare = prepare_fictional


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
    with TemporaryDirectory(prefix='shift-gg-fiction-') as folder:
        root = Path(folder).resolve()
        ids = prepare_fictional(root)
        lines = [_batch(root, ids[:size]) for size in (1, 4, 8)]
    require_period()
    print('Fictional benchmark · median of 9 warm runs · schema Draft 7 -> prepared · traced Python memory')
    print(*lines, sep='\n')


def _batch(root, ids):
    n = len(ids)
    prepared = review_schema()
    standard = Draft7Validator(prepared.schema)

    def import_matches():
        return load(root, ids, 'Comets')

    def measure():
        start = perf_counter()
        review = import_matches()
        loaded = perf_counter()
        encode_review(review)
        done = perf_counter()
        if (review.warnings or len(review.rounds) != 24 * n or len(review.opponents) != 24 * n
                or any(r['issue'] or not r['casts'] for r in review.rounds + review.opponents)):
            raise ValueError('Incomplete fictional benchmark.')
        # Compare traversal on the same payload, outside the response timing.
        payload = vars(review)
        before = perf_counter()
        valid = standard.is_valid(payload)
        between = perf_counter()
        checked = prepared.is_valid(payload)
        after = perf_counter()
        if not valid or not checked:
            raise ValueError('Invalid fictional benchmark.')
        return loaded - start, between - before, after - between, done - loaded, done - start

    measure()
    elapsed = zip(*(measure() for _ in range(9)), strict=True)
    ingest, baseline, optimized, response, total = (median(values) * 1000 for values in elapsed)
    decoded = _decode_peak(root, ids)
    peak = _peak(lambda: encode_review(import_matches()))
    growth = _retained(import_matches)
    label = 'match' if n == 1 else 'matches'
    return (f'{n} {label}, {24 * n} rounds · import {ingest:.2f} ms · schema {baseline:.2f} -> {optimized:.2f} ms'
            f' · response {response:.2f} ms · total {total:.2f} ms · decode peak {decoded:.3f} MiB'
            f' · total peak {peak:.3f} MiB · 10 more imports {growth:+d} B')


def _peak(run):
    tracemalloc.start()
    try:
        run()
        return tracemalloc.get_traced_memory()[1] / 2**20
    finally:
        tracemalloc.stop()


def _decode_peak(root, ids):
    # Read both generated indexes first. Exclude catalog work, JSON parsing
    # and review construction from this isolated decompression measurement.
    catalog = Catalog(root)
    selected = catalog.resolve(catalog.series_keys(ids, 'Comets'))
    paths = []
    for entry in selected:
        paths.append(data_path(root, f'val/events_{entry.series}_grid.jsonl.zst'))
        paths.append(data_path(root, f'val-ability-supplements/{entry.series}.jsonl.zst'))

    def decode():
        for path in paths:
            for _ in iter_blocks(path):
                pass

    return _peak(decode)


def _retained(run):
    # Compare live allocations after collection. Do not retain reviews across runs.
    tracemalloc.start()
    try:
        run()
        gc.collect()
        before = tracemalloc.get_traced_memory()[0]
        for _ in range(10):
            run()
        gc.collect()
        return tracemalloc.get_traced_memory()[0] - before
    finally:
        tracemalloc.stop()


if __name__ == '__main__':
    main()
