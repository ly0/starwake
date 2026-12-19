"""Make a static, offline viewer of the server combat test recordings."""
import argparse
import base64
import gzip
import hashlib
import json
import re
from pathlib import Path

here = Path(__file__).resolve().parent
root = here.parents[1]
art = root / 'web/media/operations'


def encode(b):
    return base64.b64encode(b).decode('ascii')


def render_records(folder):
    cases = []
    for i in range(1, 27):
        data = (folder / f'{i:02}.json').read_bytes()
        case = json.loads(data)
        assert case['Plan']['id'] == i
        frames = case.pop('Frames')
        actors = case.pop('Actors')
        bursts = case.pop('Bursts') or []
        assert all(f['Time'] == j for j, f in enumerate(frames))
        assert all(a['ID'] in actors for f in frames for a in f['Actors'])
        assert len(bursts) == case['Effects']
        assert frames[-1]['Instruction'] == case['Outcome'] and case['Settled'] > 0
        assert max((b['At'] for b in bursts), default=0) < len(frames)
        case.update(Length=len(frames), Hash=hashlib.sha256(data).hexdigest(),
                    Tape=encode(gzip.compress(data, compresslevel=9, mtime=0)))
        cases.append(case)
    source = root / 'internal/sim/operation_fleet_test.go'
    payload = dict(input=hashlib.sha256(source.read_bytes()).hexdigest(), cases=cases)
    return 'const exercises = ' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c') + '\n'


def bundle(destination, user, images):
    assert re.fullmatch(r'1|u[0-9a-f]{16}', user)
    page = (here / 'index.html').read_text().replace('?pilots=1"', f'?pilots={user}"')
    assets = [None] + [f'data:image/webp;base64,{encode(f.read_bytes())}' for f in sorted(art.glob('[0-9][0-9].webp'))]
    assert len(assets) == 27
    shots = {}
    if images:
        for n in ['01-board', '03-linked', '22-cockpit', 'crew', 'operations-alert-receipt', 'operations-alert-revisit']:
            shots[n] = 'data:image/jpeg;base64,' + encode((images / f'{n}.jpg').read_bytes())
        live = ['22-gather', '22-phase-2', '22-settled']
        if all((images / f'{n}.jpg').is_file() for n in live):
            for n in live:
                shots[n] = 'data:image/jpeg;base64,' + encode((images / f'{n}.jpg').read_bytes())
    script = 'window.artwork=' + json.dumps(assets) + '\nwindow.shots=' + json.dumps(shots) + '\n'
    for name in ('examples', 'scope', 'archive'):
        hook = f'<script src="{name}.js"></script>'
        assert page.count(hook) == 1
        src = (here / (name + '.js')).read_text()
        assert '</script' not in src.lower()
        page = page.replace(hook, '<script>\n' + script + src + '\n</script>')
        script = ''
    style = '<link rel="stylesheet" href="archive.css">'
    assert page.count(style) == 1
    page = page.replace(style, '<style>\n' + (here / 'archive.css').read_text() + '\n</style>')
    destination.write_text(page)
    print(destination, len(page.encode()), hashlib.sha256(page.encode()).hexdigest())


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--records', type=Path, help='directory made by capture.py')
    p.add_argument('--bundle', type=Path, help='local, self-contained HTML')
    p.add_argument('--pilot', default='1')
    p.add_argument('--shots', type=Path, help='optional directory of local game captures')
    p.add_argument('--check', action='store_true')
    args = p.parse_args()
    if args.check and not args.records:
        p.error('--check needs --records')
    if args.records:
        path = here / 'examples.js'
        replay = render_records(args.records)
        if args.check:
            assert path.read_text() == replay
        else:
            path.write_text(replay)
        print(path, len(replay.encode()), hashlib.sha256(replay.encode()).hexdigest())
    if args.bundle:
        bundle(args.bundle, args.pilot, args.shots)

