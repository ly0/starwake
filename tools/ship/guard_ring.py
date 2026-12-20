"""Harbour engineering equipment. Original mechanical cutaways for the market
and the outfit bench. All mechanisms share the same viewer origin and scale.
"""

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
    box,
    ice,
    pedestal,
    align,
)
from bench_cycles import rim


def defence(ii):
    paint, metal, beam = (porcelain, bronze, ice) if ii else (cobalt, silver, sun)
    pedestal(paint, metal, beam)
    layer("双向供弹鼓", (0, 0.32, 0.17))
    orb((0, 0.092, 0.113), (0.519, 0.445, 0.274), navy)
    orb((0, 0.126, 0.20), (0.48, 0.392, 0.251), paint)
    for j in (-1, 1):
        for x, w, r, colour in (
            (0.435, 0.117, 0.175, steel),
            (0.499, 0.032, 0.173, metal),
            (0.515, 0.036, 0.146, paint),
            (0.536, 0.017, 0.093, navy),
            (0.548, 0.017, 0.046, beam),
        ):
            rod((x * j, 0.114, 0.128), r, w, colour, (0, m.pi / 2, 0), n=32)
    layer("光学测距仪", (0, 0, 0.52))
    with align((0, 0.09, 0.415), 1.104):
        orb((0, 0, 0), (0.139, 0.147, 0.118), metal)
        rod((0, 0, 0.072), 0.121, 0.138, steel)
        band(0.115, 0.146, 0.071, 0.026, metal)
        rod((0, 0, 0.138), 0.093, 0.025, carbon)
        orb((0, 0, 0.154), (0.078, 0.078, 0.023), beam)
    for side in (-1, 1):
        layer("左舷炮组" if side < 0 else "右舷炮组", (0.32 * side, -0.32, 0.14))
        with align((0.222 * side, -0.178, 0.247), 1.211 if ii else 0.954):
            orb((0, 0, -0.03), (0.218, 0.211, 0.274), paint)
            rod((0, 0, 0.11), 0.19, 0.302, steel)
            band(0.20, 0.219, 0.09, 0.029, metal)
            band(0.195, 0.15, 0.024, 0.017, beam)
            for _, c, s in steps(6 if ii else 4):
                with align((0.107 * c, 0.107 * s, 0)):
                    rod((0, 0, 0.387), 0.041, 0.339, silver, n=18)
                    band(0.049, 0.519, 0.122, 0.012, navy, cuts=16)
                    band(0.05, 0.573, 0.023, 0.012, metal, cuts=16)
                    rod((0, 0, 0.56), 0.035, 0.026, carbon, n=12)
            band(0.172, 0.377, 0.056, 0.032, metal)
            band(0.17, 0.485, 0.052, 0.033, paint)


def neutralizer(k):
    xl = k in (5377, 5379)
    paint, metal, beam = {
        5376: (porcelain, bronze, ice),
        5377: (indigo, silver, lilac),
        5378: (sage, copper, verdant),
        5379: (steel, copper, sun),
        5380: (lake, gilt, mercury),
    }[k]
    pedestal(paint, metal, beam)
    layer("馈源座", (0, 0.23, 0.14))
    for side in (-1, 1):
        box((side * 0.239, 0.016, 0.062), (0.187, 0.412, 0.251), paint, edge=0.066)
        rod((side * 0.328, 0.011, 0.144), 0.134, 0.064, metal, (0, m.pi / 2, 0))
        rod((side * 0.369, 0.011, 0.144), 0.073, 0.023, navy, (0, m.pi / 2, 0), n=8)
    with align((0, 0, 0.217), 1.112 if xl else 0.887):
        turned(
            [
                (0.012, -0.565),
                (0.148, -0.555),
                (0.249, -0.461),
                (0.28, -0.21),
                (0.221, 0.18),
                (0.053, 0.183),
            ],
            paint,
            cuts=60,
            flutes=10,
            depth=0.012,
        )
        band(0.259, -0.422, 0.047, 0.038, metal)
        band(0.281, -0.279, 0.044, 0.039, beam)
        if xl:
            layer("磁轴", (0, -0.23, 0.24))
            rod((0, 0, 0.386), 0.104, 0.953, navy)
            rod((0, 0, 0.579), 0.07, 0.74, beam)
            for i in range(10):
                band(
                    0.117,
                    0.142 + 0.071 * i,
                    0.041,
                    0.035,
                    metal if i % 2 else beam,
                    cuts=36,
                )
            for i in range(3):
                band(0.209, 0.766 + i * 0.054, 0.035, 0.083, paint if i == 1 else metal)
            layer("回旋加速腔", (0, -0.47, 0.42))
            count = 4 if k == 5377 else 3
            for j in range(count):
                z = 0.198 + 0.459 * j / (count - 1)
                r = 0.382 - 0.033 * j
                band(r, z, 0.066, 0.077, metal)
                band(r + 0.015, z, 0.033, 0.023, beam)
                for a, c, s in steps(5):
                    band(
                        r + 0.022,
                        z,
                        0.111,
                        0.118,
                        paint,
                        start=a + 0.071,
                        sweep=1.083,
                        segments=14,
                    )
            for a, c, s in steps(5):
                box(
                    (0.244 * c, 0.244 * s, 0.401),
                    (0.045, 0.052, 0.636),
                    silver,
                    (0, 0, a),
                )
        else:
            layer("聚焦反射面", (0, -0.36, 0.18))
            radius = {5378: 0.45, 5376: 0.502, 5380: 0.55}[k]
            profile = (
                [(0.028, 0.134), (0.217, 0.083)]
                + [
                    (radius * (i / 22) ** 0.5, 0.097 + 0.246 * i / 22)
                    for i in range(6, 23)
                ]
                + [(radius, 0.366)]
            )
            profile += [
                (radius * (i / 22) ** 0.5, 0.174 + 0.193 * i / 22)
                for i in range(22, 0, -1)
            ]
            turned(profile, paint, cuts=80)
            rim((0, 0, 0.362), radius, 0.026, metal)
            for r in (0.356, 0.622, 0.845):
                rim(
                    (0, 0, 0.178 + 0.193 * r * r),
                    radius * r,
                    0.014,
                    beam if r == 0.622 else metal,
                )
            for a, c, s in steps(12 if k == 5380 else 6):
                band(
                    radius + 0.02,
                    0.34,
                    0.092,
                    0.056,
                    metal,
                    start=a,
                    sweep=0.18,
                    segments=6,
                )
            layer("极化头", (0, -0.62, 0.29))
            rod((0, 0, 0.427), 0.055, 0.447, steel)
            for j in range(4):
                rod((0, 0, 0.287 + 0.078 * j), 0.151 - 0.024 * j, 0.044, metal)
            orb((0, 0, 0.631), (0.085, 0.085, 0.107), beam)


def cells(ii):
    paint, metal, light = (porcelain, gilt, ice) if ii else (lake, copper, verdant)
    layer("储能底盘", (0, 0, -0.4))
    rod((0, 0, -0.401), 0.523, 0.142, steel)
    band(0.546, -0.394, 0.077, 0.056, metal)
    rod((0, 0, -0.282), 0.483, 0.109, paint)
    layer("绝缘罐组", (0.21, 0, 0))
    for a, c, s in steps(8 if ii else 6):
        with align((0.342 * c, 0.342 * s, 0)):
            r = 0.119 if ii else 0.157
            rod((0, 0, 0.091), r, 0.679, paint, n=30)
            orb((0, 0, 0.422), (r, r, 0.108), silver)
            for z in (-0.18, 0.08, 0.328):
                band(r + 0.006, z, 0.042, 0.027, metal, cuts=24)
            band(r + 0.006, 0.259, 0.026, 0.018, light, cuts=24)
            rod((0, 0, 0.51), 0.05, 0.084, bronze, n=12)
    layer("汇流环", (0, 0, 0.39))
    rod((0, 0, 0.149), 0.153, 0.941, navy)
    rim((0, 0, 0.552), 0.343, 0.035, metal)
    rod((0, 0, 0.566), 0.199, 0.141, steel)
    faceplate(0.202, 0.589, 12, metal, light)
    rod((0, 0, 0.655), 0.142, 0.059, light, n=8)


def recharger(ii):
    paint, metal, beam = (cobalt, gilt, sun) if ii else (steel, copper, ice)
    layer("绝缘基片", (0, 0, -0.37))
    band(0.546, -0.196, 0.093, 0.261, navy)
    band(0.559, -0.209, 0.042, 0.072, metal)
    layer("回充绕组")
    for i in range(2 if ii else 1):
        z = i * 0.229
        rim((0, 0, z), 0.418, 0.109, metal)
        for a, c, s in steps(26):
            rim((0.421 * c, 0.421 * s, z), 0.117, 0.015, silver, (m.pi / 2, 0, a))
    layer("磁屏蔽瓦", (0, 0, 0.32))
    for a, c, s in steps(5 if ii else 4):
        sweep = 0.396 if ii else 0.61
        band(
            0.597,
            0.106 if ii else 0,
            0.42 if ii else 0.224,
            0.349,
            paint,
            start=a,
            sweep=sweep,
            segments=12,
        )
        band(
            0.614,
            0.113 if ii else 0,
            0.049,
            0.027,
            beam,
            start=a,
            sweep=sweep,
            segments=12,
        )
        band(
            0.5,
            0.321 if ii else 0.124,
            0.044,
            0.111,
            metal,
            start=a + 0.056,
            sweep=sweep - 0.112,
            segments=10,
        )
    band(0.261, 0.075 if ii else -0.03, 0.408 if ii else 0.286, 0.048, metal)
    band(0.248, 0.272 if ii else 0.11, 0.062, 0.046, beam)


def shell():
    layer("闭锁底火", (0, 0, -0.35))
    rod((0, 0, -0.528), 0.257, 0.109, steel)
    band(0.268, -0.516, 0.053, 0.042, gilt)
    layer("推药壳")
    turned(
        [
            (0.013, -0.49),
            (0.241, -0.478),
            (0.229, -0.414),
            (0.226, 0.022),
            (0.18, 0.122),
            (0.037, 0.122),
        ],
        bronze,
    )
    for z in (-0.36, -0.306, 0.017):
        band(0.242, z, 0.032, 0.037, navy)
    layer("分段破片套", (0, 0, 0.29))
    rod((0, 0, 0.282), 0.163, 0.434, carbon)
    for j in range(5):
        for a, c, s in steps(10):
            band(
                0.198 - 0.002 * j * j,
                0.134 + j * 0.08,
                0.069,
                0.052,
                silver if j % 2 else porcelain,
                start=a + 0.11 * j,
                sweep=0.579,
                segments=6,
            )
    layer("定距引信", (0, 0, 0.56))
    orb((0, 0, 0.478), (0.158, 0.158, 0.165), copper)
    band(0.172, 0.489, 0.061, 0.028, gilt)
    band(0.147, 0.563, 0.028, 0.027, sun)
    rod((0, 0, 0.652), 0.064, 0.064, steel, n=10)


def emit(key):
    assert PRODUCTS[key - 5000]["art"] == key
    eye = (4.7, -6.45, 4.9)
    if key == 8332:
        shell()
        eye = (4.6, -6.4, 1.91)
    elif key >= 5385:
        defence(key == 5385)
        eye = (6.4, -5.3, 4.6)
    elif key >= 5381:
        recharger(key == 5381)
        eye = (4.8, -5.7, 6)
    elif key >= 5376:
        neutralizer(key)
        eye = (6.3, -5.3, 4.39) if key in (5377, 5379) else (3.8, -6.8, 4.7)
    else:
        cells(key == 5374)
    span = aperture(eye)
    export(key, eye, (5.2, -6.4, 4.1), base=10000, occlusion=harbor_shadows())
    render(key, eye, span)


if __name__ == "__main__":
    for color in bpy.data.materials:
        color.use_fake_user = True
    scene.cycles.samples = 40
    subset = sys.argv[sys.argv.index("--") + 2 :]
    for code in map(int, subset or [*range(5374, 5383), 5385, 5386, 8332]):
        emit(code)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
