"""Run a preinstalled Qodana Community image against a disposable source copy."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory, gettempdir

from tools.git_guard import Blocked, check_file, read_local

IMAGE = 'jetbrains/qodana-python-community:2026.3@sha256:e6c1ac219b96d7a845d8ea0633eed620946cb6bb759d635f33d1c5dcc9be128f'
ENDPOINT = 'npipe:////./pipe/docker_engine' if os.name == 'nt' else 'unix:///var/run/docker.sock'
ROOT = Path(__file__).resolve().parents[1]
PROFILE = 'tools/shift.gg.xml'
SOURCES = (
    'scout/__init__.py', 'scout/app.py', 'scout/catalog.py', 'scout/demo.py',
    'scout/floor.py', 'scout/importer.py', 'scout/period.py',
    'scout/preflight.py', 'scout/serve.py',
    'tools/coach_trial.py', 'tools/datagrip.py', 'tools/desktop.py', 'tools/desktop_smoke.py', 'tools/git_guard.py',
    'tools/profile_backend.py', 'tools/qodana.py', 'tools/review_lab.py', 'tools/verify.py', 'tools/web_demo.py',
)


def successful(invocation):
    if (not isinstance(invocation, dict) or invocation.get('executionSuccessful') is not True
            or invocation.get('exitCode', 0) != 0):
        return False
    # A successful process can still report a project configuration error.
    for key in ('toolExecutionNotifications', 'toolConfigurationNotifications'):
        notices = invocation.get(key, [])
        if not isinstance(notices, list) or any(
                not isinstance(note, dict) or note.get('level') == 'error' for note in notices):
            return False
    return True


def findings(report):
    runs = report.get('runs') if isinstance(report, dict) else None
    if not isinstance(runs, list) or not runs:
        raise Blocked('Missing analysis.')
    issues = []
    for run in runs:
        driver = run.get('tool', {}).get('driver', {})
        name = driver.get('name', '')
        invocations = run.get('invocations')
        if name == 'QDPY':
            if (driver.get('fullName') != 'Qodana for Python'
                    or run.get('properties', {}).get('configProfile') != 'path'):
                raise Blocked('Unexpected Python analyzer or profile.')
        elif not re.match(r'(?:JetBrains )?Qodana\b', name, re.IGNORECASE):
            raise Blocked('Unexpected analyzer.')
        if (not isinstance(run.get('results'), list)
                or not isinstance(invocations, list) or not invocations
                or not all(map(successful, invocations))):
            raise Blocked('Incomplete analysis.')
        issues.extend(run['results'])
    return issues


def prepare_dependencies(project):
    """Stage only public wheels and the benchmark's fictional helper on the hosted runner."""
    packages = project / '.venv/lib/python3.12/site-packages'
    requirements = read_local('requirements.txt').decode('utf-8').splitlines()
    if not requirements or not all(re.fullmatch(r'[a-zA-Z][\w.-]*==[0-9.]+', r) for r in requirements):
        raise Blocked('Expected pinned runtime packages.')
    subprocess.run([sys.executable, '-I', '-m', 'pip', 'install', '--only-binary=:all:',
                    '--no-compile', '--target', str(packages), *requirements], check=True, cwd=project)
    helper = 'tests/test_importer.py'
    data = read_local(helper)
    check_file(helper, data)
    (packages / 'tests').mkdir(parents=True, exist_ok=True)
    (packages / helper).write_bytes(data)


def scan(docker, work):
    project, results = work / 'source', work / 'results'
    results.mkdir()
    for name in (*SOURCES, PROFILE):
        data = read_local(name)
        check_file(name, data)
        target = project / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
    hosted = (os.environ.get('GITHUB_ACTIONS') == 'true' and os.environ.get('SHIFT_QODANA_DEPS') == '1')
    if hosted:
        prepare_dependencies(project)
    command = [docker, '--host', ENDPOINT, '--config', str(work / 'config'),
               'run', '--rm', '--pull=never', '--network=none']
    if sys.platform == 'linux':
        command.extend(['--user', f'{os.getuid()}:{os.getgid()}'])
    # The 2026.3 CLI asks Cloud for API versions even in air-gapped mode.
    # Run the image's bundled Qodana engine with a writable, disposable home.
    command.extend(['--mount', f'type=bind,src={project},dst=/data/project',
                    '--mount', f'type=bind,src={results},dst=/data/results',
                    '--env=HOME=/tmp',
                    '--env=_JAVA_OPTIONS=-Duser.home=/tmp -Didea.system.path=/tmp/system '
                    '-Didea.config.path=/tmp/settings -Didea.log.path=/tmp/logs -Didea.suppress.statistics.report=true '
                    '-Dplugin.path=/opt/idea/custom-plugins/qodana',
                    '--entrypoint', '/bin/sh' if hosted else '/opt/idea/bin/pycharm', IMAGE])
    if hosted:
        command.extend(['-ec', 'python -m virtualenv --no-download /data/project/.venv && '
                        'exec /opt/idea/bin/pycharm "$@"', 'scan'])
    command.extend(['qodana', '--config-dir', '/data/cache', '--air-gapped',
                    '--profile-path', f'/data/project/{PROFILE}', '/data/project', '/data/results'])
    env = {key: value for key, value in os.environ.items()
           if key.upper() in {'PATH', 'HOME', 'SYSTEMROOT', 'USERPROFILE', 'TEMP', 'TMP', 'LOCALAPPDATA'}}
    subprocess.run(command, env=env, cwd=work, check=True, stdin=subprocess.DEVNULL,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    report = results / 'qodana.sarif.json'
    if not report.is_file() or report.is_symlink() or report.is_junction():
        raise Blocked('No local report.')
    return findings(json.loads(report.read_text(encoding='utf-8')))


def main():
    if len(sys.argv) != 1:
        raise SystemExit('The local scan accepts no arguments.')
    docker = shutil.which('docker')
    if not docker:
        raise SystemExit('No scan. Install a local Docker engine or use PyCharm Inspect Code.')
    scratch = Path(gettempdir()).resolve()
    if Path.cwd().resolve() != ROOT or scratch.is_relative_to(ROOT) or ',' in str(scratch):
        raise SystemExit('Run at the project root with a temporary directory outside the project.')
    try:
        with TemporaryDirectory(dir=scratch, prefix='shift-gg-scan-') as directory:
            issues = scan(docker, Path(directory))
        details = []
        for issue in issues:
            rule = issue.get('ruleId', '')
            where = next(iter(issue.get('locations', [])), {}).get('physicalLocation', {})
            path = where.get('artifactLocation', {}).get('uri', '')
            line = where.get('region', {}).get('startLine', 0)
            if path in SOURCES and re.fullmatch(r'[A-Za-z0-9_.-]{1,96}', rule) and isinstance(line, int):
                details.append(f'{path}:{line}  {rule}')
    except (Blocked, OSError, subprocess.SubprocessError, ValueError, TypeError, AttributeError):
        raise SystemExit(f'No verified scan. Check source, local Docker, permissions and {IMAGE}.') from None
    print(f'Qodana Community | {len(issues)} findings')
    if issues:
        print(*details[:20], sep='\n')
        raise SystemExit('Review findings locally with PyCharm Inspect Code. At most 20 locations shown.')


if __name__ == '__main__':
    main()
