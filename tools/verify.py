"""Run the fictional workflow first. Opt in separately to two private, local-only checks."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory, gettempdir

ROOT = Path(__file__).resolve().parents[1]


def test_env(reference):
    env = os.environ.copy()
    env.update(SCOUT_PYTHON=sys.executable, PYTEST_DISABLE_PLUGIN_AUTOLOAD='1')
    source = env.pop('STL_DATA_DIR', '')
    env.pop('SHIFT_GG_REFERENCE', None)
    if reference:
        folder = Path(source)
        if 'CI' in env or 'GITHUB_ACTIONS' in env or not folder.is_absolute():
            raise ValueError('Use a separate, absolute STL_DATA_DIR on an authorized local machine.')
        scratch = Path(gettempdir()).resolve()
        folder = folder.resolve()
        if (folder.is_relative_to(ROOT) or not folder.is_dir()
                or scratch.is_relative_to(ROOT) or scratch.is_relative_to(folder)):
            raise ValueError('Keep temporary output outside the application and data checkouts.')
        env['STL_DATA_DIR'] = source
        env['SHIFT_GG_REFERENCE'] = '1'
    return env


def run(args, env, private=False, failure='Local check failed. Keep diagnostic details private and check access and inputs.'):
    output = subprocess.DEVNULL if private else None
    try:
        result = subprocess.run(args, cwd=ROOT, env=env, stdout=output, stderr=output)
    except OSError:
        if private:
            raise SystemExit('Local check could not start. Check the local setup.') from None
        raise
    if result.returncode:
        if private:
            raise SystemExit(failure)
        raise SystemExit(result.returncode)


def main():
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False, exit_on_error=False)
    parser.add_argument('--reference', action='store_true', help='Also verify the authorized four-series sample.')
    try:
        args, extra = parser.parse_known_args()
    except argparse.ArgumentError:
        return parser.error('Use --reference without a value.')
    if extra:
        parser.error('Unexpected arguments. See --help.')
    env = test_env(False)
    local = None
    if args.reference:
        try:
            local = test_env(True)
        except (OSError, RuntimeError, ValueError):
            parser.error('Use a separate absolute STL_DATA_DIR and external temporary storage outside CI.')
    npm = shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
    if not npm:
        parser.error('Install Node.js with npm before running the checks.')
    web = [npm, '--prefix', 'web']
    python = sys.executable
    if (ROOT / '.git').exists():
        guard = [python, '-I', 'tools/git_guard.py']
        refs = subprocess.run(['git', 'for-each-ref', '--format=%(objectname)'],
                              cwd=ROOT, capture_output=True, check=True)
        if refs.stdout.strip() or subprocess.run(['git', 'rev-parse', '--verify', 'HEAD'],
                                                 cwd=ROOT, capture_output=True).returncode == 0:
            run([*guard, 'staged', '--check-manifest'], env)
            run([*guard, 'history', '--all'], env)
            run([*guard, 'hooks'], env)
        else:
            run([*guard, 'staged'], env)
            print('New repository. Check history after the first commit.', flush=True)
    else:
        print('Source archive. Initialize Git to enable index and history checks.', flush=True)
    run([python, '-m', 'pytest', '-q', 'tests'], env)
    run([*web, 'test', '--', '--run'], env)
    run([*web, 'run', 'build'], env)
    run([python, '-m', 'scout.serve', '--demo', '--no-browser'], env)
    run([*web, 'run', 'e2e'], env)
    if local:
        run([python, '-m', 'scout.preflight'], local, private=True)
        print('Local input headers passed.', flush=True)
        # Keep any browser failure context in a temporary directory off the source tree.
        with TemporaryDirectory(prefix='shift-gg-local-') as directory:
            print('Running two private checks. Output withheld.', flush=True)
            run([*web, 'test', '--', '--run', 'src/reference.test.ts'], local, private=True)
            print('Reference aggregates passed.', flush=True)
            run([*web, 'run', 'e2e', '--', 'local.spec.ts', '--output', directory,
                 '--forbid-only', '--fail-on-flaky-tests'], local, private=True)
            print('Local browser review passed.', flush=True)
            run([*web, 'test', '--', '--run', 'src/operator.reference.test.ts'], local, private=True,
                failure='Every other check passed. Operator holders or eliminations could not be read from the match files.')
            print('Operator holders and eliminations passed.', flush=True)
            run([*web, 'test', '--', '--run', 'src/floor.reference.test.ts'], local, private=True,
                failure='Every other check passed. The match files gave too few positions for a clear map outline.')
            print('Map outlines passed.', flush=True)
    print('All requested checks passed.')


if __name__ == '__main__':
    main()
