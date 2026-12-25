"""Build the desktop packages for this computer's system. No match data is included."""
from importlib import metadata
import os
from pathlib import Path
import shutil
import subprocess
import sys
import sysconfig

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / 'build' / 'desktop'
PAGE = ROOT / 'web' / 'dist' / 'index.html'
# Everything PyInstaller bundles besides Python itself.
LIBRARIES = ('attrs', 'jsonschema', 'jsonschema-specifications', 'referencing', 'rpds-py', 'zstandard',
             'typing_extensions', 'pyinstaller')


def backend():
    """Freeze the local service with the page and the review schema."""
    entry = WORK / 'shift-gg-backend.py'
    entry.write_text('import sys\nfrom scout.app import main\nsys.exit(main())\n', encoding='utf-8')
    separator = os.pathsep
    subprocess.run([
        sys.executable, '-m', 'PyInstaller', '--noconfirm', '--clean', '--onedir', '--console', '--log-level', 'WARN',
        '--name', 'shift-gg-backend', '--paths', str(ROOT),
        '--add-data', f'{PAGE}{separator}web/dist',
        '--add-data', f'{ROOT / "schema" / "review.json"}{separator}schema',
        '--distpath', str(WORK / 'backend'), '--workpath', str(WORK / 'work'), '--specpath', str(WORK), str(entry),
    ], cwd=ROOT, check=True)


def licenses():
    folder = WORK / 'licenses'
    folder.mkdir()
    for name in ('LICENSE', 'THIRD_PARTY_NOTICES.txt'):
        shutil.copyfile(ROOT / name, folder / name)
    places = [Path(sysconfig.get_path('stdlib')) / 'LICENSE.txt', Path(sys.base_prefix) / 'LICENSE.txt',
              Path('/usr/share/doc/python3.12/copyright')]
    python = next((place for place in places if place.is_file()), None)
    if not python:
        raise SystemExit('Missing the Python license.')
    shutil.copyfile(python, folder / 'python.txt')
    for name in LIBRARIES:
        found = [f for f in metadata.files(name) or [] if '.dist-info' in str(f)
                 and f.name.upper().startswith(('LICENSE', 'COPYING'))]
        if not found:
            raise SystemExit(f'Missing the license for {name}.')
        text = '\n\n'.join(Path(f.locate()).read_text(encoding='utf-8') for f in found)
        (folder / f'{name}.txt').write_text(text, encoding='utf-8')


def main():
    if len(sys.argv) != 1:
        raise SystemExit('This command accepts no arguments.')
    npm = shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
    if not npm:
        raise SystemExit('Install Node.js with npm first.')
    # Check the page against the fictional fixtures before it goes into a download.
    subprocess.run([sys.executable, '-m', 'scout.serve', '--demo', '--no-browser'], cwd=ROOT, check=True)
    shutil.rmtree(WORK, ignore_errors=True)
    WORK.mkdir(parents=True)
    backend()
    licenses()
    subprocess.run([npm, 'run', 'pack'], cwd=ROOT / 'desktop', check=True)


if __name__ == '__main__':
    main()
