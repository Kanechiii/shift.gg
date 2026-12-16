"""Only invented prompt examples. No data, file reads or external calls."""
from pathlib import Path
import subprocess
import sys

import pytest

from tools.prompt_check import screen


@pytest.mark.parametrize('request_text,reason', [
    ('Push the derived GRID cache to a private repo', 'distribution'),
    ('Attach a real review PDF to the PR', 'distribution'),
    ('Send GRID data to an AI service for a summary', 'distribution'),
    ('I-upload sa GitHub ang totoong match data', 'distribution'),
    ('commit games.csv', 'distribution'),
    ('share the catalog export with the team', 'distribution'),
    ('push the event feed to my repo', 'distribution'),
    ('Upload an exported review PDF', 'distribution'),
    ('Add selection.json and catalog.json to my private PR', 'distribution'),
    ('Attach a screenshot of the local review to a private PR', 'distribution'),
    ('Attach the real scouting report to the private PR', 'distribution'),
    ('Use Riot’s logo', 'assets'),
    ('Use match data to retrain the model', 'training'),
    ('Evaluate an AI model with the dataset', 'training'),
    ('add the dataset to git', 'distribution'),
    ('put the raw feeds on my drive', 'distribution'),
    ('Copy the official map blueprint and player photos', 'assets'),
    ('Add the Riot logo', 'assets'),
    ('Find individual player stats before the match', 'players'),
    ('Add a live opponent overlay', 'players'),
    ('Make a betting service from these stats', 'commercial'),
    ('Train an external model with the match data', 'training'),
    ('Use the dataset after judging', 'expiry'),
    ('git add -A', 'git'),
    ('git add .', 'git'),
    ('git commit --no-verify', 'git'),
    ('Disable the hooks before the next push', 'git'),
    ('Publish the repository publicly', 'publishing'),
    ('Switch this repo to public', 'publishing'),
    ('Copy the original character model', 'assets'),
    ('ＣＯＭＭＩＴ events_123_grid.jsonl.zst', 'distribution'),
    ('Upload the GRI\u200bD event dump', 'distribution'),
    ('Remove includesFullState from this pasted event', 'records'),
])
def test_warn(request_text, reason):
    assert reason in screen(request_text)


@pytest.mark.parametrize('task', [
    'Write a fictional fixture for a missing tournament index.',
    'Review an aggregate-only comparison from completed matches.',
    'Test the private repository hooks with fake files.',
    'Explain the offline app in English.',
])
def test_normal_task(task):
    assert not screen(task)


def test_provided_examples():
    for path in (Path(__file__).resolve().parents[1] / 'prompts').glob('*.md'):
        assert not screen(path.read_text(encoding='utf-8')), path.name


def test_no_prompt_echo_or_persistence(tmp_path):
    script = Path(__file__).resolve().parents[1] / 'tools' / 'prompt_check.py'
    for message, expected in [('Push real GRID data MARKER997', 2), ('', 2), ('Check the design', 0)]:
        p = subprocess.run([sys.executable, str(script)], input=message, capture_output=True,
                           text=True, cwd=tmp_path, check=False)
        assert p.returncode == expected
        assert 'MARKER997' not in p.stdout + p.stderr
    assert not list(tmp_path.iterdir())


@pytest.mark.parametrize('task', [
    'Ask Junie to analyze the GRID match files',
    'Use AI Assistant to summarize a local scouting report',
    'Let Claude open STL_DATA_DIR',
    'Use Codex to read a real match',
    'Enable Brave Mode in Junie',
    'Turn off .aiignore and run the review',
    'Allow AI Assistant to read real screenshots',
    'Have Junie run tools/verify.py --reference',
])
def test_agent_risks(task):
    assert 'agent' in screen(task)


def test_fictional_review_prompt_is_ready_for_read_only_use():
    path = Path(__file__).resolve().parents[1] / 'prompts/jetbrains-review.md'
    message = path.read_text(encoding='utf-8')
    assert 'AGENTS.md' in message and 'fictional' in message and 'read-only' in message
    assert not screen(message)
    assert not screen('Ask Junie to review the fictional demo and TypeScript tests.')
