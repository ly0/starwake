"""Hinged radiators for the sixteen assault hulls.

The local X axis runs fore, R points out from the central keel, H = X × R
is the trunnion. There are two separate meshes on each journal (enamelled
armour and luminous piping). Both optical levels and the Blender armature
use the same rest pose and one axis-angle stroke, without scaling parts.
"""

from math import cos, pi, radians, sin

import bpy
from shipworks import Batch, batches, bvec
from streamform import V, X, Y, Z, halo, tube


def _yoke(d, p, r, h, span):
    """Two metal cheeks set outside the root, a spindle and a recessed supply."""
    # A recessed column ties the exposed pivot back to the pressure hull.
    far = d.low
    width = span * 0.68
    height = p.dot(r)
    boot = d.form(
        [
            (-height + 0.28, 0.18, 0, 0.44, width * 0.77),
            (-height * 0.37, 0.19, 0, 0.66, width * 1.06),
            (-0.298, 0.074, 0, 0.415, width * 1.18),
            (-0.184, -0.026, 0, 0.215, width * 1.11),
        ],
        d.iron,
        0.58,
        (r, X, h),
        p,
        n=10,
        m=14,
        out=d.ribs,
    )
    for i in (-1, 1):
        edge = p + h * (i * width * 1.16)
        if not far:
            a = i * pi * 0.5
            d.leaf(boot, d.slate, 0.178, 0.71, a - 0.82, a + 0.82, 1.066, 0.98, 7, 5, out=d.ribs)
            d.run(boot, d.lip, 0.389, 0.653, a, 0.087, 1.081, 5)
        d.form(
            [
                (-0.422, 0.081, 0, 0.312, width * 0.38),
                (-0.215, 0.004, 0, 0.222, width * 0.36),
                (0.033, 0, 0, 0.156, width * 0.339),
                (0.105, 0, 0, 0.119, width * 0.311),
            ],
            d.base,
            0.68,
            (r, X, h),
            edge,
            n=9,
            m=14,
            out=d.ribs,
        )
        if far:
            continue
        ring = edge + h * (i * width * 0.349)
        halo(d.ribs, d.lip, ring, (X, r), 0.098, (0.019, 0.023), n=24, m=6)
        halo(d.light, d.warm, ring + h * (i * 0.011), (X, r), 0.076, (0.008, 0.009), n=24, m=5)
        for j in range(8):
            u = X * cos(pi * j / 4) + r * sin(pi * j / 4)
            d.bits.beam(d.iron, ring + u * 0.119, ring + u * 0.119 + h * (i * 0.03), 0.014)
    tube(d.ribs, d.slate, lambda t: p + h * ((t - 0.5) * width * 3.38), 0.066, 2, 8 if far else 24, X)
    if not far:
        for j in (-1, 1):
            tube(d.ribs, d.deep, lambda t, j=j: p + h * (j * width * (1.52 + t * 0.26)), 0.052, 1, 16, X)


def _blade(d, p, r, h, reach, span, name, shape, angle, phase):
    steel = d.layer("09Z  " + name)
    light = Batch("10 ~ " + name, lit=True)
    track = {"name": name, "pivot": list(p), "axis": list(h), "sweep": angle, "delay": phase}
    d.f.vanes[steel.name] = d.f.vanes[light.name] = track
    n = 8 if d.low else 28
    # Two concentric rings go around the fixed spindle. The blade root
    # meets the upper races without touching the stationary journal.
    for j in (-1, 1):
        c = p + h * (j * span * 0.188)
        halo(steel, d.slate, c, (X, r), 0.106, (0.031, span * 0.152), n=n, m=4 if d.low else 8, e=0.48)
        if not d.low:
            halo(steel, d.lip, c + h * (j * span * 0.058), (X, r), 0.132, (0.011, 0.016), n=28, m=5)
    # Families have distinct folded profiles, from rounded shoulders to
    # split fins. Use a Hermite envelope for the plate and its coolant runs.
    elbow, tip, skew, exponent = [
        (0.69, 0.127, 0.143, 0.725),
        (0.32, 0.529, -0.181, 0.504),
        (0.81, 0.083, -0.047, 0.836),
        (0.5, 0.864, 0.051, 0.464),
    ][shape]
    shapegrid = [
        (0.107, 0, 0, 0.071, span * 0.352),
        (0.236, 0.01, 0, 0.088, span * 0.431),
        (reach * 0.274, 0.015, span * skew * 0.38, 0.102, span * 0.728),
        (reach * elbow, 0.044, span * skew, 0.087, span * 0.976),
        (reach * 0.895, 0.029, span * skew * 1.12, 0.044, span * (0.79 + tip) * 0.55),
        (reach, 0.013, span * skew * 1.19, 0.019, span * tip),
    ]
    c = d.form(shapegrid, d.deep, exponent, (X, r, h), p, 23, 16, out=steel)
    if d.low:
        # Preserve the leading edges, underside glow and the birthmark.
        d.leaf(c, d.base, 0.087, 0.982, -1.39, 1.39, 1.146, None, 16, 8, out=steel)
        d.leaf(c, d.tint, 0.705, 0.814, -1.22, 1.22, 1.266, None, 3, 8, out=steel)
        d.leaf(c, 0xFFAE52, 0.142, 0.916, 1.86, 4.413, 1.204, None, 15, 6, out=light)
        return
    for i in (-1, 1):
        a, b = sorted((i * 0.062, i * 1.41))
        d.leaf(c, d.base, 0.074, 0.776, a, b, 1.136, 0.96, 19, 6, skew=i * 0.018, arch=0.052, out=steel)
        d.leaf(c, d.pale, 0.798, 0.974, a, b, 1.14, 0.97, 8, 4, skew=-i * 0.019, out=steel)
        d.leaf(c, d.tint, 0.703, 0.742, a, b, 1.196, 1.115, 3, 4, out=steel)
        aa, bb = sorted((i * 0.446, i * 1.075))
        d.leaf(c, d.iron, 0.141, 0.638, aa, bb, 1.235, 1.117, 14, 5, out=steel)
        for j in range(16):
            f = 0.141 + j * 0.031
            d.leaf(
                c,
                d.lip if j in (0, 15) else d.slate,
                f,
                f + 0.021,
                aa,
                bb,
                1.37,
                1.209,
                2,
                3,
                0.066,
                skew=0.003 * i,
                out=steel,
            )
        for j in range(4):
            u = 0.059 + j * 0.165
            d.leaf(c, d.slate, u, u + 0.012, a, b, 1.267, 1.116, 2, 4, out=steel)
        # Broad luminous faces are recessed on the inboard side. They
        # become visible as the vanes fan out, with a ceramic thermal rib
        # between each pair of strips.
        a, b = sorted((i * 1.697, i * 3.116))
        d.leaf(c, 0x743728, 0.13, 0.944, a, b, 1.192, 1.004, 18, 6, out=steel)
        for k in range(8):
            step = (b - a) / 8
            lo = a + (k + 0.114) * step
            d.leaf(
                c,
                0xFF9B45 if k % 3 else 0xFFE49B,
                0.165,
                0.876,
                lo,
                lo + step * 0.49,
                1.256,
                None,
                19,
                1,
                edge=0,
                rise=0,
                out=light,
            )
        for k in range(9):
            u = 0.16 + k * 0.091
            d.leaf(
                c,
                d.slate if k % 4 else d.lip,
                u,
                u + 0.013,
                a,
                b,
                1.357,
                1.157,
                2,
                6,
                0.053,
                skew=-0.008 * i,
                out=steel,
            )
        for k in [1.558, 3.14]:
            d.wire(lambda t, i=i, k=k: c.point(0.044 + t * 0.816, k * i, 1.125), d.lip, 0.011, X, 18, 6, out=steel)
        d.wire(lambda t, i=i: c.point(0.246 + t * 0.567, i * 0.155, 1.28), d.ice, 0.006, X, 18, 5, out=light)
    d.wire(lambda t: c.point(0.041 + 0.878 * t, 0, 1.113), d.lip, 0.014, Y, 23, 6, out=steel)


def place(d, banks):
    """Each bank is a symmetric pair. Choose the journal outside the
    pressure skin using the actual geometry beneath the entire stroke.
    """
    fixed = [v for b in batches for v in b.verts]
    for row, (degrees, x, length, span, turn) in enumerate(banks):
        # Measure both sides to avoid skewing a pair on an asymmetric ship.
        # Include a margin for the return lip and the tip's swept volume.
        pairs = []
        for side in (-1, 1):
            angle = radians(degrees) * side
            r = Y * cos(angle) + Z * sin(angle)
            h = X.cross(r)
            edge = max(
                (
                    v.dot(r)
                    for v in fixed
                    if x - 0.328 <= v.x <= x + length + 0.148 and abs(v.dot(h)) <= 1.28 * span + 0.161
                ),
                default=0.782,
            )
            pairs.append((side, r, h, edge))
        radius = max(1.066, max(row[-1] for row in pairs) + 0.216)
        if d.low and d.f.journal_seats:
            radius = d.f.journal_seats[row]
        else:
            d.f.journal_seats.append(radius)
        if radius + length > 4.52:
            length = max(1.141, 4.52 - radius)
        assert radius < 3.06 and length >= 1.14, (d.f.k, radius, length)
        for side, r, h, edge in pairs:
            p = X * x + r * radius
            name = f"Heat sink {row + 1:02d} {'P' if side < 0 else 'S'}"
            _yoke(d, p, r, h, span)
            _blade(d, p, r, h, length, span, name, d.f.school, radians(turn), row * 0.106)


def finish_vanes(scene, indexed, factor, center, blend):
    pieces = []
    for track in indexed.values():
        if track in pieces:
            continue
        p = (V(track["pivot"]) - X * center) * factor
        track["pivot"] = [round(v, 6) for v in p]
        track["axis"] = [round(v, 7) for v in track["axis"]]
        track["sweep"] = round(track["sweep"], 7)
        if "lens" in track:
            point = (V(track["lens"][:3]) - X * center) * factor
            track["lens"] = [round(v, 6) for v in (*point, track["lens"][3] * factor)]
        assert "steel" in track and "light" in track
        pieces.append(track)
    if not blend:
        return pieces
    scene.render.fps = 30
    scene.frame_start = 1
    scene.frame_end = 385
    medical = "lens" in pieces[0]
    marks = ("Triage", "Optics return") if medical else ("Siege", "Radiators return")
    for title, frame in [("Cruise", 1), (marks[0], 145), (marks[1], 241)]:
        scene.timeline_markers.new(title, frame=frame)
    for part in pieces:
        hub = bpy.data.objects.new("Journal " + part["name"], None)
        scene.collection.objects.link(hub)
        hub.location = bvec(part["pivot"])
        hub.empty_display_type = "ARROWS"
        hub.empty_display_size = 0.25
        hub.rotation_mode = "AXIS_ANGLE"
        hub["focus_stroke" if medical else "siege_stroke"] = part["sweep"]
        if medical:
            hub["aperture"] = part["lens"]
        hub["stagger"] = part["delay"]
        for name, track in indexed.items():
            if track is part:
                obj = scene.objects[name]
                obj.parent = hub
                obj.location = -hub.location
        for start, sign in [(1, 1), (241, -1)]:
            t0 = part["delay"]
            for t in (0, 1):
                f = start + 144 * (t0 + 0.775 * t if sign > 0 else 1 - t0 - 0.775 * t)
                hub.rotation_axis_angle = (t * part["sweep"], *bvec(part["axis"]))
                hub.keyframe_insert(data_path="rotation_axis_angle", index=0, frame=f)
        for layer in hub.animation_data.action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    for curve in bag.fcurves:
                        points = curve.keyframe_points
                        for i, pt in enumerate(points):
                            pt.interpolation = "BEZIER"
                            pt.handle_left_type = "FREE"
                            pt.handle_right_type = "FREE"
                            t, a = pt.co
                            # Horizontal tangents at one third of each span
                            # give the same cubic stroke as the WebGL version.
                            l = points[i - 1].co.x if i else t - 1
                            r = points[i + 1].co.x if i + 1 < len(points) else t + 1
                            pt.handle_left = (t + (l - t) / 3, a)
                            pt.handle_right = (t + (r - t) / 3, a)
                        curve.update()
    scene.frame_set(1)
    bpy.context.view_layer.update()
    return pieces
