"""Starwake. Seven field projectors with independently removable emitter stacks."""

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
    faceplate,
    ice,
    pedestal,
    align,
    sage,
    lilac,
)
from ring_projector import ruby
from bench_cycles import mat

violet = mat("Cathode", (0.228, 0.115, 0.97), 0.3, 0.17, 3.0)
plasma = mat("Phosphor", (0.013, 0.58, 0.18), 0.43, 0.19, 2.31)


def vault(outer, z, a, b, tint, count=9):
    # A toroidal section with separate helical conductors.
    turned(
        [(outer + a * m.cos(t), z + b * m.sin(t)) for t, _, _ in steps(12)],
        tint,
        cuts=96,
    )
    for angle, _, _ in steps(count):
        turned(
            [
                (outer + (a + 0.018) * m.cos(t), z + (b + 0.016) * m.sin(t))
                for t, _, _ in steps(10)
            ],
            silver if tint != silver else steel,
            segments=4,
            start=angle,
            sweep=0.081,
            twist=0.91,
        )


def tide():
    layer("超导绕组", (0, 0, 0.057))
    rod((0, 0, 0.003), 0.46, 0.13, carbon)
    band(0.493, 0.063, 0.074, 0.067, copper)
    for angle, _, _ in steps(8):
        turned(
            [
                (0.275, 0.034),
                (0.452, 0.042),
                (0.493, 0.142),
                (0.382, 0.427),
                (0.223, 0.628),
                (0.169, 0.561),
                (0.284, 0.235),
            ],
            cobalt,
            segments=13,
            start=angle,
            sweep=0.743,
            twist=0.763,
        )
    layer("收集电极", (0, 0, 0.245), spin=0.26)
    vault(0.468, 0.248, 0.077, 0.087, copper, 14)
    band(0.472, 0.367, 0.045, 0.088, ice)
    vault(0.399, 0.425, 0.059, 0.056, steel, 10)
    layer("磁通汇流环", (0, 0, 0.516))
    rod((0, 0, 0.492), 0.153, 0.37, steel)
    band(0.27, 0.615, 0.141, 0.129, navy, flutes=18, depth=0.024)
    faceplate(0.289, 0.68, 16, silver, ice)
    orb((0, 0, 0.694), (0.205, 0.205, 0.075), ice)


def horizon():
    layer("内陀螺", (0, 0, 0.127), spin=-0.4)
    rod((0, 0, 0.201), 0.158, 0.54, steel)
    for z in (0.099, 0.227, 0.351):
        band(0.234, z, 0.066, 0.088, gilt)
        band(0.185, z + 0.054, 0.046, 0.056, sun)
    orb((0, 0, 0.447), (0.246, 0.246, 0.246), indigo)
    band(0.265, 0.448, 0.038, 0.047, sun)
    for i, pitch in enumerate((1.21, -1.08)):
        layer(
            "外陀螺" if i == 0 else "磁岛箍",
            (0, 0, 0.231 + i * 0.227),
            spin=(-1) ** i * 0.17,
        )
        with align((0, 0, 0.386), pitch):
            r = 0.607 - 0.152 * i
            band(r, 0, 0.149, 0.083, indigo if i else bronze, flutes=18, depth=0.013)
            band(r + 0.004, 0, 0.046, 0.021, sun)
            band(r - 0.066, 0, 0.089, 0.043, gilt)
            for a, _, _ in steps(6):
                band(
                    r + 0.032,
                    0,
                    0.194,
                    0.067,
                    steel if not i else silver,
                    start=a,
                    sweep=0.132,
                    segments=4,
                )
    layer("扭矩传动", (0, 0, -0.072))
    for side in (-1, 1):
        with align((0.57 * side, 0, 0)):
            rod((0, 0, 0.168), 0.103, 0.394, steel)
            orb((0, 0, 0.367), (0.169, 0.169, 0.169), indigo)
            rod((side * 0.143, 0, 0.37), 0.103, 0.108, bronze, (0, m.pi / 2, 0))


def lantern():
    layer("集束光井", (0, 0, 0.143))
    turned(
        [
            (0.1, -0.06),
            (0.407, -0.06),
            (0.505, 0.19),
            (0.424, 0.441),
            (0.376, 0.531),
            (0.32, 0.52),
            (0.23, 0.176),
            (0.076, 0.153),
        ],
        porcelain,
        cuts=96,
        depth=0.025,
        flutes=12,
    )
    faceplate(0.509, 0.223, 24, gilt, sun)
    band(0.422, 0.49, 0.089, 0.066, gilt)
    layer("复合透镜", (0, 0, 0.377))
    orb((0, 0, 0.499), (0.359, 0.359, 0.183), navy)
    band(0.336, 0.566, 0.041, 0.028, sun)
    band(0.216, 0.639, 0.019, 0.022, gilt)
    orb((0, 0, 0.662), (0.124, 0.124, 0.065), sun)
    layer("取景测角镜", (0, 0, 0.631), spin=0.12)
    for a, c, s in steps(6):
        with align((0.489 * c, 0.489 * s, 0.339)):
            rod((0, 0, 0), 0.09, 0.441, steel)
            rod((0, 0, 0.116), 0.107, 0.236, porcelain)
            band(0.094, 0.242, 0.041, 0.033, gilt)
            orb((0, 0, 0.255), (0.064, 0.064, 0.038), sun)


def lattice():
    layer("下波导", (0, 0, 0.091))
    rod((0, 0, 0.07), 0.414, 0.229, navy)
    for j in range(3):
        layer(f"陶瓷谐振阵列 {j + 1}", (0, 0, 0.131 + 0.177 * j), spin=0.2 * (-1) ** j)
        with align((0, 0, 0.223 + 0.174 * j)):
            r = 0.639 - 0.074 * j
            band(r - 0.086, 0, 0.089, 0.197, cobalt)
            band(r - 0.013, 0.017, 0.031, 0.043, plasma)
            rod((0, 0, 0), 0.141, 0.198, silver)
            for a, c, s in steps(9, 0.235 * j):
                band(r, 0.014, 0.135, 0.104, sage, segments=10, start=a, sweep=0.611)
                band(
                    r - 0.213,
                    -0.006,
                    0.08,
                    r - 0.322,
                    steel,
                    segments=6,
                    start=a,
                    sweep=0.266,
                    twist=0.58,
                )
                rod((c * 0.187, s * 0.187, 0.008), 0.041, 0.144, ice, n=16)
    layer("节点面板", (0, 0, 0.756))
    vault(0.16, 0.683, 0.067, 0.053, steel)
    orb((0, 0, 0.701), (0.109, 0.109, 0.077), plasma)


def split():
    layer("双联鞍座", (0, 0, 0.168))
    orb((0, 0, 0.169), (0.62, 0.348, 0.28), steel)
    for side in (-1, 1):
        layer("调频管" if side < 0 else "调幅管", (side * 0.238, 0, 0.389))
        with align((side * 0.33, -0.014, 0.268), 0.643):
            rod((0, 0, 0.025), 0.246, 0.554, carbon)
            for u in range(6):
                band(
                    0.31 - 0.024 * u,
                    -0.107 + 0.086 * u,
                    0.058,
                    0.082,
                    copper if u % 2 else lilac,
                )
            band(0.269, 0.278, 0.14, 0.067, bronze)
            faceplate(0.268, 0.333, 12, copper, violet)
            layer(("左" if side < 0 else "右") + "驻波隔离栅", (side * 0.297, 0, 0.651))
            rod((0, 0, 0.326), 0.177, 0.109, indigo)
            band(0.174, 0.399, 0.055, 0.066, violet)
            orb((0, 0, 0.427), (0.081, 0.081, 0.079), silver)


def shroud():
    layer("滤波碗", (0, 0, 0.133))
    turned(
        [
            (0.067, -0.043),
            (0.22, -0.043),
            (0.436, 0.172),
            (0.623, 0.47),
            (0.581, 0.503),
            (0.401, 0.293),
            (0.141, 0.224),
            (0.067, 0.152),
        ],
        indigo,
        flutes=16,
        depth=0.029,
        cuts=128,
    )
    band(0.579, 0.414, 0.05, 0.077, violet)
    layer("消隐遮罩", (0, 0, 0.33), spin=0.156)
    for a, _, _ in steps(12):
        turned(
            [
                (0.213, 0.215),
                (0.406, 0.26),
                (0.657, 0.472),
                (0.65, 0.521),
                (0.55, 0.538),
                (0.387, 0.469),
                (0.188, 0.274),
            ],
            silver,
            start=a,
            sweep=0.486,
            segments=10,
            twist=1.11,
        )
    layer("衍射镜", (0, 0, 0.571))
    band(0.365, 0.487, 0.04, 0.032, lilac)
    for i in range(3):
        band(
            0.292 - 0.071 * i,
            0.44 - i * 0.08,
            0.089,
            0.052,
            violet if i == 1 else steel,
        )
    rod((0, 0, 0.431), 0.062, 0.47, steel)
    orb((0, 0, 0.651), (0.136, 0.136, 0.073), violet)


def octave():
    layer("稳定基座", (0, 0, 0.111))
    rod((0, 0, 0.049), 0.53, 0.206, indigo)
    vault(0.494, 0.152, 0.078, 0.073, bronze)
    layer("阻塞谱窗", (0, 0, 0.314))
    orb((0, 0, 0.192), (0.512, 0.512, 0.537), carbon)
    for a, _, _ in steps(8):
        turned(
            [
                (0.481, 0.193),
                (0.554, 0.205),
                (0.532, 0.41),
                (0.449, 0.552),
                (0.243, 0.719),
                (0.204, 0.65),
                (0.342, 0.454),
            ],
            bronze,
            segments=11,
            start=a,
            sweep=0.464,
            twist=0.53,
        )
        turned(
            [
                (0.456, 0.217),
                (0.518, 0.233),
                (0.49, 0.421),
                (0.374, 0.57),
                (0.217, 0.688),
                (0.183, 0.612),
            ],
            ruby,
            segments=6,
            start=a + 0.507,
            sweep=0.122,
            twist=0.53,
        )
    layer("校频回路", (0, 0, 0.501), spin=-0.23)
    band(0.553, 0.373, 0.081, 0.054, indigo)
    faceplate(0.544, 0.365, 16, silver, ruby)
    band(0.285, 0.698, 0.093, 0.113, steel)
    orb((0, 0, 0.723), (0.169, 0.169, 0.072), ruby)


if __name__ == "__main__":
    for color in bpy.data.materials:
        color.use_fake_user = True
    scene.cycles.samples = 48
    recipes = [
        (tide, cobalt, copper, ice),
        (horizon, indigo, gilt, sun),
        (lantern, porcelain, gilt, sun),
        (lattice, sage, silver, plasma),
        (split, lilac, bronze, violet),
        (shroud, indigo, silver, violet),
        (octave, steel, bronze, ruby),
    ]
    for k in map(int, sys.argv[sys.argv.index("--") + 2 :] or range(5363, 5370)):
        assert PRODUCTS[k - 5000]["art"] == k
        recipe, base, guard, signal = recipes[k - 5363]
        pedestal(base, guard, signal)
        recipe()
        eye = (3.168, -6.048, 4.597)
        span = aperture(eye)
        export(k, eye, (5.4, -6.3, 4.26), base=10000, occlusion=harbor_shadows())
        render(k, eye, span)
        bpy.data.orphans_purge(
            do_local_ids=True, do_linked_ids=False, do_recursive=True
        )
