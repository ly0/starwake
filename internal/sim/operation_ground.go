package sim

import (
	"bytes"
	"compress/flate"
	_ "embed"
	"encoding/binary"
	"io"
	"sync"
)

// The old works are not docking ports. The navigation volume supplies
// overview clearance, while propulsion resolves the actual metal and openings.
// Build offline with node tools/ship/sortiecolliders.mjs.
//
//go:embed sortie.bin
var operationMetal []byte

var opGrounds = [...]struct {
	name   string
	radius int // metres from the installation origin
}{
	{},
	{"巡灯船坞残环", 18100}, {"卸货阵列", 15400}, {"铸潮拆船厂", 19700},
	{"三叶引导标", 16250}, {"空壳孵化环", 19000}, {"沉锚外船坞", 24500},
	{"废弃中继镜", 17800}, {"断裂塔桥", 16900}, {"云底测距站", 20200},
	{"引航场线圈", 22100}, {"雪原重型铸机", 23200}, {"折翼医疗塔", 16700},
	{"雷鸣聚变器", 21500}, {"失控授时镜", 18300}, {"海关缉私网", 17900},
	{"星砂冷凝板", 16300}, {"无人航邮镜", 19300}, {"无光前哨遗迹", 17400},
	{"侧翼供电矩阵", 22200}, {"暗面火控阵列", 20500}, {"夜幕防线", 22700},
	{"黯星干涉环", 25200}, {"极光远场波导", 21200},
	{"碎星阵列残塔", 17700}, {"紫霭偏振场", 19200}, {"锦潮报关港", 22800},
}

//go:embed silo.bin
var siloMetal []byte

const siloRadiusM = 428

var siloHull = sync.OnceValue(func() *metalMesh {
	m := &metalMesh{}
	if len(readSiteMesh(m, unpackSite(siloMetal), siloRadiusM)) != 0 {
		panic("extra storage geometry")
	}
	return m
})

// A claimed district retains its metal even during reinforcement or
// transfer of control. Only one district can occupy this star system.
// Build with node tools/ship/sortiecolliders.mjs --district.
//
//go:embed district.bin
var districtMetal []byte

const districtRadiusM = 45000

var districtHull = sync.OnceValue(func() *metalMesh {
	m := &metalMesh{}
	if len(readSiteMesh(m, unpackSite(districtMetal), districtRadiusM)) != 0 {
		panic("extra district geometry")
	}
	return m
})

//go:embed control.bin
var controlMetal []byte

const controlRadiusM = 320

var nodeHull = sync.OnceValue(func() *metalMesh {
	m := &metalMesh{}
	rest := readSiteMesh(m, unpackSite(controlMetal), controlRadiusM)
	if len(rest) != 0 {
		panic("extra waveguide geometry")
	}
	return m
})

func unpackSite(source []byte) []byte {
	r := flate.NewReader(bytes.NewReader(source))
	defer r.Close()
	data, err := io.ReadAll(r)
	if err != nil {
		panic(err)
	}
	return data
}
func readSiteMesh(m *metalMesh, data []byte, radius int) []byte {
	if len(data) < 4 {
		panic("missing site geometry")
	}
	m.count = int(binary.LittleEndian.Uint32(data))
	if m.count < 1 || m.count > 100000 || len(data) < 4+m.count*18 {
		panic("invalid site geometry")
	}
	m.faces = data[4 : 4+m.count*18]
	m.reach = float64(radius) / 1000
	m.scale, m.unit = m.reach, m.reach/stationUnits
	for j := range m.guides {
		m.guides[j] = m.reach + .001
	}
	m.boxes = make([]metalBox, 0, 4*((m.count+perLeaf-1)/perLeaf))
	m.build(0, m.count)
	return data[4+m.count*18:]
}

var actionBodies = sync.OnceValue(func() *[len(opGrounds)]metalMesh {
	data := unpackSite(operationMetal)
	var all [len(opGrounds)]metalMesh
	for i := 1; i < len(all); i++ {
		data = readSiteMesh(&all[i], data, opGrounds[i].radius)
	}
	if len(data) > 0 {
		panic("extra site geometry")
	}
	return &all
})

func operationGroundCenter(id int) axis3 {
	// Keep every entry vector and the whole 45 km objective area clear.
	side := float64(12 + id*7%13)
	if id%2 == 1 {
		side = -side
	}
	depth := float64(75 + id*17%9)
	x, y := -.6051864057*depth+.7960837985*side, .7960837985*depth+.6051864057*side
	return axis3{x, y, float64(3 - id*5%14)}
}
func (g *operationGrid) installWorks(z *sector) {
	id := g.record.Plan
	site := opGrounds[id]
	center := operationGroundCenter(id)
	x, y := center.x, center.y
	item := g.post(z, 40+id, site.name, x, y, center.z)
	item.RimM = site.radius
	g.ground = item
	// Pointing at an element of a copied array would duplicate the BVH header
	// per pocket. Keep one catalogue for all systems.
	g.body = structure{&actionBodies()[id], axis3{x, y, item.Z}, axis3{x: 1}, axis3{y: 1}, axis3{z: 1}}
}
