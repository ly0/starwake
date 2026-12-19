"""Extract numeric reference facts for original Starwake designs.

Supply the directory containing types, typeDogma and dogmaAttributes tables
from CCP's static data export. No art, names, text or universe records are
exported. Explicit hull fields take precedence over generic dogma defaults.
"""
import argparse
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
FIELDS = set("""
agility armorHP capacity cpuOutput droneBandwidth droneCapacity factionID fighterCapacity
fighterHeavySlots fighterLightSlots fighterSupportSlots fighterTubes fleetHangarCapacity
groupID hiSlots hp jumpDriveConsumptionAmount jumpDriveConsumptionType jumpDriveRange
launcherSlotsLeft lowSlots mass maxTargetRange maxVelocity medSlots metaGroupID packagedVolume
powerOutput raceID radius rigSize rigSlots scanResolution shieldCapacity shipMaintenanceBayCapacity
signatureRadius specialFuelBayCapacity techLevel turretSlotsLeft upgradeCapacity volume warpSpeedMultiplier
specialColonyResourcesHoldCapacity generalMiningHoldCapacity allowedInCapIndustrialMaintenanceBay
warpBubbleImmune
""".split())


def extract(root):
    def read(name):
        with (root / (name + '.jsonl')).open() as table:
            yield from map(json.loads, table)
    ids = {int(k) for line in (HERE / 'lines.txt').read_text().splitlines()
           if line and not line.startswith('#') for k in line.split()[5].split(',')}
    lookup = {v['attributeID']: v['name'] for v in read('dogmaAttributes') if v.get('name') in FIELDS}
    rows = {}
    for data in read('typeDogma'):
        k = data['typeID']
        if k not in ids:
            continue
        rows[str(k)] = {lookup[t['attributeID']]:t['value'] for t in data['dogmaAttributes']
                        if t['attributeID'] in lookup}
    for v in read('types'):
        if v['typeID'] in ids:
            assert v['published']
            rows[str(v['typeID'])].update({k:x for k,x in v.items() if k in FIELDS})
    assert set(map(int, rows)) == ids
    assert all(type(n) in (int,float) for r in rows.values() for n in r.values())
    return rows


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('directory', type=Path)
    ap.add_argument('--check',action='store_true')
    ap.add_argument('--output',type=Path,default=HERE/'anchors.json')
    args = ap.parse_args()
    data = extract(args.directory)
    if args.check:
        assert json.loads(args.output.read_text()) == data
    else:
        args.output.write_text('{' + ',\n'.join(json.dumps(k)+':'+json.dumps(v,sort_keys=True,separators=(',',':'))
                                               for k,v in sorted(data.items())) + '}\n')
    print(len(data), 'numeric hull references')
