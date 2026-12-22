"""Fractured glacier ice. Run in Blender with its bundled NumPy.

blender -b -t 1 --factory-startup --python-exit-code 1 -P tools/ship/seracs.py -- web/seracs.js

An optional second path stores the four high-relief models as a Blender scene.
The signed fields use the same closed shell and ambient bake as sandstone.
"""

import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from hoodoos import encode, join, save, simplify, surface

sin, cos = np.sin, np.cos
smaller, larger = np.minimum, np.maximum


def fracture(style, x, y, z):
    # Using the undeformed volume for the cuts keeps their two lips
    # complementary. A bent foliation crosses all the split-off pieces.
    phase = style * 2.275
    grain = 0.021 * sin(9 * x + 4 * y + z * 11 + phase) * cos(13 * y - x * 4 + z * 2)
    grain += 0.011 * cos(21 * x + 17 * y + z * 11) * sin(26 * y - x * 13 + phase)
    h = z + grain + 0.028 * sin(4.7 * x + 3.5 * y + phase)
    u = x - (0.164 * cos(phase) + 0.056) * z + 0.038 * sin(y * 7 + 2 * z) + grain
    v = y + 0.132 * sin(phase + 0.73) * z + 0.039 * cos(x * 7 + 4 * z + phase) - grain

    # Intersecting tapered slabs. Tilt the roofs across a pressure ridge.
    def sheet(px, py, w, d, high, rake, cut, tip, crown=0.0, power=3.34):
        a = u - px - tip * h
        b = v - py + tip * h * 0.3
        roof = high + rake * a + cut * b - crown * (a * a + b * b)
        shell = (
            (np.abs(a / w) ** power + np.abs(b / d) ** power) ** (1 / power)
            - 1
            + 0.189 * h
        ) * min(w, d)
        return larger(h - roof, shell)

    # A rounded, broken line of rubble at the toe of each icefall.
    bed = sheet(0.0, -0.035, 0.924, 0.816, 0.226, 0.075, 0.17, 0.04, 0.167, 2.45)
    if style == 0:
        # A scour hollow beneath a staircase of split overhangs.
        blocks = [
            (-0.384, 0.24, 0.416, 0.471, 0.851, -0.49, 0.33, -0.048, 0.19),
            (0.264, 0.295, 0.39, 0.524, 0.84, 0.417, 0.12, 0.09, 0.346),
            (0.615, -0.13, 0.274, 0.479, 0.56, -0.238, -0.259, 0.102, 0.46),
            (-0.001, -0.435, 0.331, 0.287, 0.379, -0.179, 0.229, -0.136, 0.382),
        ]
    elif style == 1:
        # A tilted fan of blades after one side of the shelf has fallen.
        blocks = [
            (-0.5, -0.175, 0.195, 0.633, 0.66, 0.455, 0.356, -0.285, 0.67),
            (-0.21, 0.047, 0.276, 0.654, 0.981, 0.168, 0.282, -0.221, 0.487),
            (0.129, 0.106, 0.241, 0.648, 0.717, -0.163, 0.461, 0.052, 0.429),
            (0.443, 0.256, 0.235, 0.531, 0.568, -0.319, 0.167, 0.281, 0.12),
            (0.657, 0.112, 0.193, 0.476, 0.321, -0.079, 0.27, 0.42, 0.24),
        ]
    elif style == 2:
        # A recumbent slab. Two adjacent blocks sag along crossing faults.
        blocks = [
            (-0.278, 0.146, 0.579, 0.594, 0.859, 0.169, 0.206, -0.024, 0.211),
            (0.286, 0.127, 0.481, 0.625, 0.837, 0.271, -0.149, 0.029, 0.217),
            (0.365, -0.304, 0.401, 0.428, 0.511, 0.105, -0.337, 0.134, 0.26),
            (-0.388, -0.445, 0.351, 0.343, 0.342, 0.139, 0.167, -0.027, 0.30),
        ]
    else:
        # A crown behind fallen teeth. Sloping lee faces and a buttress.
        blocks = [
            (-0.421, 0.132, 0.321, 0.527, 0.686, 0.442, -0.157, 0.078, 0.617),
            (-0.069, 0.326, 0.283, 0.471, 0.964, -0.124, 0.178, 0.082, 0.68),
            (0.33, 0.266, 0.308, 0.372, 0.796, -0.467, 0.431, 0.153, 0.72),
            (0.451, -0.163, 0.339, 0.312, 0.514, 0.371, 0.121, 0.109, 0.20),
            (-0.043, -0.355, 0.28, 0.291, 0.293, -0.324, 0.329, -0.109, 0.26),
        ]
    for part in blocks:
        bed = join(bed, sheet(*part), 0.058)
    # Melt grooves on plate margins, deeper at the base. Cut the top
    # downwards with two sets of sloping, branching crevasses.
    run = u * (0.89 + style * 0.041) + v * (0.121 - 0.146 * style)
    rift = v + 0.161 * sin(3.7 * run + phase) - 0.161 * h
    flutes = sin(37 * run + 2 * sin(v * 8 + phase) + 0.737 * h) * cos(h * 3 + phase)
    bed += (0.015 * flutes + grain * 0.67) * np.clip(h * 5, 0, 1)
    for i, key in enumerate([-0.473, -0.103, 0.396]):
        plane = run - key + 0.105 * sin(v * 4.29 + phase + i * 5) + (0.1 - i * 0.19) * h
        bottom = 0.254 + 0.088 * sin(phase + i * 2 + v * 6.71)
        half = 0.009 + (0.067 + 0.054 * cos(phase + i * 2.1)) * np.clip(
            h - bottom, 0, 1
        )
        bed = larger(bed, smaller(half - np.abs(plane), h - bottom))
    for start in [-0.34, 0.259]:
        plane = rift - start + 0.078 * run
        width = 0.044 + 0.052 * h
        bed = larger(
            bed,
            smaller(width - np.abs(plane), h - 0.47 - 0.239 * run - 0.05 * cos(phase)),
        )
    # Abraded arched notches on the downstream side.
    if style in (0, 2):
        a = (u + 0.126) ** 2 + ((v + 0.357) * 0.61) ** 2 + ((h - 0.37) * 1.39) ** 2
        bed = larger(bed, 0.257 - np.sqrt(a))
    skirt = larger(np.abs(x) - 1.151, np.abs(y) - 1.042)
    return larger(larger(larger(bed, -z - 0.483), z - 1.098), skirt)


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    blocks = []
    for i, faces in enumerate([1952, 1936, 1858, 1888]):
        obj = surface(i, fracture, 1.539, 3, "Icefall")
        bm = simplify(obj, faces, 0.032)
        blocks.append(encode(bm))
        obj.location.x = i * 2.84
        bm.free()
    save(args, "seracs", blocks)


if __name__ == "__main__":
    main()
