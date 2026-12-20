"""Defence decks. Three mechanical families with separate bearing, tube
and magazine groups. All dimensions are in model space.
"""

import sys
from pathlib import Path
from contextlib import contextmanager

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from mathutils import Matrix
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
    mercury,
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
    lake,
    faceplate,
)
from bench_cycles import parts, box, ice


@contextmanager
def align(where, pitch=0):
    first = len(parts)
    yield
    matrix = Matrix.Translation(where) @ Matrix.Rotation(pitch, 4, "X")
    for obj in parts[first:]:
        obj.location = matrix @ obj.location
        obj.rotation_euler = (
            matrix.to_3x3() @ obj.rotation_euler.to_matrix()
        ).to_euler()


def pedestal(paint, metal, light):
    layer("直连甲板", (0, 0, -0.36))
    turned(
        [
            (0.14, -0.42),
            (0.644, -0.42),
            (0.703, -0.37),
            (0.704, -0.29),
            (0.647, -0.27),
            (0.545, -0.24),
            (0.512, -0.161),
            (0.12, -0.161),
        ],
        navy,
        cuts=96,
        flutes=16,
        depth=0.018,
    )
    faceplate(0.687, -0.312, 24, metal, light)
    for a, c, s in steps(12):
        band(
            0.622, -0.261, 0.091, 0.083, steel, start=a + 0.078, sweep=0.361, segments=8
        )
    layer("转盘轴承", (0, 0, -0.18))
    rod((0, 0, -0.16), 0.54, 0.148, steel)
    band(0.584, -0.167, 0.048, 0.067, light)
    band(0.588, -0.134, 0.04, 0.047, metal)
    rod((0, 0, -0.084), 0.563, 0.08, paint)
    for a, c, s in steps(10):
        rod((0.51 * c, 0.51 * s, -0.04), 0.022, 0.036, carbon, n=10)


def crown(index, paint, trim, signal):
    # Vertical magazine, with an open cup and four independently armoured shutters.
    layer("沉井弹舱", (0, 0, 0.105))
    turned(
        [
            (0.42, -0.084),
            (0.503, -0.084),
            (0.592, 0.022),
            (0.581, 0.184),
            (0.543, 0.295),
            (0.441, 0.365),
            (0.404, 0.35),
        ],
        steel,
    )
    band(0.536, 0.28, 0.075, 0.084, trim)
    band(0.442, 0.243, 0.236, 0.083, carbon)
    for i, (a, c, s) in enumerate(steps(4 if index else 6)):
        sweep = m.tau / (4 if index else 6)
        turned(
            [
                (0.461, -0.042),
                (0.564, -0.029),
                (0.693, 0.084),
                (0.666, 0.222),
                (0.622, 0.288),
                (0.485, 0.421),
                (0.435, 0.376),
                (0.434, 0.231),
            ],
            paint,
            start=a + 0.04,
            sweep=sweep - 0.08,
            segments=16,
        )
        band(0.68, 0.191, 0.048, 0.029, trim, start=a + 0.07, sweep=sweep - 0.14)
        band(0.668, 0.184, 0.055, 0.028, signal, start=a - 0.034, sweep=0.068)
    layer("矢量导轨", (0, 0, 0.3), spin=0.066)
    for i in range(3):
        band(0.389, 0.165 + 0.06 * i, 0.027, 0.046, signal)
    band(0.432, 0.405, 0.072, 0.056, trim)
    faceplate(0.414, 0.454, 16, steel, signal)
    layer("待发弹头", (0, 0, 0.55))
    rod((0, 0, 0.232), 0.298, 0.382, navy)
    band(0.303, 0.40, 0.09, 0.042, trim)
    orb(
        (0, 0, 0.399),
        (0.307, 0.307, 0.245 if index else 0.188),
        silver if index else paint,
    )
    for k in range(2 if index else 1):
        band(0.29 - 0.037 * k, 0.496 + 0.04 * k, 0.02, 0.022, trim)
    rod((0, 0, 0.635 if index else 0.577), 0.094, 0.036, signal)


def array(count, advanced, paint, trim, signal):
    layer("俯仰支座")
    for sign in (-1, 1):
        with align((sign * 0.451, 0.027, 0.049), m.pi / 2):
            orb((0, 0, 0), (0.155, 0.235, 0.33), steel)
        rod((sign * 0.529, 0.03, 0.114), 0.184, 0.151, paint, (0, m.pi / 2, 0))
        rod((sign * 0.604, 0.03, 0.114), 0.135, 0.025, trim, (0, m.pi / 2, 0))
        rod((sign * 0.622, 0.03, 0.114), 0.07, 0.027, carbon, (0, m.pi / 2, 0))
    layer("仰角伺服", (0, 0.25, 0.24))
    with align((0, 0.047, 0.191), 1.042):
        turned(
            [
                (0.018, -0.36),
                (0.337, -0.36),
                (0.417, -0.265),
                (0.442, -0.2),
                (0.433, 0.054),
                (0.362, 0.194),
                (0.011, 0.185),
            ],
            paint,
        )
        for i in range(4):
            band(0.444, -0.18 + 0.059 * i, 0.024, 0.033, trim if i % 2 else steel)
        band(0.429, 0.095, 0.05, 0.084, signal)
        band(0.414, 0.147, 0.048, 0.066, trim)
        rod((0, 0, 0.228), 0.084, 0.135, steel)
        rod((0, 0, 0.303), 0.061, 0.025, signal)
    layer("联装发射巢", (0, -0.28, 0.39))
    with align((0, 0.047, 0.191), 1.042):
        for i, (a, c, s) in enumerate(steps(count)):
            r = 0.161 if count == 4 else 0.132
            with align((c * 0.252, s * 0.252, 0)):
                rod((0, 0, 0.215), r * 0.96, 0.176, navy, n=20)
                band(r, 0.337, 0.217, 0.046, paint, cuts=30)
                band(r + 0.018, 0.338, 0.045, 0.036, trim, cuts=24)
                band(r, 0.466, 0.061, 0.034, silver if advanced else steel, cuts=24)
                rod((0, 0, 0.391), r * 0.68, 0.09, carbon, n=20)
                rod((0, 0, 0.44), r * 0.47, 0.016, signal, n=24)


def breech(ii, paint, trim, signal):
    layer("液压摇架", (0, 0, 0.015))
    for side in (-1, 1):
        orb((0.34 * side, 0.067, 0.038), (0.192, 0.36, 0.22), steel)
        rod((0.437 * side, 0.043, 0.13), 0.197, 0.175, paint, (0, m.pi / 2, 0))
        rod((0.531 * side, 0.043, 0.13), 0.143, 0.036, trim, (0, m.pi / 2, 0))
        rod((0.56 * side, 0.043, 0.13), 0.099, 0.035, navy, (0, m.pi / 2, 0), n=8)
    layer("超重型膛室", (0, 0.38, 0.19))
    tilt = 1.11 if ii else 0.87
    with align((0, 0.046, 0.154), tilt):
        turned(
            [
                (0.102, -0.63),
                (0.253, -0.628),
                (0.358, -0.461),
                (0.368, -0.22),
                (0.319, -0.074),
                (0.261, 0.205),
                (0.156, 0.258),
            ],
            paint,
        )
        for i in range(4):
            band(0.359, -0.449 + 0.052 * i, 0.025, 0.034, trim)
        band(0.296, 0.051, 0.254, 0.067, steel)
        band(0.31, 0.027, 0.055, 0.044, signal)
        for i, (a, c, s) in enumerate(steps(6)):
            band(
                0.303,
                0.285,
                0.595,
                0.065,
                paint if i % 3 else silver,
                start=a + 0.059,
                sweep=0.929,
                twist=0.14,
            )
    layer("同轴加速衬套", (0, -0.43, 0.413))
    with align((0, 0.046, 0.154), tilt):
        band(0.245, 0.456, 0.664, 0.064, carbon)
        for i in range(2 if ii else 1):
            band(0.32, 0.489 + 0.082 * i, 0.068, 0.048, trim)
        band(0.266, 0.651, 0.083, 0.066, silver)
        band(0.279, 0.681, 0.033, 0.038, signal)
        turned(
            [
                (0.196, 0.701),
                (0.288, 0.693),
                (0.301, 0.721),
                (0.277, 0.83),
                (0.254, 0.857),
                (0.19, 0.854),
            ],
            steel,
        )
        band(0.244, 0.838, 0.054, 0.038, trim)
        rod((0, 0, 0.6), 0.196, 0.11, navy)
        band(0.182, 0.685, 0.021, 0.027, signal)


def rack(k):
    ii = k % 2
    paint, trim, signal = (
        (porcelain, bronze, ice),
        (sage, gilt, verdant),
        (porcelain, copper, sun),
        (indigo, silver, mercury),
        (steel, bronze, ice),
        (cobalt, copper, ice),
    )[k - 5393]
    pedestal(paint, trim, signal)
    if k <= 5394:
        array(6 if ii else 4, ii, paint, trim, signal)
    elif k <= 5396:
        crown(ii, paint, trim, signal)
    else:
        breech(ii, paint, trim, signal)


def cartridge(n):
    r, paint, trim, light, count = [
        (0.126, sage, gilt, verdant, 3),
        (0.169, porcelain, bronze, sun, 4),
        (0.15, cobalt, silver, ice, 3),
        (0.226, steel, copper, mercury, 5),
        (0.283, bronze, silver, sun, 6),
        (0.34, lake, silver, ice, 5),
        (0.396, indigo, copper, mercury, 8),
    ][n]
    layer("分流尾舱", (0, 0, -0.34))
    rod((0, 0, -0.369), r * 0.952, 0.33, steel)
    for j in range(3):
        band(
            (1 - 0.139 * j) * r,
            -0.465 - 0.086 * j,
            0.079,
            0.043,
            trim if j == 0 else navy,
        )
    band(0.747 * r, -0.663, 0.042, 0.031, light)
    for i, (a, c, s) in enumerate(steps(count)):
        band(
            r * 1.035,
            -0.386,
            0.206,
            r * 0.245,
            paint,
            start=a + 0.054,
            sweep=m.tau / count - 0.108,
            twist=0.12,
        )
        if n < 4:
            box(
                (r * 1.098 * c, r * 1.098 * s, -0.474),
                (r * 0.74, 0.028, 0.203),
                steel,
                (0, -0.32, a),
            )
    layer("弹体框架")
    rod((0, 0, -0.013), r * 0.894, 0.592, carbon)
    for j in range(3):
        band(r * 0.919, -0.259 + 0.22 * j, 0.042, 0.033, light)
    for i, (a, c, s) in enumerate(steps(count)):
        band(
            r,
            -0.035,
            0.341,
            r * 0.161,
            paint if i % 3 else trim,
            start=a + 0.054,
            sweep=m.tau / count - 0.108,
            twist=0.031 * n,
        )
    band(r, 0.195, 0.052, 0.036, trim)
    if n > 3:
        for j in range(2 if n != 6 else 4):
            band(
                r * 1.026, -0.163 + 0.071 * j, 0.033, 0.035, steel if j % 2 else silver
            )
    layer("末制导舱", (0, 0, 0.347))
    rod((0, 0, 0.274), r * 0.88, 0.133, navy)
    band(r * 0.973, 0.27, 0.058, 0.041, trim)
    height = (0.907, 0.749, 0.787, 0.749, 0.719, 0.61, 0.654)[n]
    tip = r * (0.209 if n < 4 else 0.512)
    taper = 1.72 if n < 4 else 0.775
    shape = [
        (
            tip + (r * 0.946 - tip) * m.cos(i * m.pi / 36),
            0.287 + (height - 0.287) * m.sin(i * m.pi / 36) ** taper,
        )
        for i in range(19)
    ]
    turned(
        [(0.009, 0.276)] + shape + [(0.009, height)],
        paint,
        cuts=56,
        flutes=count,
        depth=0.005,
    )
    for j in range(n % 3):
        rad, z = shape[(j + 1) * 4]
        band(rad + 0.01, z, 0.021, 0.024, trim)
    orb(
        (0, 0, height),
        (tip, tip, 0.039 if n < 5 else 0.076),
        light if n % 2 == 0 else silver,
    )


def emit(key):
    assert PRODUCTS[key - 5000]["art"] == key
    if key < 6000:
        rack(key)
        eye = (4.9, -6.25, 4.45 if key not in (5395, 5396) else 5.69)
    else:
        cartridge(key - 8324)
        eye = (4.9, -6.25, 2.26)
    span = aperture(eye)
    export(key, eye, (5.2, -6.4, 4.1), base=10000, occlusion=harbor_shadows())
    render(key, eye, span)


if __name__ == "__main__":
    for color in bpy.data.materials:
        color.use_fake_user = True
    scene.cycles.samples = 40
    subset = sys.argv[sys.argv.index("--") + 2 :]
    for code in map(int, subset or [*range(5393, 5399), *range(8324, 8331)]):
        emit(code)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
