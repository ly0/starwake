"""Reopen each editable Titan or carrier and compare its first pose with the game.

Run with Blender in background mode from the project root. This verifier
does not rewrite the artists' files, high-resolution meshes or catalogue.
"""

import json
import math
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent)]
from register import model_id
from shipworks import game
from shipyard import export

root = HERE.parents[2]
args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
aviation = "--carriers" in args
hangar = next((Path(a) for a in args if a != "--carriers"), HERE.parent / "hangar")
ships = json.loads((root / "internal/sim/catalog.json").read_text())["hulls"]
resource = root / "web/media/hulls"
assets = json.loads((resource / "manifest.json").read_text())
totals = {"hulls": 0, "drives": 0, "motors": 0, "leaves": 0, "triangles": 0}
with tempfile.TemporaryDirectory() as tmp:
    for index, hull in enumerate(ships):
        if not (hull.get("line") in ("CV", "CC", "SC", "XC") if aviation else hull["family"] == "泰坦"):
            continue
        key = str(model_id(index))
        meta = assets[key]
        code = hull["code"]
        source = (hangar / (code + ".blend")).resolve()
        bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
        scene = bpy.context.scene
        scene.frame_set(1)
        assert scene.camera and scene.unit_settings.system == "METRIC"
        assert not any(block.library for block in scene.objects)
        emitters = sorted((o for o in scene.objects if o.name.startswith("Exhaust ")), key=lambda x: x.name)
        assert len(emitters) == len(meta["drives"]) > 0
        for empty, row in zip(emitters, meta["drives"]):
            assert (game(empty.location) - Vector(row[:3])).length < 0.00001
            assert abs(empty.empty_display_size - row[3]) < 0.00001
        if aviation:
            from supports import attached

            attached(scene, len(emitters))
            locks = sorted((o for o in scene.objects if o.name.startswith("Flight lock ")), key=lambda x: x.name)
            assert len(locks) == len(meta["locks"]) == (5 if hull["capital"] == 2 else 4)
            for n, (port, row) in enumerate(zip(locks, meta["locks"]), start=1):
                assert port.name == "Flight lock %02d" % n
                assert (game(port.location) - Vector(row[:3])).length < 0.00001
                assert (game(port.rotation_quaternion @ Vector((0, 0, 1))) - Vector(row[3:6])).length < 0.00001
                assert abs(port.empty_display_size - row[6] * 0.43) < 0.00001
        moving = {}
        leaves = meta.get("shutters", [])
        if aviation:
            assert len(leaves) == len(locks) * 2
            for part in scene.objects:
                if "tube" in part:
                    moving[part.name] = {}
            assert len(moving) == len(leaves) * 2
        rotors = meta.get("rotors", [])
        assert len([o for o in scene.objects if "period_seconds" in o]) == len(rotors)
        for spec in rotors:
            hub = scene.objects[spec["name"]]
            assert hub["period_seconds"] == spec["period"]
            assert (game(hub.location) - Vector(spec["pivot"])).length < 0.000002
            assert (game(hub.rotation_axis_angle[1:]) - Vector(spec["axis"])).length < 0.000002
            assert len(hub.children) == 2
            for part in hub.children:
                moving[part.name] = {}
            quarter = round(abs(spec["period"]) * scene.render.fps / 4)
            scene.frame_set(1 + quarter)
            assert abs(hub.rotation_axis_angle[0] - math.copysign(math.pi / 2, spec["period"])) < 0.00001
            scene.frame_set(1)
        points = [
            (o.matrix_world @ v.co).x
            for o in scene.objects
            if o.type == "MESH" and not o.hide_render
            for v in o.data.vertices
        ]
        length = (max(points) - min(points)) * scene.unit_settings.scale_length
        assert abs(length - hull["length"]) < 0.01, (code, length, hull["length"])
        target = Path(tmp) / (key + ".bin")
        count = export(scene, target, meta["paint"], parts=moving)
        assert count == meta["triangles"]
        for spec in rotors:
            for part in scene.objects[spec["name"]].children:
                layer = "light" if part.name.startswith("10 ") else "steel"
                assert moving[part.name][layer] == spec[layer]
        if leaves:
            # Both light and steel must open together on the right track.
            covered = set()
            for part in scene.objects:
                if "tube" not in part:
                    continue
                layer = "light" if part.name.startswith("10 ") else "steel"
                seen = moving[part.name][layer]
                leaf = next(l for l in leaves if l[layer] == seen)
                covered.add((layer, *seen))
                assert part["tube"] == leaf["tube"]
                travel = Vector(leaf["travel"])
                assert abs(travel.length - 0.24 * locks[part["tube"] - 1].empty_display_size / 0.43) < 0.000002
                for frame, value in ((1, 0), (27, 1), (72, 1), (98, 0)):
                    scene.frame_set(frame)
                    assert (game(part.location) - travel * value).length < 0.000001
                scene.frame_set(1)
            assert len(covered) == 2 * len(leaves)
        totals["leaves"] += len(leaves)
        assert target.read_bytes() == (resource / target.name).read_bytes(), code
        print(code, round(length, 4), "metres", count, "triangles", len(rotors), "motors", flush=True)
        totals["hulls"] += 1
        totals["drives"] += len(emitters)
        totals["motors"] += len(rotors)
        totals["triangles"] += count
if aviation:
    assert totals["hulls"] == 14 and totals["leaves"] == 124
else:
    assert totals["hulls"] == totals["motors"] == 8
print("PASS Blender round trip", totals)
