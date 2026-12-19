package sim

import (
	"bytes"
	"encoding/json"
	"math"
	"os/exec"
	"testing"
)

func TestBaselineWorlds(t *testing.T) {
	node, e := exec.LookPath("node")
	if e != nil {
		t.Skip("client chart comparison requires node")
	}
	var records bytes.Buffer
	enc := json.NewEncoder(&records)
	total, wide := 0, 0
	for realm := 0; realm < SectorCount+reachCount; realm++ {
		id := hostStar(realm)
		for _, k := range []int{outcrop, skirmish, compound, recess, dataVault, artifact, nebula, derelict, aperture, expeditionTrail, frostField, blackout} {
			w := farWay(realm, k, int(riftMix(realm, k)), 0)
			pt := reachPoint(id, w)
			body, i := surveyParent(id, w)
			d := pt.sub(body).length() / kmAU
			if d > .4e1 || d < .45 || !planetOK(realm, i) || !surveyClear(id, w, pt) || !withinArray(echoPosition(realm, w)) {
				t.Fatalf("misplaced realm=%d orbit=%d d=%v", realm, w, d)
			}
			if pt.length() > 32*kmAU {
				wide++
			}
			if k == aperture && pt.length() > 18*kmAU {
				t.Fatal("mouth unreachable")
			}
			if sealedWay(w) {
				deeper := reachPoint(id, w+2)
				if math.Abs(pt.sub(deeper).length()-100000) > .00001 {
					t.Fatal("room offset")
				}
			}
			total++
			if realm%5 == 0 || realm == SectorCount+reachCount-1 {
				if err := enc.Encode([]any{id, w, pt.x, pt.y, pt.z}); err != nil {
					t.Fatal(err)
				}
			}
		}
	}
	cmd := exec.Command(node, "--input-type=module", "-e", `import {readFileSync} from "node:fs"
 import {reachPoint} from "../../web/reach.js"
 const {stars}=JSON.parse(readFileSync("galaxy.json"))
 let n=0,max=0
 for (const row of readFileSync(0,"utf8").trim().split("\n")){
    const [id,way,x,y,z]=JSON.parse(row)
    const v=reachPoint(stars[id],way)
    const gap=Math.hypot(x-v[0],y-v[1],z-v[6])
    if(!(gap<.0001))throw Error("alignment "+[id,way,gap])
    max=Math.max(max,gap)
    n++
 }
 console.log(n,"client checks, max offset",max*1e3,"metres")`)
	cmd.Stdin = &records
	info, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatal(err, string(info))
	}
	t.Log(total, "sampled ways at 6695 suns,", wide, "beyond 32 AU;", string(info))
}
