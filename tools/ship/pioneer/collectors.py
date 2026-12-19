"""Mechanical register shared by the six mobile industrial platforms.

Two separately driven flux rings, then four or six induction horns. Horns
swing out on transverse bearings while the rings run up to speed. No
animated point edits, scaled mechanisms or baked screen-space textures.
"""

from math import cos, sin, tau, pi, radians

import bpy
from shipworks import Batch, bvec
from streamform import X, Y, Z, V, halo, tube


def mechanism(d, label, center, axis, **motion):
    """Each optical level keeps the same journals, including visible hot metal."""
    steel = d.layer("09W  " + label)
    light = Batch("10 ~ " + label, lit=True)
    track = dict(name=label, pivot=list(center), axis=list(V(axis).normalized()), **motion)
    d.f.vanes[steel.name] = d.f.vanes[light.name] = track
    return steel, light, track


def finish_collectors(scene, indexed, factor, center, blend):
    pieces = []

    def normalized(p):
        return [round(x, 6) for x in (V(p) - X * center) * factor]

    for track in indexed.values():
        if track in pieces:
            continue
        track["pivot"] = normalized(track["pivot"])
        track["axis"] = [round(x, 7) for x in track["axis"]]
        if "reactor" in track:
            track["reactor"] = round(track["reactor"] * factor, 6)
        if "sweep" in track:
            track["sweep"] = round(track["sweep"], 7)
            p = track["inlet"]
            track["inlet"] = normalized(p[:3]) + [round(p[3] * factor, 6)]
        assert "steel" in track and "light" in track
        pieces.append(track)
    assert len(pieces) in (6, 8) and sum("period" in p for p in pieces) == 2
    if not blend:
        return pieces
    scene.render.fps = 30
    scene.frame_start = 1
    scene.frame_end = 385
    for title, frame in [("Cruise", 1), ("Core at speed", 145), ("Cut fuel", 241), ("Cruise restored", 385)]:
        scene.timeline_markers.new(title, frame=frame)
    for part in pieces:
        hub = bpy.data.objects.new("Bearing " + part["name"], None)
        scene.collection.objects.link(hub)
        hub.location = bvec(part["pivot"])
        hub.empty_display_type = "ARROWS"
        hub.empty_display_size = 0.2
        hub.rotation_mode = "AXIS_ANGLE"
        for name, track in indexed.items():
            if track is part:
                obj = scene.objects[name]
                obj.parent = hub
                obj.location = -hub.location
        if "period" in part:
            # Integral of the linear velocity ramp. The 12.8 second clip
            # advances each rotor by exactly 8 seconds at operating speed.
            hub["kiln_period"] = part["period"]
            omega = tau / part["period"]
            keys = [
                (1, 0.0, 0.0),
                (145, 2.4 * omega, omega / 30),
                (241, 5.6 * omega, omega / 30),
                (385, 8 * omega, 0.0),
            ]
        else:
            hub["intake_sweep"] = part["sweep"]
            hub["stagger"] = part["delay"]
            hub["inlet"] = part["inlet"]
            keys = []
            for start, sign in [(1, 1), (241, -1)]:
                for t in ((0, 1) if sign > 0 else (1, 0)):
                    u = part["delay"] + 0.775 * t
                    keys.append((start + 144 * (u if sign > 0 else 1 - u), t * part["sweep"], 0.0))
        for frame, angle, _ in keys:
            hub.rotation_axis_angle = (angle, *bvec(part["axis"]))
            hub.keyframe_insert(data_path="rotation_axis_angle", index=0, frame=frame)
        for layer in hub.animation_data.action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    for curve in bag.fcurves:
                        points = curve.keyframe_points
                        assert len(points) == len(keys)
                        for i, pt in enumerate(points):
                            pt.interpolation = "BEZIER"
                            pt.handle_left_type = pt.handle_right_type = "FREE"
                            x, y = pt.co
                            l = ((points[i - 1].co.x - x) if i else -1) / 3
                            r = ((points[i + 1].co.x - x) if i + 1 < len(points) else 1) / 3
                            slope = keys[i][2]
                            pt.handle_left = (x + l, y + l * slope)
                            pt.handle_right = (x + r, y + r * slope)
                        curve.update()
    scene.frame_set(1)
    bpy.context.view_layer.update()
    return pieces


def centrifuge(d, center, axes, r, period, tint, name, count=11, band=0.067, twist=0):
    """Inertial rotor with segmented cheeks, bearing races and timing marks."""
    p = V(center)
    u, v = axes
    w = u.cross(v).normalized()
    steel, light, track = mechanism(d, name, p, w, period=period, tint=tint)

    def hoop(mat, offset, level, width, depth, start=0, span=tau, n=96, out=steel):
        return halo(
            out,
            mat,
            p + w * offset,
            axes,
            r + level,
            (width, depth),
            start,
            span,
            n=max(2, round(n * 0.26)) if d.low else max(2, round(n * 0.78)),
            m=4 if d.low else 6,
            e=0.55,
        )

    h = band
    hoop(d.iron, 0, 0, 0.72 * h, 0.9 * h)
    step = tau / count
    for i in range(count):
        a = step * i + twist
        cap = d.pale if i % 5 == 0 else d.base if i % 2 == 0 else d.slate
        hoop(cap, 0, 0.324 * h, 0.675 * h, 1.27 * h, a, 0.83 * step, 9)
        if d.low:
            continue
        hoop(d.deep, 0, 0.784 * h, 0.257 * h, 0.53 * h, a + 0.21 * step, 0.534 * step, 7)
        for sign in (-1, 1):
            hoop(d.lip, sign * 1.28 * h, 0.284 * h, 0.541 * h, 0.117 * h, a + 0.134 * step, 0.262 * step, 4)
            hoop(tint, sign * 1.28 * h, 0.204 * h, 0.114 * h, 0.053 * h, a + 0.44 * step, 0.287 * step, 5, light)
            for j in range(3):
                hoop(
                    d.iron,
                    sign * 1.319 * h,
                    0.263 * h,
                    0.41 * h,
                    0.104 * h,
                    a + (0.159 + 0.074 * j) * step,
                    0.019 * step,
                    2,
                )
        for j in range(2):
            phi = a + (0.872 + j * 0.063) * step
            normal = u * cos(phi) + v * sin(phi)
            tangent = v * cos(phi) - u * sin(phi)
            q = p + normal * r
            steel.beam(d.lip, q + normal * h * 0.793 - w * h * 1.17, q + normal * h * 0.793 + w * h * 1.17, h * 0.149)
            steel.beam(
                d.iron,
                q - normal * h * 0.542 + tangent * h * 0.26 - w * h * 1.09,
                q - normal * h * 0.81 + w * h * 1.09,
                h * 0.22,
            )
    for sign in (-1, 1):
        hoop(tint, sign * 0.73 * h, -0.724 * h, 0.091 * h, 0.114 * h, n=98, out=light)
        if not d.low:
            hoop(d.lip, sign * 1.025 * h, -0.343 * h, 0.228 * h, 0.196 * h)
            hoop(d.slate, sign * 0.968 * h, 0.179 * h, 0.087 * h, 0.072 * h)
            hoop(tint, sign * 0.223 * h, 0.959 * h, 0.088 * h, 0.131 * h, n=98, out=light)

    return track


# Sections are in units of leaf length, depth and half chord. Crown, cropped
# hook, sickle, swept sail, glass petal and forked freight elevator.
HORNS = {
    "sol": [
        (0.132, 0.006, 0.00, 0.251, 0.393),
        (0.26, 0.22, 0.018, 0.822, 0.819),
        (0.418, 0.178, 0.079, 1.0, 0.989),
        (0.659, -0.071, 0.133, 0.713, 0.917),
        (0.842, -0.097, 0.201, 0.358, 0.586),
        (0.985, 0.129, 0.232, 0.089, 0.186),
    ],
    "tide": [
        (0.132, 0.072, 0.00, 0.196, 0.36),
        (0.273, 0.05, -0.06, 0.94, 0.684),
        (0.414, 0.096, -0.21, 0.79, 0.775),
        (0.721, 0.092, -0.228, 0.809, 0.988),
        (0.856, 0.132, -0.09, 0.966, 0.976),
        (0.963, -0.169, 0.13, 0.59, 0.681),
    ],
    "needle": [
        (0.132, 0.0, 0.00, 0.229, 0.312),
        (0.272, 0.092, 0.0, 0.667, 0.876),
        (0.514, 0.204, -0.04, 0.621, 0.787),
        (0.676, 0.202, -0.094, 0.378, 0.779),
        (0.872, -0.14, -0.21, 0.344, 0.513),
        (0.986, -0.34, -0.261, 0.068, 0.137),
    ],
    "sail": [
        (0.132, 0.044, 0.0, 0.391, 0.229),
        (0.231, 0.179, -0.055, 0.884, 0.67),
        (0.372, 0.249, -0.076, 0.942, 0.889),
        (0.586, -0.054, -0.24, 0.72, 1.0),
        (0.721, -0.104, -0.216, 0.476, 0.831),
        (0.843, 0.147, -0.011, 0.446, 0.729),
        (0.938, 0.478, 0.108, 0.389, 0.612),
        (0.995, 1.074, 0.139, 0.11, 0.234),
    ],
    "bud": [
        (0.132, 0.019, 0, 0.368, 0.363),
        (0.215, 0.072, 0.135, 0.782, 0.695),
        (0.399, 0.266, 0.112, 1.0, 0.859),
        (0.622, 0.31, -0.031, 0.873, 0.98),
        (0.816, 0.174, -0.23, 0.544, 0.677),
        (0.941, 0.127, -0.07, 0.17, 0.26),
        (0.983, 0.092, 0.026, 0.061, 0.073),
    ],
    "derrick": [
        (0.132, 0.0, 0.00, 0.218, 0.285),
        (0.224, 0.171, -0.07, 0.822, 0.571),
        (0.362, 0.112, -0.128, 0.691, 0.816),
        (0.59, -0.119, -0.113, 0.783, 0.661),
        (0.77, -0.071, 0.0, 0.926, 0.971),
        (0.945, 0.094, 0.0, 0.677, 0.977),
        (0.979, 0.138, 0.0, 0.482, 0.616),
    ],
}


def horn(d, index, total, p, r, along, length, width, depth, stroke, label, tint):
    """A detached arm rotating around a transverse spindle in a fixed clevis."""
    h = along.cross(r).normalized()
    axes = (along, r, h)
    gap = width * 0.561
    scale = length / 2.36
    pivot_radius = 0.148 * scale
    delay = round((index % (total // 2)) * 0.217 / (total // 2 - 1), 6)
    steel, light, track = mechanism(
        d, "Collector %02d" % (index + 1), p, h, sweep=radians(stroke), delay=delay, tint=tint
    )

    def strip(out, mat, b, u, v, a, beta, level, n=16, m=1):
        b.patch(out, mat, u, v, a, beta, max(2, n // 4) if d.low else n, m, level, None, 0)

    def ring(out, mat, q, R, w, e, ar=axes[:2], n=36):
        halo(out, mat, q, ar, R, (w, e), n=7 if d.low else max(12, round(n * 0.741)), m=4 if d.low else 6, e=0.55)

    # Paired load transfer plates and bearing shells. A clearance bore
    # carries a stationary axle. The rotating knuckle wraps around it.
    for side in (-1, 1):
        q = p + h * (side * (gap + 0.056 * scale))
        strut = d.form(
            [
                (-0.643 * scale, -0.116 * scale, 0, 0.27 * scale, 0.117 * scale),
                (-0.326 * scale, 0.058 * scale, 0, 0.193 * scale, 0.087 * scale),
                (-0.117 * scale, 0.019 * scale, 0, 0.152 * scale, 0.067 * scale),
                (0.076 * scale, -0.007 * scale, 0, 0.083 * scale, 0.045 * scale),
            ],
            d.slate,
            0.59,
            axes=(r, along, -h),
            origin=q,
            n=13,
            m=10,
            out=d.frames,
        )
        ring(d.frames, d.base, q, pivot_radius * 0.772, pivot_radius * 0.335, 0.077 * scale)
        if not d.low:
            ring(
                d.frames,
                d.lip,
                q + h * side * 0.081 * scale,
                pivot_radius * 0.831,
                pivot_radius * 0.097,
                0.016 * scale,
            )
            ring(
                d.light,
                d.warm,
                q + h * side * 0.112 * scale,
                pivot_radius * 0.537,
                pivot_radius * 0.057,
                0.014 * scale,
            )
            d.leaf(strut, d.lip, 0.11, 0.723, -0.377, 0.371, 1.169, 0.962, n=6, m=4, skew=-0.128)
    ring(d.frames, d.iron, p, pivot_radius * 0.176, pivot_radius * 0.142, gap + 0.173 * scale, n=16)
    ring(steel, d.deep, p, pivot_radius * 0.721, pivot_radius * 0.283, gap * 0.629)
    for side in (-1, 1):
        ring(steel, d.lip, p + h * (gap * 0.648 * side), pivot_radius * 0.763, pivot_radius * 0.227, gap * 0.077)
    arm = d.form(
        [
            (0.041 * length, 0, 0, 0.035 * scale, gap * 0.505),
            (0.096 * length, 0, 0, 0.089 * scale, gap * 0.59),
            (0.15 * length, 0.012 * depth, 0, 0.089 * scale, gap * 0.578),
            (0.323 * length, 0.164 * depth, 0, 0.146 * scale, gap * 0.928),
        ],
        d.slate,
        0.68,
        axes,
        p,
        14,
        12,
        steel,
    )
    shell = d.form(
        [(x * length, y * depth, z * width, ry * depth, rz * width) for x, y, z, ry, rz in HORNS[label]],
        d.iron,
        0.51 if label in ("tide", "derrick") else 0.855,
        axes,
        p,
        29,
        22,
        steel,
    )
    # Curved enamel surfaces with a recessed active face, shaded fins and
    # interrupted strips of illuminated glass. Pieces keep individual returns.
    d.leaf(shell, d.deep, 0.032, 0.979, 2.129, 4.156, 1.053, 0.982, n=25, m=12, out=steel)
    for s in (1, -1):

        def band(col, u, v, a, b, level=1.113, base=1.01, n=11, m=5, skew=0.023, curl=0):
            lo, hi = (a, b) if s > 0 else (-b, -a)
            d.leaf(shell, col, u, v, lo, hi, level, base, n=n, m=m, skew=skew * s, out=steel, curl=curl * s)

        band(d.base, 0.028, 0.962, 0.021, 1.298, 1.061, 0.978, 23, 8, -0.054)
        band(d.slate, 0.023, 0.947, 1.42, 2.443, 1.066, 0.973, 23, 6, 0.021)
        band(d.lip, 0.041, 0.956, 2.237, 2.45, 1.154, 1.024, 22, 3, -0.007)
        for j, t in enumerate(() if d.low else (0.048, 0.351, 0.715)):
            end = (0.335, 0.702, 0.949)[j]
            band((d.pale, d.base, d.pale)[j], t, end, 0.081, 0.934, 1.116, 1.032, 10, 5, -0.062)
        a = s * 2.65
        strip(light, tint, shell, 0.092, 0.804, a - 0.081, a + 0.081, 1.096)
        if d.low:
            continue
        for k in range(11):
            u = 0.098 + k * 0.071
            band(d.lip if k in (1, 8) else d.slate, u, u + 0.033, 2.49, 3.012, 1.125, 1.045, 2, 4, -0.082)
            if k % 3 == 1:
                band(d.lip, u, u + 0.022, 0.983, 1.856, 1.139, 1.047, 2, 5, 0.023)
            a = s * 1.619
            strip(light, d.warm if k % 3 else d.ice, shell, u, u + 0.042, a - 0.03, a + 0.03, 1.109, 3)
        for j in range(2):
            a = s * (1.245 + j * 0.559)
            tube(
                steel,
                d.lip if j == 0 else d.slate,
                lambda t: shell.point(0.058 + 0.81 * t, a + s * 0.12 * t, 1.11),
                0.012 * scale,
                22,
                5,
                h,
            )
        for k in range(4):
            a = s * (2.906 + 0.055 * k)
            strip(
                light,
                d.warm if k == 2 else tint,
                shell,
                0.124 + k * 0.019,
                0.84 + k * 0.013,
                a - 0.012,
                a + 0.012,
                1.128,
                29,
            )
        strip(light, tint, arm, 0.038, 0.677, s * 1.529 - 0.059, s * 1.529 + 0.059, 1.09, 8)
    # Physical inlet at the centre of an annular lamp on the concave face.
    # The aperture and its plume are carried by the same articulated metal.
    lamp = shell.point(0.575, pi, 1.166)
    radius = min(width * 0.397, length * 0.07)
    ring(steel, d.lip, lamp, 1.043 * radius, 0.231 * radius, 0.286 * radius, (along, h), 28)
    ring(light, tint, lamp - r * 0.201 * radius, 0.639 * radius, 0.223 * radius, 0.144 * radius, (along, h), 32)
    ring(light, d.warm, lamp - r * 0.203 * radius, 0.198 * radius, 0.185 * radius, 0.134 * radius, (along, h), 20)
    track["inlet"] = [*(lamp - r * 0.203 * radius), radius]


def canopy(d, count, seat, radius, length, width, depth, sweep, profile, tint, phase=0, reverse=False, offset=0):
    along = -X if reverse else X
    for i in range(count):
        theta = tau * i / count + phase
        r = Y * cos(theta) + Z * sin(theta)
        s = 1 if i % 2 else -1
        p = X * (seat + offset * s) + r * radius
        horn(
            d,
            i,
            count,
            p,
            r,
            along,
            length[i % 2] if isinstance(length, tuple) else length,
            width,
            depth,
            sweep if not isinstance(sweep, tuple) else sweep[i % 2],
            profile,
            tint,
        )
