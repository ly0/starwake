"""Compare only the public numerical fields used in the scanning model.

The checked-in table is sufficient for offline builds. This optional audit
streams two files of one specific SDE edition. It never fetches artwork.
"""
import gzip
import hashlib
import io
import json
from pathlib import Path
import urllib.request


HERE = Path(__file__).resolve().parent
BUILD = '20261216T110833Z'
ORIGIN = 'https://sde.evetech.net/tranquility/' + BUILD + '/'
TYPES = (17938, 18639, 4258, 4260, 28758, 28756, 92453,
         30013, 30028, 30488, 32246, 30486, 85747)


def rows(name):
    url = ORIGIN + name + '.jsonl'
    checksum = hashlib.sha256()
    with urllib.request.urlopen(url, timeout=100) as raw:
        if raw.geturl() != url and not raw.geturl().startswith('https://sde.evetech.net/blobs/'):
            raise ValueError('expected the pinned edition')
        buf = io.BufferedReader(raw)
        source = gzip.GzipFile(fileobj=buf) if buf.peek(2).startswith(b'\x1f\x8b') else buf
        for line in source:
            checksum.update(line)
            row = json.loads(line)
            if row['typeID'] in TYPES:
                yield row['typeID'], row
    print(name, checksum.hexdigest(), flush=True)


def project(items, values):
    def rack(key):
        t, a = items[key], values[key]
        assert t['groupID'] == 481 and a[763] == a[1544] == 1
        return [round(t['volume'] * 1000), round(t['capacity'] * 1000),
                a[50], a[30], a[73], a[51], a[1795], a.get(846, 0), a[277]]

    def charge(key):
        t, a = items[key], values[key]
        assert t['groupID'] == 479 and a[1373] == 2
        return [round(t['volume'] * 1000), a[1371], round(a[1370] * 1000),
                round(a[1372] * 1000), a[281], a[600], a.get(1413, 0), a[277]]

    return dict(source=BUILD, mounts=list(map(rack, TYPES[:7])),
                bodies=list(map(charge, TYPES[7:])))


if __name__ == '__main__':
    types = dict(rows('types'))
    dogma = {k: {d['attributeID']: d['value'] for d in v['dogmaAttributes']}
             for k, v in rows('typeDogma')}
    data = project(types, dogma)
    if data != json.loads((HERE / 'arrays.json').read_bytes()):
        raise SystemExit('Numeric tables differ')
    print('Verified 7 launcher and 6 probe profiles from', ORIGIN)

