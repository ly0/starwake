"""Blender bind meshes for the bridge. Metres, Y up, gaze along -Z.

The meshes are built in their rest pose so the same objects can populate
the Cycles diffuse bake. Segment labels survive the indexed casting export.
The articulation, gaze targets and two-link solves live in watchcrew.js.
"""

import math

import castings as c
from castings import Vector, Matrix, plate, pipe, rail, signs

navy, cloth, graphite, seal = 0x35455C, 0x46566A, 0x283343, 0x151C24
cuff, ivory, nickel, brass = 0x677984, 0xCBC8AE, 0x90A2AF, 0xAE844E
visor, rubber, trim, copper = 0x172836, 0x131820, 0xE8AF65, 0xCC713D
ice, amber, milk = 0x75D4EF, 0xFFB762, 0xDBF4FF
weave, pad, metal, glass, glove, stripe, jacket, display, skin, hair = range(1, 11)


def detail(joint=0, finish=0, glow=0, fine=False):
    # Bits 0..2 are the existing emission channel. The spare word holds
    # joint (5 bits), finish (4 bits) and a near-detail mask.
    assert 0 <= joint < 32 and 0 <= finish < 16 and 0 <= glow <= 4
    return glow | (joint << 3) | (finish << 8) | (int(fine) << 12)


def move(first, center, pitch=0, yaw=0, roll=0):
    transform = (
        Matrix.Translation(center)
        @ Matrix.Rotation(yaw, 4, "Y")
        @ Matrix.Rotation(pitch, 4, "X")
        @ Matrix.Rotation(roll, 4, "Z")
    )
    c.bm.verts.ensure_lookup_table()
    for i in range(first, len(c.bm.verts)):
        vert = c.bm.verts[i]
        vert.co = transform @ vert.co


def sweep(rings, paint, tag):
    count = len(rings[0])
    end = (len(rings) - 1) * count
    surfaces = [list(reversed(range(count))), list(range(end, end + count))]
    for i in range(len(rings) - 1):
        for j in range(count):
            a, b = i * count + j, i * count + (j + 1) % count
            surfaces.append([a, b, b + count, a + count])
    c.skin([v for ring in rings for v in ring], surfaces, paint, mode=tag)
    c.bm.faces.ensure_lookup_table()
    for i in range(len(c.bm.faces) - len(surfaces) + 2, len(c.bm.faces)):
        c.bm.faces[i].smooth = True


def loft(rows, paint, tag, sides=16):
    angles = [j * math.tau / sides for j in range(sides)]
    sweep(
        [[(x + w * math.cos(a), y, z - d * math.sin(a)) for a in angles] for x, y, z, w, d in rows],
        paint,
        tag,
    )


def bulb(pos, size, paint, mode, n=12):
    x, y, z = pos
    w, h, d = size
    loft(
        [
            (x, y + h * t, z, w * math.sqrt(1 - t * t), d * math.sqrt(1 - t * t))
            for t in (-0.98, -0.81, -0.43, 0.05, 0.48, 0.82, 0.98)
        ],
        paint,
        mode,
        n,
    )


def sleeve(a, b, profile, paint, mode, n=12):
    start = Vector(a)
    length = Vector(b) - start
    axis = length.normalized()
    u = Vector((1, 0, 0)).cross(axis).normalized()
    v = axis.cross(u)
    angles = [i * math.tau / n for i in range(n)]
    sweep(
        [
            [start + length * t + u * (r * math.cos(k)) + v * (r * math.sin(k)) for k in angles]
            for t, r in profile
        ],
        paint,
        mode,
    )


def radio(open_face):
    x = 0.087 if open_face else 0.102
    for s in signs:

        def disc(left, right, diameter, color, material, lit=0, fine=False):
            rail(
                (s * (x + left), 0.14, 0.006),
                (s * (x + right), 0.14, 0.006),
                diameter,
                color,
                mode=detail(3, material, lit, fine),
                n=16,
            )

        disc(-0.014, 0.01, 0.102, rubber, pad)
        disc(0.008, 0.019, 0.092, cuff, metal)
        disc(0.018, 0.027, 0.081, graphite, metal)
        disc(0.026, 0.029, 0.058, nickel, metal, fine=True)
        disc(0.027, 0.031, 0.05, seal, pad)
        disc(0.03, 0.032, 0.027, brass, metal, fine=True)
        disc(0.031, 0.034, 0.014, amber if open_face else ice, metal, 2)
        for j in range(3):
            plate(
                s * (x + 0.03),
                0.132 + j * 0.008,
                0.03,
                0.008,
                0.004,
                0.014,
                brass,
                0.001,
                mode=detail(3, metal, fine=True),
            )
        pipe(
            [
                (s * (x + 0.015), 0.153, 0.01),
                (s * (x + 0.014), 0.213, 0.007),
                (s * 0.072, 0.26, 0.016),
                (s * 0.042, 0.273, 0.019),
                (0, 0.276, 0.021),
            ],
            0.014,
            graphite,
            mode=detail(3, pad),
        )
        pipe(
            [
                (s * (x + 0.015), 0.138, 0.035),
                (s * (x + 0.019), 0.106, 0.054),
                (s * 0.081, 0.057, 0.072),
                (s * 0.047, 0.009, 0.057),
            ],
            0.008,
            rubber,
            mode=detail(3, pad, fine=True),
        )
    pipe(
        [(0.109, 0.136, -0.009), (0.127, 0.115, -0.047), (0.103, 0.091, -0.104), (0.045, 0.086, -0.144)],
        0.007,
        nickel,
        mode=detail(3, metal),
    )
    bulb((0.037, 0.085, -0.144), (0.021, 0.01, 0.011), rubber, detail(3, pad), 8)


def helmet():
    loft(
        [
            (0, 0.035, -0.022, 0.071, 0.085),
            (0, 0.073, -0.025, 0.097, 0.106),
            (0, 0.152, -0.005, 0.111, 0.122),
            (0, 0.206, 0.005, 0.103, 0.113),
            (0, 0.246, 0.007, 0.08, 0.091),
            (0, 0.268, 0.009, 0.051, 0.061),
            (0, 0.276, 0.008, 0.025, 0.031),
        ],
        navy,
        detail(3, jacket),
        24,
    )
    # Continuous panoramic visor with a recessed brow gasket.
    loft(
        [
            (0, 0.087, -0.041, 0.093, 0.105),
            (0, 0.119, -0.044, 0.107, 0.11),
            (0, 0.171, -0.034, 0.111, 0.119),
            (0, 0.192, -0.018, 0.105, 0.116),
        ],
        visor,
        detail(3, glass),
        28,
    )
    loft(
        [
            (0, 0.185, -0.017, 0.114, 0.127),
            (0, 0.197, -0.013, 0.113, 0.128),
            (0, 0.203, -0.011, 0.107, 0.119),
        ],
        nickel,
        detail(3, metal),
        24,
    )
    for s in signs:
        for j in range(5):
            pipe(
                [
                    (s * (0.078 - j * 0.004), 0.177, 0.072 + j * 0.006),
                    (s * (0.079 - j * 0.004), 0.161, 0.093 + j * 0.006),
                    (s * (0.067 - j * 0.004), 0.106, 0.092 + j * 0.003),
                ],
                0.007,
                seal,
                mode=detail(3, pad, fine=True),
            )
        pipe(
            [
                (s * 0.019, 0.039, -0.11),
                (s * 0.055, 0.063, -0.125),
                (s * 0.094, 0.088, -0.06),
                (s * 0.1, 0.115, -0.009),
            ],
            0.021,
            graphite,
            mode=detail(3, metal),
        )
        pipe(
            [
                (s * 0.032, 0.199, -0.119),
                (s * 0.037, 0.241, -0.068),
                (s * 0.04, 0.268, 0.007),
                (s * 0.041, 0.25, 0.077),
                (s * 0.038, 0.197, 0.119),
            ],
            0.009,
            cuff,
            mode=detail(3, stripe, fine=True),
        )
        plate(s * 0.057, 0.122, 0.097, 0.045, 0.086, 0.021, navy, 0.011, mode=detail(3, pad))
    plate(0, 0.134, 0.114, 0.115, 0.079, 0.024, graphite, 0.014, 0.004, detail(3, metal))
    for i in range(4):
        plate(0, 0.128 + i * 0.009, 0.127, 0.083, 0.005, 0.006, cuff, mode=detail(3, metal, fine=True))
    plate(0, 0.107, 0.127, 0.066, 0.005, 0.007, ice, mode=detail(3, metal, 2))


def face(tied):
    # Jaw, mouth, nose, brow ridge, temples and cranium. The forward
    # sectors get a narrower nasal ridge and paired cheek/eye sockets.
    rings = []
    for y, z, w, d, nose, socket in [
        (0.025, -0.056, 0.027, 0.037, 0, 0),
        (0.039, -0.044, 0.048, 0.055, 0.006, 0),
        (0.052, -0.036, 0.057, 0.065, 0.006, 0),
        (0.07, -0.027, 0.064, 0.079, 0.003, 0),
        (0.082, -0.02, 0.069, 0.085, 0.004, 0),
        (0.096, -0.018, 0.072, 0.086, 0.012, 0),
        (0.104, -0.014, 0.076, 0.092, 0.024, 0),
        (0.118, -0.012, 0.079, 0.094, 0.018, 0.003),
        (0.136, -0.009, 0.081, 0.093, 0.013, 0.012),
        (0.146, -0.006, 0.082, 0.093, 0.01, 0.011),
        (0.16, -0.005, 0.084, 0.1, 0.007, 0),
        (0.181, -0.001, 0.086, 0.103, 0, 0),
        (0.213, 0.002, 0.076, 0.094, 0, 0),
        (0.24, 0.008, 0.048, 0.066, 0, 0),
        (0.247, 0.008, 0.019, 0.038, 0, 0),
    ]:
        strip = []
        for j in range(48):
            a = j * math.tau / 48
            ca, sa = math.cos(a), math.sin(a)
            ridge = nose * math.exp(-45 * ca * ca)
            eye = socket * math.exp(-31 * (abs(ca) - 0.39) ** 2)
            strip.append((w * ca, y, z - d * sa + (eye - ridge) * max(0, sa)))
        rings.append(strip)
    sweep(rings, 0xBD8361, detail(3, skin))
    for s in signs:
        bulb((s * 0.079, 0.12, 0.003), (0.014, 0.031, 0.018), 0xB67958, detail(3, skin), 10)
        # The tinted wraparound lenses follow the brow.
        start = len(c.bm.verts)
        plate(0, 0, 0, 0.073, 0.039, 0.012, visor, 0.013, 0.003, detail(3, glass))
        plate(0, 0.019, 0, 0.079, 0.005, 0.013, graphite, 0.002, mode=detail(3, metal))
        move(start, (s * 0.042, 0.14, -0.1), yaw=-s * 0.38)
        pipe(
            [(s * 0.072, 0.143, -0.087), (s * 0.083, 0.145, -0.063), (s * 0.085, 0.145, 0.005)],
            0.005,
            graphite,
            mode=detail(3, metal, fine=True),
        )
    plate(0, 0.146, -0.113, 0.02, 0.005, 0.008, graphite, mode=detail(3, metal))
    pipe(
        [(-0.021, 0.074, -0.103), (0, 0.072, -0.11), (0.021, 0.074, -0.103)],
        0.0035,
        0x61382D,
        n=6,
        mode=detail(3, skin, fine=True),
    )
    # The cut follows the occipital bone and opens at the temples.
    # Short locks blend into the nape below the ear cups.
    rings = []
    for t, w, d, z in [
        (0, 0.075, 0.077, -0.006),
        (0.056, 0.081, 0.088, -0.004),
        (0.19, 0.087, 0.105, -0.003),
        (0.38, 0.092, 0.115, -0.005),
        (0.56, 0.089, 0.113, -0.002),
        (0.74, 0.078, 0.099, 0.004),
        (0.882, 0.061, 0.071, 0.008),
        (0.968, 0.037, 0.048, 0.009),
        (1, 0.012, 0.021, 0.01),
    ]:
        strip = []
        for i in range(48):
            a = math.tau * i / 48
            ca, sa = math.cos(a), math.sin(a)
            crown = max(0, sa) ** 3
            low = 0.119 + 0.036 * sa + 0.04 * crown + 0.004 * math.cos(9 * a)
            volume = 0.0017 * math.sin(a * 17 + t * 3) + 0.0024 * math.cos(a * 11 + t * 4)
            strip.append(
                (
                    ca * (w + volume) + 0.012 * t * t,
                    low + (0.261 - low) * t + 0.002 * math.sin(a * 7) * t,
                    z - (d + volume) * sa - 0.028 * crown * (1 - t) ** 4,
                )
            )
        rings.append(strip)
    sweep(rings, 0x302622, detail(3, hair))
    if tied:
        bulb((0.003, 0.183, 0.109), (0.065, 0.061, 0.067), 0x2D241E, detail(3, hair), 16)
        for j in range(6):
            x = -0.046 + 0.017 * j
            pipe(
                [
                    (x, 0.201, 0.124),
                    (x + 0.002, 0.219, 0.147),
                    (x + 0.012, 0.19, 0.164),
                    (x + 0.009, 0.163, 0.158),
                    (x, 0.137, 0.123),
                ],
                0.011,
                0x453428 if j % 2 else 0x35281D,
                n=6,
                mode=detail(3, hair, fine=True),
            )
        rail((0, 0.181, 0.089), (0, 0.181, 0.108), 0.138, graphite, n=16, mode=detail(3, pad))
        rail((0, 0.181, 0.101), (0, 0.181, 0.104), 0.141, brass, n=16, mode=detail(3, metal))
    for k in range(0, 48):
        path = []
        for i, ring in enumerate(rings[1:8]):
            a = (k + 0.37 * i + 0.12 * math.sin(2.3 * k)) % 48
            left = Vector(ring[int(a)])
            right = Vector(ring[(int(a) + 1) % 48])
            path.append(left.lerp(right, a % 1))
        pipe(
            path,
            0.004 if k % 3 else 0.0055,
            (0x463127, 0x27201E, 0x382D28, 0x37271B)[k % 4],
            n=5,
            mode=detail(3, hair, fine=True),
        )


def headset():
    for name in ("headset", "comms", "commsTie"):
        open_face = name != "headset"
        loft(
            [(0, -0.05, 0.003, 0.073, 0.071), (0, 0.015, 0, 0.059, 0.064), (0, 0.098, -0.005, 0.068, 0.074)],
            seal,
            detail(3, pad),
        )
        if open_face:
            face(name == "commsTie")
        else:
            helmet()
        radio(open_face)
        c.finish(name)


def gauntlet(s, wrist, bone):
    x, y, z = wrist
    bulb((x, y, z), (0.043, 0.039, 0.04), seal, detail(bone, glove))
    bulb((x, y + 0.002, z - 0.053), (0.048, 0.028, 0.065), graphite, detail(bone, glove))
    plate(x, y + 0.027, z - 0.052, 0.067, 0.01, 0.058, cuff, 0.004, 0.002, detail(bone, pad, fine=True))
    pipe(
        [
            (x - s * 0.027, y, z - 0.026),
            (x - s * 0.058, y - 0.007, z - 0.059),
            (x - s * 0.061, y - 0.019, z - 0.088),
        ],
        0.029,
        seal,
        mode=detail(bone, glove),
    )
    for i, length in enumerate((0.068, 0.078, 0.069, 0.048)):
        a = x + s * (i - 1.5) * 0.021
        path = [
            (a, y, z - 0.084),
            (a, y + 0.002, z - 0.084 - length * 0.48),
            (a + 0.002 * s, y - 0.007, z - 0.084 - length * 0.81),
            (a + 0.002 * s, y - 0.014, z - 0.084 - length),
        ]
        pipe(path, 0.021 if i != 3 else 0.018, rubber, mode=detail(bone + 1, glove))
        bulb(path[1], (0.011, 0.012, 0.015), navy, detail(bone + 1, pad, fine=True), 8)
        bulb(path[3], (0.01, 0.011, 0.012), seal, detail(bone + 1, glove, fine=True), 8)


def arm(s, y, coat, rank):
    bone = 5 if s < 0 else 12
    shoulder = (s * 0.208, y + 0.458, -0.047)
    elbow = (s * 0.267, y + 0.198, -0.114)
    wrist = (s * 0.227, y + 0.28, -0.367)
    bulb(shoulder, (0.087, 0.076, 0.092), coat, detail(bone, jacket))
    sleeve(
        shoulder,
        elbow,
        [
            (-0.14, 0.071),
            (0.045, 0.093),
            (0.19, 0.09),
            (0.32, 0.08),
            (0.48, 0.069),
            (0.62, 0.067),
            (0.71, 0.059),
            (0.76, 0.063),
            (0.85, 0.058),
            (0.9, 0.064),
            (1.04, 0.053),
        ],
        coat,
        detail(bone, weave),
    )
    sleeve(
        shoulder,
        elbow,
        [(0.01, 0.091), (0.1, 0.096), (0.23, 0.092), (0.34, 0.084)],
        graphite,
        detail(bone, pad),
    )
    sleeve(shoulder, elbow, [(0.31, 0.089), (0.38, 0.084)], rank, detail(bone, stripe))
    sleeve(shoulder, elbow, [(0.4, 0.082), (0.42, 0.081)], ivory, detail(bone, stripe, fine=True))
    # Shoulder unit, service bars and the flight suit's reinforced elbows.
    start = len(c.bm.verts)
    plate(0, 0, 0, 0.013, 0.084, 0.082, navy, 0.006, 0.003, detail(bone, pad))
    for j in range(3):
        plate(
            s * 0.008,
            0.021 - j * 0.014,
            0,
            0.005,
            0.007,
            0.044 if j < 2 else 0.02,
            rank,
            mode=detail(bone, stripe, fine=True),
        )
    move(start, (s * 0.311, y + 0.344, -0.074), roll=s * 0.218)
    low = bone + 1
    bulb(elbow, (0.064, 0.064, 0.065), graphite, detail(low, pad))
    for j in range(3):
        a = 0.65 + j * 0.095
        sleeve(
            shoulder,
            elbow,
            [(a, 0.064), (a + 0.041, 0.069), (a + 0.058, 0.063)],
            coat,
            detail(bone, weave, fine=True),
            12,
        )
    for j in range(2):
        a = 0.24 + j * 0.089
        sleeve(
            elbow,
            wrist,
            [(a, 0.059), (a + 0.037, 0.064), (a + 0.059, 0.059)],
            coat,
            detail(low, weave, fine=True),
            10,
        )
    sleeve(
        elbow,
        wrist,
        [
            (-0.08, 0.055),
            (0.086, 0.065),
            (0.149, 0.059),
            (0.21, 0.062),
            (0.28, 0.06),
            (0.36, 0.057),
            (0.43, 0.058),
            (0.55, 0.049),
            (0.58, 0.052),
            (0.74, 0.045),
            (0.84, 0.043),
            (1, 0.037),
        ],
        coat,
        detail(low, weave),
    )
    sleeve(
        elbow, wrist, [(0.57, 0.055), (0.62, 0.056), (0.79, 0.052), (0.88, 0.045)], graphite, detail(low, pad)
    )
    sleeve(elbow, wrist, [(0.82, 0.052), (0.92, 0.047)], cuff, detail(low, metal))
    sleeve(elbow, wrist, [(0.91, 0.048), (0.94, 0.048)], rank, detail(low, stripe))
    a = Vector(elbow).lerp(Vector(wrist), 0.72)
    plate(a.x, a.y + 0.047, a.z, 0.049, 0.021, 0.058, seal, 0.008, 0.003, detail(low, pad, fine=True))
    plate(a.x, a.y + 0.058, a.z, 0.038, 0.003, 0.044, ice, mode=detail(low, display, 4, True))
    gauntlet(s, wrist, bone + 2)


def leg(s, y, standing):
    bone = 9 if s < 0 else 16
    hip = (s * 0.095, y - 0.02, 0)
    knee = (s * 0.124, 0.533, -0.05) if standing else (s * 0.135, 0.444, -0.356)
    foot = (s * 0.157, 0.102, s * 0.073) if standing else (s * 0.14, 0.102, -0.46)
    sleeve(
        hip,
        knee,
        [
            (-0.068, 0.09),
            (0.035, 0.098),
            (0.21, 0.102),
            (0.51, 0.088),
            (0.75, 0.078),
            (0.79, 0.082),
            (0.91, 0.067),
            (0.98, 0.072),
            (1.05, 0.062),
        ],
        navy,
        detail(bone, weave),
    )
    start = len(c.bm.verts)
    plate(0, 0, 0, 0.049, 0.171, 0.136, graphite, 0.019, 0.005, detail(bone, pad))
    plate(s * 0.024, 0.048, 0, 0.02, 0.059, 0.15, cloth, 0.009, 0.004, detail(bone, pad))
    plate(s * 0.037, 0.025, 0, 0.008, 0.028, 0.024, nickel, 0.003, mode=detail(bone, metal, fine=True))
    move(
        start,
        Vector(hip).lerp(Vector(knee), 0.42) + Vector((s * 0.085, 0, 0)),
        pitch=0.11 if standing else 1.34,
    )
    low = bone + 1
    bulb(knee, (0.079, 0.089, 0.079), navy, detail(low, pad))
    bulb((knee[0], knee[1], knee[2] - 0.049), (0.071, 0.091, 0.043), graphite, detail(low, pad))
    for i in range(3):
        a = 0.72 + i * 0.082
        sleeve(
            hip,
            knee,
            [(a, 0.075), (a + 0.023, 0.083), (a + 0.046, 0.074)],
            navy,
            detail(bone, weave, fine=True),
            12,
        )
    sleeve(
        knee,
        foot,
        [
            (-0.1, 0.068),
            (0.067, 0.075),
            (0.23, 0.073),
            (0.34, 0.08),
            (0.44, 0.067),
            (0.5, 0.071),
            (0.63, 0.056),
            (0.68, 0.062),
            (0.99, 0.054),
        ],
        navy,
        detail(low, weave),
    )
    sleeve(knee, foot, [(0.48, 0.069), (0.53, 0.072), (0.82, 0.061), (1.07, 0.061)], seal, detail(low, glove))
    sleeve(knee, foot, [(0.5, 0.075), (0.555, 0.075)], cuff, detail(low, pad))
    for i in range(2):
        sleeve(
            knee,
            foot,
            [(0.78 + i * 0.095, 0.066), (0.83 + i * 0.095, 0.065)],
            graphite,
            detail(low, pad, fine=True),
        )
    x, _, z = foot
    boot = bone + 2
    loft(
        [
            (x, 0.014, z - 0.048, 0.072, 0.147),
            (x, 0.045, z - 0.048, 0.074, 0.146),
            (x, 0.064, z - 0.044, 0.072, 0.14),
            (x, 0.086, z - 0.036, 0.066, 0.115),
            (x, 0.118, z - 0.012, 0.06, 0.081),
            (x, 0.147, z, 0.058, 0.062),
        ],
        graphite,
        detail(boot, glove),
        12,
    )
    loft(
        [
            (x, 0, z - 0.05, 0.068, 0.146),
            (x, 0.009, z - 0.05, 0.077, 0.152),
            (x, 0.035, z - 0.05, 0.077, 0.152),
        ],
        rubber,
        detail(boot, glove),
        12,
    )
    for j in range(3):
        plate(
            x,
            0.086 + j * 0.014,
            z - 0.113 + j * 0.021,
            0.095,
            0.009,
            0.01,
            cuff,
            mode=detail(boot, pad, fine=True),
        )


def slate(y):
    b = 4
    first = len(c.bm.verts)
    plate(0, 0, 0, 0.438, 0.262, 0.021, graphite, 0.022, 0.005, detail(b, pad))
    plate(0, 0, -0.011, 0.38, 0.236, 0.01, cuff, 0.017, 0.003, detail(b, metal))
    plate(0, 0.032, -0.018, 0.084, 0.005, 0.005, amber, mode=detail(b, metal, 2))
    plate(0, -0.008, -0.018, 0.091, 0.059, 0.006, navy, 0.003, mode=detail(b, pad))
    plate(0, 0, 0.011, 0.404, 0.242, 0.004, rubber, 0.009, mode=detail(b, pad))
    plate(0, 0, 0.014, 0.38, 0.217, 0.003, ice, 0.005, mode=detail(b, display, 4))
    for s in signs:
        plate(s * 0.21, 0, 0.002, 0.029, 0.208, 0.031, seal, 0.006, 0.003, detail(b, glove))
        for j in range(4):
            plate(
                s * 0.211,
                0.052 - 0.029 * j,
                0.018,
                0.012,
                0.016,
                0.004,
                (brass, ivory, ice, cuff)[j],
                mode=detail(b, metal, 3 if j == 1 else 0, True),
            )
    move(first, (0, y + 0.34, -0.52), pitch=-0.9)


def crew(standing):
    y = 1.02 if standing else 0.551
    coat = cloth if standing else navy
    rank = trim if standing else copper
    bulb((0, y - 0.012, 0), (0.181, 0.101, 0.107), navy, detail(1, weave), 16)
    loft(
        [
            (0, y + 0.007, 0, 0.166, 0.106),
            (0, y + 0.043, -0.005, 0.174, 0.111),
            (0, y + 0.092, -0.012, 0.161, 0.106),
            (0, y + 0.15, -0.017, 0.145, 0.103),
            (0, y + 0.188, -0.016, 0.163, 0.109),
            (0, y + 0.196, -0.017, 0.158, 0.105),
            (0, y + 0.223, -0.022, 0.167, 0.11),
            (0, y + 0.306, -0.027, 0.185, 0.118),
            (0, y + 0.38, -0.036, 0.203, 0.131),
            (0, y + 0.467, -0.043, 0.216, 0.114),
            (0, y + 0.49, -0.043, 0.206, 0.103),
            (0, y + 0.521, -0.051, 0.116, 0.094),
            (0, y + 0.534, -0.055, 0.081, 0.069),
        ],
        coat,
        detail(2, jacket),
        24,
    )
    # Cut the flying jacket over the trouser waistband. Shaped seat,
    # side gussets and stitched back yoke keep the seams closed in a lean.
    loft(
        [
            (0, y - 0.074, -0.003, 0.165, 0.103),
            (0, y - 0.022, 0.003, 0.192, 0.116),
            (0, y + 0.032, 0, 0.181, 0.115),
            (0, y + 0.083, -0.002, 0.168, 0.114),
        ],
        navy,
        detail(1, weave),
        20,
    )
    for s in signs:
        pipe(
            [(s * 0.153, y + 0.014, 0.062), (s * 0.168, y - 0.006, 0.056), (s * 0.168, y - 0.049, 0.032)],
            0.009,
            cuff,
            mode=detail(1, pad, fine=True),
        )
        for j in range(2):
            pipe(
                [
                    (s * 0.147, y + 0.45 - j * 0.019, 0.048),
                    (s * 0.125, y + 0.432 - j * 0.021, 0.068),
                    (s * 0.08, y + 0.418 - j * 0.016, 0.084),
                    (s * 0.046, y + 0.412 - j * 0.016, 0.089),
                ],
                0.006,
                brass if j == 0 else graphite,
                mode=detail(2, stripe, fine=True),
            )
        # Quilted shoulder, radio cable, woven side closure.
        pipe(
            [
                (s * 0.101, y + 0.388, 0.077),
                (s * 0.157, y + 0.355, 0.052),
                (s * 0.186, y + 0.298, -0.014),
                (s * 0.153, y + 0.257, -0.068),
                (s * 0.112, y + 0.251, -0.108),
            ],
            0.016,
            graphite,
            mode=detail(2, pad),
        )
        pipe(
            [
                (s * 0.054, y + 0.448, 0.111),
                (s * 0.081, y + 0.493, 0.051),
                (s * 0.106, y + 0.498, 0.025),
                (s * 0.121, y + 0.505, -0.023),
                (s * 0.134, y + 0.497, -0.112),
                (s * 0.122, y + 0.421, -0.144),
            ],
            0.012,
            seal,
            mode=detail(2, pad, fine=True),
        )
        plate(s * 0.074, y + 0.226, 0.119, 0.039, 0.077, 0.038, cuff, 0.011, 0.004, detail(2, metal))
        plate(s * 0.074, y + 0.216, 0.139, 0.022, 0.012, 0.006, rubber, mode=detail(2, pad, fine=True))
        for j in range(4):
            z = 0.083 - 0.018 * j
            pipe(
                [
                    (s * 0.103, y + 0.154 + 0.012 * j, z),
                    (s * 0.143, y + 0.151 + 0.014 * j, 0.021),
                    (s * 0.151, y + 0.158 + 0.016 * j, -0.019),
                ],
                0.007,
                navy,
                mode=detail(2, jacket, fine=True),
            )
    # Floating neck seal seats inside a rolled collar, with the head moving
    # as a unit above it. A rigid life-support spine protects the wiring.
    loft(
        [
            (0, y + h, -0.055, w, d)
            for h, w, d in [
                (0.496, 0.115, 0.096),
                (0.527, 0.116, 0.102),
                (0.552, 0.104, 0.096),
                (0.559, 0.09, 0.086),
            ]
        ],
        graphite,
        detail(2, pad),
    )
    loft(
        [(0, y + 0.538, -0.055, 0.115, 0.1), (0, y + 0.55, -0.055, 0.109, 0.097)],
        ivory if standing else nickel,
        detail(2, metal),
    )
    loft([(0, y + 0.064, 0, 0.177, 0.118), (0, y + 0.127, -0.012, 0.171, 0.116)], graphite, detail(1, pad))
    plate(0, y + 0.094, -0.119, 0.09, 0.06, 0.027, nickel, 0.007, 0.004, detail(1, metal))
    plate(0, y + 0.319, 0.096, 0.151, 0.334, 0.078, graphite, 0.026, 0.008, detail(2, pad))
    plate(0, y + 0.364, 0.132, 0.122, 0.226, 0.032, navy, 0.011, 0.004, detail(2, metal))
    plate(0, y + 0.428, 0.149, 0.083, 0.016, 0.005, rank, mode=detail(2, stripe))
    for j in range(4):
        plate(
            0, y + 0.387 - 0.024 * j, 0.15, 0.094, 0.014, 0.011, cuff, 0.003, mode=detail(2, metal, fine=True)
        )
    plate(0, y + 0.227, 0.134, 0.084, 0.014, 0.009, amber if standing else ice, mode=detail(2, metal, 2))
    for s in signs:
        # Webbing follows the chest and runs over the shoulder to the belt.
        path = [
            (s * 0.123, y + 0.1, -0.094),
            (s * 0.099, y + 0.262, -0.127),
            (s * 0.112, y + 0.397, -0.153),
            (s * 0.133, y + 0.474, -0.132),
            (s * 0.139, y + 0.507, -0.066),
            (s * 0.138, y + 0.49, 0.017),
            (s * 0.107, y + 0.37, 0.079),
            (s * 0.099, y + 0.112, 0.091),
        ]
        for a, b in zip(path, path[1:]):
            rail(a, b, 0.045, seal, depth=0.018, mode=detail(2, pad))
        pipe(
            [
                (s * 0.018, y + 0.17, -0.124),
                (s * 0.018, y + 0.314, -0.148),
                (s * 0.018, y + 0.413, -0.163),
                (s * 0.018, y + 0.496, -0.139),
            ],
            0.006,
            cuff,
            mode=detail(2, metal, fine=True),
        )
        plate(s * 0.111, y + 0.371, -0.154, 0.062, 0.058, 0.018, brass, 0.008, 0.003, detail(2, metal))
        plate(s * 0.111, y + 0.372, -0.165, 0.044, 0.03, 0.01, seal, mode=detail(2, pad))
        plate(s * 0.125, y + 0.09, 0.083, 0.062, 0.072, 0.033, nickel, 0.008, 0.005, detail(1, metal))
        plate(s * 0.168, y + 0.092, -0.004, 0.06, 0.124, 0.112, seal, 0.012, 0.004, detail(1, pad))
        plate(s * 0.135, y + 0.512, -0.056, 0.082, 0.021, 0.128, graphite, 0.008, mode=detail(2, pad))
        for j in range(3 if standing else 1):
            plate(
                s * (0.153 - j * 0.018), y + 0.523, -0.056, 0.009, 0.007, 0.095, rank, mode=detail(2, stripe)
            )
        leg(s, y, standing)
        arm(s, y, coat, rank)
    if standing:
        slate(y)
    c.finish("officer" if standing else "operator")


def distant(standing):
    """Same pivots for the small silhouettes across the well."""
    y = 1.02 if standing else 0.551
    coat = cloth if standing else navy
    rank = trim if standing else copper
    loft([(0, y - 0.08, 0, 0.157, 0.102), (0, y + 0.12, -0.009, 0.167, 0.112)], graphite, detail(1, pad), 8)
    loft(
        [
            (0, y + 0.05, 0, 0.16, 0.101),
            (0, y + 0.4, -0.036, 0.212, 0.137),
            (0, y + 0.483, -0.047, 0.218, 0.121),
            (0, y + 0.546, -0.055, 0.098, 0.09),
        ],
        coat,
        detail(2, jacket),
        10,
    )
    plate(0, y + 0.332, 0.098, 0.174, 0.309, 0.096, graphite, mode=detail(2, pad))
    plate(0, y + 0.327, 0.148, 0.113, 0.114, 0.009, navy, mode=detail(2, metal))
    plate(0, y + 0.235, 0.15, 0.09, 0.017, 0.009, amber if standing else ice, mode=detail(2, metal, 2))
    loft(
        [(0, y + 0.488, -0.053, 0.124, 0.114), (0, y + 0.535, -0.055, 0.112, 0.102)],
        nickel,
        detail(2, metal),
        8,
    )
    for s in signs:
        plate(s * 0.162, y + 0.087, -0.016, 0.057, 0.129, 0.129, graphite, 0.012, mode=detail(1, pad))
    plate(0, y + 0.419, 0.15, 0.112, 0.024, 0.006, rank, mode=detail(2, stripe))
    for s in signs:
        leg = 9 if s < 0 else 16
        hip = (s * 0.095, y - 0.02, 0)
        knee = (s * 0.124, 0.533, -0.05) if standing else (s * 0.135, 0.444, -0.356)
        foot = (s * 0.157, 0.102, s * 0.073) if standing else (s * 0.14, 0.102, -0.46)
        sleeve(hip, knee, [(-0.041, 0.104), (1.09, 0.079)], navy, detail(leg, weave), 8)
        sleeve(
            knee,
            foot,
            [(-0.12, 0.072), (0.208, 0.082), (0.65, 0.068), (1.08, 0.061)],
            navy,
            detail(leg + 1, weave),
            8,
        )
        sleeve(knee, foot, [(0.52, 0.078), (0.64, 0.077), (0.97, 0.067)], seal, detail(leg + 1, glove), 8)
        plate(foot[0], 0.064, foot[2] - 0.05, 0.136, 0.124, 0.29, seal, 0.032, mode=detail(leg + 2, glove))
        arm = 5 if s < 0 else 12
        shoulder = (s * 0.208, y + 0.458, -0.047)
        elbow = (s * 0.267, y + 0.198, -0.114)
        wrist = (s * 0.227, y + 0.28, -0.367)
        sleeve(
            shoulder,
            elbow,
            [(-0.256, 0.043), (-0.123, 0.084), (0.077, 0.096), (0.28, 0.092), (0.56, 0.066), (1.14, 0.061)],
            coat,
            detail(arm, weave),
            8,
        )
        sleeve(shoulder, elbow, [(0.25, 0.096), (0.37, 0.096)], rank, detail(arm, stripe), 8)
        sleeve(
            elbow,
            wrist,
            [(-0.167, 0.047), (0.057, 0.069), (0.512, 0.061), (1.047, 0.047)],
            coat,
            detail(arm + 1, weave),
            8,
        )
        sleeve(elbow, wrist, [(0.69, 0.062), (0.91, 0.056)], cuff, detail(arm + 1, pad), 8)
        plate(
            wrist[0],
            wrist[1],
            wrist[2] - 0.051,
            0.098,
            0.063,
            0.178,
            seal,
            0.016,
            mode=detail(arm + 2, glove),
        )
    if standing:
        first = len(c.bm.verts)
        plate(0, 0, 0, 0.438, 0.262, 0.034, graphite, 0.02, mode=detail(4, pad))
        plate(0, 0, 0.018, 0.38, 0.22, 0.006, ice, mode=detail(4, display, 4))
        move(first, (0, y + 0.34, -0.52), pitch=-0.9)
    c.finish("officerFar" if standing else "operatorFar")
    loft(
        [
            (0, -0.05, 0.004, 0.068, 0.071),
            (0, 0.029, -0.047, 0.061, 0.068),
            (0, 0.086, -0.019, 0.086, 0.106),
            (0, 0.18, -0.014, 0.099, 0.107),
            (0, 0.239, 0.005, 0.062, 0.088),
        ],
        0xBD8361 if standing else graphite,
        detail(3, skin if standing else metal),
        10,
    )
    loft(
        [
            (0, 0.094 if standing else 0.137, 0.045, 0.094, 0.071),
            (0, 0.167, 0.003, 0.101, 0.12),
            (0, 0.221, 0.008, 0.087, 0.099),
            (0, 0.267, 0.01, 0.051, 0.062),
        ],
        0x2B2422 if standing else cuff,
        detail(3, hair if standing else metal),
        10,
    )
    plate(0, 0.14, -0.105, 0.161, 0.047 if standing else 0.084, 0.047, visor, 0.021, mode=detail(3, glass))
    for s in signs:
        rail((s * 0.062, 0.136, 0), (s * 0.13, 0.136, 0), 0.097, graphite, n=8, mode=detail(3, pad))
        rail((s * 0.127, 0.136, 0), (s * 0.132, 0.136, 0), 0.066, nickel, n=8, mode=detail(3, metal))
        rail(
            (s * 0.132, 0.136, 0),
            (s * 0.134, 0.136, 0),
            0.03,
            amber if standing else ice,
            n=8,
            mode=detail(3, metal, 2),
        )
    c.finish("commsFar" if standing else "headsetFar")
