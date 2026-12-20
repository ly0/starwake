"""Starwake. Six families of deck instruments and their removable resonators."""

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
    verdant,
    sage,
    lilac,
)
from ring_projector import ruby


def ceramic(dark, trim, ray, width=0.56, petals=9, suffix=""):
    # A smooth parabolic shell with individual replacement dies.
    layer("反射面背板" + suffix, (0, 0, 0.14))
    w = width
    turned(
        [
            (0.068, -0.039),
            (0.29 * w, -0.086),
            (0.61 * w, -0.014),
            (0.91 * w, 0.113),
            (w, 0.207),
            (w, 0.242),
            (0.94 * w, 0.234),
            (0.69 * w, 0.172),
            (0.3 * w, 0.063),
            (0.08, 0.044),
        ],
        dark,
        cuts=96,
    )
    band(w, 0.207, 0.045, 0.041, trim)
    faceplate(w * 0.958, 0.161, 18, steel, ray)
    layer("陶瓷反射瓦" + suffix, (0, 0, 0.276))
    for a, c, s in steps(petals):
        turned(
            [
                (0.061, 0.004),
                (0.5 * w, 0.063),
                (0.974 * w, 0.204),
                (0.974 * w, 0.25),
                (0.881 * w, 0.217),
                (0.59 * w, 0.143),
                (0.28 * w, 0.102),
                (0.061, 0.098),
            ],
            porcelain,
            start=a,
            sweep=m.tau / petals - 0.023,
            segments=10,
        )
    band(0.323 * w, 0.101, 0.047, 0.027, trim)
    band(0.389 * w, 0.108, 0.019, 0.019, ray)
    layer("焦点馈源" + suffix, (0, 0, 0.43))
    rod((0, 0, 0.205), 0.065, 0.279, steel)
    rod((0, 0, 0.291), 0.056, 0.128, ray)
    band(0.139, 0.36, 0.09, 0.078, trim)
    orb((0, 0, 0.399), (0.101, 0.101, 0.056), ray)


def optical(paint, trim, ray, ii):
    layer("测角镜筒", (0, 0, 0.154))
    turned(
        [
            (0.058, -0.31),
            (0.226, -0.323),
            (0.362, -0.149),
            (0.368, 0.067),
            (0.31, 0.18),
            (0.312, 0.382),
            (0.238, 0.427),
            (0.211, 0.251),
            (0.187, 0.002),
        ],
        navy,
        flutes=18,
        depth=0.012,
    )
    for a, _, _ in steps(6):
        turned(
            [
                (0.341, -0.226),
                (0.422, -0.082),
                (0.406, 0.056),
                (0.299, 0.193),
                (0.273, 0.149),
                (0.234, -0.27),
            ],
            paint,
            start=a,
            sweep=0.983,
            twist=0.37,
        )
    band(0.397, 0.061, 0.044, 0.071, trim)
    band(0.345, 0.199, 0.106, 0.083, steel)
    faceplate(0.34, 0.22, 16, trim, ray)
    layer("复合光阑", (0, 0, 0.311))
    band(0.343, 0.345, 0.117, 0.072, paint)
    band(0.337, 0.413, 0.054, 0.083, trim)
    band(0.265, 0.397, 0.081, 0.03, ray)
    orb((0, 0, 0.315), (0.229, 0.229, 0.13), indigo)
    band(0.176, 0.399, 0.025, 0.021, ray)
    orb((0, 0, 0.422), (0.103, 0.103, 0.052), ray)
    for sign in (-1, 1):
        layer(("左" if sign < 0 else "右") + "校准器", (0.25 * sign, 0, 0.281))
        with align((sign * 0.385, 0, 0.173)):
            rod((0, 0, 0.041), 0.103, 0.355, carbon)
            band(0.128, 0.066, 0.17, 0.061, paint)
            band(0.119, 0.183, 0.087, 0.045, trim)
            orb((0, 0, 0.224), (0.074, 0.074, 0.041), ray if ii else lake)


def differential(paint, trim, ray, ii):
    for sign in (-1, 1):
        layer(("左" if sign < 0 else "右") + "差分波导", (0.22 * sign, 0, 0.059))
        with align((0.293 * sign, 0, 0.068)):
            orb((0, 0, -0.012), (0.253, 0.25, 0.318), steel)
            band(0.257, 0.106, 0.162, 0.069, paint)
            rod((0, 0, 0.265), 0.165, 0.31, carbon)
            faceplate(0.201, 0.317, 10, trim, ray)
            band(0.227, 0.431, 0.18, 0.07, trim)
            orb((0, 0, 0.435), (0.149, 0.149, 0.133), lake)
            layer(("左" if sign < 0 else "右") + "谐振片", (0.3 * sign, 0, 0.319))
            for i in range(4 if ii else 3):
                band(
                    0.252 - i * 0.018,
                    0.194 + 0.059 * i,
                    0.027,
                    0.071,
                    ray if i == 1 else silver,
                )
            band(0.22, 0.531, 0.022, 0.054, ray)


def stator(paint, trim, ray, ii):
    layer("线圈座", (0, 0, 0.137))
    turned(
        [
            (0.021, -0.301),
            (0.234, -0.276),
            (0.45, -0.096),
            (0.413, 0.111),
            (0.27, 0.159),
            (0.17, 0.031),
            (0.021, 0.003),
        ],
        steel,
        flutes=12,
        depth=0.02,
    )
    for i in range(3):
        z = 0.043 + i * 0.143
        r = 0.488 - 0.028 * i
        layer(f"极向电枢 {i + 1}", (0, 0, 0.075 + i * 0.154))
        band(r, z, 0.092, 0.223, navy)
        band(r + 0.012, z - 0.028, 0.024, 0.056, ray)
        for a, c, s in steps(5):
            band(
                r + 0.018,
                z + 0.023,
                0.071,
                0.18,
                paint if i != 1 else trim,
                start=a + i * 0.435,
                sweep=1.108,
            )
        band(r - 0.111, z + 0.073, 0.119, 0.124, trim)
        if ii:
            band(r - 0.092, z + 0.079, 0.02, 0.054, ray)
    layer("极化环", (0, 0, 0.598))
    band(0.364, 0.455, 0.143, 0.139, steel)
    faceplate(0.349, 0.519, 15, trim, ray)
    band(0.22, 0.48, 0.106, 0.023, ray)
    orb((0, 0, 0.319), (0.18, 0.18, 0.203), indigo)


def lattice(paint, trim, ray, ii):
    layer("矩阵芯", (0, 0, 0.169))
    orb((0, 0, 0.055), (0.428, 0.428, 0.372), navy)
    orb((0, 0, 0.087), (0.291, 0.291, 0.367), lake)
    band(0.446, 0.078, 0.098, 0.057, trim)
    n = 7 if ii else 5
    for j, (a, c, s) in enumerate(steps(n), 1):
        layer(f"相位窗 {j}", (0.186 * c, 0.186 * s, 0.302))
        turned(
            [
                (0.383, -0.032),
                (0.521, 0.071),
                (0.464, 0.223),
                (0.286, 0.41),
                (0.18, 0.455),
                (0.183, 0.357),
                (0.336, 0.146),
            ],
            paint,
            start=a,
            sweep=m.tau / n - 0.09,
            twist=0.38,
        )
        turned(
            [(0.366, 0.022), (0.491, 0.165), (0.253, 0.426), (0.206, 0.388)],
            ray,
            start=a + 0.11,
            sweep=0.076,
            twist=0.38,
            segments=5,
        )
    layer("干涉罩", (0, 0, 0.412))
    band(0.179, 0.457, 0.079, 0.044, trim)
    orb((0, 0, 0.425), (0.14, 0.14, 0.121), ray)
    faceplate(0.495, 0.028, 20, steel, ray)


def channel(k):
    n = k - 8335
    tint = (cobalt, copper, verdant, gilt, porcelain)[n]
    ray = (ice, sun, sage, lilac, ruby)[n]
    layer("陶瓷触头", (0, 0, -0.308))
    rod((0, 0, -0.334), 0.319, 0.156, steel)
    band(0.354, -0.391, 0.057, 0.046, bronze)
    faceplate(0.369, -0.285, 12, gilt, ray)
    layer("频率晶柱", (0, 0, 0.062))
    rod((0, 0, -0.031), 0.303, 0.594, indigo)
    for a, c, s in steps(8):
        band(0.331, -0.013, 0.408, 0.057, ray, start=a, sweep=0.389, twist=1.417)
    for i in range(n + 1):
        band(0.369, -0.19 + 0.063 * i, 0.034, 0.081, tint)
    layer("卡口护盖", (0, 0, 0.351))
    band(0.368, 0.245, 0.155, 0.122, tint)
    band(0.319, 0.327, 0.073, 0.179, steel)
    band(0.244, 0.37, 0.061, 0.074, ray)
    rod((0, 0, 0.327), 0.161, 0.121, navy)
    for a, _, _ in steps(n + 2):
        band(0.138, 0.403, 0.032, 0.082, silver, start=a, sweep=m.tau / (n + 2) - 0.288)


def emit(k):
    a = PRODUCTS[k - 5000]
    assert a["art"] == k
    if k >= 8335:
        channel(k)
        eye = (4.151, -5.083, 4.886)
    else:
        role = a["role"]
        ii = a["tier"] > 1
        trim = gilt if ii else steel
        paint, ray = {
            "dampen": (navy, ice),
            "illuminate": (porcelain, sun),
            "distort": (copper, lilac),
            "web": (cobalt, sage),
            "jammer": (silver, ice),
            "interdict": (porcelain, ruby),
        }[role]
        if k == 5362:
            paint, trim, ray = indigo, bronze, sun
        pedestal(paint, trim, ray)
        layer("俯仰支承", (0, 0, 0.043))
        for sign in (-1, 1):
            x = 0.349 * sign
            orb((x, 0, 0.103), (0.142, 0.207, 0.26), steel)
            rod((x, 0, 0.207), 0.185, 0.353, paint, (0, m.pi / 2, 0))
            rod((x * 1.53, 0, 0.207), 0.141, 0.032, trim, (0, m.pi / 2, 0))
            rod((x * 1.596, 0, 0.207), 0.091, 0.028, navy, (0, m.pi / 2, 0))
            rod((x * 1.651, 0, 0.207), 0.054, 0.026, ray, (0, m.pi / 2, 0))
        if role == "dampen":
            with align((0, 0, 0.28), 0.641):
                ceramic(paint, trim, ray, 0.674, 12 if ii else 8)
        elif role == "web":
            layer("展频托架", (0, 0, 0.192))
            rod((0, 0, 0.217), 0.401, 0.144, paint)
            for j, (a, c, s) in enumerate(steps(3, 0.228), 1):
                with align((0.329 * c, 0.329 * s, 0.29), 0.25):
                    ceramic(paint, trim, ray, 0.294, 8 if ii else 6, f" {j}")
        else:
            with align((0, 0, 0.268), 0.851):
                {
                    "illuminate": optical,
                    "distort": differential,
                    "jammer": lattice,
                    "interdict": stator,
                }[role](paint, trim, ray, ii)
        eye = (4.186, -6.322, 5.187)
    span = aperture(eye)
    export(k, eye, (5.2, -6.4, 4.1), base=10000, occlusion=harbor_shadows())
    render(k, eye, span)


if __name__ == "__main__":
    for color in bpy.data.materials:
        color.use_fake_user = True
    scene.cycles.samples = 48
    for code in map(
        int,
        sys.argv[sys.argv.index("--") + 2 :]
        or [*range(5350, 5363), *range(8335, 8340)],
    ):
        emit(code)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
