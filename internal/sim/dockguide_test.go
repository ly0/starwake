package sim

import (
	"encoding/json"
	"os/exec"
	"testing"
)

func TestDockGuideParity(t *testing.T) {
	// Use a real unrestricted low-sec port and all 14 deployable variants,
	// including the alternate L and XL citadels.
	js := `import {readFileSync} from 'node:fs'
    import {ports,admits,gradeOf} from '../../web/dockratings.js'
    import {capsuleHull} from '../../web/capspec.js'
    const hulls=JSON.parse(readFileSync('catalog.json')).hulls.concat(capsuleHull)
    const grades=new Map()
    const rows=hulls.map(h=>{
        const group=gradeOf(h),scores=ports.map(x=>admits(x,h))
        if(grades.has(group)&&grades.get(group)!==scores.join(''))throw Error('mixed docking group '+group)
        grades.set(group,scores.join(''))
        return scores
    })
    if(grades.size!==10)throw Error('missing docking family')
    console.log(JSON.stringify(rows))`
	out, err := exec.Command("node", "--input-type=module", "-e", js).CombinedOutput()
	if err != nil {
		t.Fatal(err, string(out))
	}
	var scores [][]int
	if e := json.Unmarshal(out, &scores); e != nil || len(scores) != vehicleCount {
		t.Fatal(e, len(scores))
	}
	if geo.Stars[1].Security >= .5 {
		t.Fatal("need low security")
	}
	var sites [14]*stead
	for k := 5332; k <= 5345; k++ {
		w := New()
		justiceClock(w)
		p := slotPilot(t, w, "guide", 1, 0)
		sites[k-5332] = openIndustrialDock(t, w, p, k)
	}
	checked := 0
	for i, row := range scores {
		if len(row) != 9 {
			t.Fatal(i, len(row))
		}
		if (row[0] == 1) != (berthRule(i, 1) == "") {
			t.Fatal("station mismatch", i, row)
		}
		checked++
		for k := 5332; k <= 5345; k++ {
			x := sites[k-5332]
			col := x.citadelSize() - 1
			if k >= 5341 {
				col = k - 5341 + 4
			}
			expected := 0
			if x.hangarRule(i) == "" {
				expected = 1
			} else if x.factoryLaunch(i) {
				expected = 2
			}
			if row[col] != expected {
				t.Fatal("mismatch", i, k, row[col], expected)
			}
			checked++
		}
	}
	t.Log(checked, "permitted, denied or launch-only cases")
}
