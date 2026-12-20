"""Recheck one fictional coaching claim from PyCharm or a local notebook."""
from contextlib import closing
import json
from math import dist
from pathlib import Path
import sqlite3
import sys

from tools import datagrip
from tools.git_guard import Blocked

NOTEBOOK = Path(__file__).resolve().parents[1] / "Roundnote-Review.ipynb"


def review() -> dict[int, tuple[int, ...]]:
    """Count casts per game in date order, independently of SQLite's area selection."""
    games = {}
    for row in datagrip.fictional_rounds():
        points = games.setdefault(row['date'], [])
        for cast in row['casts']:
            if (cast['agent'], cast['ability']) == ('Vesper', 'Tripwire'):
                if cast['point'] is not None:
                    points.append(cast['point'])
                break
    ordered = [games[date] for date in sorted(games)]
    # This pinned example has one game per date and ten located casts per game.
    if [len(group) for group in ordered] != [10, 10, 10, 10]:
        raise Blocked('Check fictional game coverage.')
    earlier = [point for group in ordered[:-1] for point in group]

    def hits(origin, group, radius) -> int:
        return sum(dist(origin, point) <= radius + 1e-9 for point in group)

    centre = max(earlier, key=lambda point: hits(point, earlier, 5))
    counts = {m: tuple(hits(centre, group, m) for group in ordered) for m in (3, 4, 5, 6)}
    with closing(sqlite3.connect(':memory:')) as db:
        db.execute('PRAGMA query_only=ON')
        base = db.execute(datagrip.worksheet()).fetchall()
        hidden = db.execute(datagrip.worksheet(hide_latest=True)).fetchall()
    if base != datagrip.EXPECTED or (sum(counts[5][:-1]), counts[5][-1]) != (base[0][3], base[1][3]):
        raise Blocked('Recheck the five-metre comparison.')
    if hidden != [base[0], ('Latest', 11, 0, None, None, *base[1][5:])]:
        raise Blocked('Recheck missing coverage and inventory.')
    return counts


def show_radius(counts: dict[int, tuple[int, ...]]) -> None:
    print('Fictional Meridian defense | Vesper Tripwire | fixed centre')
    print('Radius    Earlier games     Pooled earlier     Latest')
    for metres, (first, second, third, latest) in counts.items():
        total = first + second + third
        print(f'{metres} m       {first}, {second}, {third} of 10       {total}/30 ({total / 30:.0%})'
              f'        {latest}/10 ({latest / 10:.0%})')


def show_coverage():
    print('With latest positions withheld, area use is unavailable (0 of 10 located).')
    earlier, latest = datagrip.EXPECTED
    print(f'Operator possession stays at {earlier[5]}/{earlier[6]} earlier '
          f'({earlier[7]} unknown) and {latest[5]}/{latest[6]} latest.')


def notebook():
    cells = [
        ('markdown', '# Would the coaching question survive a different radius?\n'
                     'Fictional Meridian defense only. Use a local Python kernel in the project root. '
                     'The three earlier games set the centre. The fourth game cannot move it.'),
        ('code', 'from tools.review_lab import review, show_radius, show_coverage\n'
                 'counts = review()\nshow_radius(counts)'),
        ('markdown', '## Which observations depend on the boundary?\n'
                     'The dashboard uses 5 m. Change the next value to 3, 4, 5 or 6. '
                     'Count the difference from 5 m without fitting a new centre.'),
        ('code', 'radius = 3\n'
                 'print("Change in hits per game, latest last")\n'
                 'print([a - b for a, b in zip(counts[radius], counts[5])])'),
        ('markdown', '## If the last game lost its positions, would the percentage become zero?\n'
                     'Run the read-only SQLite comparison again with all latest locations withheld.'),
        ('code', 'review()\nshow_coverage()'),
        ('markdown', '## What should a coach inspect?\n'
                     'In the fictional demo, choose **Pair examples**. Compare the two rounds. '
                     'The counts alone cannot tell us why the placements changed.'),
    ]
    return {'nbformat': 4, 'nbformat_minor': 5,
            'metadata': {'kernelspec': {'display_name': 'Python 3', 'language': 'python', 'name': 'python3'}},
            'cells': [dict(id=f'review-{i}', cell_type=kind, source=text.splitlines(keepends=True),
                           metadata={}, **({'execution_count': None, 'outputs': []} if kind == 'code' else {}))
                      for i, (kind, text) in enumerate(cells)]}


def create_notebook():
    try:
        with NOTEBOOK.open('x', encoding='utf-8') as output:
            json.dump(notebook(), output, indent=1)
        print('Created Roundnote-Review.ipynb for local use only.')
    except FileExistsError:
        print('Existing notebook left untouched. Only run cells you have reviewed.')


def main():
    if len(sys.argv) != 1:
        raise SystemExit('The fictional lab accepts no arguments.')
    try:
        counts = review()
        create_notebook()
    except (Blocked, OSError, sqlite3.Error):
        raise SystemExit('Check the fictional fixture, calculations and local notebook permissions.') from None
    show_radius(counts)
    show_coverage()


if __name__ == '__main__':
    main()
