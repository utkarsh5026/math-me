"""
Mines' two worlds. Run by build.py (needs FONT, see slide.py).

Honeycomb mine: a wall of crunchy honeycomb in a warm cave, with a timber frame,
lumps of rock candy and a little cart. Mole's garden: a wooden bed of turf, and
the mole who lives under it. Both share the bombs, the sweets and the flag.

The board faces you: x to the right, y up, z towards you, and a cell is 1 wide
with its floor at 0. A lid stands on that floor. Each lid comes whole and in
pieces, broken by Blender along the same lines every time: which of the three
breaks a cell gets depends on where it is and on nothing else.
"""
from mathutils import noise as mnoise
face_font = bpy.data.fonts.load(os.environ.get('FONT', '/tmp/fredoka.ttf'))
ZERO = np.zeros(3); R = np.random.default_rng(7)
TAU = 2 * math.pi


def circle(r, n=32): return [(math.cos(a) * r, math.sin(a) * r) for a in np.arange(n) * TAU / n]
def slab(outline_, thick, edge=0.012, holes=()): return flat(solid(list(holes), ZERO, thick, edge, outline_))
def upright(s, z=0.0): v, f = s; return np.stack([v[:, 0], -v[:, 2], v[:, 1] + z], 1), f
def moved(p, x=0, y=0, z=0): return (p[0] + [x, y, z], *p[1:])
def noisy(v, f, seed=0.0): return np.array([mnoise.noise(Vector((x * f + seed, y * f - seed, z * f + seed * 2))) for x, y, z in v])
def lumpy(s, amount, f=4.0, seed=0.0, up=None):
    """Pushes the corners in and out by soft noise; `up` says how much at each."""
    v, q = s; v = v.copy(); n = noisy(v, f, seed) * amount * (up(v) if up else 1); d = v / (np.linalg.norm(v, axis=1)[:, None] + 1e-6)
    return v + d * n[:, None], q
def spots(seed, n, lo, hi, box=0.44):
    """Round marks on the face of a lid, for paint."""
    r = np.random.default_rng(seed); c = r.uniform(-box, box, (n, 2)); s = r.uniform(lo, hi, n)
    return lambda x, y, z: np.max([ss(1.15, 0.8, np.hypot(x - a, y - b) / k) for (a, b), k in zip(c, s)], axis=0) * (z > 0.12)


def shatter(shape, seeds):
    """Breaks a closed shape round its seeds. Each piece is (its outside, its broken faces)."""
    import bmesh
    v, f = shape; out = []
    for i, a in enumerate(seeds):
        b = bmesh.new(); vs = [b.verts.new(p) for p in v]
        for q in f: b.faces.new([vs[k] for k in q])
        bmesh.ops.recalc_face_normals(b, faces=b.faces); inner = b.faces.layers.int.new('in')
        for j, c in enumerate(seeds):
            if i == j: continue
            n = Vector(c) - Vector(a); mid = (Vector(c) + Vector(a)) / 2
            cut = bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], dist=1e-5, plane_co=mid, plane_no=n, clear_outer=True)
            edge = [e for e in cut['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
            if edge:
                for q in bmesh.ops.triangle_fill(b, use_beauty=True, use_dissolve=False, edges=edge, normal=n)['geom']:
                    if isinstance(q, bmesh.types.BMFace): q[inner] = 1
        b.verts.index_update(); p = np.array([x.co for x in b.verts]); skin, core = [], []
        for q in b.faces: (core if q[inner] else skin).append(tuple(x.index for x in q.verts))
        b.free(); out.append(((p, skin), (p, core)))
    return out


def used(s):
    """Only the corners its faces use."""
    v, f = s; ids = sorted({k for q in f for k in q}); to = {k: i for i, k in enumerate(ids)}; return v[ids], [tuple(to[k] for k in q) for q in f]


SEEDS = [
    [(-0.24, 0.2, 0.15), (0.2, 0.24, 0.15), (0.02, -0.22, 0.2)],
    [(-0.25, -0.05, 0.15), (0.14, 0.27, 0.18), (0.22, -0.2, 0.15)],
    [(0.24, 0.12, 0.15), (-0.2, 0.25, 0.2), (-0.16, -0.22, 0.15), (0.25, -0.3, 0.15)],
]
def lid(name, shape, col, shine, paint, inside, crisp=None, reach=0.3):
    near_ = [at(rbox(0.5, 0.5, 0.05, 0.01, 1, 1), z=-0.05)]
    model(name, hard(shape, col, shine, paint, crisp), near=near_, reach=reach)
    for k, seeds in enumerate(SEEDS):
        for j, (skin, core) in enumerate(shatter(shape, seeds)):
            model(f'{name}{k}{j}', hard(used(skin), col, shine, paint, crisp), hard(lumpy(used(core), 0.02, 9), *inside), lit=True)


# ---------- both: the number plate, the ring, the flag, the bomb, the sweets ----------
# The plate lies on its back: what faces up shows the picture of the number.
model('mPlate', hard(rbox(0.475, 0.03, 0.475, 0.03, 2, 2), WHITE, 0.1), lit=True)
model('mRing', hard(upright(slab(rounded(0.475, 0.1, 6), 0.012, 0.008, [[np.array([a, b, 0]) for a, b in rounded(0.415, 0.07, 6)]])), WHITE, 0.2, crisp=40), lit=True)
# The flag's foot is at 0 and it stands towards you, leaning up the board. Six shapes of one flutter.
model('mPole', hard(tube([[0, 0, 0], [0, 0, 0.56]], 0.034, 10, 4), '#fff3dc', 0.3), hard(at(ball(0.058, 14), z=0.58), '#ffc83d', 0.7), hard(at(ball([0.1, 0.1, 0.03], 16)), '#e8c9a0', 0.1), lit=True)
CW, CH = 12, 6
for k in range(6):
    def cloth(u, v, k=k): w = math.sin(u * 6.2 - k * TAU / 6) * 0.055 * u ** 0.7; return [u * 0.46, w, 0.545 - (0.02 + v * 0.26) + (0.13 - v * 0.26) * u * 0.92 - 0.13 * 0]
    def tri(u, v, k=k):
        x = u * 0.5; half = 0.165 * (1 - u * 0.94); w = math.sin(u * 6.2 - k * TAU / 6) * 0.06 * u ** 0.7; return [x, w, 0.37 + (0.5 - v) * 2 * half]
    v, f = [], []
    for side in (-1, 1):
        o = len(v); v += [list(np.array(tri(i / CW, j / CH)) + [0, side * 0.009, 0]) for j in range(CH + 1) for i in range(CW + 1)]
        for j in range(CH):
            for i in range(CW): a = o + j * (CW + 1) + i; q = (a, a + 1, a + CW + 2, a + CW + 1); f.append(q if side < 0 else q[::-1])
    n = len(v) // 2
    rim = [j * (CW + 1) for j in range(CH + 1)] + [CH * (CW + 1) + i for i in range(1, CW + 1)] + [j * (CW + 1) + CW for j in range(CH - 1, -1, -1)] + [i for i in range(CW - 1, 0, -1)]
    f += [(a, b, b + n, a + n) for a, b in zip(rim, rim[1:] + rim[:1])]
    model(f'mCloth{k}', hard((np.array(v), f), '#ff6f6f', 0.15, [(lambda x, y, z: ss(0.1, 0.5, x) * 0.5, '#ff9a8a')]), lit=True)
# A candy bomb, its face towards you. The fuse ends at (0.2, 0.5, 0.06).
model('mBomb', hard(ball([0.36, 0.35, 0.34], 28), '#9a7bd0', 0.75, [(lambda x, y, z: ss(0.1, 0.5, y) * 0.35, '#c8b0f0')]), hard(at(lathe([[0, 0.07], [0.1, 0.07], [0.115, 0.055], [0.115, -0.04], [0, -0.04]], 20), 0.07, 0.35, 0.02, rz=-0.25), '#ffc4dc', 0.5),
      hard(tube([[0.09, 0.39, 0.02], [0.11, 0.48, 0.03], [0.17, 0.52, 0.05], [0.2, 0.5, 0.06]], 0.024, 8, 10), '#fff0d0', 0.1), reach=0.3)
# A wrapped sweet: a ball with a swirl, and two twists of paper.
def twist(s):
    v, f = [], []; n = 30
    for r, x in ((0.05, 0.2), (0.085, 0.26), (0.15, 0.33), (0.2, 0.41), (0.19, 0.415), (0.13, 0.335), (0.07, 0.265), (0.03, 0.21)):
        v += [[s * x + 0.022 * math.cos(a * 7) * (r / 0.2), math.cos(a) * r * (1 + 0.1 * math.cos(a * 7)), math.sin(a) * r * (1 + 0.1 * math.cos(a * 7)) * 0.8] for a in np.arange(n) * TAU / n]
    for k in range(7): f += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
    return np.array(v), f
swirl = [(lambda x, y, z: (np.sin(np.arctan2(y, x) * 4 + np.hypot(x, y) * 17) > 0.15) * ss(0.0, 0.05, z), '#fff4fa')]
model('mSweet', hard(ball([0.24, 0.24, 0.21], 40), WHITE, 0.9, swirl), hard(twist(1), WHITE, 0.5), hard(twist(-1), WHITE, 0.5), reach=0.25)
# What a pop leaves: a flat splash of icing with sprinkles in it.
spl = [(math.cos(a) * (0.33 + 0.09 * math.cos(a * 7) + 0.03 * math.sin(a * 3)), math.sin(a) * (0.33 + 0.09 * math.cos(a * 7) + 0.03 * math.sin(a * 3))) for a in np.arange(70) * TAU / 70]
sprink = [hard(at(rbox(0.04, 0.014, 0.014, 0.013, 1, 2), x, y, 0.045, rz=r), c, 0.4) for x, y, r, c in [(0.2, 0.14, 0.5, '#ffc83d'), (-0.2, 0.16, -0.7, '#57cfa6'), (0.1, -0.24, 0.2, '#8fd8ff'), (-0.23, -0.1, 1.2, '#b79bff'), (0.26, -0.06, -1.0, WHITE), (-0.03, 0.27, 0.1, '#ff8fb8')]]
model('mSplat', hard(upright(slab(spl, 0.02, 0.018)), '#ffa3c6', 0.8, crisp=50), *sprink, lit=True)
model('mCrumb', hard(lumpy(rbox(0.5, 0.42, 0.36, 0.2, 2, 2), 0.25, 1.4, 3), WHITE, 0.2), lit=True)

# ---------- honeycomb mine ----------
HONEY, AMBER, TOFFEE, WALL, WOOD, WOOD2 = '#f6b048', '#ffd486', '#c9762e', '#8f5a58', '#a87a6c', '#6e4a50'
block = lumpy(at(rbox(0.465, 0.465, 0.17, 0.085, 5, 2), z=0.17), 0.05, 3.1, 1.7, lambda v: ss(0.02, 0.2, v[:, 2]))
lid('mComb', block, HONEY, 0.55, [(lambda x, y, z: ss(0.22, 0.36, z + 0.06 * (y - x)) * 0.75, AMBER), (lambda x, y, z: ss(0.12, 0.0, z) * 0.55, TOFFEE), (spots(3, 15, 0.025, 0.07), '#e2912f')], (AMBER, 0.5, [(lambda x, y, z: (np.sin(x * 46) * np.sin(y * 46) * np.sin(z * 46) > 0.18) * 0.8, '#e2912f')]))
# Rock candy: clumps of six-sided crystals, white here and coloured by the show.
def crystal(h, r): return lathe([[0, -0.05], [r * 0.9, -0.05], [r, h * 0.72], [r * 0.45, h * 0.95], [0, h]], 6)
def clump(n, big, fan):
    """Crystals fanned out from one foot, tallest in the middle."""
    out = []
    for k in range(n):
        u = (k - (n - 1) / 2) / max(1, (n - 1) / 2); h = big * (1 - 0.45 * abs(u)) * (1, 0.82, 0.94)[k % 3]; d = (0.0, 0.16, -0.14)[k % 3] * big
        out.append(hard(at(crystal(h, big * (0.2 - 0.05 * abs(u))), u * big * 0.3, 0, d, rx=d / big * 2.2, rz=-u * fan, ry=k * 1.3), WHITE, 1.0, crisp=25))
    return out
for k, c in enumerate(((5, 1.0, 0.75), (3, 0.8, 0.5), (7, 0.9, 1.0))): model(f'mRock{k}', *clump(*c), lit=lambda p: np.clip(0.5 + p[:, 1] * 0.75, 0.4, 1))
# The cave: one skin from the ceiling to the ground, open where the board is. 7 by 7, its middle at (0, 1.05).
def sheet(xs, ys, f): g = len(xs); return np.array([f(x, y) for y in ys for x in xs]), [(j * g + i, j * g + i + 1, (j + 1) * g + i + 1, (j + 1) * g + i) for j in range(len(ys) - 1) for i in range(g - 1)]
def cave(x, y):
    out = max(abs(x) - 3.62, abs(y - 1.05) - 3.62); k = max(0, min(1, out / 0.5)); n = mnoise.noise(Vector((x * 0.9, y * 0.9, 3))) + 0.5 * mnoise.noise(Vector((x * 2.3, y * 2.3, 9)))
    z = -0.35 + k * (0.65 + 0.55 * n) + max(0, out - 0.3) * 0.5
    low = max(0, min(1, (-2.95 - y) / 0.55)); return [x, y, z * (1 - low) + low * (-1.6 + 0.12 * n)]
back = sheet(np.linspace(-5.4, 5.4, 82), np.linspace(-5.6, 6.6, 92), cave)
model('mCave', hard(back, WALL, 0.25, [(lambda x, y, z: ss(-0.25, 0.25, noisy(np.stack([x, y, z], 1), 1.1, 5)) * 0.5, '#ab7268'), (lambda x, y, z: (ss(0.3, 0.42, noisy(np.stack([x, y * 2.4, z], 1), 1.9, 2))) * 0.6, '#e0a070'), (lambda x, y, z: ((np.abs(x) < 3.5) & (np.abs(y - 1.05) < 3.5)) * 0.8, '#5a3226')], tidy=False), reach=1.1)
def floor_(x, z): n = mnoise.noise(Vector((x * 0.8, 4, z * 0.8))) + 0.4 * mnoise.noise(Vector((x * 2.6, 1, z * 2.6))); return [x, -4.88 + 0.07 * n, -z]
model('mGround', hard(sheet(np.linspace(-5.4, 5.4, 56), np.linspace(-3.2, 2.6, 34), floor_), '#a06a62', 0.1, [(lambda x, y, z: ss(-0.2, 0.3, noisy(np.stack([x, y, z], 1), 1.3, 8)) * 0.5, '#c08a78')], tidy=False), lit=True)
def grain(a): return [(lambda x, y, z: ss(0.1, 0.5, noisy(np.stack([x, y, z], 1) * (a), 2.2, 1)) * 0.45, WOOD2), (lambda x, y, z: ss(0.05, 0.3, noisy(np.stack([x, y, z], 1) * (a), 5.1, 6)) * 0.2, '#f0c088')]
def beam(w, h, a): return lumpy(rbox(w, h, 0.2, 0.07, 9, 3), 0.05, 1.3, w)
model('mPost', hard(beam(0.2, 3.95, 0), WOOD, 0.15, grain([5, 0.5, 5])), reach=0.4)
model('mLintel', hard(beam(4.0, 0.22, 0), WOOD, 0.15, grain([0.5, 5, 5])), reach=0.4)
model('mPeg', hard(ball([0.085, 0.085, 0.05], 14), '#ffe0a0', 0.7), lit=True)
# The cart: a tub with a round rim, on four wheels. The load goes in at y 0.9.
def tub():
    o, i = [], []
    for (w, d), y in (((0.72, 0.42), 0.3), ((0.86, 0.5), 0.55), ((1.0, 0.58), 0.98)): o.append([(x * 1.0, y, z) for x, z in [(a * w / 1.0, b * d) for a, b in rounded(1.0, 0.28, 6)]])
    n = len(o[0]); inn = [[(x * 0.92, max(y, 0.42), z * 0.9) for x, y, z in r] for r in o[::-1]]; rings = o + inn; v = [p for r in rings for p in r]; f = [(k * n + a, k * n + (a + 1) % n, (k + 1) * n + (a + 1) % n, (k + 1) * n + a) for k in range(len(rings) - 1) for a in range(n)]
    v += [[0, 0.3, 0], [0, 0.42, 0]]; l = (len(rings) - 1) * n; f += [(len(v) - 2, (a + 1) % n, a) for a in range(n)] + [(len(v) - 1, l + a, l + (a + 1) % n) for a in range(n)]; return np.array(v, float), f
rim = [[a * 1.0, 0.98, b * 0.58] for a, b in rounded(1.0, 0.28, 6)]; rim += rim[:1]
wheel = lathe([[0, 0.06], [0.12, 0.07], [0.13, 0.045], [0.22, 0.045], [0.25, 0.02], [0.25, -0.05], [0, -0.05]], 26)
model('mCart', hard(tub(), '#58b7a5', 0.5, [(lambda x, y, z: (np.abs(y - 0.55) < 0.05) * 1.0, '#ffe0a0')]), hard(tube(rim, 0.055, 8, 64), '#ffe0a0', 0.6), *[hard(at(ball([0.05, 0.05, 0.03], 12), x, 0.77, 0.575), '#ffe0a0', 0.7) for x in (-0.62, 0, 0.62)], reach=0.4)
model('mWheel', hard(at(wheel, rx=math.pi / 2), '#7a5a68', 0.5, [(lambda x, y, z: (np.hypot(x, y) < 0.125) * 1.0, '#ffe0a0')]), lit=True)
sleeper = [hard(at(rbox(0.16, 0.05, 0.62, 0.04, 2, 2), x, 0.02, 0), WOOD2, 0.1) for x in np.arange(-5, 5.1, 0.95)]
model('mRail', *sleeper, *[hard(tube([[-5.4, 0.12, z], [0, 0.12, z], [5.4, 0.12, z]], 0.045, 8, 8), '#d8c0c8', 0.9) for z in (-0.4, 0.4)], lit=True)
model('mLamp', hard(lathe([[0, 0.34], [0.05, 0.33], [0.15, 0.25], [0.16, 0.22], [0, 0.22]], 22), '#e0a040', 0.9), hard(lathe([[0, -0.2], [0.17, -0.2], [0.18, -0.24], [0.14, -0.29], [0, -0.29]], 22), '#e0a040', 0.9), *[hard(tube([[math.cos(a) * 0.15, -0.2, math.sin(a) * 0.15], [math.cos(a) * 0.15, 0.24, math.sin(a) * 0.15]], 0.014, 6, 3), '#e0a040', 0.9) for a in np.arange(4) * TAU / 4 + 0.6], hard(tube([[math.cos(a) * 0.07, 0.38 + math.sin(a) * 0.07, 0] for a in np.linspace(-1, 4.2, 12)], 0.014, 6, 12), '#e0a040', 0.9), lit=True)
model('mGlass', hard(lathe(curve([[0, -0.2, 0], [0.11, -0.2, 0], [0.15, 0, 0], [0.11, 0.22, 0], [0, 0.22, 0]], 14)[:, :2], 20), WHITE, 0.6), lit=True)

# ---------- mole's garden ----------
GRASS, GRASS2, SOIL, LOAM = '#8fcf5f', '#b9e57c', '#8a5a3c', '#a87450'
turf = lumpy(at(rbox(0.465, 0.465, 0.17, 0.1, 5, 2), z=0.17), 0.045, 3.4, 4.2, lambda v: ss(0.05, 0.24, v[:, 2]))
green = lambda x, y, z: ss(0.1, 0.17, z + 0.03 * np.sin(x * 23 + y * 9) + 0.03 * np.sin(y * 21 - x * 11))
lid('mSod', turf, SOIL, 0.05, [(green, GRASS), (lambda x, y, z: green(x, y, z) * ss(-0.1, 0.35, noisy(np.stack([x, y, z], 1), 5.5, 2)) * 0.7, GRASS2), (lambda x, y, z: green(x, y, z) * ss(0.0, 0.5, noisy(np.stack([x, y, z], 1), 9, 4)) * 0.35, '#5fae4c')], (LOAM, 0.05, [(lambda x, y, z: ss(0.1, 0.35, noisy(np.stack([x, y, z], 1), 8, 3)) * 0.7, '#6e4630')]))
# Blades of grass round a sod's rim and here and there on it: one set for all.
blades = []
for k in range(64):
    a = k * 2.39996; e = k < 40; r = 0.47 if e else 0.4 * math.sqrt(R.random()); c, s = math.cos(a), math.sin(a); m = max(abs(c), abs(s)) if e else 1; x, y = np.clip([c * r / m, s * r / m], -0.455, 0.455); h = R.uniform(0.07, 0.13); o = 0.07 if e else 0.02; w = 0.022
    p = np.array([[x - s * w, y + c * w, 0.25], [x + s * w, y - c * w, 0.25], [x + c * o + R.uniform(-0.03, 0.03), y + s * o + R.uniform(-0.03, 0.03), 0.27 + h], [x - c * w, y - s * w, 0.25]]); blades.append((p, [(0, 1, 2), (1, 3, 2), (3, 0, 2)]))
bv, bf = [], []
for p, f in blades: bf += [tuple(k + len(bv) for k in q) for q in f]; bv += list(p)
model('mBlades', hard((np.array(bv), bf), GRASS2, 0.05, [(lambda x, y, z: ss(0.3, 0.25, z), GRASS)]), lit=True)
petal = [hard(at(ball([0.07, 0.042, 0.018], 12), math.cos(a) * 0.085, math.sin(a) * 0.085, 0.02, rz=a), WHITE, 0.1) for a in np.arange(8) * TAU / 8]
model('mDaisy', *petal, hard(at(ball([0.055, 0.055, 0.035], 14), z=0.035), '#ffc83d', 0.2), lit=True)
leafy = [hard(at(ball([0.06, 0.055, 0.014], 12), math.cos(a) * 0.055, math.sin(a) * 0.055, 0.01, rz=a), '#5fae4c', 0.1, [(lambda x, y, z: (np.abs(np.hypot(x, y) - 0.06) < 0.012) * 0.6, '#c8f0a0')]) for a in np.arange(3) * TAU / 3 + 0.5]
model('mClover', *leafy, lit=True)
def lawn(x, y):
    out = max(abs(x) - 3.75, abs(y - 1.05) - 3.75); k = max(0, min(1, out / 0.3)); n = mnoise.noise(Vector((x * 0.7, y * 0.7, 2))) + 0.5 * mnoise.noise(Vector((x * 2.1, y * 2.1, 7))); return [x, y, -0.3 + k * (0.38 + 0.16 * n)]
g3 = lambda f, s: (lambda x, y, z: noisy(np.stack([x, y, z * 0], 1), f, s))
bed = lambda x, y, z: ((np.abs(x) < 3.72) & (np.abs(y - 1.05) < 3.72)) * 1.0
model('mLawn', hard(sheet(np.linspace(-5.2, 5.2, 84), np.linspace(-6.4, 6.2, 100), lawn), '#86c75a', 0.05, [(lambda x, y, z: ss(-0.2, 0.3, g3(1.2, 1)(x, y, z)) * 0.55, '#a9db70'), (lambda x, y, z: ss(0.05, 0.4, g3(4.5, 5)(x, y, z)) * 0.35, '#62aa4a'), (bed, '#6e4630')], tidy=False), reach=0.5)
def plank(w, h): return lumpy(rbox(w, h, 0.2, 0.08, 9, 3), 0.05, 1.3, h)
model('mPlankH', hard(plank(3.98, 0.17), '#e0a873', 0.1, grain([0.5, 5, 5])), reach=0.4)
model('mPlankV', hard(plank(0.17, 3.98), '#e0a873', 0.1, grain([5, 0.5, 5])), reach=0.4)
# The molehill: a soft heap of crumbly soil with a hole in its top, seen a little from the front.
hill = lumpy(lathe([[0, 0.02], [0.3, 0.05], [0.46, 0.3], [0.56, 0.42], [0.68, 0.4], [0.86, 0.22], [1.06, 0.06], [1.2, -0.06]], 44), 0.13, 2.6, 3)
model('mHill', hard(at(ball([0.6, 0.1, 0.6], 24), y=0.12), '#3a2018', 0.0), hard(hill, LOAM, 0.05, [(lambda x, y, z: ss(0.5, 0.36, np.hypot(x, z)) * 0.9, '#4a2c20'), (lambda x, y, z: ss(0.1, 0.4, noisy(np.stack([x, y, z], 1), 5, 3)) * 0.5, '#c8946a')]), reach=0.5)
# The mole's head, its middle at 0: a soft egg with a cream snout. Its face is drawn by the show.
model('mMole', melt([(ball([0.62, 0.56, 0.52], 34), '#b49ac8'), (at(ball([0.34, 0.24, 0.26], 26), 0, -0.13, 0.4), '#fbe9e0'), (at(ball([0.5, 0.5, 0.42], 26), 0, -0.45, -0.04), '#b49ac8')], 0.03, 2600, 0.035, 8, 0.15, [(lambda x, y, z: ss(0.3, 0.55, y) * 0.3, '#d6c2e4')]), reach=0.5)
model('mNose', hard(ball([0.115, 0.09, 0.085], 18), '#ff8fa8', 0.9), lit=True)
paw = [(ball([0.17, 0.13, 0.09], 20), '#ffc2b8')] + [(at(ball([0.05, 0.075, 0.05], 12), x, 0.12, 0.02), '#ffc2b8') for x in (-0.105, -0.035, 0.035, 0.105)]
model('mPaw', melt(paw, 0.014, 900, 0.01, 3, 0.2), lit=True)
spec = [hard(tube([[s * 0.2 + math.cos(a) * 0.165, math.sin(a) * 0.165, 0] for a in np.linspace(0, TAU, 33)], 0.024, 8, 40), '#ff7f6b', 0.8) for s in (-1, 1)]
model('mSpecs', *spec, hard(tube([[-0.05, 0.03, 0], [0, 0.055, 0.015], [0.05, 0.03, 0]], 0.022, 8, 8), '#ff7f6b', 0.8), lit=True)
model('mScarf', hard(lathe(curve([[0.46, 0.09, 0], [0.55, 0.05, 0], [0.56, -0.04, 0], [0.47, -0.1, 0], [0.4, 0, 0], [0.46, 0.09, 0]], 16)[:, :2], 34), '#ffd24a', 0.15, [(lambda x, y, z: (np.sin(np.arctan2(x, z) * 9) > 0.2) * 1.0, '#ff9b4a')]), lit=True)
# A basket for the sweets, its mouth towards you.
weave = [hard(tube([[math.cos(a) * (0.6 + 0.16 * k / 5), 0.06 + k * 0.1, math.sin(a) * (0.42 + 0.1 * k / 5)] for a in np.linspace(0, TAU, 37)], 0.062, 7, 48), '#dca468' if k % 2 else '#c98c50', 0.1) for k in range(7)]
model('mBasket', *weave, hard(at(ball([0.78, 0.05, 0.54], 30), y=0.06), '#9a6238', 0.1), hard(lathe([[0.62, 0.02], [0.74, 0.4], [0.79, 0.68]], 36), '#a86f3e', 0.05), reach=0.3)
model('mHandle', hard(tube([[math.cos(a) * 0.74, math.sin(a) * 0.78, 0] for a in np.linspace(0, math.pi, 15)], 0.055, 8, 30), '#c98c50', 0.1), lit=True)
for k, s in enumerate((2, 5)): model(f'mStone{k}', hard(lumpy(ball([0.42, 0.3, 0.16], 22), 0.16, 1.6, s), '#e6dccd', 0.15), reach=0.3)
can = [hard(lathe([[0, 0.0], [0.34, 0], [0.37, 0.03], [0.34, 0.6], [0.3, 0.62], [0.3, 0.5], [0, 0.5]], 30), '#7cc8d8', 0.6), hard(tube([[0.3, 0.16, 0], [0.55, 0.36, 0], [0.72, 0.62, 0]], [0.09, 0.07, 0.055], 12, 14), '#7cc8d8', 0.6), hard(at(lathe([[0, 0.06], [0.15, 0.06], [0.16, 0.03], [0.06, -0.04], [0, -0.04]], 20), 0.75, 0.66, 0, rz=-0.85), '#ffe0a0', 0.5), hard(tube([[-0.33, 0.12, 0], [-0.62, 0.2, 0], [-0.6, 0.62, 0], [-0.28, 0.66, 0]], 0.045, 8, 20), '#ffe0a0', 0.5)]
model('mCan', *can, reach=0.3)
