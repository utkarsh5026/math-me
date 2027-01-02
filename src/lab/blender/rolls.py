"""
Roll's two worlds. Run by build.py (no font needed). The app uses the workbasket;
the lamp house was the other one the user could pick (its show is rollSolid.ts in 4b9f4e0).

Workbasket (names start with a): an open sewing basket. The die is a stuffed
felt cushion whose panels Blender's cloth physics blew up against their seams,
with cord sewn along every edge and plain felt dots for pips. Lamp house (b): a
bathhouse at night. The die is a brass lantern and light comes out of its pips.

Pips are only ever plain round dots, never with a ring, a hole or a stitch
round them: a die that looked back scared the user.

One square is 1 wide and the floor is at 0. A die sits round its own middle.
"""
ZERO = np.zeros(3); H = 0.43
GOLD, BRASS, CORD = '#ffc648', '#c98f3a', '#fff1d8'
def swap(v): return np.array([v[0], v[2], v[1]], float)          # the rules have z up and y towards you
NORMAL = {1: [0, 0, 1], 6: [0, 0, -1], 2: [0, 1, 0], 5: [0, -1, 0], 3: [1, 0, 0], 4: [-1, 0, 0]}
# The same as FRAME in rollArt.ts: each face's right and its down.
FRAME = {1: ([1, 0, 0], [0, 1, 0]), 6: ([-1, 0, 0], [0, 1, 0]), 2: ([1, 0, 0], [0, 0, -1]), 5: ([1, 0, 0], [0, 0, 1]), 3: ([0, 0, -1], [0, 1, 0]), 4: ([0, 0, 1], [0, 1, 0])}
PIPS = {1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]}
def spots(f): return [((i % 3) - 1, i // 3 - 1) for i in PIPS[f]]
def onface(shape, f):
    """Something lying on its back (x right, z down, y out), put on a face of the die."""
    v, q = shape; R, D, N = swap(FRAME[f][0]), swap(FRAME[f][1]), swap(NORMAL[f]); turned = np.dot(np.cross(R, N), D) < 0
    return v[:, :1] * R + v[:, 2:] * D + v[:, 1:2] * N, [p[::-1] for p in q] if turned else q
def moved(s, x=0, y=0, z=0): return s[0] + [x, y, z], s[1]
def circle(r, n=28): return [(math.cos(a) * r, math.sin(a) * r) for a in np.arange(n) * 2 * math.pi / n]
def asline(p): return [np.array([a, b, 0]) for a, b in p]
def slab(out_, thick, edge=0.012, holes=()): return flat(solid(list(holes), ZERO, thick, edge, out_))
def stand(s, z=0.0): v, f = s; return np.stack([v[:, 0], -v[:, 2], v[:, 1] + z], 1), f
def rect(hx, hy, r, n=6): return [(math.cos(a) * r + sx * (hx - r), math.sin(a) * r + sy * (hy - r)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 1.5 * math.pi)) for a in np.linspace(a0, a0 + math.pi / 2, n)]
def sheet(nx, ny, fn):
    u, v = np.meshgrid(np.linspace(0, 1, nx), np.linspace(0, 1, ny)); p = np.array(fn(u.ravel(), v.ravel())).T
    return p, [(j * nx + i, (j + 1) * nx + i, (j + 1) * nx + i + 1, j * nx + i + 1) for j in range(ny - 1) for i in range(nx - 1)]
def rope(path, r, n=6):
    """A closed or open tube along many points, with no round ends. Keeps its side level."""
    p = np.array(path, float); d = np.gradient(p, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; v, f = [], []
    for c, t in zip(p, d):
        s = np.cross(t, [0, 1, 0]); s /= np.linalg.norm(s) or 1; u = np.cross(s, t); v += [c + (s * math.cos(a) + u * math.sin(a)) * r for a in np.arange(n) * 2 * math.pi / n]
    for k in range(len(p) - 1): f += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
    return np.array(v), f


# ---------- shared bits: dots, outlines, an arrow ----------
def disc(r, n=28, k=(0.3, 0.6, 0.85, 1)):
    v = [[0, 0, 0]] + [[math.cos(a) * r * q, 0, math.sin(a) * r * q] for q in k for a in np.arange(n) * 2 * math.pi / n]
    return np.array(v), [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)] + [(1 + j * n + i, 1 + j * n + (i + 1) % n, 1 + (j + 1) * n + (i + 1) % n, 1 + (j + 1) * n + i) for j in range(len(k) - 1) for i in range(n)]
soft = lambda hard_: (lambda p: 1 - ss(hard_, 1, np.hypot(p[:, 0], p[:, 2])))
model('rdGlow', hard(disc(1, 32, np.linspace(0.1, 1, 9)), WHITE, 0, tidy=False), lit=lambda p: soft(0)(p) ** 1.5)
model('rdSpot', hard(disc(1, 32, [0.4, 0.7, 0.8, 0.9, 1]), WHITE, 0, tidy=False), lit=soft(0.72))
model('rdDot', hard(at(ball([1, 0.34, 1], 20)), WHITE, 0.1), lit=True)
band = solid([asline(rect(0.4, 0.4, 0.1))], ZERO, 0.004, 0.004, rect(0.455, 0.455, 0.15)); model('rdFrame', hard(flat(band), WHITE, 0.1, crisp=40), lit=True)
model('rdArrow', hard(slab([(-0.3, 0.075), (-0.3, -0.075), (0.02, -0.075), (0.02, -0.22), (0.32, 0), (0.02, 0.22), (0.02, 0.075)], 0.008, 0.006), WHITE, 0.1, crisp=40), lit=True)

# ---------- the cushion die ----------
def panel(half=0.392, extra=1.045, n=27, frames=70):
    """A square of cloth a little too big for the frame it is sewn to, blown out by Blender's cloth physics, so it puckers along its seams."""
    g = np.linspace(-1, 1, n); v = np.array([[x * half * extra, 0.0, z * half * extra] for z in g for x in g]); r = np.random.default_rng(3); v[:, 1] = 0.004 * r.random(len(v))
    ob = to_mesh('panel', v, [(j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1) for j in range(n - 1) for i in range(n - 1)], False)
    rim = [i for i in range(n * n) if i % n in (0, n - 1) or i // n in (0, n - 1)]; grp = ob.vertex_groups.new(name='seam'); grp.add(rim, 1.0, 'REPLACE')
    ob.shape_key_add(name='flat'); k = ob.shape_key_add(name='sewn')
    for i in range(n * n):
        q = v[i].copy(); q[[0, 2]] /= extra
        if i in rim: q[1] = 0
        k.data[i].co = Vector(q)
    k.value = 0; k.keyframe_insert('value', frame=1); k.value = 1; k.keyframe_insert('value', frame=14)
    c = ob.modifiers.new('k', 'CLOTH'); s = c.settings; s.quality = 12; s.mass = 0.25; s.bending_stiffness = 0.25; s.tension_stiffness = s.compression_stiffness = 26; s.shear_stiffness = 12; s.air_damping = 4; s.vertex_group_mass = 'seam'; s.use_pressure = False
    c.collision_settings.use_collision = False; c.point_cache.frame_end = frames; sc = bpy.context.scene; was = sc.gravity.copy(); sc.gravity = (0, 7, 0)
    for fr in range(1, frames + 1): sc.frame_set(fr)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); p = np.array([x.co for x in me.vertices]); f = [tuple(x.vertices) for x in me.polygons]
    sc.gravity = was; bpy.data.objects.remove(ob); print('panel puffs', p[:, 1].min().round(3), 'to', p[:, 1].max().round(3), flush=True)
    return p, f, n
pv, pf, pn = panel()
pv[:, 1] *= 0.06 / pv[:, 1].max()
puffed = lambda x, z: pv[np.argmin((pv[:, 0] - x) ** 2 + (pv[:, 2] - z) ** 2), 1]
SEAM = 0.385
skin = [onface((pv + [0, SEAM, 0], pf), f) for f in NORMAL]
cords = [hard(tube([[a * SEAM if k != ax else t * 0.33 for k, a in zip(range(3), (a_, b_, c_))] for t in (-1, 0, 1)], 0.032, 9, 7), CORD, 0.1) for ax in range(3) for a_, b_, c_ in [tuple(np.insert(q, ax, 0)) for q in ((1, 1), (1, -1), (-1, 1), (-1, -1))]]
knobs = [hard(at(ball(0.04, 12), x * SEAM * 0.985, y * SEAM * 0.985, z * SEAM * 0.985), CORD, 0.1) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
model('aDie', *[hard(s, WHITE, 0.05) for s in skin], reach=0.25)
model('aCord', *cords, *knobs, lit=True)
for f in NORMAL: model(f'aPip{f}', *[hard(onface(moved(at(ball([0.088, 0.026, 0.088], 18)), x * 0.215, SEAM + puffed(x * 0.215, z * 0.215) + 0.002, z * 0.215), f), WHITE, 0.05) for x, z in spots(f)], lit=True)

# ---------- the basket ----------
def quilt(u, v):
    x, z = u * 2 - 1, v * 2 - 1; q = 0.478; e = np.minimum(1 - np.abs(x), 1 - np.abs(z))
    rr = lambda t, o: np.sign(t) * (np.abs(t) ** 1) * q
    return rr(x, z), -0.05 + 0.05 * ss(0, 0.16, e) + 0.022 * np.cos(x * math.pi / 2) * np.cos(z * math.pi / 2) - 0.014 * np.exp(-((e - 0.17) / 0.045) ** 2), rr(z, x)
def dash(x, z, ry): return at((np.array([[a, b, c] for a in (-0.032, 0.032) for b, c in ((0, -0.008), (0.009, 0), (0, 0.008))]), [(0, 1, 4, 3), (1, 2, 5, 4), (0, 2, 1), (3, 4, 5)]), x, 0.001, z, ry=ry)
ST = 0.478 * 0.83
model('aTile', hard(sheet(23, 23, quilt), WHITE, 0.03), reach=0.2)
model('aStitch', *[hard(dash(*((t, s * ST, 0) if k else (s * ST, t, math.pi / 2))), WHITE, 0.05) for k in (0, 1) for s in (-1, 1) for t in np.linspace(-0.33, 0.33, 6)], lit=True)
# The nest: a fat satin roll round a hollow just the die's size.
def squircle(h, r, n=10): return [[a, 0, b] for a, b in rect(h, h, r, n)]
def closed(p): return list(p) + [p[0]]
roll_ = rope(closed(squircle(0.475, 0.13, 9)), 1, 10); c0 = np.array(closed(squircle(0.475, 0.13, 9)))
def fat(path, rr, n=10):
    v, f = rope(path, 1, n); c = np.repeat(np.array(path, float), n, 0); k = np.repeat(rr, n); return c + (v - c) * k[:, None], f
L = len(c0); model('aNest', hard(fat(c0, 0.05 + 0.007 * np.cos(np.arange(L) * math.pi)), GOLD, 0.55), reach=0.2)
model('aPad', hard(at(rbox(0.46, 0.02, 0.46, 0.02, 2, 2), y=-0.1), WHITE, 0.35), lit=True)
# A cotton reel.
spin = lambda pts, n=32, steps=30: lathe(curve([[*p, 0] for p in pts], steps)[:, :2], n)
WOOD = '#f0c48c'
def end(y, s): return at(spin([[0, 0], [0.34, 0], [0.4, 0.02], [0.41, 0.05], [0.37, 0.085], [0.1, 0.09], [0.075, 0.07], [0, 0.07]], 32, 34), y=y, s=[1, s, 1])
model('aReel', hard(end(0.44, 1), WOOD, 0.3, [(lambda x, y, z: 1 - ss(0.07, 0.11, np.hypot(x, z)), '#8a5230')]), hard(end(0.09, -1), WOOD, 0.3), reach=0.3)
ys = np.linspace(0.08, 0.45, 71); model('aThread', hard(lathe([[0.315 + 0.02 * math.sin((y - 0.08) / 0.37 * math.pi) + 0.011 * abs(math.sin(k * math.pi / 5)), y] for k, y in enumerate(ys)], 26), WHITE, 0.25), reach=0.2)
# A ball of wool: wound this way and that.
bv, bf = ball(1, 56); d1, d2, d3 = (np.array(q) / np.linalg.norm(q) for q in ([1, 0.4, 0.2], [-0.3, 1, 0.5], [0.3, -0.5, 1]))
which = np.argmax(np.stack([np.sin(bv @ d * 2.6 + o) for d, o in ((d1, 0.4), (d2, 1.5), (d3, 2.9))]), 0); wool = np.choose(which, [np.sin(bv @ d * 46) for d in (d2, d3, d1)])
model('aWool', hard((bv * (1 + 0.022 * wool[:, None]), bf), WHITE, 0.03), reach=0.2)
BACK = 0.62   # how much room there is between the board and the lid
def braid(path, r=0.085):
    """Three canes wound round each other."""
    p = np.array(path, float); d = np.gradient(p, axis=0); ds = np.linalg.norm(d, axis=1); s = np.cumsum(ds); d /= ds[:, None]; side = np.cross(d, [0, 1, 0]); side /= np.linalg.norm(side, axis=1)[:, None]; out = []
    for k in range(3):
        a = s * 8.5 + k * 2 * math.pi / 3; out.append(rope(p + side * (np.cos(a) * r * 0.62)[:, None] + np.array([0, 1, 0]) * (np.sin(a) * r * 0.62)[:, None], r * 0.66, 6))
    return out
CANE = ['#d99a58', '#e6b06c', '#c98646']
def walk(a, b, k): return [list(np.array(a) + (np.array(b) - a) * t) for t in np.linspace(0, 1, k, endpoint=False)]
for n in (3, 4, 5):   # 3 is How to play
    h, e = n / 2, n / 2 + 0.17; b = -h - BACK
    path = [[-e, 0.1, z] for z in np.linspace(b - 0.05, h + 0.02, 11 * n)] + [[-e + 0.15 - 0.15 * math.cos(a), 0.1, h + 0.02 + 0.15 * math.sin(a)] for a in np.linspace(0.2, math.pi / 2, 5)]
    path += [[x, 0.1, h + 0.17] for x in np.linspace(-e + 0.24, e - 0.24, 10 * n)] + [[-x, y, z] for x, y, z in path[11 * n:][:5][::-1]] + [[e, 0.1, z] for z in np.linspace(h + 0.02, b - 0.05, 11 * n)]
    model(f'aRim{n}', *[hard(s, c, 0.25) for s, c in zip(braid(path), CANE)], reach=0.25)
    # Woven sides, in front where you see them: canes going over and under the stakes.
    steps = np.linspace(-e - 0.08, e + 0.08, int((2 * e) / 0.07)); weave = [hard(rope([[x, -0.05 - 0.085 * k, h + 0.2 + 0.03 * math.sin(x * math.pi / 0.15 + k * math.pi)] for x in steps], 0.042, 5), CANE[k % 3], 0.2) for k in range(9)]
    model(f'aWick{n}', *weave, reach=0.2)
    # The lid: a buttoned cushion in a cane frame, standing on 0.
    w, t = h + 0.3, 0.42 * n + 0.28; cx, cy = round(2 * w / 0.62), round(t / 0.5)
    def tuft(u, v):
        a, q = u * cx, v * cy; near_ = np.full(len(a), 9.0)
        for i in range(-1, cx + 2):
            for j in range(-1, cy + 2): near_ = np.minimum(near_, np.hypot(a - i - (0.5 if j % 2 else 0), (q - j) * 0.85))
        fold = np.abs(np.sin((a + q * 0.5) * math.pi)) * np.abs(np.sin((a - q * 0.5) * math.pi)); edge = ss(0, 0.05, np.minimum(u, 1 - u)) * ss(0, 0.07, np.minimum(v, 1 - v))
        return (u * 2 - 1) * (w - 0.1), 0.05 + v * (t - 0.1), (0.13 * np.sqrt(np.clip(near_, 0, 0.5)) + 0.03 * fold) * edge
    studs = [hard(at(ball([0.05, 0.05, 0.03], 12), ((i + (0.5 if j % 2 else 0)) / cx * 2 - 1) * (w - 0.1), 0.05 + j / cy * (t - 0.1), 0.03), '#fff0cf', 0.3) for j in range(1, cy) for i in range(1 - j % 2, cx)]
    model(f'aLid{n}', hard(sheet(12 * cx, 11 * cy, tuft), WHITE, 0.05), *studs, reach=0.3)
    edge_ = walk([-w, 0, 0.02], [-w, t - 0.2, 0.02], 8 * n // 2) + [[-w + 0.2 - 0.2 * math.cos(a), t - 0.2 + 0.2 * math.sin(a), 0.02] for a in np.linspace(0, math.pi / 2, 7)] + walk([-w + 0.24, t, 0.02], [w - 0.24, t, 0.02], 10 * n) + [[w - 0.2 + 0.2 * math.sin(a), t - 0.2 + 0.2 * math.cos(a), 0.02] for a in np.linspace(0, math.pi / 2, 7)] + walk([w, t - 0.24, 0.02], [w, 0, 0.02], 8 * n // 2)
    ed = np.array(edge_); model(f'aEdge{n}', *[hard((np.stack([v[:, 0], v[:, 2] * -1, v[:, 1]], 1), f), c, 0.25) for (v, f), c in zip(braid(np.stack([ed[:, 0], ed[:, 2], -ed[:, 1]], 1), 0.1), CANE)], lit=True)
# The mirror is set in an embroidery hoop, 1 from its middle to the glass's edge, facing you.
ringy = lambda R_, r, n=44: rope([[math.cos(a) * R_, math.sin(a) * R_, 0] for a in np.linspace(0, 2 * math.pi, n + 1)], r, 8)
model('aHoop', hard(at(ringy(1.06, 0.075), s=[1, 1, 1.4]), '#e9b26c', 0.4), hard(at(ringy(1.2, 0.07), s=[1, 1, 1.2]), '#f7cf90', 0.4), hard(at(rbox(0.15, 0.09, 0.09, 0.04, 2, 3), y=1.34), GOLD, 0.8), hard(at(lathe([[0, -0.1], [0.1, -0.1], [0.11, -0.06], [0.11, 0.06], [0.1, 0.1], [0, 0.1]], 14), 0.25, 1.34, 0, rz=math.pi / 2), GOLD, 0.8), lit=True)
model('aTag', hard(stand(slab(rect(0.5, 0.5, 0.16), 0.05, 0.05)), WHITE, 0.1), lit=True)

# ---------- the lantern die ----------
GAP = 0.232
def plate(f):
    holes = [asline([(x * GAP + a, -z * GAP + b) for a, b in circle(0.088, 24)]) for x, z in spots(f)]
    return onface(moved(slab(rect(0.372, 0.372, 0.06), 0.012, 0.01, holes), y=H - 0.022), f)
bars = [hard(tube([[a * 0.392 if k != ax else t * 0.34 for k, a in zip(range(3), q)] for t in (-1, 0, 1)], 0.038, 10, 7), GOLD, 1.0) for ax in range(3) for q in [tuple(np.insert(p, ax, 0)) for p in ((1, 1), (1, -1), (-1, 1), (-1, -1))]]
orbs = [hard(at(ball(0.055, 14), x * 0.385, y * 0.385, z * 0.385), GOLD, 1.0) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
model('bDie', *[hard(plate(f), WHITE, 0.9, crisp=40) for f in NORMAL], *bars, *orbs, lit=True)
model('bCore', hard(rbox(H - 0.045, H - 0.045, H - 0.045, 0.06, 2, 3), WHITE, 0.2), lit=True)
for f in NORMAL: model(f'bPip{f}', *[hard(onface(moved(at(ball([0.084, 0.02, 0.084], 16)), x * GAP, H - 0.026, z * GAP), f), WHITE, 0.1) for x, z in spots(f)], lit=True)
# ---------- the bathhouse ----------
def eight(r, k=0.765): return [(math.cos(a) * r * (1 if i % 2 == 0 else k), math.sin(a) * r * (1 if i % 2 == 0 else k)) for i, a in enumerate(np.arange(16) * math.pi / 8)]
model('bTile', hard(at(rbox(0.482, 0.05, 0.482, 0.03, 4, 3), y=-0.05), WHITE, 0.5), lit=True)
model('bStar', hard(moved(slab(eight(0.34), 0.006, 0.005), y=0.001), WHITE, 0.5, crisp=40), *[hard(moved(slab([(0.1 * math.cos(a) + sx * 0.39, 0.1 * math.sin(a) + sy * 0.39) for a in np.arange(4) * math.pi / 2], 0.006, 0.005), y=0.001), WHITE, 0.5, crisp=40) for sx in (-1, 1) for sy in (-1, 1)], lit=True)
model('bNest', hard(flat(solid([asline(rect(0.445, 0.445, 0.07))], ZERO, 0.03, 0.02, rect(0.497, 0.497, 0.09))), GOLD, 1.0, crisp=40), lit=True)
# A copper washtub, full of foam.
tub = spin([[0, 0], [0.26, 0], [0.3, 0.02], [0.325, 0.1], [0.37, 0.3], [0.395, 0.335], [0.39, 0.37], [0.36, 0.37], [0.34, 0.33], [0.32, 0.3], [0, 0.29]], 34, 44)
model('bTub', hard(tub, '#d98a5a', 1.0), lit=True)
r_ = np.random.default_rng(5); foam = [(at(ball([0.31, 0.08, 0.31], 22), y=0.31), WHITE)]
for k in range(15):
    a, d, s_ = k * 2.4, 0.07 * math.sqrt(k), r_.uniform(0.07, 0.125); foam.append((at(ball(s_, 14), math.cos(a) * d, 0.37 + 0.06 * (1 - d / 0.28) + r_.uniform(0, 0.03), math.sin(a) * d), WHITE))
model('bFoam', melt(foam, 0.02, 1500, 0.02, 2, 0.35), reach=0.15)
TALL = 2.15
for n in (4, 5):
    w = n / 2 + 0.62; lobes = n + 1; step = 2 * w / lobes; top_ = [(w, 0)]
    for k in range(lobes):
        c = w - step * (k + 0.5); top_ += [(c + math.cos(a) * step * 0.47, TALL - 0.12 + math.sin(a) * step * 0.4) for a in np.linspace(0, math.pi, 9)]
    model(f'bWall{n}', hard(stand(slab(top_ + [(-w, 0)], 0.1, 0.05), -0.15), WHITE, 0.03, crisp=35), lit=True)
    model(f'bBand{n}', hard(at(rbox(w - 0.02, 0.19, 0.03, 0.02, 4, 2), y=0.2, z=-0.045), '#3f8f78', 0.6), *[hard(stand(slab([(-w + (k + 0.5) * 2 * w / (2 * n + 2) + a, 0.2 + b) for a, b in eight(0.15)], 0.012, 0.008), -0.01), '#f0cfa4', 0.6, crisp=40) for k in range(2 * n + 2)], hard(at(rbox(w + 0.02, 0.035, 0.06, 0.03, 4, 3), y=0.42, z=-0.03), '#f3c9a0', 0.3), lit=True)
    model(f'bSide{n}', hard(at(rbox(0.2, 0.2, (n + 0.86) / 2, 0.09, 6, 4), y=0.0, z=-0.2), WHITE, 0.05), lit=True)
    model(f'bStep{n}', hard(at(rbox(w, 0.14, 0.16, 0.08, 8, 4), y=-0.11), WHITE, 0.05), lit=True)
model('bPost', hard(spin([[0, 0], [0.2, 0], [0.22, 0.06], [0.17, 0.12], [0.15, 0.2], [0.14, 0.5], [0.16, 0.58], [0.21, 0.62], [0.2, 0.68], [0.12, 0.7], [0.19, 0.84], [0.1, 1.0], [0.025, 1.08], [0, 1.13]], 26, 46), WHITE, 0.05), reach=0.4)
# Where a pip's light has to fall: a small brass ring let into the wall, facing you.
ys = np.linspace(0, 1, 7); model('bBeam', hard((np.array([[math.cos(a), y, math.sin(a)] for y in ys for a in np.arange(14) * 2 * math.pi / 14]), [(j * 14 + i, (j + 1) * 14 + i, (j + 1) * 14 + (i + 1) % 14, j * 14 + (i + 1) % 14) for j in range(6) for i in range(14)]), WHITE, 0), lit=lambda p: 1 - 0.8 * p[:, 1])
# A block's shadow: from x 0 to 1, widening, fading out.
model('bShade', hard(sheet(12, 9, lambda u, v: (u, u * 0, (v - 0.5) * (1 + 0.9 * u))), WHITE, 0, tidy=False), lit=lambda p: (1 - p[:, 0]) * (1 - ss(0.7, 1, np.abs(p[:, 2]) / (0.5 + 0.45 * p[:, 0]))))

# ---------- what things are made of ----------
def felt(node, co):
    a = node('TexNoise', [('Vector', co)], Scale=5.0, Detail=6.0, Roughness=0.7).outputs[0]; b = node('TexNoise', [('Vector', node('Mapping', [('Vector', co)], Scale=(14, 90, 1), Rotation=(0, 0, 0.6)).outputs[0])], Scale=1.3, Detail=4.0).outputs[0]; c = node('TexNoise', [('Vector', node('Mapping', [('Vector', co)], Scale=(90, 12, 1), Rotation=(0, 0, 0.9)).outputs[0])], Scale=1.2, Detail=4.0).outputs[0]
    m = lambda p, q: node('MixRGB', [(1, p), (2, q)], i0=1.0, _blend_type='MULTIPLY').outputs[0]
    return m(m(ramp(node, a, [(0.3, 0.86), (0.7, 1.0)]), ramp(node, b, [(0.32, 0.72), (0.55, 1.0)])), ramp(node, c, [(0.32, 0.74), (0.55, 1.0)]))
def plaster(node, co):
    a = node('TexNoise', [('Vector', co)], Scale=2.2, Detail=7.0, Roughness=0.62).outputs[0]; b = node('TexNoise', [('Vector', node('Mapping', [('Vector', co)], Scale=(1, 3.5, 1)).outputs[0])], Scale=6.0, Detail=5.0).outputs[0]
    return node('MixRGB', [(1, ramp(node, a, [(0.3, 0.78), (0.7, 1.0)])), (2, ramp(node, b, [(0.35, 0.84), (0.6, 1.0)]))], i0=1.0, _blend_type='MULTIPLY').outputs[0]
picture('roll-felt', felt, 256, 72, '../../components')
