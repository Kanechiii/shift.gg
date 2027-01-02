"""Optional local stopwatch for the three-person fictional review in docs/coach-trial.md."""
from collections import Counter
from statistics import median
import sys
from time import monotonic


PAIR_GOAL = (
    'Open a brief with just the first Nov 6 round inside the usual circle,\n'
    'then the first Nov 16 round outside it.'
)
PAIR_ANSWER = 'Give both round numbers, sites, cast times and where the clock starts.'
PAIR_CHECK = (
    'Only Nov 6 round 12 inside the circle, then Nov 16 round 15 outside.\n'
    'Site A at 9.4 s and Site C at 9.6 s, both from round start.'
)
CARDS = {
    'Map finding': (
        'Show the busiest 10 m square for first Tripwire casts.',
        'Give both coordinate ranges, the fraction, the percentage and total eligible rounds.',
        'X 20 to 30 m, Y 20 to 30 m. 24 of 40 located first casts (60%) across 44 eligible rounds.',
    ),
    'Manual': (PAIR_GOAL + ' Mark the rounds by hand.', PAIR_ANSWER, PAIR_CHECK),
    'Pair examples': (PAIR_GOAL + ' Use Pair examples.', PAIR_ANSWER, PAIR_CHECK),
    'Operator brief': (
        'Pin Vesper’s Site A Operator finding for the first 20 seconds to the brief.',
        'Explain the fraction, matching rounds and clock. Can this tell us how long an angle was held?',
        '9 of 10 Vesper Operator eliminations at Site A came under 20 s after buy end.\n'
        'Those 9 eliminations span 9 rounds. Elimination times cannot measure an angle hold.',
    ),
}


def ask(prompt, choices):
    while True:
        key = input(prompt + '  ').strip().lower()
        if key == 'q':
            raise EOFError
        if key in choices:
            return key


def trial():
    errors = {task: Counter() for task in CARDS}
    seconds = {task: [] for task in CARDS}
    print('Fictional demo only. Read both prompts aloud. Enter only the requested keys. Q cancels.')
    for turn, (analyst, coach, observer) in enumerate(('ABC', 'BCA', 'CAB')):
        print(f'\nAnalyst {analyst}   Coach {coach}   Observer {observer}')
        contrast = ('Manual', 'Pair examples')
        if turn == 1:
            contrast = contrast[::-1]
        for task in ('Map finding', *contrast, 'Operator brief'):
            show, explain, key = CARDS[task]
            print(f'\n{task}   Open a fresh fictional demo tab.\n{analyst}   {show}\n{coach}   {explain}')
            ask('Enter to start', ('',))
            start = monotonic()
            ask('Enter to stop after the answer or a pass', ('',))
            elapsed = monotonic() - start
            print(f'Observer only\n{key}')
            grade = ask('1 correct   2 wrong   3 helped   4 unfinished', ('1', '2', '3', '4'))
            if grade == '1':
                seconds[task].append(elapsed)
            else:
                errors[task][grade] += 1

    print('\nPrivate group summary. Times cover correct attempts only.')
    for task, values in seconds.items():
        time = f'median {median(values):.1f} s' if values else 'no correct time'
        counts = errors[task]
        print(f'{task}   {len(values)} of 3 correct   {time}   '
              f'{counts["2"]} wrong   {counts["3"]} helped   {counts["4"]} unfinished')


def main():
    if len(sys.argv) != 1 or not (sys.stdin.isatty() and sys.stdout.isatty()):
        print('Run python -m tools.coach_trial in a private terminal with no arguments.', file=sys.stderr)
        return 2
    try:
        trial()
    except (EOFError, KeyboardInterrupt):
        print('\nCancelled. No results saved.')
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
