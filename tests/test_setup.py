"""Reproduce the IDE launches and keep the default test run fictional."""
import os
from pathlib import Path
import sys
from xml.etree import ElementTree

import pytest

ROOT = Path(__file__).resolve().parents[1]


def test_fictional_browser_server_refuses_external_arguments(monkeypatch):
    from tests import fictional_server
    monkeypatch.setattr(sys, 'argv', ['fictional_server', '--root', 'unexpected'])
    monkeypatch.setattr('tests.fictional_server.prepare_fictional', lambda _: pytest.fail('Unexpected fixture creation'))
    with pytest.raises(SystemExit, match='accepts no arguments'):
        fictional_server.main()


def test_fictional_browser_server_stays_closed_after_cutoff(monkeypatch, capsys):
    from tests import fictional_server
    monkeypatch.setattr(sys, 'argv', ['fictional_server'])
    monkeypatch.setattr('tests.fictional_server.in_period', lambda: False)
    monkeypatch.setattr('tests.fictional_server.prepare_fictional', lambda _: pytest.fail('Unexpected fixture creation'))
    fictional_server.main()
    assert capsys.readouterr().out == 'closed\n'


@pytest.mark.parametrize('kind, args', [('Demo', '--demo'), ('Local', '')])
def test_pycharm_launch_configuration(kind, args):
    from tools.git_guard import check_file
    name = f'.run/shift.gg {kind}.run.xml'
    body = (ROOT / name).read_bytes()
    check_file(name, body)
    config = ElementTree.fromstring(body).find('configuration')
    assert config is not None, f'Missing configuration in {name}'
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
        for target in re.findall(r']\(([^)#]+)', body):
            if '://' not in target:
                assert ((ROOT / item).parent / target).exists(), item


def test_reference_verification_runs_preflight_before_local_apps(tmp_path, monkeypatch):
    from tools import verify
    for key in ('CI', 'GITHUB_ACTIONS'):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv('STL_DATA_DIR', str(tmp_path))
    monkeypatch.setattr(sys, 'argv', ['tools/verify.py', '--reference'])
    monkeypatch.setattr(verify.shutil, 'which', lambda _: 'npm')
    calls = []
    guards = []

    def record(args, env, private=False, failure=None):
        if 'tools/git_guard.py' in args:
            guards.append(args)
        if 'STL_DATA_DIR' in env:
            calls.append((args, private))

    monkeypatch.setattr(verify, 'run', record)
    verify.main()
    assert calls[0][0][1:] == ['-m', 'scout.preflight']
    assert len(calls) == 5 and all(private for _, private in calls)
    if (ROOT / '.git').exists() and any('history' in args for args in guards):
        assert any('--check-manifest' in args for args in guards)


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
    name = '.run/shift.gg Verify.run.xml'
    body = (ROOT / name).read_bytes()
    check_file(name, body)
    config = ElementTree.fromstring(body).find('configuration')
    assert config is not None, f'Missing configuration in {name}'
    options = {e.get('name'): e.get('value') for e in config.findall('option')}
    assert config.get('name') == 'shift.gg Verify' and config.get('type') == 'PythonConfigurationType'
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
    for term in ('shift.gg Verify', 'shift.gg Demo', 'Enable .aiignore', 'cloud code completion',
                 'next edit suggestions', 'third-party agents', 'Ask',
                 'Disable for This Project'):
        assert term in section
    manifest = (ROOT / 'SOURCE_FILES.txt').read_text(encoding='utf-8').splitlines()
    assert {'.aiignore', '.run/shift.gg Verify.run.xml', 'web/src/periods.ts',
            'web/src/periods.css', 'web/src/periods.test.ts', 'web/tests/periods.spec.ts',
            'web/src/questions.ts'} <= set(manifest)
    assert not any(name.startswith('prompts/') for name in manifest)


def test_only_the_explicit_local_verifier_enables_reference_checks(tmp_path, monkeypatch):
    from tools.verify import test_env

    for key in ('CI', 'GITHUB_ACTIONS'):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv('STL_DATA_DIR', str(tmp_path))
    monkeypatch.setenv('SHIFT_GG_REFERENCE', '1')
    enabled = test_env(False).get('SHIFT_GG_REFERENCE')
    assert enabled is None
    monkeypatch.delenv('SHIFT_GG_REFERENCE')
    assert test_env(True)['SHIFT_GG_REFERENCE'] == '1'
    monkeypatch.setenv('GITHUB_ACTIONS', '')
    with pytest.raises(ValueError):
        test_env(True)


def test_private_launcher_failure_never_prints_paths(monkeypatch, capsys):
    from tools import verify

    def unavailable(*_args, **_kwargs):
        raise OSError('private-path-marker')

    monkeypatch.setattr(verify.subprocess, 'run', unavailable)
    with pytest.raises(SystemExit) as stop:
        verify.run(['test'], {}, private=True)
    output = capsys.readouterr()
    assert 'private-path-marker' not in str(stop.value) + output.out + output.err
    assert stop.value.__suppress_context__


def test_private_verification_requires_separate_temporary_storage(tmp_path, monkeypatch):
    from tools import verify

    for key in ('CI', 'GITHUB_ACTIONS'):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv('STL_DATA_DIR', str(tmp_path))
    for parent in (ROOT, tmp_path):
        monkeypatch.setattr('tools.verify.gettempdir', lambda folder=parent: str(folder))
        with pytest.raises(ValueError):
            verify.test_env(True)


def test_verifier_rejects_unexpected_values_without_echoing_them(monkeypatch, capsys):
    from tools import verify

    monkeypatch.setattr(sys, 'argv', ['tools/verify.py', '--reference=fictional-private-marker'])
    with pytest.raises(SystemExit):
        verify.main()
    assert 'fictional-private-marker' not in capsys.readouterr().err


def test_shift_identity_across_tools_and_offline_build():
    import json

    manifest = (ROOT / 'SOURCE_FILES.txt').read_text(encoding='utf-8').splitlines()
    presets = {name for name in manifest if name.startswith('.run/')}
    assert len(presets) == 9
    for name in presets:
        config = ElementTree.parse(ROOT / name).find('configuration')
        assert config is not None
        assert config.get('name', '').startswith('shift.gg ')
        assert name == f".run/{config.get('name')}.run.xml"
    assert 'tools/shift.gg.xml' in manifest
    assert 'shift.gg' in (ROOT / 'web/index.html').read_text(encoding='utf-8')
    package, lock = (json.loads((ROOT / 'web' / name).read_text(encoding='utf-8'))
                     for name in ('package.json', 'package-lock.json'))
    assert package['name'] == lock['name'] == lock['packages']['']['name'] == 'shift.gg'


def test_shared_review_checks_stay_linked_to_fictional_browser_cases():
    import json
    package = json.loads((ROOT / 'web/package.json').read_text(encoding='utf-8'))
    assert package['scripts']['review'] == 'npm run build && playwright test --grep @review'
    for name in ('plots', 'coaching', 'tokens', 'type', 'historical-review', 'self-scout'):
        spec = (ROOT / f'web/tests/{name}.spec.ts').read_text(encoding='utf-8')
        assert "tag: '@review'" in spec, name
    assert '@review' not in (ROOT / 'web/tests/local.spec.ts').read_text(encoding='utf-8')
    assert 'npm --prefix web run review' in (ROOT / 'AGENTS.md').read_text(encoding='utf-8')


def test_source_walkthrough_installs_the_launcher_and_links_the_fictional_check():
    body = (ROOT / 'README.md').read_text(encoding='utf-8')
    start = body.split('## RUN FROM SOURCE', 1)[1]
    steps = ['python -m pip install -r requirements.txt', 'npm --prefix web ci',
             'npm --prefix web run build', 'python -m scout.serve --demo']
    positions = [start.index(step) for step in steps]
    assert positions == sorted(positions)
    assert 'web/dist/index.html' in body
    assert '(web/tests/self-scout.spec.ts)' in body
    assert '(AI_SHOWCASE.md)' in body


def test_readme_has_visible_workflows_and_self_contained_diagrams():
    from tools.git_guard import check_file, check_path
    body = (ROOT / 'README.md').read_text(encoding='utf-8')
    assert '<details' not in body and '<summary' not in body
    assert "shift.gg isn't endorsed by Riot Games" in body
    assert '  SHIFT.GG\n</h1>' in body
    assert all(line.isupper() for line in body.splitlines() if line.startswith('## '))
    for name in ('match-workflow', 'jetbrains-workflow', 'desktop-badge', 'stack-badge'):
        path = f'assets/{name}.svg'
        assert f'src="{path}"' in body
        check_path(path)
        data = (ROOT / path).read_bytes()
        check_file(path, data)
        svg = ElementTree.fromstring(data)
        assert svg.findtext('{*}title') and svg.findtext('{*}desc')
        style = svg.findtext('{*}style')
        assert 'prefers-reduced-motion' in style and 'stroke-dashoffset' in style
        assert all(node.tag.split('}')[-1] not in {'script', 'image', 'foreignObject'} for node in svg.iter())


def test_page_modules_stay_distinct_on_windows_and_mac():
    # Those file systems ignore case, so './Habits' and './habits' can open the same file.
    names = [Path(name) for name in (ROOT / 'SOURCE_FILES.txt').read_text(encoding='utf-8').splitlines()]
    modules = [str(name.with_suffix('')) for name in names
               if name.is_relative_to('web/src') and name.suffix in {'.ts', '.tsx'}]
    assert len({module.casefold() for module in modules}) == len(modules)
