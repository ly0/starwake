"""Titan plating, serviced decks and steering bells.

Y is up. A skin has a station coordinate and an angle around its centreline.
All plated surfaces use the same chart as the load-bearing shell. Port
lights are small surfaces on the window band, never a screen texture.
"""

from math import pi, tau
from contextlib import contextmanager
from random import Random

import foundry as F
from shipworks import Batch
from streamform import V, X, Y, Z, loft, halo, tube, aperture
from lantern import cabins, mast, array, airlock


class Detail:
    def __init__(self, f, paint):
        self.f = f
        self.low = f.far
        self.deep, self.iron, self.slate, self.base, self.pale, self.lip, self.warm, self.ice = paint
        self.tint = f.badge
        self.ion = f.ion
        f.alloy, f.base, f.trim, f.metal = self.iron, self.base, self.pale, self.slate
        f.dark, f.cabin = self.deep, self.warm
        self.body, self.plate, self.ribs = f.body, f.plate, f.ribs
        self.motor, self.bits, self.light = f.motor, f.bits, f.glow
        self.bridge = self.layer("06  Navigation and telemetry")
        self.bays = self.layer("07  Recessed approach locks")
        self.spine = self.layer("08  Power plant")
        self.fin = self.layer("09  Radiators and stanchions")

    def layer(self, name):
        b = Batch(name)
        b.faired = True
        return b

    @contextmanager
    def rotor(self, name, pivot, axis, period):
        """A moving component has its own emission and metal draw ranges.
        In the proxy its faces are already part of the static ship.
        """
        if self.low:
            yield
            return
        saved = self.spine, self.light
        self.spine = self.layer("09R  " + name)
        self.light = Batch("10 ~ " + name, lit=True)
        part = dict(name=name, pivot=list(pivot), axis=list(V(axis).normalized()), period=period)
        self.f.rotors[self.spine.name] = self.f.rotors[self.light.name] = part
        try:
            yield
        finally:
            self.spine, self.light = saved

    def form(
        self, stations, mat=None, e=0.71, axes=(X, Y, Z), origin=(0, 0, 0), n=28, m=20, out=None, camber=0, texture=None
    ):
        n0, m0 = (max(5, round(n * 0.351)), max(6, round(m * 0.176) * 2)) if self.low else (n, m)
        return loft(stations, e, origin, axes, camber, texture).body(out or self.body, mat or self.iron, n0, m0)

    def leaf(
        self,
        s,
        mat,
        start,
        end,
        a,
        b,
        r=1.058,
        base=0.99,
        n=10,
        m=4,
        edge=0.026,
        skew=0,
        taper=0,
        arch=0,
        rise=0.012,
        curl=0,
        out=None,
    ):
        if self.low:
            # Keep the edge returns on structural armour. Narrow railings,
            # colour flashes and ports are flush in the distance mesh.
            n, m = max(2, round(n * 0.368)), max(1, round(m * 0.39))
            if min(end - start, (b - a) * 0.16) < 0.049 or mat == self.tint:
                base = None
            return s.patch(out or self.plate, mat, start, end, a, b, n, m, r, base, 0, skew, taper, arch, rise, curl)
        return s.patch(out or self.plate, mat, start, end, a, b, n, m, r, base, edge, skew, taper, arch, rise, curl)

    def run(self, s, mat, start, end, a, w=0.016, level=1.066, n=22, lit=False, skew=0, curl=0, low=False):
        if self.low and not low:
            return
        if self.low:
            n = max(3, round(n * 0.4))
        s.patch(self.light if lit else self.bits, mat, start, end, a - w, a + w, n, 1, level, None, 0, skew=skew, curl=curl)

    def wire(self, path, col, r, axis=Z, steps=12, sides=5, lit=False, low=False, out=None):
        if self.low and not low:
            return
        tube(
            out or (self.light if lit else self.ribs),
            col,
            path,
            r,
            max(3, steps // 3) if self.low else steps,
            4 if self.low else sides,
            axis,
        )

    def panes(self, s, a, w, start, end, pitch=31, level=1.028, lamps=None):
        # Tapered dark recesses, raised lips, then four staggered storeys.
        n = max(9, round(pitch * 0.71))
        if self.low:
            s.patch(self.plate, self.deep, start, end, a - w, a + w, max(4, pitch // 4), 1, level, None, 0)
            if pitch >= 42:
                self.run(s, self.ice, start + 0.021, end - 0.01, a, 0.025, level + 0.007, n, True, low=True)
            return
        self.leaf(s, self.deep, start, end, a - w, a + w, level, 0.985, n, 3, 0.02, rise=0)
        for k in (-1, 1):
            self.run(s, self.lip if k == 1 else self.slate, start, end, a + k * w * 0.936, w * 0.042, level + 0.008, n)
        cabins(self.f, s, start, end, a, w * 0.91, pitch, level + 0.017, *(lamps or (self.ice, self.warm)))

    def race(self, s, a, w, lo, hi, pitch, r=1.047):
        """Service alley bifurcating into shed roofs, pipes and crossing ribs."""
        rng = Random(round((lo + hi + abs(a)) * 91021) + self.f.model * 5)
        if self.low:
            s.patch(self.bits, self.iron, lo, hi, a - w, a + w, max(3, pitch // 3), 2, r, None, 0)
            return
        self.leaf(s, self.deep, lo, hi, a - w, a + w, r, 0.964, max(7, pitch), 3, rise=0)
        ds = (hi - lo) / pitch
        for j in range(pitch):
            x = lo + ds * j
            k = rng.choice([0.362, 0.473, 0.553, 0.81])
            for hand in (-1, 1):
                width = w * rng.uniform(0.322, 0.637)
                center = a + hand * (w - width * 0.5)
                top = r + rng.uniform(0.015, 0.061)
                c = rng.choice([self.slate, self.iron, self.iron, self.base])
                self.leaf(
                    s,
                    c,
                    x + 0.055 * ds,
                    x + k * ds,
                    center - width / 2,
                    center + width / 2,
                    top,
                    r - 0.011,
                    2,
                    2,
                    0.087,
                    rise=0,
                    out=self.bits,
                )
                if rng.random() < 0.52:
                    self.run(
                        s,
                        self.warm if j % 3 else self.ice,
                        x + ds * 0.13,
                        x + ds * 0.26,
                        center,
                        width * 0.093,
                        top + 0.006,
                        2,
                        True,
                    )
            if j % 3 == 1:
                self.leaf(
                    s,
                    self.lip if j % 4 else self.tint,
                    x + ds * 0.847,
                    x + ds * 0.957,
                    a - w * 1.03,
                    a + w * 1.03,
                    r + 0.064,
                    r - 0.009,
                    1,
                    5,
                    0.021,
                    rise=0,
                    out=self.ribs,
                )
        for angle, col in ((a - 0.144 * w, self.lip), (a + 0.128 * w, self.slate)):
            self.wire(lambda u: s.point(lo + (hi - lo) * u, angle, r + 0.032), col, 0.009, steps=21)

    def louvres(self, s, start, end, a, b, n, mat=None, r=1.086, base=1.033, skew=0.0):
        if self.low:
            s.patch(self.fin, self.iron, start, end, a, b, 5, 3, base, None, 0, skew=skew)
            for j in range(3):
                x = start + (end - start) * (0.084 + j * 0.33)
                s.patch(self.fin, mat or self.slate, x, x + (end - start) * 0.105, a, b, 1, 3, r, None, 0, skew=skew)
            return
        self.leaf(s, self.deep, start, end, a, b, base, base - 0.048, 10, 4, skew=skew, rise=0)
        step = (end - start) / n
        for i in range(n):
            x = start + i * step
            self.leaf(
                s,
                mat or self.slate,
                x + 0.124 * step,
                x + 0.637 * step,
                a,
                b,
                r,
                base - 0.01,
                2,
                4,
                0.068,
                skew=skew,
                rise=0.008,
                out=self.fin,
            )
            if i % 4 == 0:
                self.run(
                    s,
                    self.ion,
                    x + 0.72 * step,
                    x + 0.87 * step,
                    (a + b) / 2,
                    (b - a) * 0.203,
                    base + 0.004,
                    2,
                    True,
                    skew=skew * 0.41,
                )

    def locks(self, skin, start, end, count, width, height, depth, direction=pi / 2, v=Y, level=1.20):
        for j in range(count):
            t = start + (end - start) * (j + 0.5) / count
            p = skin.point(t, direction, level)
            normal = (p - skin.frame(t)[0]).normalized()
            across = v.cross(normal).normalized() * width
            up = normal.cross(across).normalized() * height
            if self.low:
                self.wire(lambda t: p + (t - 0.5) * across * 1.75, self.ice, 0.013, lit=True, low=True)
                continue
            aperture(
                self.bays,
                self.light,
                p,
                across,
                up,
                depth,
                (self.iron, self.slate, self.base, self.lip, self.deep, self.ice, self.warm),
                24,
                0.54,
            )
            airlock(self.f, p, across, up, depth)

    def bell(self, x, y, z, r, depth=2.58, petals=11):
        # The same nozzle datums feed the Blender scene and live engine
        # plumes. Three inset annuli surround a recessed, bright throat.
        F.drives.append((x - 0.015 * r, y, z, r))
        pt = V((x, y, z))
        bell = self.form(
            [
                (u * r, 0, 0, b * r, b * r)
                for u, b in [(0.13, 0.812), (0.31, 0.861), (0.822, 0.99), (1.31, 0.947), (1.77, 0.767), (depth, 0.627)]
            ],
            self.iron,
            0.987,
            origin=pt,
            n=12,
            m=24,
            out=self.motor,
        )
        m = 10 if self.low else 32
        for a, b, i, j, col in [
            (0.051, 0.27, 0.034, 0.59, self.ion),
            (0.043, 0.06, 0.13, 0.33, self.ice),
            (0.012, 0.149, 0.676, 0.712, self.ion),
        ]:
            self.light.barrel(col, (y, z), x + r * a, x + r * b, r * i, r * j, n=m)
        self.motor.barrel(self.deep, (y, z), x, x + r * 0.27, r * 0.595, r * 0.794, n=m)
        if self.low:
            return
        for a, b, c, d, col in [
            (-0.018, 0.616, 0.037, 0.058, self.lip),
            (0.004, 0.762, 0.094, 0.068, self.slate),
            (0.187, 0.846, 0.043, 0.104, self.base),
            (0.454, 0.927, 0.051, 0.064, self.lip),
            (0.66, 0.982, 0.028, 0.026, self.ion),
            (1.788, 0.807, 0.06, 0.128, self.iron),
        ]:
            halo(
                self.light if col == self.ion else self.motor,
                col,
                pt + X * (a * r),
                (Y, Z),
                r * b,
                (r * c, r * d),
                n=28,
                m=6,
                e=0.64,
            )
        step = tau / petals
        for j in range(petals):
            a = j * step
            self.leaf(
                bell,
                self.base if j % 4 else self.lip,
                0.239,
                0.573,
                a + 0.07 * step,
                a + 0.932 * step,
                1.061,
                0.94,
                5,
                2,
                0.046,
                curl=0.062,
                taper=0.21,
                out=self.motor,
            )
            self.leaf(
                bell, self.slate, 0.019, 0.194, a + 0.092 * step, a + 0.87 * step, 1.067, 0.98, 2, 2, 0.071, out=self.motor
            )
            if j % 3 == 0:
                self.run(bell, self.ice, 0.315, 0.391, a + step * 0.5, step * 0.031, 1.083, 1, True)

    def command(self, origin, scale=1, rake=0.43, arrays=True):
        """A stepped, receding conning tower and low observation deck."""
        f = self.f
        p = V(origin)
        shape = self.form(
            [
                (-0.13, 0, 0, 0.663, 0.295),
                (0.0, 0, 0, 0.718, 0.307),
                (0.11, -0.054, 0, 0.566, 0.234),
                (0.196, -0.119, 0, 0.389, 0.19),
                (0.32, -rake * 0.57, 0, 0.287, 0.151),
                (0.385, -rake * 0.83, 0, 0.354, 0.185),
                (0.474, -rake, 0, 0.234, 0.138),
                (0.541, -rake * 1.112, 0, 0.101, 0.087),
            ],
            self.slate,
            0.723,
            axes=(Y * scale, X * scale, Z * scale),
            origin=p,
            n=17,
            m=20,
            out=self.bridge,
        )
        for i, (a, b, pigment) in enumerate(
            [(0.148, 0.31, self.base), (0.371, 0.491, self.iron), (0.599, 0.688, self.lip), (0.789, 0.858, self.pale)]
        ):
            self.leaf(shape, pigment, a, b, -3.129, 3.129, 1.094, 0.97, 5, 22, 0.024, rise=0.011, out=self.bridge)
        if self.low:
            return
        for i in range(3):
            self.leaf(
                shape,
                self.ice if i == 1 else self.warm,
                0.699 + 0.025 * i,
                0.711 + 0.025 * i,
                -2.713,
                2.713,
                1.043,
                None,
                1,
                24,
                0,
                rise=0,
                out=self.light,
            )
        for i, x in enumerate([-0.48, -0.172, 0.276, 0.43]):
            mast(f, p + X * x * scale + Y * (0.123 if i > 1 else 0.231) * scale, scale * (0.59 - 0.067 * i))
        if arrays:
            for side in [-1, 1]:
                array(f, p + X * 0.022 * scale + Z * (side * 0.275 * scale), 1.273 * scale, scale * 0.36, side)

    def seams(self, s, lo, hi, a, b, n, m, r=1.056, skew=0, shade=None, seed=37):
        """A field of fitted cassettes. A horizontal keyline or a recessed
        slit is cut into a fraction of cassettes to break up the highlight.
        """
        if self.low:
            return
        rng = Random(self.f.k + int((lo + hi + abs(a + b)) * 17271) + seed)
        DA = (b - a) / m
        colors = shade or [self.slate, self.iron, self.slate, self.base]
        for j in range(m):
            row = a + j * DA
            stagger = (j - (m - 1) * 0.5) * skew
            x = lo + stagger
            while x < hi + stagger - 0.002:
                step = (hi - lo) / n * rng.uniform(0.61, 1.57)
                end = min(hi + stagger, x + step)
                k = end - x
                edge = rng.uniform(0.023, 0.043)
                level = r + rng.uniform(-0.011, 0.015)
                self.leaf(
                    s,
                    rng.choice(colors),
                    x + k * 0.021,
                    end - k * 0.021,
                    row + DA * edge,
                    row + DA * (1 - edge),
                    level,
                    r - 0.043,
                    2,
                    2,
                    0.046,
                    skew=skew * 0.93,
                    rise=0.002,
                    out=self.bits,
                )
                if rng.random() < 0.41:
                    self.run(s, self.deep, x + 0.13 * k, end - 0.38 * k, row + DA * 0.5, DA * 0.088, level + 0.003, 2)
                x = end


def animate_bearings(scene, indexed, rings):
    """Blender uses Z-up. Preserve the local SWF rest coordinates at frame 1."""
    import bpy
    from shipworks import bvec

    scene.render.fps = 24
    scene.frame_start = 1
    scene.frame_end = max(int(round(abs(r["period"]) * scene.render.fps)) for r in rings)
    for part in rings:
        hub = bpy.data.objects.new(part["name"], None)
        hub.empty_display_type = "PLAIN_AXES"
        hub.empty_display_size = 0.28
        scene.collection.objects.link(hub)
        hub.location = bvec(part["pivot"])
        hub.rotation_mode = "AXIS_ANGLE"
        direction = 1 if part["period"] > 0 else -1
        for name, entry in indexed.items():
            if entry is part:
                rotor = scene.objects[name]
                rotor.parent = hub
                rotor.location = -hub.location
        for t in [0, 1]:
            hub.rotation_axis_angle = (t * tau * direction, *bvec(part["axis"]))
            hub.keyframe_insert(
                data_path="rotation_axis_angle", index=0, frame=1 + t * int(round(abs(part["period"]) * scene.render.fps))
            )
        hub["period_seconds"] = part["period"]
        for layer in hub.animation_data.action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    for curve in bag.fcurves:
                        for pt in curve.keyframe_points:
                            pt.interpolation = "LINEAR"
                        curve.modifiers.new(type="CYCLES")
    scene.frame_set(1)
    bpy.context.view_layer.update()
