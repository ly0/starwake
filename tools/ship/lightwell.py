"""Starwake · split collector and coincidence processors. Original Cycles models."""

import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from breakwater import (
    PRODUCTS,
    bpy,
    scene,
    layer,
    band,
    turned,
    rod,
    orb,
    steps,
    m,
    export,
    render,
    harbor_shadows,
    aperture,
    cobalt,
    navy,
    silver,
    porcelain,
    carbon,
    gilt,
    steel,
    bronze,
    copper,
    sun,
    indigo,
    lake,
    faceplate,
    ice,
    pedestal,
    align,
)


def barrel():
    pedestal(porcelain, bronze, ice)
    # An open pair of cast trunnions. The conductors are recessed along the
    # circumference. Keep clear of the swing envelope of the rotating throat.
    for sign in (-1, 1):
        layer(("左" if sign < 0 else "右") + "曲面耳轴座", (0.24 * sign, 0, 0.07))
        x = 0.425 * sign
        orb((x, 0.025, 0.144), (0.149, 0.375, 0.299), navy)
        orb((x * 1.11, 0.025, 0.162), (0.114, 0.32, 0.263), porcelain)
        for offset, d, r, metal in (
            (0.06, 0.105, 0.24, steel),
            (0.11, 0.054, 0.219, bronze),
            (0.14, 0.028, 0.168, navy),
            (0.151, 0.028, 0.115, ice),
            (0.162, 0.036, 0.089, carbon),
            (0.184, 0.02, 0.038, gilt),
        ):
            rod((x + offset * sign, 0, 0.287), r, d, metal, (0, m.pi / 2, 0), n=32)
    layer("脉冲储能筒", (0, 0.28, 0.24))
    with align((0, 0, 0.29), 1.314):
        turned(
            [
                (0.065, -0.644),
                (0.112, -0.644),
                (0.233, -0.589),
                (0.335, -0.36),
                (0.34, -0.118),
                (0.263, 0.08),
                (0.16, 0.091),
                (0.082, -0.277),
            ],
            navy,
        )
        for j in range(7):
            band(0.207 + 0.018 * j, -0.577 + 0.033 * j, 0.019, 0.061, copper)
        band(0.344, -0.266, 0.071, 0.055, bronze)
        faceplate(0.343, -0.146, 18, steel, ice)
    layer("共振束芯", (0, -0.16, 0.31))
    with align((0, 0, 0.29), 1.314):
        rod((0, 0, 0.11), 0.142, 0.613, lake)
        for z in [0.091, 0.199, 0.297, 0.383, 0.452]:
            band(0.173, z, 0.055, 0.049, gilt)
        band(0.152, 0.433, 0.099, 0.08, ice)
        rod((0, 0, 0.481), 0.083, 0.02, carbon)
        rod((0, 0, 0.508), 0.05, 0.035, ice)
    layer("偏转波导", (0, -0.38, 0.42), (0, 0, 0.29), (0, -0.967, 0.254), spin=0.19)
    with align((0, 0, 0.29), 1.314):
        for a, c, s in steps(6, 0.15):
            turned(
                [
                    (0.241, -0.072),
                    (0.307, -0.102),
                    (0.389, -0.042),
                    (0.402, 0.108),
                    (0.35, 0.267),
                    (0.332, 0.558),
                    (0.368, 0.67),
                    (0.348, 0.715),
                    (0.25, 0.706),
                    (0.219, 0.554),
                    (0.253, 0.311),
                ],
                steel,
                start=a,
                sweep=0.903,
                twist=0.263,
                segments=12,
            )
            turned(
                [
                    (0.316, -0.123),
                    (0.361, -0.123),
                    (0.434, 0.038),
                    (0.43, 0.149),
                    (0.363, 0.445),
                    (0.334, 0.452),
                    (0.31, 0.12),
                ],
                porcelain,
                start=a + 0.021,
                sweep=0.862,
                twist=0.263,
                segments=12,
                taper=0.016,
            )
            band(
                0.417,
                0.234,
                0.024,
                0.064,
                gilt,
                start=a + 0.057,
                sweep=0.79,
                twist=0.263,
            )
            band(
                0.365,
                0.553,
                0.151,
                0.062,
                bronze,
                start=a + 0.048,
                sweep=0.809,
                twist=0.263,
            )
            band(
                0.355,
                0.698,
                0.062,
                0.104,
                porcelain,
                start=a + 0.051,
                sweep=0.806,
                twist=0.263,
            )
            band(
                0.311,
                0.719,
                0.04,
                0.033,
                ice,
                start=a + 0.113,
                sweep=0.684,
                twist=0.263,
            )
        band(0.235, 0.563, 0.073, 0.026, ice)
        band(0.245, 0.625, 0.064, 0.03, navy)


def plates(advanced):
    enamel, trim, light = (porcelain, gilt, ice) if advanced else (cobalt, silver, sun)
    layer("隔磁底盘", (0, 0, -0.28))
    turned(
        [
            (0.142, -0.336),
            (0.512, -0.336),
            (0.682, -0.22),
            (0.704, -0.115),
            (0.63, -0.093),
            (0.284, -0.084),
            (0.154, -0.236),
        ],
        carbon,
        flutes=24,
        depth=0.014,
    )
    band(0.688, -0.162, 0.06, 0.142, trim)
    faceplate(0.631, -0.253, 24, steel, light)
    layer("阵列相位端板", (0, 0, -0.12))
    band(0.642, -0.047, 0.133, 0.396, navy)
    band(0.64, 0.014, 0.058, 0.355, steel)
    band(0.351, 0.066, 0.055, 0.041, light)
    count = 5 if advanced else 3
    layer("测距与余能回路", (0, 0, 0.13), spin=0.094)
    for a, c, s in steps(count, m.pi / 2):
        ext = m.tau / count
        turned(
            [
                (0.353, 0.003),
                (0.653, 0.003),
                (0.687, 0.114),
                (0.575, 0.248),
                (0.431, 0.29),
                (0.35, 0.22),
            ],
            enamel,
            start=a + 0.078,
            sweep=ext - 0.156,
            segments=22,
            twist=0.8,
            taper=0.019,
        )
        for i in range(4):
            band(
                0.663 - 0.029 * i,
                0.174 + 0.033 * i,
                0.024,
                0.074,
                trim if i % 2 == 0 else navy,
                start=a + 0.14,
                sweep=ext - 0.28,
                segments=18,
                twist=0.8,
            )
        x, y = 0.593 * c, 0.593 * s
        rod((x, y, 0.126), 0.072, 0.235, bronze, n=24)
        rod((x, y, 0.234), 0.053, 0.061, light, n=24)
        rod((x, y, 0.273), 0.039, 0.031, carbon, n=24)
    layer("时钟分频器", (0, 0, 0.27), spin=-0.236)
    band(0.301, 0.158, 0.384, 0.083, navy)
    band(0.31, 0.245, 0.065, 0.081, trim)
    faceplate(0.283, 0.339, 16, trim, light)
    band(0.256, 0.374, 0.074, 0.075, enamel)
    band(0.189, 0.303, 0.103, 0.062, light)
    orb((0, 0, 0.244), (0.173, 0.173, 0.152), indigo)
    band(0.123, 0.355, 0.046, 0.029, bronze)


def emit(key):
    assert PRODUCTS[key - 5000]["art"] == key
    if key == 5399:
        barrel()
        eye = (5.01, -6.6, 4.26)
    else:
        plates(key == 5468)
        eye = (4.7, -5.22, 6.41)
    span = aperture(eye)
    export(key, eye, (5.2, -6.4, 4.1), base=10000, occlusion=harbor_shadows())
    render(key, eye, span)


if __name__ == "__main__":
    for color in bpy.data.materials:
        color.use_fake_user = True
    scene.cycles.samples = 48
    for code in map(int, sys.argv[sys.argv.index("--") + 2 :] or [5399, 5468, 5485]):
        emit(code)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
