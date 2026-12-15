"""Check the external four-series sample without extracting or logging records."""
import os
from pathlib import Path

import zstandard

from . import period
from .catalog import Catalog, data_path, require_period
from .serve import DEFAULT_ROOT


def check_header(root, relative):
    require_period()
    path = data_path(root, relative)
    if not path.is_file():
        raise ValueError
    with path.open('rb') as stream:
        zstandard.get_frame_parameters(stream.read(18))


def main():
    if os.environ.get('CI') or os.environ.get('GITHUB_ACTIONS'):
        print('Local inputs are disabled in CI.')
        return 1
    if not period.in_period():
        print('Local review is closed. Use the fictional preview.')
        return 1
    root = Path(os.environ.get('STL_DATA_DIR') or DEFAULT_ROOT)
    error = 'Check the absolute path to the separate checkout and both indexes.'
    try:
        if not root.is_absolute():
            raise ValueError
        catalog = Catalog(root)
        keys = catalog.reference_keys()
        error = 'Check the starter version. The reference requires four eligible matches.'
        if len(keys) != 4:
            raise ValueError
        for entry in catalog.resolve(keys):
            error = 'Check the compressed event files in the separate checkout.'
            check_header(catalog.root, f'val/events_{entry.series}_grid.jsonl.zst')
            error = 'Check the indexed ability supplements in the separate checkout.'
            if not entry.supplement:
                raise ValueError
            check_header(catalog.root, f'val-ability-supplements/{entry.series}.jsonl.zst')
    except (OSError, ValueError, RuntimeError, zstandard.ZstdError):
        print(error)
        return 1
    print('Ready. Both indexes and the four reference pairs passed the header check.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
