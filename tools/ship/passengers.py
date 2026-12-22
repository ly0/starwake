"""Cabin-rated transit uniform, with a flat pack, hood and tall face shield.

blender -b -t 1 --factory-startup -P tools/ship/passengers.py -- web/media/descent
"""

import runpy
import struct
import sys
from math import cos, pi, sin
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace

from mathutils import Vector as V

sys.dont_write_bytecode = True
# Load the rig helpers under their full path. 'marshal' is a Python built-in.
r = SimpleNamespace(**runpy.run_path(str(Path(__file__).with_name("marshal.py"))))
slab, seam, glow = r.slab, r.seam, r.glow
charcoal = 0x232F38
gasket = 0x151B20
fabric = 0xCBD2CF
dye = r.safety
ceramic = 0xFFF3D9
metal = 0x8B9394
amber = 0xFFBB57
mint = 0x92FFF6
strap = 0x354A56


def transit():
    # A flat rebreather, leaving the shoulder blades free when seated.
    r.form(
        [
            (-0.065, 0.122, -0.087, 0.093),
            (-0.014, 0.155, -0.112, 0.129),
            (0.041, 0.162, -0.114, 0.134),
            (0.127, 0.173, -0.112, 0.127),
            (0.182, 0.193, -0.126, 0.131),
            (0.254, 0.205, -0.14, 0.137),
            (0.351, 0.212, -0.138, 0.139),
            (0.404, 0.183, -0.115, 0.115),
            (0.428, 0.114, -0.09, 0.095),
        ],
        [strap, charcoal, fabric, dye, dye, ceramic, dye, fabric],
        24,
        0.87,
    )
    for j in range(3):
        r.cuff(
            0.033 + 0.031 * j, 0.17 + j * 0.002, 0.121 + j * 0.004, 0.022, strap, 0.009
        )
    for y, rad, deep, col in [
        (0.427, 0.129, 0.042, charcoal),
        (0.45, 0.124, 0.021, metal),
        (0.469, 0.115, 0.018, dye),
    ]:
        r.collar(y, rad, deep, col)
    for s in [-1, 1]:
        # Piped shoulder harness over the collar, utility buckles and ID cards.
        r.tube(
            [
                (s * 0.108, 0.168, -0.117),
                (s * 0.152, 0.298, -0.119),
                (s * 0.152, 0.368, -0.09),
                (s * 0.123, 0.422, -0.047),
                (s * 0.129, 0.418, 0.064),
                (s * 0.162, 0.34, 0.117),
                (s * 0.123, 0.242, 0.121),
            ],
            0.024,
            strap,
            8,
        )
        seam(charcoal, (s * 0.148, 0.319, -0.133), (0.059, 0.061, 0.028))
        slab(metal, (s * 0.148, 0.331, -0.149), (0.066, 0.012, 0.008))
        slab(amber, (s * 0.148, 0.31, -0.153), (0.039, 0.008, 0.012))
        seam(charcoal, (s * 0.104, 0.134, -0.13), (0.101, 0.084, 0.047))
        seam(fabric, (s * 0.104, 0.158, -0.152), (0.097, 0.032, 0.022))
        slab(metal, (s * 0.104, 0.128, -0.16), (0.019, 0.031, 0.015))
        seam(dye, (s * 0.123, 0.164, 0.115), (0.086, 0.119, 0.058))
    # Filter selectors and paired status lamps.
    seam(metal, (0, 0.269, -0.143), (0.195, 0.171, 0.05))
    seam(charcoal, (0, 0.276, -0.172), (0.167, 0.125, 0.033))
    r.wheel((-0.038, 0.278, -0.193), r.AZ, 0.037, 0.021, metal, 20)
    r.wheel((-0.038, 0.278, -0.206), r.AZ, 0.029, 0.014, gasket, 20)
    r.wheel((-0.038, 0.278, -0.214), r.AZ, 0.012, 0.015, amber)
    for k in range(3):
        glow(
            mint if k else amber,
            (0.041, 0.256 + k * 0.024, -0.19),
            (0.038, 0.009, 0.007),
        )
    seam(strap, (0, 0.281, 0.13), (0.246, 0.224, 0.046))
    seam(metal, (0, 0.277, 0.158), (0.215, 0.193, 0.029))
    for k in range(4):
        slab(charcoal, (0, 0.236 + k * 0.023, 0.173), (0.156, 0.012, 0.009))
    glow(mint, (0.045, 0.351, 0.171), (0.082, 0.012, 0.006))


def bubble():
    # A continuous shield with a tilted surround and a hood stitched
    # to its lower rim. No long antennas inside the low doorway.
    r.form(
        [
            (-0.031, 0.087, -0.08, 0.072),
            (0.01, 0.126, -0.112, 0.104),
            (0.083, 0.142, -0.145, 0.138),
            (0.154, 0.135, -0.131, 0.131),
            (0.217, 0.116, -0.089, 0.099),
            (0.257, 0.064, -0.048, 0.061),
            (0.263, 0.02, -0.02, 0.026),
        ],
        [charcoal, fabric, dye, fabric, ceramic, dye],
        28,
        0.96,
    )
    for j in range(3):
        r.cuff(
            0.028 + 0.021 * j,
            0.144 + j * 0.002,
            0.143 + j * 0.004,
            0.024,
            fabric,
            -0.014,
        )
    # Front boundary follows a spherical section. A single strip
    # under the glass is reserved for the optical coating.
    profile = [
        (0.028, 0.097, 0.134),
        (0.038, 0.118, 0.143),
        (0.048, 0.127, 0.151),
        (0.054, 0.131, 0.154),
        (0.061, 0.134, 0.16),
        (0.087, 0.144, 0.167),
        (0.12, 0.15, 0.171),
        (0.15, 0.147, 0.167),
        (0.19, 0.138, 0.153),
        (0.213, 0.12, 0.136),
        (0.229, 0.104, 0.112),
        (0.236, 0.099, 0.101),
        (0.242, 0.092, 0.093),
        (0.252, 0.079, 0.074),
    ]
    rows = []
    for y, w, deep in profile:
        band = []
        for j in range(29):
            a = (j / 28 - 0.5) * pi * 1.13
            band.append(
                V((w * sin(a), y + 0.009 * sin(a) ** 2, -0.024 - deep * cos(a)))
            )
        rows.append(band)
    tint = [gasket, metal, dye, charcoal] + [r.window] * 6 + [charcoal, ceramic, metal]
    r.loft(rows, lambda j, k: tint[j] if k < 28 else gasket, r.yard.cast)
    for s in [-1, 1]:
        for x, rad, d, c in [
            (0.132, 0.069, 0.035, gasket),
            (0.148, 0.056, 0.033, metal),
            (0.164, 0.043, 0.019, dye),
            (0.175, 0.032, 0.01, charcoal),
        ]:
            r.wheel((x * s, 0.129, 0.015), r.AX, rad, d, c, 20)
        for j in (-1, 0, 1):
            glow(mint, (0.181 * s, 0.129 + j * 0.012, 0.014), (0.006, 0.005, 0.029))
        seam(charcoal, (0.092 * s, 0.051, -0.137), (0.051, 0.048, 0.044))
        seam(amber, (0.092 * s, 0.047, -0.16), (0.042, 0.013, 0.014))
    seam(strap, (0, 0.101, 0.138), (0.169, 0.121, 0.036))
    for k in range(4):
        slab(metal, (0, 0.066 + 0.021 * k, 0.157), (0.119, 0.009, 0.013))
    glow(mint, (0, 0.123, 0.165), (0.061, 0.009, 0.009))
    r.tube(
        [
            (-0.093, 0.231, -0.046),
            (-0.074, 0.254, 0.036),
            (0, 0.269, 0.054),
            (0.074, 0.254, 0.036),
            (0.093, 0.231, -0.046),
        ],
        0.009,
        ceramic,
        8,
    )


def assemble(folder):
    folder.mkdir(parents=True, exist_ok=True)

    def dress(design):
        def make():
            r.yard.metal.bevel = 0.0029
            r.yard.trim.bevel = 0.0022
            design()
            for part in r.batches:
                part.verts = [V(p) * 4 for p in part.verts]
                part.bevel *= 4

        return make

    with TemporaryDirectory() as tmp:
        pieces = [r.cook(k.__name__, dress(k), Path(tmp)) for k in (transit, bubble)]
    target = folder / "passengers.bin.tmp"
    header = struct.pack("<III", 2, *[len(k) for k in pieces])
    target.write_bytes(b"SWPASS01" + header + b"".join(pieces))
    target.replace(folder / "passengers.bin")


if __name__ == "__main__":
    assemble(Path(sys.argv[sys.argv.index("--") + 1]))
