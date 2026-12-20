"""Print a checked DataGrip worksheet for the pinned fictional example only."""
from contextlib import closing
import json
from pathlib import Path
import sqlite3
import sys

from tools.git_guard import Blocked, PINS, check_file

SOURCE = 'web/src/demo.json'
FIXTURE = Path(__file__).resolve().parents[1] / SOURCE
EXPECTED = [
    ('Earlier', 33, 30, 21, 70.0, 10, 31, 2),
    ('Latest', 11, 10, 3, 30.0, 4, 11, 0),
]

QUERY = """-- Roundnote | Fictional Meridian defense | Vesper Tripwire
-- Run the full statement in a blank SQLite console. No tables are created.
-- Compare the results with Utility and Operator in the fictional review.
-- Missing positions and unknown inventory have separate denominators.
WITH
rounds(game_no, round_no, inventory, x, y) AS (
    VALUES
{rows}
),
-- Keep the latest game out of the area selection.
earlier AS (
    SELECT *
    FROM rounds
    WHERE game_no < (SELECT MAX(game_no) FROM rounds) AND x IS NOT NULL
),
-- Pick the earlier cast with the most earlier neighbors within five metres.
-- Resolve ties in chronological order, as in the fictional review.
centre AS (
    SELECT a.x, a.y
    FROM earlier a
    JOIN earlier b ON (a.x-b.x)*(a.x-b.x) + (a.y-b.y)*(a.y-b.y)
                      <= 5.000000001 * 5.000000001
    GROUP BY a.game_no, a.round_no, a.x, a.y
    ORDER BY COUNT(*) DESC, a.game_no, a.round_no
    LIMIT 1
),
scored AS (
    SELECT CASE WHEN r.game_no = (SELECT MAX(game_no) FROM rounds)
                THEN 'Latest' ELSE 'Earlier' END AS period,
           r.inventory, r.x,
           (r.x-c.x)*(r.x-c.x) + (r.y-c.y)*(r.y-c.y)
               <= 5.000000001 * 5.000000001 AS inside_area
    FROM rounds r CROSS JOIN centre c
)
SELECT period,
       COUNT(*) AS rounds_reviewed,
       COUNT(x) AS located_casts,
       SUM(inside_area) AS inside_area,
       ROUND(100.0 * SUM(inside_area) / NULLIF(COUNT(x), 0), 1) AS inside_pct,
       SUM(inventory = 'with') AS operator_rounds,
       SUM(inventory <> 'unknown') AS known_inventory,
       SUM(inventory = 'unknown') AS unknown_inventory
FROM scored
GROUP BY period
ORDER BY period;
"""


def fictional_rounds():
    """Only parse bytes whose identity the source guard has already checked."""
    if SOURCE not in PINS or FIXTURE.is_symlink() or not FIXTURE.is_file():
        raise Blocked('Missing fixture.')
    raw = FIXTURE.read_bytes()
    check_file(SOURCE, raw)
    demo = json.loads(raw)
    if demo['source'] != 'synthetic':
        raise Blocked('Unexpected fixture.')
    return [item for item in demo['rounds']
            if item['map'] == 'Meridian' and item['side'] == 'defender']


def worksheet(*, hide_latest=False):
    rounds = fictional_rounds()
    latest = rounds[-1]['game']
    rows = []
    games = {}
    for item in rounds:
        game = games.setdefault(item['game'], len(games) + 1)
        position = next((cast['point'] for cast in item['casts']
                         if cast['agent'] == 'Vesper' and cast['ability'] == 'Tripwire'), None)
        if hide_latest and item['game'] == latest:
            position = None
        x, y = position or ('NULL', 'NULL')
        rows.append(f"        ({game}, {item['number']}, '{item['inventory']}', {x}, {y})")
    return QUERY.format(rows=',\n'.join(rows))


def main():
    if len(sys.argv) != 1:
        raise SystemExit('The fictional worksheet accepts no arguments.')
    try:
        sql = worksheet()
    except (Blocked, OSError):
        raise SystemExit('Check the pinned fictional fixture. No worksheet generated.') from None
    with closing(sqlite3.connect(':memory:')) as db:
        db.execute('PRAGMA query_only=ON')
        if db.execute(sql).fetchall() != EXPECTED:
            raise SystemExit('Fictional results changed. Review the calculations.')
    print(sql, end='')


if __name__ == '__main__':
    main()
