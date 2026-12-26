"""Exercise the scan boundary without Docker, a registry or a cloud account."""
import json
from pathlib import Path
import sys

import pytest


def test_isolated_scan_uses_only_checked_python_and_the_profile(monkeypatch, capsys):
    from tools import qodana
    seen = []

    def simulate(command: list[str], **options):
        assert command[1:3] == ['--host', qodana.ENDPOINT]
        assert '--pull=never' in command and '--network=none' in command
        assert qodana.IMAGE in command and '--rm' in command
        assert command[command.index('--entrypoint'):] == [
            '--entrypoint', '/opt/idea/bin/pycharm', qodana.IMAGE, 'qodana',
            '--config-dir', '/data/cache', '--air-gapped',
            '--profile-path', '/data/project/tools/shift.gg.xml', '/data/project', '/data/results',
        ]
        assert [arg for arg in command if arg.startswith('--env')] == [
            '--env=HOME=/tmp',
            '--env=_JAVA_OPTIONS=-Duser.home=/tmp -Didea.system.path=/tmp/system '
            '-Didea.config.path=/tmp/settings -Didea.log.path=/tmp/logs -Didea.suppress.statistics.report=true '
            '-Dplugin.path=/opt/idea/custom-plugins/qodana',
        ]
        assert '-e' not in command and '--apply-fixes' not in command
        assert not any(key.startswith(('DOCKER_', 'QODANA_')) for key in options['env'])
        mounts = [value for value in command if value.startswith('type=bind,')]
        assert len(mounts) == 2
        source, results = [Path(value.split('src=')[1].split(',')[0]) for value in mounts]
        seen.extend((source, results))
        paths = {item.relative_to(source).as_posix() for item in source.rglob('*') if item.is_file()}
        assert {'scout/importer.py', 'tools/review_lab.py', 'tools/shift.gg.xml'} <= paths
        assert all(p == 'tools/shift.gg.xml' or
                   (p.startswith(('scout/', 'tools/')) and p.endswith('.py')) for p in paths)
        assert not any(x.is_symlink() for x in source.rglob('*'))
        assert Path.cwd() not in source.parents
        content = {'runs': [{'tool': {'driver': {'name': 'Qodana'}}, 'results': [],
                             'invocations': [{'executionSuccessful': True}]}]}
        (results / 'qodana.sarif.json').write_text(json.dumps(content))

    monkeypatch.setenv('DOCKER_HOST', 'other')
    monkeypatch.setenv('QODANA_TOKEN', 'unused')
    monkeypatch.setattr(qodana.shutil, 'which', lambda name: 'docker')
    monkeypatch.setattr(qodana.subprocess, 'run', simulate)
    monkeypatch.setattr(sys, 'argv', ['tools.qodana'])
    qodana.main()
    assert seen and all(not item.exists() for item in seen)
    assert '0 findings' in capsys.readouterr().out


def test_missing_docker_cannot_be_reported_as_a_scan(monkeypatch, capsys):
    from tools import qodana
    monkeypatch.setattr(sys, 'argv', ['tools.qodana'])
    monkeypatch.setattr(qodana.shutil, 'which', lambda name: None)
    with pytest.raises(SystemExit, match='Docker'):
        qodana.main()
    assert not capsys.readouterr().out


def test_scan_rejects_other_targets_before_access(monkeypatch):
    from tools import qodana
    monkeypatch.setattr(sys, 'argv', ['tools.qodana', '--reference'])
    with pytest.raises(SystemExit, match='no arguments'):
        qodana.main()


@pytest.mark.parametrize('report', [{}, {'runs': []}, {'runs': [{'results': []}]},
                                    {'runs': [{'tool': {'driver': {'name': 'Qodana'}}, 'results': []}]},
                                    {'runs': [{'tool': {'driver': {'name': 'Qodana'}}, 'results': [], 'invocations': []}]},
                                    {'runs': [{'tool': {'driver': {'name': 'Qodana'}}}]}])
def test_incomplete_reports_never_count_as_zero(report):
    from tools import qodana
    from tools.git_guard import Blocked
    with pytest.raises(Blocked):
        qodana.findings(report)


def test_scan_rejects_unapproved_text_before_docker(monkeypatch):
    from tools import qodana
    monkeypatch.setattr(sys, 'argv', ['tools.qodana'])
    monkeypatch.setattr(qodana.shutil, 'which', lambda name: 'docker')
    monkeypatch.setattr('tools.qodana.read_local', lambda path: b'\x00')
    monkeypatch.setattr(qodana.subprocess, 'run', lambda *a, **kw: pytest.fail('started Docker'))
    with pytest.raises(SystemExit, match='scan'):
        qodana.main()


def test_scan_does_not_report_success_after_an_aborted_invocation():
    from tools import qodana
    from tools.git_guard import Blocked
    run = {'tool': {'driver': {'name': 'Qodana'}}, 'results': [],
           'invocations': [{'executionSuccessful': False}]}
    with pytest.raises(Blocked):
        qodana.findings({'runs': [run]})


@pytest.mark.parametrize('driver, invocation', [
    ('NotQodana', {'executionSuccessful': True}),
    ('Qodana', {}),
    ('Qodana', {'executionSuccessful': 'false'}),
    ('Qodana', {'executionSuccessful': True, 'toolExecutionNotifications': [{'level': 'error'}]}),
])
def test_invalid_scan_metadata_cannot_mean_zero_findings(driver, invocation):
    from tools import qodana
    from tools.git_guard import Blocked
    run = {'tool': {'driver': {'name': driver}}, 'results': [], 'invocations': [invocation]}
    with pytest.raises(Blocked):
        qodana.findings({'runs': [run]})


def test_successful_invocation_preserves_findings():
    from tools import qodana
    issue = {'ruleId': 'PyUnusedLocal', 'message': {'text': 'fictional warning'}}
    run = {'tool': {'driver': {'name': 'Qodana Community for Python'}}, 'results': [issue],
           'invocations': [{'executionSuccessful': True, 'toolExecutionNotifications': [{'level': 'warning'}]}]}
    assert qodana.findings({'runs': [run]}) == [issue]


def test_report_shows_only_local_source_locations_and_rule_ids(monkeypatch, capsys):
    from tools import qodana
    problem = {'ruleId': 'PyUnusedLocal', 'message': {'text': 'sensitive example'},
               'locations': [{'physicalLocation': {'artifactLocation': {'uri': 'scout/importer.py'},
                                                   'region': {'startLine': 10}}}]}
    monkeypatch.setattr(qodana, 'scan', lambda *_: [problem, {'ruleId': 'sensitive example'}])
    monkeypatch.setattr(qodana.shutil, 'which', lambda name: 'docker')
    monkeypatch.setattr(sys, 'argv', ['tools.qodana'])
    with pytest.raises(SystemExit, match='Review'):
        qodana.main()
    output = capsys.readouterr().out
    assert '2 findings' in output and 'scout/importer.py:10  PyUnusedLocal' in output
    assert 'sensitive example' not in output


def test_pull_requests_run_the_pinned_scanner_on_the_hosted_runner():
    import re
    from tools import qodana
    workflow = (qodana.ROOT / '.github/workflows/guard.yml').read_text(encoding='utf-8')
    job = workflow.partition('\n  qodana:\n')[2].split('\n  windows-backend:', 1)[0]
    assert "if: github.event_name == 'pull_request'" in job
    assert 'runs-on: ubuntu-24.04' in job and 'persist-credentials: false' in job
    assert re.fullmatch(r'jetbrains/qodana-python-community:[\d.]+@sha256:[a-f0-9]{64}', qodana.IMAGE)
    assert job.index('python -I tools/git_guard.py history --all') < job.index(
        'docker pull ' + qodana.IMAGE) < job.index('python -m tools.qodana')
    assert 'continue-on-error' not in job


def test_reviewed_scan_list_covers_application_and_tool_modules():
    from tools import qodana
    manifest = (qodana.ROOT / 'SOURCE_FILES.txt').read_text(encoding='utf-8').splitlines()
    assert set(qodana.SOURCES) == {path for path in manifest
                                   if path.startswith(('scout/', 'tools/')) and path.endswith('.py')}


def test_python_engine_report_requires_matching_identity_and_completed_analysis():
    from tools import qodana
    from tools.git_guard import Blocked
    driver = {'name': 'QDPY', 'fullName': 'Qodana for Python', 'version': '263.9295'}
    invocation = {'executionSuccessful': True, 'exitCode': 0}
    run = {'tool': {'driver': driver}, 'invocations': [invocation],
           'properties': {'configProfile': 'path', 'qodanaNewResultSummary': {'total': 0}}, 'results': []}
    assert qodana.findings({'runs': [run]}) == []
    for change in ({'tool': {'driver': {'name': 'QDPY'}}}, {'properties': {}},
                   {'invocations': [dict(invocation, exitCode=1)]}):
        with pytest.raises(Blocked):
            qodana.findings({'runs': [dict(run, **change)]})


def test_pr_scan_prepares_dependencies_outside_the_checkout(tmp_path, monkeypatch):
    from tools import qodana
    calls = []
    monkeypatch.setattr(qodana.subprocess, 'run', lambda command, **kw: calls.append(command))
    qodana.prepare_dependencies(tmp_path)
    packages = tmp_path / '.venv/lib/python3.12/site-packages'
    assert (packages / 'tests/test_importer.py').read_bytes() == (qodana.ROOT / 'tests/test_importer.py').read_bytes()
    assert len(calls) == 1
    assert '--only-binary=:all:' in calls[0]
    assert calls[0][calls[0].index('--target') + 1] == str(packages)
    assert 'zstandard==0.25.0' in calls[0] and 'jsonschema==4.26.0' in calls[0]


def test_hosted_scanner_keeps_network_off_after_dependency_setup(monkeypatch, tmp_path):
    from tools import qodana
    prepared = []
    monkeypatch.setenv('GITHUB_ACTIONS', 'true')
    monkeypatch.setenv('SHIFT_QODANA_DEPS', '1')
    monkeypatch.setattr(qodana, 'prepare_dependencies', prepared.append)

    def simulate(command, **kwargs):
        assert prepared == [tmp_path / 'source']
        assert '--network=none' in command and '--pull=never' in command
        assert command[command.index('--entrypoint') + 1] == '/bin/sh'
        assert '--no-download' in command[command.index('-ec') + 1]
        assert 'qodana' in command and '--air-gapped' in command
        report = {'runs': [{'tool': {'driver': {'name': 'QDPY', 'fullName': 'Qodana for Python'}},
                            'properties': {'configProfile': 'path'}, 'results': [],
                            'invocations': [{'executionSuccessful': True, 'exitCode': 0}]}]}
        (tmp_path / 'results/qodana.sarif.json').write_text(json.dumps(report))

    monkeypatch.setattr(qodana.subprocess, 'run', simulate)
    assert qodana.scan('docker', tmp_path) == []
