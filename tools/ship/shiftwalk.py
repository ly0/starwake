"""Service gallery between two sea-lift columns, in metres.
blender -b --factory-startup --python tools/ship/shiftwalk.py
Add -- gallery.blend to keep an editable copy.
"""

from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import castings as c
from castings import (
    plate,
    rail,
    pipe,
    iron,
    shadow,
    steel,
    edge,
    oxide,
    orange,
    lamp,
    amber,
    basalt,
    brass,
    aluminium,
    signs,
)

zinc = 0x909BA0


def gallery():
    # A three-bay deck: plate at Y=0, back at Z=0. Matched to a
    # 24 metre span in shiftwalk.js before the column spacing adjustment.
    plate(0, -0.142, 1.862, 23.964, 0.284, 3.724, steel, 0.047, 0.021)
    for i in range(6):
        x = (i - 2.5) * 3.966
        plate(x, -0.012, 2.093, 3.889, 0.052, 2.814, iron)
        plate(x, -0.051, 3.684, 3.924, 0.104, 0.211, aluminium)
        # A suspended cable tray with the bottom lip polished by spray.
        plate(x, -0.342, 3.582, 3.903, 0.476, 0.334, basalt, 0.056, 0.02)
        plate(x, -0.271, 3.711, 3.869, 0.258, 0.139, steel if i % 3 else oxide, 0.029)
        plate(x, -0.517, 3.692, 3.831, 0.058, 0.29, edge, 0.012)
        if i in (1, 4):
            plate(x, -0.289, 3.851, 1.352, 0.264, 0.316, shadow, 0.07)
            plate(x, -0.288, 4.016, 1.204, 0.168, 0.097, lamp, 0.03, mode=2)
            for t in (-0.378, 0, 0.378):
                plate(x + t, -0.287, 4.086, 0.031, 0.25, 0.041, iron)
    for i in range(7):
        x = (i - 3) * 3.958
        plate(x, -0.437, 1.884, 0.226, 0.347, 3.757, iron)
        plate(x, -0.619, 1.882, 0.346, 0.061, 3.807, steel)
        plate(x, -0.401, 3.792, 0.334, 0.682, 0.23, aluminium, 0.039, 0.008)
        for s in signs:
            rail((x, -0.391 + 0.171 * s, 3.879), (x, -0.391 + 0.171 * s, 3.972), 0.087, shadow, n=6)
        if i % 2 == 0:
            plate(x, -0.639, 0.138, 0.438, 1.36, 0.28, iron, 0.095, 0.017)
            rail((x, -1.151, 0.14), (x, -0.431, 2.72), 0.211, steel)
            plate(x, -0.914, 0.279, 0.48, 0.529, 0.141, basalt, 0.083)
    for y, z in ((0.34, 3.493), (0.783, 3.493), (1.185, 3.493)):
        rail((-11.972, y, z), (11.972, y, z), 0.061 if y < 1 else 0.089, orange if y > 1 else aluminium, n=8)
    for i in range(-6, 7):
        x = i * 1.978
        plate(x, 0.569, 3.488, 0.083, 1.236, 0.103, iron)
        plate(x, 0.071, 3.488, 0.158, 0.184, 0.17, zinc)
        if i % 3 == 0:
            plate(x, 1.158, 3.49, 0.192, 0.112, 0.137, brass)
    # Feed pipes return into vertical risers at the wall. An asymmetric bank of ventilation grilles.
    for i in range(3):
        y = -0.451 - 0.197 * i
        pipe(
            [
                (-11.506, y, 0.006),
                (-11.506, y, 2.447),
                (-11.223, y, 2.781),
                (11.256, y, 2.781),
                (11.528, y, 2.447),
                (11.528, y, 0.006),
            ],
            0.118,
            oxide if i == 1 else iron,
        )
        for x in (-10.53, 0.394, 9.11):
            rail((x - 0.106, y, 2.781), (x + 0.106, y, 2.781), 0.172, brass, n=8)
    for x in (-5.71, 7.05):
        plate(x, 0.397, 0.495, 1.311, 0.769, 0.971, iron, 0.079, 0.013)
        plate(x, 0.399, 0.98, 1.207, 0.637, 0.048, shadow, 0.044)
        for j in range(6):
            plate(x, 0.165 + j * 0.093, 1.019, 1.094, 0.031, 0.118, aluminium)
        plate(x, 0.811, 0.477, 1.399, 0.098, 1.117, steel, 0.032)
        plate(x + 0.37, 0.688, 1.039, 0.138, 0.046, 0.036, amber, mode=2)
    for s in signs:
        x = s * 11.45
        plate(x, 0.911, 0.467, 0.526, 1.822, 0.781, iron, 0.071, 0.018)
        plate(x, 0.933, 0.838, 0.467, 1.652, 0.121, oxide, 0.034)
        plate(x, 1.108, 0.913, 0.284, 0.394, 0.078, shadow, 0.041)
        plate(x, 1.214, 0.952, 0.201, 0.091, 0.046, lamp, mode=2)
        plate(x, 0.553, 0.91, 0.353, 0.088, 0.036, steel)
        # Light housing seated under the edge, no unshielded bars.
        plate(x, -0.503, 3.991, 0.358, 0.411, 0.133, iron, 0.04)
        plate(x, -0.501, 4.082, 0.203, 0.268, 0.094, amber, 0.047, mode=2)
    c.finish("gallery")


if __name__ == "__main__":
    gallery()
    if "--" in sys.argv:
        c.display_parts()
        for area in c.bpy.context.screen.areas:
            if area.type == "VIEW_3D":
                v = area.spaces.active.region_3d
                v.view_location = (0, -1.72, 0.12)
                v.view_distance = 18
                v.view_rotation = c.Vector((-0.439, 1, -0.25)).to_track_quat("-Z", "Y")
        c.bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[sys.argv.index("--") + 1]).resolve()))
    c.pack(c.root / "web/media/shiftwalk.bin", ray_scale=0.188)
