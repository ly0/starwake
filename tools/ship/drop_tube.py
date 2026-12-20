"""Starwake. Turned bomb bodies, fuze stacks, launch cradles and interception silos.
Run with Blender in background mode. Pass a destination following --.
"""

import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from ring_projector import (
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
    ruby,
    mercury,
    brass,
    navy,
    silver,
    porcelain,
    carbon,
    gilt,
    steel,
    verdant,
    bronze,
    copper,
    sun,
    indigo,
    sage,
    lilac,
    orange,
    lake,
    faceplate,
)
from bench_cycles import box, ice, violet
from bench_module import night


def launcher(index):
    shell, trim, signal, vents = [
        (steel, brass, ice, 5),
        (porcelain, copper, mercury, 8),
        (sage, brass, sun, 10),
    ][index]
    # Barrels are open and recessed down to the actual breech.
    layer("承力底座", (0, 0, -0.32))
    rod((0, 0, -0.458), 0.44, 0.32, carbon, n=16)
    rod((0, 0, -0.606), 0.383, 0.085, trim)
    band(0.461, -0.516, 0.054, 0.06, silver)
    for a, c, s in steps(8):
        box((0.418 * c, 0.418 * s, -0.451), (0.104, 0.108, 0.18), shell, (0, 0, a), 0.03)
    layer("闭锁环", (0, 0, -0.082))
    band(0.514, -0.244, 0.207, 0.097, navy)
    band(0.506, -0.162, 0.045, 0.076, trim)
    for n, (a, c, s) in enumerate(steps(32)):
        band(0.523, -0.266, 0.069, 0.034, silver if n % 8 else signal, segments=4, start=a, sweep=0.151)
    layer("发射套筒", (0, 0.061, 0.263), spin=0.093 if index == 2 else 0)
    if index == 2:
        for a, c, s in steps(6):
            rod((0.244 * c, 0.244 * s, 0.139), 0.117, 0.744, steel, n=12)
            rod((0.244 * c, 0.244 * s, 0.511), 0.09, 0.024, night, n=20)
            rod((0.244 * c, 0.244 * s, 0.519), 0.062, 0.017, brass, n=18)
            orb((0.244 * c, 0.244 * s, 0.533), (0.042, 0.042, 0.083), porcelain)
        rod((0, 0, 0.16), 0.117, 0.76, carbon)
        rod((0, 0, 0.552), 0.083, 0.037, signal)
        band(0.413, 0.419, 0.132, 0.05, silver, segments=12)
    else:
        turned(
            [
                (0.292, -0.294),
                (0.381, -0.294),
                (0.381, 0.364),
                (0.41, 0.396),
                (0.415, 0.552),
                (0.38, 0.594),
                (0.312, 0.594),
                (0.29, 0.564),
            ],
            steel,
            flutes=16,
            depth=0.01,
            cuts=128,
        )
        rod((0, 0, -0.27), 0.296, 0.05, night)
        for k in range(6):
            band(0.325, -0.161 + 0.106 * k, 0.031, 0.052, signal if k == 4 else carbon)
        band(0.425, 0.517, 0.042, 0.045, trim)
        band(0.377, 0.599, 0.019, 0.038, signal)
    for side in (1, -1):
        layer("进给臂" if side == 1 else "散热盾", (side * 0.29, 0, 0.053))
        a = (1 - side) * m.pi / 2
        turned(
            [
                (0.391, -0.235),
                (0.517, -0.214),
                (0.56, -0.142),
                (0.567, 0.191),
                (0.521, 0.345),
                (0.464, 0.43),
                (0.398, 0.43),
            ],
            shell,
            start=a - 1.18,
            sweep=2.36,
            segments=45,
            taper=0.014,
        )
        band(0.544, 0.272, 0.044, 0.041, trim, start=a - 1.1, sweep=2.2)
        for n in range(vents):
            ang = a - 0.92 + 1.84 * n / (vents - 1)
            c, s = m.cos(ang), m.sin(ang)
            box((0.563 * c, 0.563 * s, 0.026), (0.035, 0.069, 0.302), carbon, (0, 0, ang), 0.015)
            box(
                (0.582 * c, 0.582 * s, 0.054),
                (0.009, 0.033, 0.167),
                signal if n in (0, vents - 1) else silver,
                (0, 0, ang),
                0.004,
            )
    layer("瞄准窗", (0, -0.332, 0.02))
    for i in (-1, 1):
        box((0, i * 0.443, 0.065), (0.28, 0.17, 0.482), navy, edge=0.047)
        box((0, i * 0.452, 0.251), (0.23, 0.161, 0.166), trim, edge=0.03)
        box((0, i * 0.541, 0.265), (0.14, 0.02, 0.058), signal, edge=0.009)
        rod((0, i * 0.461, 0.388), 0.072, 0.135, carbon, n=12)
        orb((0, i * 0.461, 0.455), (0.057, 0.057, 0.039), signal)


def round_body(index):
    shell, trim, glow, r, count = [
        (porcelain, cobalt, ice, 0.334, 6),
        (bronze, steel, ruby, 0.357, 8),
        (indigo, silver, mercury, 0.31, 5),
        (steel, bronze, orange, 0.36, 7),
        (porcelain, lilac, violet, 0.369, 3),
        (sage, brass, verdant, 0.344, 8),
        (lilac, copper, ruby, 0.314, 4),
        (porcelain, sage, sun, 0.173, 4),
    ][index]
    layer("喷注器", (0, 0, -0.364))
    turned(
        [
            (0.44 * r, -0.616),
            (0.64 * r, -0.635),
            (0.68 * r, -0.571),
            (0.53 * r, -0.48),
            (0.49 * r, -0.46),
            (0.32 * r, -0.475),
        ],
        steel,
    )
    band(0.69 * r, -0.602, 0.032, 0.029, trim)
    rod((0, 0, -0.491), 0.401 * r, 0.064, glow)
    layer("推进舱", (0, 0, -0.158))
    turned(
        [
            (0.02, -0.51),
            (0.69 * r, -0.522),
            (0.885 * r, -0.406),
            (0.91 * r, -0.222),
            (0.885 * r, -0.161),
            (0.024, -0.151),
        ],
        navy,
        cuts=96,
        flutes=12,
        depth=0.012,
    )
    for a, c, s in steps(count):
        band(0.933 * r, -0.318, 0.187, 0.069, trim, start=a, sweep=m.tau / count - 0.103, twist=0.41)
    band(0.844 * r, -0.456, 0.047, 0.058, silver)
    if index == 7:
        for a, c, s in steps(4):
            box((0.221 * c, 0.221 * s, -0.389), (0.198, 0.023, 0.27), steel, (0, -0.39, a), 0.012)
            box((0.26 * c, 0.26 * s, -0.474), (0.193, 0.026, 0.038), trim, (0, 0.05, a), 0.01)
    layer("脉冲药室", (0, 0, 0), spin=0.12 if index == 4 else 0)
    rod((0, 0, 0.044), r * 0.849, 0.589, carbon)
    for i in range(3):
        band(0.866 * r, -0.138 + 0.13 * i, 0.031, 0.038, glow)
    if index in (4, 5, 6):
        for i in range(5):
            band(r, 0.082 * i - 0.129, 0.05, 0.086, trim if i in (1, 3) else shell)
        for a, c, s in steps(count):
            box((r * c, r * s, 0.021), (0.046, r * 0.148, 0.45), steel, (0, 0, a), 0.01)
    else:
        for a, c, s in steps(count):
            turned(
                [
                    (0.835 * r, -0.183),
                    (0.94 * r, -0.183),
                    (r, -0.123),
                    (r, 0.173),
                    (0.946 * r, 0.232),
                    (0.835 * r, 0.232),
                ],
                shell,
                start=a,
                sweep=m.tau / count - 0.092,
                twist=0.442 * (index % 3 - 1),
                segments=16,
            )
    layer("保险带", (0, 0, 0.148))
    band(0.98 * r, 0.246, 0.063, 0.072, trim)
    band(0.97 * r, 0.278, 0.013, 0.059, glow)
    faceplate(r * 0.914, 0.311, 16, steel, trim, 0.026)
    layer("引信罩", (0, 0, 0.319))
    # Stitched ogive sections, each calibre has a different tip radius.
    peak = 0.655 + 0.046 * (index % 3)
    tip = r * (0.36 if index in (1, 4, 5) else 0.159)
    arch = [
        (
            tip + (r * 0.932 - tip) * m.cos(i * m.pi / 24),
            0.32 + (peak - 0.32) * m.sin(i * m.pi / 24) ** 1.32,
        )
        for i in range(13)
    ]
    turned([(0.011, 0.31)] + arch + [(0.009, peak)], shell, cuts=64)
    for i in range(1 + (index % 3)):
        rad, z = arch[2 + i]
        band(rad + 0.008, z, 0.033, 0.031, trim)
    band(tip + 0.02, peak, 0.023, 0.026, steel)
    rod((0, 0, peak + 0.01), tip, 0.019, glow)
    if index in (4, 6):
        orb((0, 0, peak + 0.007), (tip, tip, 0.061), glow)


def emit(key):
    assert PRODUCTS[key - 5000]["branch"] in ("bombBay", "bombRound")
    if key <= 8312:
        launcher(key - 8310)
        eye = (3.34, -5.84, 4.72 if key != 8312 else 6.31)
    else:
        round_body(key - 8313)
        eye = (3.73, -5.57, 2.91)
    span = aperture(eye)
    export(key, eye, (5.3, -6.5, 4.8), base=10000, occlusion=harbor_shadows())
    render(key, eye, span)


if __name__ == "__main__":
    for color in bpy.data.materials:
        color.use_fake_user = True
    scene.cycles.samples = 36
    subset = sys.argv[sys.argv.index("--") + 2 :]
    for code in map(int, subset or range(8310, 8321)):
        emit(code)
        bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=False, do_recursive=True)
