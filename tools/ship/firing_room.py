"""Six fixed-installation lines in grades I and II. Run in Blender with
-- web/art/mill [ids]. Dimensions and poses correspond to the inspection
turntable. All components use the same indexed geometry in both poses.
"""

import sys
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from bench_module import pipe, plate
from breakwater import (
    PRODUCTS,
    align,
    aperture,
    band,
    box,
    bpy,
    carbon,
    cobalt,
    copper,
    export,
    gilt,
    harbor_shadows,
    ice,
    indigo,
    lake,
    layer,
    lilac,
    m,
    navy,
    orb,
    porcelain,
    render,
    rod,
    sage,
    scene,
    silver,
    steel,
    steps,
    sun,
    turned,
    verdant,
)


# Soft clipped corners leave access to the hold-down bolts and bus rails.
def panel(w, h, z, depth, paint, cut=0.12):
    w, h = w / 2, h / 2
    plate(
        (0, 0, z),
        [
            (-w + cut, -h),
            (w - cut, -h),
            (w, -h + cut),
            (w, h - cut),
            (w - cut, h),
            (-w + cut, h),
            (-w, h - cut),
            (-w, -h + cut),
        ],
        depth,
        paint,
        min(0.024, depth / 5),
    )


def blade(ii, shell, metal, glow):
    layer("液冷背板", (0, 0, -0.4))
    panel(1.49, 1.34, -0.25, 0.126, navy, 0.2)
    panel(1.54, 1.41, -0.186, 0.051, metal, 0.21)
    panel(1.49, 1.36, -0.14, 0.062, shell, 0.156)
    for side in (-1, 1):
        for j in range(9):
            box(
                (side * 0.704, -0.386 + j * 0.099, -0.078),
                (0.084, 0.065, 0.074),
                silver,
                edge=0.007,
            )
    layer("并行光总线", (0, 0, -0.15))
    panel(1.33, 1.29, -0.061, 0.11, carbon)
    for i in (-1, 1):
        for j in (-1, 1):
            rod((i * 0.56, j * 0.534, 0.009), 0.056, 0.11, metal, n=10)
            rod((i * 0.56, j * 0.534, 0.066), 0.032, 0.024, steel, n=6)
        for j in range(-6, 7):
            box(
                (0.064 * j, i * 0.511, 0.014),
                (0.026, 0.222, 0.031),
                glow if j % 5 == 0 else gilt,
                edge=0.004,
            )
    for i in (-1, 1):
        layer("东侧冷排" if i == 1 else "西侧冷排", (0.41 * i, 0, 0.12))
        box((0.508 * i, 0, 0.055), (0.26, 0.891, 0.131), metal)
        for j in range(15):
            box(
                (i * 0.499, (j - 7) * 0.053, 0.164),
                (0.282, 0.031, 0.19 - 0.0008 * (j - 7) ** 2),
                silver if j % 3 == 1 else shell,
                edge=0.011,
            )
        for j in (-1, 1):
            box((i * 0.506, 0.418 * j, 0.165), (0.266, 0.047, 0.14), shell)
    layer("光子逻辑板", (0, 0, 0.25))
    panel(0.804, 0.878, 0.076, 0.143, steel, 0.12)
    panel(0.758, 0.831, 0.161, 0.05, gilt, 0.097)
    panel(0.712, 0.776, 0.194, 0.057, navy, 0.086)
    for i in (-1, 1):
        box((0, 0.333 * i, 0.223), (0.518, 0.027, 0.046), glow, edge=0.007)
    layer("封装晶片", (0, 0, 0.517))
    count = 3 if ii else 2
    for i in range(count):
        for j in range(count):
            size = 0.612 / count
            x = size * (i - (count - 1) * 0.5)
            y = size * (j - (count - 1) * 0.5)
            for z, r, depth, color in (
                (0.241, 0.953, 0.05, copper),
                (0.272, 0.851, 0.028, glow),
                (0.303, 0.827, 0.065, shell),
                (0.342, 0.629, 0.021, lake),
            ):
                box((x, y, z), (r * size, r * size, depth), color, edge=0.009)


def scanner(ii, shell, metal, glow):
    layer("阵面基座", (0, 0, -0.45))
    turned(
        [
            (0.132, -0.582),
            (0.523, -0.582),
            (0.588, -0.529),
            (0.523, -0.419),
            (0.287, -0.369),
            (0.164, -0.369),
        ],
        steel,
        flutes=12,
        depth=0.015,
    )
    band(0.564, -0.475, 0.059, 0.087, shell)
    band(0.44, -0.398, 0.047, 0.052, metal)
    layer("俯仰轴", (0, -0.1, -0.206))
    orb((0, 0, -0.265), (0.314, 0.27, 0.258), navy)
    for i in (-1, 1):
        for dx, w, r, col in (
            (0.277, 0.142, 0.185, shell),
            (0.351, 0.041, 0.142, metal),
            (0.373, 0.031, 0.092, glow),
        ):
            rod((dx * i, 0, -0.253), r, w, col, (0, m.pi / 2, 0))
    layer("偏馈反射面", (0, -0.17, 0.19))
    with align((0, 0, -0.18), 0.485):
        turned(
            [
                (0.084, 0.049),
                (0.26, 0.06),
                (0.52, 0.172),
                (0.789, 0.386),
                (0.814, 0.434),
                (0.79, 0.454),
                (0.693, 0.389),
                (0.551, 0.292),
                (0.405, 0.211),
                (0.25, 0.166),
                (0.087, 0.15),
            ],
            silver,
            cuts=96,
        )
        for h, r in [(0.186, 0.301), (0.269, 0.502), (0.387, 0.681), (0.426, 0.754)]:
            band(r, h, 0.017, 0.027, metal, cuts=96)
        band(0.821, 0.418, 0.05, 0.031, glow)
        n = 14 if ii else 8
        for a, _, _ in steps(n):
            turned(
                [
                    (0.562, 0.181),
                    (0.728, 0.261),
                    (0.845, 0.381),
                    (0.844, 0.424),
                    (0.792, 0.39),
                    (0.519, 0.18),
                ],
                shell,
                start=a + 0.013,
                sweep=m.tau / n - 0.026,
                cuts=96,
            )
        band(0.269, 0.086, 0.098, 0.073, carbon)
    layer("照明馈源", (0, -0.334, 0.498))
    with align((0, 0, -0.18), 0.485):
        rod((0, 0, 0.354), 0.055, 0.651, steel)
        for z, r, l, c in (
            (0.149, 0.17, 0.121, shell),
            (0.224, 0.134, 0.05, metal),
            (0.579, 0.096, 0.095, metal),
            (0.641, 0.102, 0.041, glow),
            (0.698, 0.108, 0.087, shell),
        ):
            rod((0, 0, z), r, l, c)
        orb((0, 0, 0.74), (0.075, 0.075, 0.041), glow)
        for a, co, si in steps(3 if ii else 2, 0.4):
            pipe(
                [
                    (0.66 * co, 0.66 * si, 0.363),
                    (0.342 * co, 0.342 * si, 0.59),
                    (0.081 * co, 0.081 * si, 0.665),
                ],
                0.012,
                steel,
            )


def power(ii, shell, metal, glow):
    layer("绝缘槽架", (0, 0, -0.32))
    panel(1.03, 1.629, -0.42, 0.126, steel)
    for s in (-1, 1):
        box((s * 0.414, 0, -0.335), (0.169, 1.473, 0.151), shell)
        box((s * 0.469, 0, -0.32), (0.096, 1.09, 0.196), metal)
    layer("超导母线", (0, 0.205, 0))
    with align((0, 0, 0.016), m.pi / 2):
        rod((0, 0, 0), 0.339, 1.52, navy)
        for i in (-1, 1):
            band(0.396, i * 0.73, 0.108, 0.115, metal, flutes=16, depth=0.013, cuts=112)
            rod((0, 0, i * 0.774), 0.313, 0.079, shell)
            band(0.223, i * 0.816, 0.033, 0.069, steel)
            rod((0, 0, i * 0.817), 0.155, 0.039, glow)
        for i in range(17):
            band(0.438, (i - 8) * 0.077, 0.057, 0.106, copper, cuts=48)
        for s in (-1, 1):
            band(0.456, s * 0.513, 0.064, 0.09, glow)
    n = 4 if ii else 3
    for j in range(n):
        loc = (j - (n - 1) / 2) * 1.286 / (n - 1)
        layer(f"调压箍 {j + 1}", (0, loc * 0.43, 0.33 + j * 0.08))
        with align((0, -loc, 0.017), m.pi / 2):
            band(0.486, 0, 0.189, 0.058, steel)
            for a, c, s in steps(8):
                band(
                    0.554,
                    0,
                    0.178,
                    0.082,
                    shell,
                    segments=10,
                    start=a + 0.049,
                    sweep=0.684,
                )
                band(0.559, 0.026, 0.037, 0.035, metal, start=a + 0.163, sweep=0.457)
        for side in (-1, 1):
            rod((0.51 * side, -loc, -0.184), 0.067, 0.369, steel, n=10)
            rod((0.51 * side, -loc, -0.161), 0.076, 0.069, glow, n=10)


def armor(ii, shell, metal, glow):
    # Several decks of overlapping vaulted ceramic, with the traction lattice
    # set well behind the shoulder. No antennae or protruding gun barrels.
    with align((0, 0, -1.47), -m.pi / 2):
        layer("承力拱架", (0, 0, -0.356))

        def arc(r, w, z, t, c, span=1.14, **opts):
            band(
                r,
                z,
                w,
                t,
                c,
                start=-m.pi / 2 - span / 2,
                sweep=span,
                segments=27,
                **opts,
            )

        arc(1.378, 1.39, 0, 0.116, steel)
        for k in range(9):
            arc(
                1.426,
                0.087,
                (k - 4) * 0.149,
                0.092,
                metal if k % 3 == 0 else navy,
                1.094,
            )
        layer("吸能层", (0, 0, -0.112))
        arc(1.498, 1.376, 0, 0.108, carbon, 1.076, flutes=29, depth=0.033)
        for i in (-1, 1):
            arc(1.557, 0.081, i * 0.647, 0.155, metal, 1.069)
            arc(1.55, 0.039, i * 0.584, 0.096, glow, 1.06)
        layer("封闭衬板", (0, 0, 0.118))
        arc(1.57, 1.139, 0, 0.108, navy, 1.057)
        pieces = 4 if ii else 3
        for i in range(pieces):
            center = (i - (pieces - 1) / 2) * 1.265 / pieces
            layer(f"外覆装甲 {i + 1}", (0, center * 0.37, 0.318 + 0.098 * (i % 2)))
            for j in range(3 if ii else 2):
                n = 3 if ii else 2
                a = -m.pi / 2 - 0.514 + j * 1.028 / n
                band(
                    1.702,
                    center,
                    1.222 / pieces,
                    0.171,
                    shell if i != 0 else metal,
                    start=a + 0.007,
                    sweep=1.028 / n - 0.014,
                    taper=0.034,
                    segments=20,
                )
                band(
                    1.712,
                    center + 0.39 / pieces,
                    0.028,
                    0.047,
                    steel,
                    start=a + 0.037,
                    sweep=1.028 / n - 0.074,
                    segments=12,
                )


def computer(ii, shell, metal, glow):
    layer("机架托盘", (0, 0, -0.42))
    panel(1.634, 1.13, -0.306, 0.118, navy, 0.17)
    panel(1.522, 1.057, -0.236, 0.043, metal, 0.14)
    layer("弹道解算机", (0, 0.26, 0.06))
    box((0, 0.188, -0.091), (1.39, 0.664, 0.273), shell, edge=0.058)
    for j in range(13):
        box(
            (0.082 * (j - 6), 0.368, 0.041),
            (0.049, 0.184, 0.071),
            metal if j % 3 == 0 else carbon,
            edge=0.009,
        )
    for s in (-1, 1):
        box((s * 0.628, 0.31, 0.041), (0.074, 0.262, 0.029), glow, edge=0.009)
    layer("同步主轴", (0, -0.38, 0.041))
    rod((0, -0.17, 0.054), 0.206, 1.61, steel, (0, m.pi / 2, 0))
    for i in (-1, 1):
        for x, w, r, mat in (
            (0.757, 0.117, 0.25, shell),
            (0.826, 0.047, 0.207, metal),
            (0.859, 0.037, 0.131, navy),
            (0.882, 0.043, 0.072, glow),
        ):
            rod((i * x, -0.17, 0.054), r, w, mat, (0, m.pi / 2, 0))
    n = 3 if ii else 2
    for i in range(n):
        pos = (i - (n - 1) * 0.5) * 1.217 / n
        layer(
            f"供弹校速轮 {i + 1}",
            (pos * 0.81, -0.323, 0.417),
            pivot=(0, -0.17, 0.054),
            axis=(1, 0, 0),
            spin=0.38,
        )
        with align((pos, -0.17, 0.054)):
            # Orient the rotor axis along local X by its mounting bearings.
            for x, r, w, c in (
                (0, 0.351, 1.115 / n, navy),
                (-0.43 / n, 0.389, 0.133 / n, metal),
                (0.43 / n, 0.389, 0.133 / n, metal),
                (0, 0.355, 0.675 / n, shell),
                (0.126 / n, 0.36, 0.085 / n, glow),
            ):
                rod((x, 0, 0), r, w, c, (0, m.pi / 2, 0), n=72)
            for a, c, s in steps(18):
                box(
                    (0, 0.361 * c, 0.361 * s),
                    (0.437 / n, 0.056, 0.042),
                    silver if a > m.pi else steel,
                    (a, 0, 0),
                    edge=0.007,
                )


def guidance(ii, shell, metal, glow):
    layer("稳定支架", (0, 0, -0.393))
    turned(
        [
            (0.134, -0.564),
            (0.562, -0.564),
            (0.671, -0.498),
            (0.64, -0.392),
            (0.533, -0.324),
            (0.235, -0.324),
        ],
        navy,
        cuts=96,
        flutes=16,
        depth=0.017,
    )
    band(0.667, -0.462, 0.044, 0.036, glow)
    band(0.593, -0.349, 0.109, 0.161, metal)
    layer("跟踪转台", (0, 0, -0.178))
    band(0.556, -0.296, 0.19, 0.18, shell)
    for s in (-1, 1):
        with align((0.568 * s, 0, -0.104)):
            orb((0, 0, 0.037), (0.122, 0.252, 0.424), shell)
            for x, r, l, mat in (
                (0.092, 0.209, 0.116, metal),
                (0.158, 0.152, 0.043, navy),
                (0.184, 0.071, 0.016, glow),
            ):
                rod((x * s, 0, 0.101), r, l, mat, (0, m.pi / 2, 0))
    layer("惯性基准球", (0, 0.317, 0.106))
    orb((0, 0, 0.07), (0.538, 0.512, 0.512), shell, 4)
    with align((0, 0, 0.07), 1.042):
        band(0.525, 0, 0.294, 0.051, steel)
        band(0.534, -0.041, 0.031, 0.048, glow)
        band(0.533, 0.091, 0.061, 0.052, metal)
        layer("成像仪座", (0, -0.233, 0.172))
        rod((0, 0, 0.354), 0.421, 0.178, navy, n=72)
        band(0.43, 0.402, 0.107, 0.043, shell)
        layer("制导镜组", (0, -0.551, 0.376))
        band(0.416, 0.458, 0.046, 0.046, metal)
        n = 3 if ii else 1
        radius = 0.171 if ii else 0.323
        for a, c, s in steps(n, m.pi / 2):
            with align(((0.201 * c if ii else 0), (0.201 * s if ii else 0), 0.45)):
                band(radius, 0.037, 0.143, 0.049, metal)
                band(radius * 0.892, 0.095, 0.073, 0.045, carbon)
                orb((0, 0, 0.109), (radius * 0.693, radius * 0.693, 0.054), lake)
                band(radius * 0.61, 0.127, 0.036, 0.022, glow)
                orb((0, 0, 0.149), (radius * 0.419, radius * 0.419, 0.038), glow)


series = (
    (blade, 5370, 5371, cobalt, indigo, ice, (4.4, -5.65, 6.8)),
    (scanner, 5372, 5373, porcelain, indigo, ice, (4.511, -6.3, 4.314)),
    (power, 5383, 5384, sage, navy, sun, (4.528, -4.531, 4.06)),
    (armor, 5387, 5388, porcelain, cobalt, sun, (3.64, -6.31, 5.076)),
    (computer, 5389, 5391, lilac, indigo, sun, (3.47, -6.75, 4.35)),
    (guidance, 5390, 5392, cobalt, sage, verdant, (4.21, -6.7, 3.62)),
)


def emit(key):
    assert PRODUCTS[key - 5000]["art"] == key
    make, advanced, _, c1, c2, signal, eye = next(
        row for row in series if key in row[1:3]
    )
    ii = key == advanced
    make(ii, c1 if ii else c2, gilt if ii else silver, signal)
    span = aperture(eye)
    export(key, eye, (4.3, -6, 4.1), base=10000, occlusion=harbor_shadows())
    render(key, eye, span)


if __name__ == "__main__":
    for color in bpy.data.materials:
        color.use_fake_user = True
    scene.cycles.samples = 42
    subset = sys.argv[sys.argv.index("--") + 2 :]
    for key in map(int, subset or [k for row in series for k in row[1:3]]):
        emit(key)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
