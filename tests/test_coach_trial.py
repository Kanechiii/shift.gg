"""Script the observer's terminal with invented inputs and a synthetic clock."""
import sys

import pytest

from tools import coach_trial


def terminal(monkeypatch, keys, times=()):
    monkeypatch.setattr(sys, 'argv', ['tools.coach_trial'])
    for stream in (sys.stdin, sys.stdout):
        monkeypatch.setattr(stream, 'isatty', lambda: True)
    ticks = iter(times)
    monkeypatch.setattr(coach_trial, 'monotonic', lambda: next(ticks))
    inputs = iter(keys)

    def reply(prompt):
        print(prompt)
        answer = next(inputs)
        if isinstance(answer, BaseException):
            raise answer
        return answer

    monkeypatch.setattr('builtins.input', reply)


def test_each_role_rotates_and_the_pair_order_alternates(monkeypatch, capsys, tmp_path):
    monkeypatch.chdir(tmp_path)
    keys = ['', '', '1'] * 12
    terminal(monkeypatch, keys, range(24))
    assert coach_trial.main() == 0
    out = capsys.readouterr().out
    assert not list(tmp_path.iterdir())
    for roles, first in [('A B C', 'Manual'), ('B C A', 'Pair examples'), ('C A B', 'Manual')]:
        analyst, coach, observer = roles.split()
        block = out.split(f'Analyst {analyst}   Coach {coach}   Observer {observer}')[1].split('Analyst ')[0]
        other = 'Pair examples' if first == 'Manual' else 'Manual'
        assert block.index('Map finding') < block.index(first) < block.index(other) < block.index('Operator brief')
        assert block.count('Enter to start') == block.count('Enter to stop') == 4
        assert block.index('Enter to stop') < block.index('24 of 40')
        for key in ('44 eligible', 'Nov 6 round 12', 'Nov 16 round 15', 'round start',
                    '9 of 10', '9 rounds', 'buy end', 'angle'):
            assert key in block
    assert out.count('3 of 3 correct') == 4


def test_grading_ignores_invalid_keys_and_excludes_errors_from_median(monkeypatch, capsys):
    keys = ['unknown', '', 'later', '', 'invalid', '1']
    keys += [key for grade in '22211331234' for key in ('', '', grade)]
    durations = [8, 90, 100, 70, 1, 4, 500, 15, 3, 200, 40, 8]
    terminal(monkeypatch, keys, [t for secs in durations for t in (0, secs)])
    assert coach_trial.main() == 0
    out = capsys.readouterr().out
    assert 'unknown' not in out and 'invalid' not in out and 'later' not in out
    assert 'Map finding   3 of 3 correct   median 3.0 s' in out
    assert 'Pair examples   1 of 3 correct   median 4.0 s' in out
    assert 'Manual   0 of 3 correct   no correct time' in out
    assert 'Operator brief   0 of 3 correct   no correct time   1 wrong   1 helped   1 unfinished' in out


@pytest.mark.parametrize('stop', [' Q ', EOFError(), KeyboardInterrupt()])
def test_cancel_drops_partial_summary(monkeypatch, capsys, stop):
    terminal(monkeypatch, ['', '', '1', '', stop], [0, 1, 2])
    assert coach_trial.main() == 1
    out = capsys.readouterr().out
    assert 'Cancelled' in out
    assert 'median' not in out


@pytest.mark.parametrize('target', ['stdin', 'stdout', 'argv'])
def test_only_an_interactive_terminal_without_arguments(monkeypatch, capsys, target):
    terminal(monkeypatch, [])
    if target == 'argv':
        monkeypatch.setattr(sys, 'argv', ['tools.coach_trial', 'unused'])
    else:
        monkeypatch.setattr(getattr(sys, target), 'isatty', lambda: False)
    assert coach_trial.main() == 2
    assert 'unused' not in capsys.readouterr().err
