"""Replay 26 isolated fleet exercises, without modifying game sources or live data."""
from pathlib import Path
import argparse, json, hashlib, os, subprocess, tempfile
here = Path(__file__).resolve().parent
root = here.parents[1]
sim = root / 'internal/sim'
source = sim / 'operation_fleet_test.go'
def record(folder):
    folder = folder.resolve()
    folder.mkdir(mode=0o700)
    with tempfile.TemporaryDirectory(dir=folder) as temp:
        work = Path(temp)
        t = source.read_text()
        for needle,extra in [
            ('\t\t\tfor j := 0; j < a.Minutes*300+5', '\t\t\ttape:=trackBegin(g)\n\t\t\ttape.note(p.grid,g,team)\n'),
            ('\t\t\t}\n\t\t\tpaid, loss, points, budget', '\t\t\t\ttape.note(p.grid,g,team)\n'),
            ('\t\t\tt.Logf("FLEET ', '\t\t\ttape.finish(t,v,paid,loss,points,budget,totalLP)\n'),
        ]:
            assert t.count(needle)==1
            t=t.replace(needle,extra+needle)
        fixture = work/'capture_test.go'
        fixture.write_text(t)
        overlay = work/'overlay.json'
        overlay.write_text(json.dumps({'Replace':{
            str(source):str(fixture),str(sim/'sortie_record_test.go'):str(here/'record.go.in')}}))
        args=['go','test','-count=1','-v','-overlay', str(overlay),'-timeout','8m','-run','^TestOperationFleetCombat$','./internal/sim']
        subprocess.run(args,cwd=root,check=True,env={**os.environ,'OPERATION_TRACKS':str(folder)})
    print('Input test SHA-256', hashlib.sha256(source.read_bytes()).hexdigest())
    assert len(list(folder.glob('*.json')))==26
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('directory',type=Path)
    args=parser.parse_args()
    record(args.directory)
