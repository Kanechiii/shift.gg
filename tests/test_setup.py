"""Reproduce the IDE launches and keep the default test run fictional."""
import os
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

import pytest

ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize('kind, args', [('Demo', '--demo'), ('Local', '')])
def test_pycharm_launch_configuration(kind, args):
    from tools.git_guard import check_file
    name = f'.run/Roundnote {kind}.run.xml'
    body = (ROOT / name).read_bytes()
    check_file(name, body)
    config = ET.fromstring(body).find('configuration')
    assert config.get('type') == 'PythonConfigurationType'
    options = {e.get('name'): e.get('value') for e in config.findall('option')}
    assert options['SCRIPT_NAME'] == 'scout.serve'
    assert options['WORKING_DIRECTORY'] == '$PROJECT_DIR$'
    assert options['MODULE_MODE'] == options['IS_MODULE_SDK'] == 'true'
    assert options['PARAMETERS'] == args
    assert not config.findall('.//env')


def test_verification_defaults_to_fiction(monkeypatch, tmp_path):
    from tools.verify import test_env
    monkeypatch.setenv('STL_DATA_DIR', str(tmp_path))
    assert 'STL_DATA_DIR' not in test_env(False)
    monkeypatch.delenv('STL_DATA_DIR')
    with pytest.raises(ValueError):
        test_env(True)
    monkeypatch.setenv('STL_DATA_DIR', 'relative')
    with pytest.raises(ValueError):
        test_env(True)
    monkeypatch.setenv('STL_DATA_DIR', str(ROOT / 'inside'))
    with pytest.raises(ValueError):
        test_env(True)


def test_verify_must_not_run_reference_in_ci(monkeypatch, tmp_path):
    from tools.verify import test_env
    monkeypatch.setenv('STL_DATA_DIR', str(tmp_path))
    monkeypatch.setenv('CI', 'true')
    with pytest.raises(ValueError):
        test_env(True)


def test_verification_does_not_print_private_output(capsys):
    from tools.verify import run
    with pytest.raises(SystemExit):
        run([sys.executable, '-c', "print('fictional-marker-1234'); exit(1)"], os.environ.copy(), private=True)
    captured = capsys.readouterr()
    assert 'fictional-marker-1234' not in captured.out + captured.err


def test_ci_requires_hook_checks_and_only_runs_fictional_checks():
    import re
    workflow = (ROOT / '.github/workflows/guard.yml').read_text(encoding='utf-8')
    assert 'contents: read' in workflow and 'persist-credentials: false' in workflow
    assert 'fetch-depth: 0' in workflow
    assert all(re.fullmatch(r'actions/[a-z-]+@[0-9a-f]{40}', action)
               for action in re.findall(r'uses: (\S+)', workflow))
    assert not any(value in workflow for value in ('--reference', 'STL_DATA_DIR', 'upload-artifact', 'secrets.'))
    checks = ['git_guard.py history --all', 'git_guard.py install', 'git_guard.py hooks', 'tools/verify.py']
    positions = [workflow.index(command) for command in checks]
    assert positions == sorted(positions)


def test_windows_job_checks_the_backend_with_fictional_inputs():
    workflow = (ROOT / '.github/workflows/guard.yml').read_text(encoding='utf-8')
    job = workflow.partition('  windows-backend:')[2]
    assert 'runs-on: windows-2025' in job
    assert 'persist-credentials: false' in job and 'fetch-depth: 0' in job
    assert 'python -I tools/git_guard.py history --all' in job
    assert 'python -m pytest -q tests' in job
    assert job.index('python -m pytest -q tests') < job.index('from tools.profile_backend import main')
    assert 'main() if in_period()' in job
    assert 'continue-on-error' not in job


def test_review_files_and_documentation_links_are_current():
    import re
    files = (ROOT / 'SOURCE_FILES.txt').read_text(encoding='utf-8').splitlines()
    assert len(set(files)) == len(files)
    assert all((ROOT / item).is_file() for item in files)
    assert {'web/src/review.css', 'web/tests/historical-review.spec.ts'} <= set(files)
    for item in files:
        if not item.endswith('.md'):
            continue
        body = (ROOT / item).read_text(encoding='utf-8')
        for target in re.findall(r'\]\(([^)#]+)', body):
            if '://' not in target:
                assert ((ROOT / item).parent / target).is_file(), item


def test_reference_verification_runs_preflight_before_local_apps(tmp_path, monkeypatch):
    from tools import verify
    for key in ('CI', 'GITHUB_ACTIONS'):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv('STL_DATA_DIR', str(tmp_path))
    monkeypatch.setattr(sys, 'argv', ['tools/verify.py', '--reference'])
    monkeypatch.setattr(verify.shutil, 'which', lambda _: 'npm')
    calls = []

    def record(args, env, private=False):
        if 'STL_DATA_DIR' in env:
            calls.append((args, private))

    monkeypatch.setattr(verify, 'run', record)
    verify.main()
    assert calls[0][0][1:] == ['-m', 'scout.preflight']
    assert len(calls) == 3 and all(private for _, private in calls)


def test_windows_setup_keeps_the_starter_separate_and_tests_first():
    guide = (ROOT / 'SETUP.md').read_text(encoding='utf-8')
    assert 'git init ' not in guide and 'gh repo create' not in guide
    steps = ['git_guard.py install', 'git_guard.py hooks', 'tools/verify.py', 'git clone --depth 1',
             'sparse-checkout set meta val val-ability-supplements', '-m scout.preflight', '-m scout.serve']
    sequence = [guide.index(step) for step in steps]
    assert sequence == sorted(sequence)
    assert "Join-Path (Split-Path -Parent $root) 'stl-hackathon-2026-grid-starter'" in guide


def test_verify_configuration_is_fictional_only():
    from tools.git_guard import Blocked, check_file
    name = '.run/Roundnote Verify.run.xml'
    body = (ROOT / name).read_bytes()
    check_file(name, body)
    config = ET.fromstring(body).find('configuration')
    options = {e.get('name'): e.get('value') for e in config.findall('option')}
    assert config.get('name') == 'Roundnote Verify' and config.get('type') == 'PythonConfigurationType'
    assert options['MODULE_MODE'] == options['IS_MODULE_SDK'] == 'true'
    assert options['SCRIPT_NAME'] == 'tools.verify' and options['PARAMETERS'] == ''
    assert options['WORKING_DIRECTORY'] == '$PROJECT_DIR$'
    assert not config.findall('.//env')
    with pytest.raises(Blocked):
        check_file(name, body.replace(b'PARAMETERS" value=""', b'PARAMETERS" value="--reference"'))


def test_private_checks_need_explicit_option(monkeypatch, tmp_path):
    from tools import verify
    for key in ('CI', 'GITHUB_ACTIONS'):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv('STL_DATA_DIR', str(tmp_path))
    monkeypatch.setattr(sys, 'argv', ['tools/verify.py', '--ref'])
    monkeypatch.setattr(verify, 'run', lambda *a, **kw: pytest.fail('Unexpected launch'))
    with pytest.raises(SystemExit) as stopped:
        verify.main()
    assert stopped.value.code == 2


def test_ide_guide_separates_source_assistance_and_private_review():
    guide = (ROOT / 'SETUP.md').read_text(encoding='utf-8')
    section = guide.partition('## Get the authorized inputs')[0]
    for term in ('Roundnote Verify', 'Roundnote Demo', 'Enable .aiignore', 'cloud code completion',
                 'next edit suggestions', 'third-party agents', 'Ask',
                 'Disable for This Project'):
        assert term in section
    manifest = (ROOT / 'SOURCE_FILES.txt').read_text(encoding='utf-8').splitlines()
    assert {'.aiignore', '.run/Roundnote Verify.run.xml', 'web/src/periods.ts',
            'web/src/periods.css', 'web/src/periods.test.ts', 'web/tests/periods.spec.ts',
            'web/src/questions.ts'} <= set(manifest)
    assert not any(name.startswith('prompts/') for name in manifest)
