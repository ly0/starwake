"""Build the optional offline report from two independently measured charts.

Usage: python3 -B tools/range_report.py /path/to/20261211T110725Z [--check]
No public snapshot is required to play, run the tests or build the game.
Only statistics, never public coordinates, are embedded in the report.
"""

import argparse
from bisect import bisect_left
import json
import math
from pathlib import Path
import subprocess

from reference_distances import measure

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
RELEASE = '20261211T110725Z'
MARKER = '<!-- REPLACE_WITH_SUMMARIES -->'
LIMITS = {
    'AU': [0.01, 0.1, 1, 5, 10, 20, 50],
    'km': [1000, 5000, 10000, 100000, 1000000, 10000000, 100000000],
    'ly': [0.5, 1, 1.5, 2, 3, 5, 10],
    'radii': [1.2, 1.5, 2, 2.5, 3, 5, 10],
}


def percentiles(raw):
    """Linear interpolation on the closed interval [0, n-1]."""
    n = len(raw)
    assert n > 0 and all(math.isfinite(x) and x > 0 for x in raw)
    a = sorted(raw)
    points = []
    for p in range(101):
        i, rem = divmod((n - 1) * p, 100)
        value = a[i] if not rem else a[i] + (a[i+1] - a[i]) * (rem / 100)
        points.append(float(f'{value:.9g}'))
    return points


def series(values, key):
    a = sorted(values)
    limits = LIMITS[key.split()[-1]]
    return dict(n=len(a), p=percentiles(a), below=[bisect_left(a, d) for d in limits])


def build(folder):
    if (folder / 'release.json').exists():
        release = json.loads((folder / 'release.json').read_text())
        if release.get('release') != RELEASE:
            raise ValueError(f'The report references the {RELEASE} snapshot')
    game = json.loads(subprocess.check_output(
        ['node', 'tools/distances.mjs', '--series'], cwd=ROOT
    ))
    ref = measure(folder)
    assert len(ref['station gate pairs AU']) == 15185, 'Check the SDE version and tables'
    summaries = {key: [series(chart[key], key) for chart in (ref, game)]
                 for key in sorted(ref)}
    data = json.dumps(dict(limits=LIMITS, metrics=summaries), separators=(',', ':'))
    template = (HERE / 'range_report.html').read_text(encoding='utf-8')
    assert template.count(MARKER) == 1
    return template.replace(MARKER, data)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path, help='unpacked public SDE directory')
    parser.add_argument('--check', action='store_true', help='compare against checked-in report')
    args = parser.parse_args()
    output = ROOT / 'docs' / 'distances.html'
    report = build(args.folder)
    if args.check:
        if not output.is_file() or output.read_text(encoding='utf-8') != report:
            raise SystemExit('Report is out of date')
        print('Verified', output)
    else:
        output.write_text(report, encoding='utf-8')
        print('Wrote', output)
