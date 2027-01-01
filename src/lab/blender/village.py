"""
The Dollar Game's two villages. Run by build.py (needs FONT, see slide.py).

Clay: little candle houses, fired in a kiln, in a warm canyon. Paper: an open
pop-up book whose houses stand up when their owner is out of debt and sink back
into the page when they aren't. Both share the seven villagers, the coins and
the patches. Anything white is coloured by the show. A house stands on 0 with
its door towards you, and its roof leans towards you too: the patches go there.
"""
face_font = bpy.data.fonts.load(os.environ.get('FONT', '/tmp/fredoka.ttf'))
ZERO = np.zeros(3); R = np.random.default_rng(11)
CLAY, WARM, MOSS, LEAF, SAND, BROWN, GOLD, PAPER, EDGE = '#f6dcc0', '#e9b48c', '#a9b06a', '#8c9a4f', '#f3d9ae', '#8a5638', '#ffc642', '#fff8ea', '#efe0c4'

def circle(r, n=32): return [(math.cos(a) * r, math.sin(a) * r) for a in np.arange(n) * 2 * math.pi / n]
def slab(outline_, thick, edge=0.012, holes=()): return flat(solid(list(holes), ZERO, thick, edge, outline_))
def upright(s, z=0.0): v, f = s; return np.stack([v[:, 0], -v[:, 2], v[:, 1] + z], 1), f
def lumpy(s, amount, f=5.0):
    v, q = s; v = v.copy(); n = sum(np.sin(v @ d * f + i) for i, d in enumerate(R.normal(size=(5, 3)))) / 5; return v * (1 + amount * n[:, None]), q
def spin(pts, n=28, **k): return lathe(curve([[*p, 0] for p in pts], 24)[:, :2], n, **k)
def arch(w, h, n=12): return [(-w, 0)] + [(-math.cos(a) * w, h + math.sin(a) * w) for a in np.linspace(0, math.pi, n)] + [(w, 0)]

# ---------- villagers: seven outlines, no two alike ----------
# A body stands on 0. Its face is at FACE in villagePlace.ts.
def egg(w, h, d, y, n=26): return at(ball([w, h, d], n), y=y)
belly = [(lambda x, y, z: ss(0.16, 0.3, z) * (1 - ss(0.1, 0.24, y)) * 0.28, WHITE)]
FEET = [(at(ball([0.085, 0.05, 0.11], 14), s * 0.11, 0.045, 0.06), WHITE) for s in (-1, 1)]
SHAPES = [
    [(egg(0.3, 0.31, 0.27, 0.34), WHITE)],                                              # Ada: round
    [(at(rbox(0.28, 0.27, 0.24, 0.16, 5, 5), y=0.33), WHITE)],                           # Bo: square and solid
    [(egg(0.235, 0.37, 0.22, 0.4), WHITE)],                                             # Cy: tall
    [(egg(0.25, 0.22, 0.24, 0.42), WHITE), (egg(0.31, 0.22, 0.28, 0.24), WHITE)],        # Dee: a pear
    [(egg(0.33, 0.25, 0.28, 0.3), WHITE)],                                              # Eli: wide and low
    [(egg(0.29, 0.26, 0.26, 0.42), WHITE), (egg(0.2, 0.2, 0.19, 0.2), WHITE)],           # Fay: an upside-down pear
    [(egg(0.28, 0.33, 0.25, 0.36), WHITE), (at(ball([0.2, 0.1, 0.2], 16), y=0.12), WHITE)],  # Gus: a bean
]
for i, s in enumerate(SHAPES): model(f'vil{i}', melt(s + FEET, 0.022, 1500, 0.02, 5, 0.25, belly), reach=0.3)
model('mitt', hard(ball([0.07, 0.075, 0.065], 14), WHITE, 0.25), lit=True)

# What they wear, in the same order. Each sits on the top of its own head, which is at 0.
bow = melt([(at(ball([0.11, 0.085, 0.05], 16), s * 0.11, 0.04, 0.05, rz=s * 0.3), WHITE) for s in (-1, 1)] + [(at(ball([0.045, 0.05, 0.05], 12), 0, 0.035, 0.07), WHITE)], 0.012, 700, 0.008, 3, 0.4)
model('hat0', bow, reach=0.15)
model('hat1', melt([(at(ball([0.235, 0.16, 0.225], 20), 0, -0.03, 0), WHITE), (at(ball([0.17, 0.025, 0.14], 18), 0, -0.045, 0.23, rx=0.15), WHITE)], 0.016, 900, 0.01, 3, 0.3), hard(at(ball(0.03, 10), 0, 0.13, 0), WHITE, 0.3), reach=0.15)
ringOf = lambda x: hard(upright(slab(circle(0.092, 24), 0.012, 0.01, [[np.array([a, b, 0]) for a, b in circle(0.066, 24)]])), WHITE, 0.8)
def moved(p, x=0, y=0, z=0): return (p[0] + [x, y, z], *p[1:])
model('hat2', moved(ringOf(0), -0.1, 0, 0), moved(ringOf(0), 0.1, 0, 0), hard(at(rbox(0.03, 0.01, 0.01, 0.009, 2, 2)), WHITE, 0.8), lit=True)
petals = [(at(ball([0.06, 0.03, 0.045], 12), math.cos(a) * 0.065, 0.07 + math.sin(a) * 0.065, 0.02, rz=a), WHITE) for a in np.arange(5) * 2 * math.pi / 5 + 0.3]
model('hat3', melt(petals, 0.011, 600, 0.008, 2, 0.3), hard(at(ball([0.036, 0.036, 0.03], 12), 0, 0.07, 0.045), '#ffd24a', 0.4), hard(tube([[0, -0.03, 0], [0.01, 0.03, 0]], 0.014, 8, 5), LEAF, 0.2), lit=True)
model('hat4', melt([(at(ball([0.265, 0.17, 0.235], 22), 0, -0.035, 0), WHITE), (at(lathe([[0.235, -0.04], [0.28, -0.035], [0.285, 0.02], [0.235, 0.03]], 30), 0, -0.05, 0, s=[1, 1, 0.9]), WHITE)], 0.016, 1100, 0.01, 2, 0.1), hard(lumpy(at(ball(0.062, 16), 0, 0.155, 0), 0.06, 40), WHITE, 0.1), reach=0.15)
curl = [[0, -0.02, 0], [-0.03, 0.06, 0.01], [0.0, 0.13, 0.02], [0.075, 0.13, 0.03], [0.085, 0.07, 0.035], [0.04, 0.055, 0.04]]
model('hat5', hard(tube(curl, [0.05, 0.046, 0.042, 0.036, 0.03, 0.022], 12, 20), WHITE, 0.35), reach=0.1)
model('hat6', hard(spin([[0, 0.22], [0.13, 0.215], [0.14, 0.19], [0.125, 0.1], [0.13, 0.01], [0.2, 0.0], [0.215, -0.015], [0.2, -0.03], [0, -0.03]], 30), WHITE, 0.35), reach=0.15)
model('band6', hard(lathe([[0.134, 0.015], [0.142, 0.02], [0.14, 0.065], [0.131, 0.07]], 30), WHITE, 0.4), lit=True)

# ---------- money ----------
def coarse(c): c.bevel_resolution = 0; return c
lines, mid = outline('$', 0.15)
model('coin', hard(lathe([[0, 0.016], [0.066, 0.016], [0.071, 0.026], [0.084, 0.025], [0.09, 0.012], [0.09, -0.014], [0.084, -0.026], [0, -0.026]], 24), GOLD, 1.0), hard(at(flat(coarse(solid(lines, mid, 0.005, 0.004))), y=0.024), '#b0660a', 0.6, crisp=40), lit=True)
# A patch lies flat and looks up: a square of cloth, sewn on with big stitches.
sq = lambda h, r: rounded(h, r, 4)
stitch = [hard(at(rbox(0.014, 0.004, 0.005, 0.003, 1, 1), x, 0.016, z, ry=ry), '#7a4a3a', 0.1) for x, z, ry in [(a * 0.033, s * 0.058, math.pi / 2) for a in (-1, 1) for s in (-1, 1)] + [(s * 0.058, a * 0.033, 0) for a in (-1, 1) for s in (-1, 1)]]
model('patch', hard(flat(coarse(solid([], ZERO, 0.008, 0.008, sq(0.066, 0.018)))), WHITE, 0.05), *stitch, lit=True)

model('hintRing', hard(slab(circle(0.74, 48), 0.014, 0.01, [[np.array([a, b, 0]) for a, b in circle(0.66, 48)]]), WHITE, 0.2, crisp=40), lit=True)

# ---------- clay: three houses ----------
def clayBox(w, h, d): return lumpy(at(rbox(w / 2, h / 2, d / 2, 0.045, 8, 4), y=h / 2), 0.012, 9)
HOUSES = [(0.74, 0.4, 0.5, 0.62), (0.6, 0.52, 0.46, 0.7), (0.82, 0.34, 0.5, 0.56)]   # width, wall, depth, and how steep
def sheet(nx, rows, f):
    """A strip of points: f(u from 0 to 1 across, row) gives each one."""
    return np.array([f(i / nx, j) for j in range(rows) for i in range(nx + 1)], float), [(j * (nx + 1) + i, (j + 1) * (nx + 1) + i, (j + 1) * (nx + 1) + i + 1, j * (nx + 1) + i + 1) for j in range(rows - 1) for i in range(nx)]
def roofOf(w, h, d, steep, rows=4):
    """Rows of round tiles down both sides, each tucked under the one above."""
    long, out, wide = (d / 2 + 0.1) / math.cos(steep), [], w + 0.16
    top, each = h + (d / 2) * math.tan(steep) + 0.02, long / rows; tiles = round(wide / 0.125)
    for side in (1, -1):
        for k in range(rows):
            bump = lambda x: abs(math.sin((x * tiles + (k % 2) * 0.5) * math.pi))
            def f(x, j):
                u, y = [(-0.02, 0.012), (each * 0.55, 0.026), (each * 0.9, 0.034), (each + 0.008, 0.026), (each + 0.01, 0.0), (each * 0.6, -0.004)][j]
                u += (bump(x) - 0.5) * 0.035 * (j > 1); y += bump(x) * 0.012
                u += k * each
                return [(x - 0.5) * wide, top - u * math.sin(steep) + y * math.cos(steep), side * (u * math.cos(steep) + y * math.sin(steep))]
            v, q = sheet(tiles * 6, 6, f); out.append(hard((v, q if side > 0 else [t[::-1] for t in q]), WHITE, 0.35, tidy=False, crisp=70))
    # A thin slab under the tiles closes the ends.
    for side in (1, -1): out.append(hard((lambda q: (q[0] * [1, 1, side], q[1] if side > 0 else [t[::-1] for t in q[1]]))(at(rbox(wide / 2 - 0.012, 0.014, long / 2, 0.012, 2, 1), y=top - long / 2 * math.sin(steep) - 0.012, z=long / 2 * math.cos(steep), rx=steep)), WHITE, 0.3))
    out.append(hard(at(lumpy(tube([[-wide / 2, 0, 0], [0, 0.004, 0], [wide / 2, 0, 0]], 0.036, 10, 9), 0.02, 9), y=top + 0.014), WHITE, 0.35))
    return out, top
WIN = lambda w, h: slab([(x, y) for x, y in arch(w, h)], 0.02, 0.008)
for i, (w, h, d, steep) in enumerate(HOUSES):
    gable = []
    top = h + (d / 2) * math.tan(steep)
    for s in (-1, 1):
        tri = [(-d / 2 + 0.02, h - 0.06), (d / 2 - 0.02, h - 0.06), (0, top - 0.03)]
        v, f = upright(slab(tri, 0.02, 0.006)); gable.append(hard((np.stack([s * (w / 2 - 0.035) + v[:, 2], v[:, 1], -v[:, 0]], 1), f), CLAY, 0.25, crisp=40))
    roof, _ = roofOf(w, h, d, steep)
    # The door is on your right, the window on your left.
    dx, wx = w * 0.29, -w * 0.05
    rim = lambda o, inner, x, y: hard(at(upright(slab(o, 0.022, 0.01, [[np.array([a, b, 0]) for a, b in inner]])), x, y, d / 2 + 0.005), WARM, 0.3, crisp=40)
    frames = [rim(arch(0.108, 0.2), [(a * 1, max(b, 0.004)) for a, b in arch(0.08, 0.196)], dx, 0.0), rim(rounded(0.09, 0.03, 4), rounded(0.07, 0.02, 4), wx, h * 0.56)]
    bars = [hard(at(rbox(0.007, 0.075, 0.01, 0.006, 1, 2), wx, h * 0.56, d / 2 + 0.014), WARM, 0.3), hard(at(rbox(0.075, 0.007, 0.01, 0.006, 1, 2), wx, h * 0.56, d / 2 + 0.014), WARM, 0.3)]
    model(f'clay{i}', hard(clayBox(w, h, d), CLAY, 0.25, [(lambda x, y, z: (1 - ss(0.0, 0.16, y)) * 0.45, WARM)]), *gable, *frames, *bars, near=[at(rbox(0.9, 0.01, 0.9, 0.01), y=-0.01)], reach=0.35)
    model(f'clayRoof{i}', *roof, reach=0.14)
    print('house', i, 'door', round(dx, 3), 'window', round(wx, 3), round(h * 0.56, 3), 'front', d / 2, 'top', round(top, 3), 'steep', steep)
model('pane', hard(at(rbox(0.078, 0.078, 0.006, 0.006, 2, 1)), WHITE, 0.2), lit=True)
model('doorway', hard(upright(slab(arch(0.084, 0.196), 0.005, 0.003)), WHITE, 0), lit=True)
# The door swings on its left edge, which is at 0.
leaf_ = [(x + 0.082, y) for x, y in arch(0.082, 0.194)]
model('door', hard(upright(slab(leaf_, 0.012, 0.008)), WHITE, 0.3, crisp=40), *[hard(at(rbox(0.004, 0.09, 0.004, 0.003, 1, 1), 0.082 + s * 0.035, 0.12, 0.014), '#6b4230', 0.1) for s in (-1, 1)], hard(at(ball(0.014, 10), 0.14, 0.12, 0.024), GOLD, 0.9), lit=True)
model('chimney', hard(lumpy(at(rbox(0.065, 0.13, 0.065, 0.02, 3, 3), y=0.05), 0.02, 12), WARM, 0.25), hard(at(rbox(0.082, 0.024, 0.082, 0.018, 3, 3), y=0.18), CLAY, 0.25), reach=0.15)

# ---------- clay: the hillside ----------
model('plot', hard(lumpy(spin([[0, 0.035], [0.6, 0.035], [0.68, 0.025], [0.71, -0.01], [0.7, -0.06], [0, -0.06]], 44, wave=lambda a, k: 1 + 0.012 * math.sin(a * 5) + 0.008 * math.sin(a * 11 + 1)), 0.0), WHITE, 0.12), reach=0.2)
model('road', hard(rbox(0.5, 0.03, 0.5, 0.028, 6, 3), WHITE, 0.1, [(lambda x, y, z: ss(0.4, 0.5, np.abs(x)) * 0.35, '#c99b66')]), lit=True)
g = 76; xs = np.linspace(-9, 9, g); zs = np.linspace(-10, 6, g)
def hill(x, z):
    r = np.hypot(x, z / 1.25); far = ss(2.7, 7, r)
    up = ss(2.6, 8, -z) * 1.9                       # the ground climbs behind the village in soft steps
    steps = up * 3.0; up = (np.floor(steps) + ss(0.3, 0.9, steps - np.floor(steps))) / 3.0
    return -0.05 + up + far * 0.13 * np.sin(x * 0.9 + 1) * np.cos(z * 0.8) + 0.018 * np.sin(x * 2.1 + 2) * np.sin(z * 1.7)
grass = (np.array([[x, hill(x, z), z] for z in zs for x in xs]), [(j * g + i, (j + 1) * g + i, (j + 1) * g + i + 1, j * g + i + 1) for j in range(g - 1) for i in range(g - 1)])
model('canyon', hard(grass, '#d99b77', 0.06, [(lambda x, y, z: ss(0.55, 0.95, 0.5 + 0.5 * np.sin(z * 5.2 + np.sin(x * 1.1) * 1.6 + np.sin(x * 2.3) * 0.5)) * 0.4, '#e9b892')], tidy=False), lit=True)
# Cacti of green clay, and rocks in layers, instead of trees.
def ribs(s, n, amount):
    v, q = s; a = np.arctan2(v[:, 2], v[:, 0]); k = 1 + amount * np.abs(np.cos(a * n / 2)); v = v.copy(); v[:, 0] *= k; v[:, 2] *= k; return v, q
blossom = lambda x, y, z, r=0.05: [hard(at(ball([r, r * 0.55, r * 0.7], 10), x + math.cos(a) * r * 0.9, y, z + math.sin(a) * r * 0.9, ry=-a), '#ff8fb0', 0.3) for a in np.arange(5) * 2 * math.pi / 5] + [hard(at(ball(r * 0.6, 8), x, y + r * 0.3, z), '#ffd75e', 0.3)]
model('saguaro', melt([(tube([[0, 0, 0], [0, 0.4, 0], [0, 0.82, 0]], [0.11, 0.125, 0.1], 20, 12), WHITE), (tube([[0.08, 0.34, 0], [0.24, 0.35, 0], [0.27, 0.46, 0], [0.27, 0.6, 0]], [0.06, 0.072, 0.074, 0.064], 16, 14), WHITE), (tube([[-0.08, 0.24, 0], [-0.21, 0.25, 0], [-0.24, 0.34, 0], [-0.24, 0.44, 0]], [0.055, 0.064, 0.066, 0.058], 16, 14), WHITE)], 0.02, 1500, 0.01, 4, 0.2), reach=0.3)
model('barrel', hard(ribs(at(ball([0.2, 0.18, 0.2], 30), y=0.15), 11, 0.1), WHITE, 0.2), reach=0.25)
model('blossom', *blossom(0, 0, 0, 0.055), lit=True)
def strata(s, r, h):
    v, q = lumpy(s, 0.1, 2.2); v = v.copy(); v[:, :] *= 1; a = np.sin(v[:, 1] / h * 21) * 0.035; v[:, 0] *= 1 + a; v[:, 2] *= 1 + a; return v, q
bands = [(lambda x, y, z: ss(-0.2, 0.5, np.sin(y * 24)) * 0.8, '#f0b083'), (lambda x, y, z: ss(0.75, 1.0, y) * 0.6, '#f6cfa2')]
model('mesa', hard(strata(at(spin([[0, 1.0], [0.5, 1.0], [0.62, 0.94], [0.66, 0.5], [0.8, 0.2], [0.95, 0.0], [0, 0]], 34), 0), 1, 1), '#cf7a55', 0.1, bands), reach=0.6)
model('rock', hard(lumpy(at(ball([0.16, 0.1, 0.13], 18), y=0.05), 0.16, 9), '#e09468', 0.1), reach=0.2)
model('tuft', *[hard(tube([[0, 0, 0], [math.cos(a) * 0.03, 0.06, math.sin(a) * 0.03], [math.cos(a) * 0.07, 0.11, math.sin(a) * 0.07]], [0.016, 0.012, 0.005], 6, 6), WHITE, 0.1) for a in np.arange(5) * 2 * math.pi / 5], lit=True)
model('pot', hard(spin([[0, 0.0], [0.05, 0.0], [0.07, 0.08], [0.082, 0.1], [0.078, 0.12], [0.06, 0.115], [0, 0.1]], 18), '#d97b4f', 0.3), melt([(at(ball([0.05, 0.045, 0.05], 10), math.cos(a) * 0.04, 0.16, math.sin(a) * 0.04), LEAF) for a in np.arange(3) * 2.1], 0.014, 200, 0.01, 2, 0.1), *[hard(at(ball(0.022, 8), math.cos(a) * 0.055, 0.2, math.sin(a) * 0.055), WHITE, 0.2) for a in np.arange(4) * 1.6], reach=0.1)
model('bulb', hard(ball([0.034, 0.042, 0.034], 12), WHITE, 0.3), lit=True)
model('puffy', hard(lumpy(ball(1, 18), 0.07, 2.4), WHITE, 0), lit=True)
# A burst of light on the ground in front of an open door.
model('spill', hard(slab([(-0.09, 0), (0.09, 0), (0.3, -0.5), (0.15, -0.58), (-0.15, -0.58), (-0.3, -0.5)], 0.003, 0.002), WHITE, 0), lit=True)

# ---------- paper: a pop-up book ----------
# A card has its print on the front and shows white at every cut edge.
def card(outline_, thick=0.011, holes=()): return upright(slab(outline_, thick, 0.004, holes))
RED, TEAL, INKED = '#f0705f', '#3f9c94', '#7d6a86'
g = 60; xs = np.linspace(-3.05, 3.05, g); zs = np.linspace(-2.75, 3.2, 12)
leafy = lambda x: -0.06 * np.exp(-(x / 0.16) ** 2) - 0.03 * ss(2.2, 3.05, np.abs(x)) ** 2
model('page', hard((np.array([[x, leafy(x), z] for z in zs for x in xs]), [(j * g + i, (j + 1) * g + i, (j + 1) * g + i + 1, j * g + i + 1) for j in range(11) for i in range(g - 1)]), PAPER, 0.05, [(lambda x, y, z: np.exp(-(x / 0.2) ** 2) * 0.4, '#d9c3a0')], tidy=False), lit=True)
model('leaves', *[hard(at(rbox(1.53, 0.014, 2.975, 0.01, 2, 1), s * 1.535, -0.06 - k * 0.03, 0.225 + 0.006 * (k % 2)), PAPER if k % 2 else EDGE, 0.05) for s in (-1, 1) for k in range(6)], lit=True)
model('cover', hard(at(rbox(3.28, 0.05, 3.16, 0.045, 4, 3), y=-0.29, z=0.225), RED, 0.35), lit=True)
g2 = 60; q2 = np.linspace(-9, 9, g2)
model('blanket', hard((np.array([[x, -0.36 + 0.07 * math.sin(x * 1.9 + math.sin(z * 0.9) * 1.4) + 0.05 * math.sin(z * 2.3 + x * 0.7) - 0.03, z] for z in q2 for x in q2]), [(j * g2 + i, (j + 1) * g2 + i, (j + 1) * g2 + i + 1, j * g2 + i + 1) for j in range(g2 - 1) for i in range(g2 - 1)]), WHITE, 0.0, tidy=False), lit=True)
model('spot', hard(slab(circle(0.69, 48), 0.008, 0.003), WHITE, 0.05, crisp=40), hard(at(slab(circle(0.655, 48), 0.001, 0.001, [[np.array([a, b, 0]) for a, b in circle(0.632, 48)]]), y=0.012), WHITE, 0.05), lit=True)
model('strip', hard(rbox(0.5, 0.006, 0.5, 0.004, 1, 1), WHITE, 0.05), lit=True)
model('dash', hard(rbox(0.022, 0.003, 0.06, 0.003, 1, 1), WHITE, 0.0), lit=True)
# The house: a front with its door and window cut out, two gables, a back and a folded roof. It leans by a shear in the show, so it folds the way a real one does.
PW, PH, PD, PT = 0.84, 0.48, 0.46, 0.74
def scallop(w, y, n, r): return [(-w + (i + k) * 2 * w / n, y - math.sin(k * math.pi) * r) for i in range(n) for k in np.linspace(0, 1, 6)[:-1]] + [(w, y)]
win, dr = [np.array([x - 0.04, y + 0.25, 0]) for x, y in rounded(0.085, 0.02, 4)], [np.array([x + 0.24, max(y, 0.001), 0]) for x, y in arch(0.085, 0.2, 10)]
model('pFront', hard(at(card([(-PW / 2, 0), (-PW / 2, PH), (PW / 2, PH), (PW / 2, 0)], holes=[win, dr[::-1]]), z=PD / 2), WHITE, 0.05, crisp=40), hard(at(card([(-PW / 2, 0), (-PW / 2, PH), (PW / 2, PH), (PW / 2, 0)]), z=-PD / 2), '#f3e6cf', 0.05, crisp=40), lit=True)
gableCard = card([(-PD / 2, 0), (-PD / 2, PH), (0, PT - 0.02), (PD / 2, PH), (PD / 2, 0)])
def sideways(s, x): v, f = s; return np.stack([x + v[:, 2], v[:, 1], -v[:, 0]], 1), f
model('pSide', *[hard(sideways(gableCard, s * (PW / 2 - 0.012)), '#f6ead6', 0.05, crisp=40) for s in (-1, 1)], lit=True)
PSTEEP = math.atan2(PT - PH, PD / 2); PLONG = (PD / 2 + 0.07) / math.cos(PSTEEP)
def roofCard(side):
    o = [(-PW / 2 - 0.08, 0.0)] + [(x, -PLONG + y) for x, y in scallop(PW / 2 + 0.08, 0.0, 7, 0.028)] + [(PW / 2 + 0.08, 0.0)]
    v, f = slab(o, 0.011, 0.004)        # lying down, its long way towards you
    a = at((v, f), rx=PSTEEP); p = a[0] + [0, PT, 0]
    return (p * [1, 1, side], f if side > 0 else [q[::-1] for q in f])
model('pRoof', hard(roofCard(1), WHITE, 0.05, crisp=40), hard(roofCard(-1), WHITE, 0.05, crisp=40), lit=True)
# Printed rows on the roof, in the shape of its edge.
def row(y):
    lo, hi = scallop(PW / 2 + 0.05, y, 7, 0.032), scallop(PW / 2 + 0.05, y + 0.016, 7, 0.032); v, f = slab([(x, z) for x, z in lo] + [(x, z) for x, z in hi[::-1]], 0.0015, 0.001); a = at((v, f), rx=PSTEEP); n = [0, math.cos(PSTEEP) * 0.014, math.sin(PSTEEP) * 0.014]
    return a[0] + [0, PT, 0] + n, f
model('pRows', *[hard(row(-PLONG * k), WHITE, 0.0, crisp=40) for k in (0.36, 0.7)], lit=True)
model('pTrim', *[hard(at(card([(x + cx, y + cy) for x, y in o], 0.007, [[np.array([x + cx, max(y + cy, 0.001 if flat_ else -9), 0]) for x, y in inner][::-1 if flat_ else 1]]), z=PD / 2 + 0.014), WHITE, 0.05, crisp=40) for cx, cy, o, inner, flat_ in ((-0.04, 0.25, rounded(0.11, 0.03, 4), rounded(0.08, 0.02, 4), False),)], hard(at(rbox(0.006, 0.08, 0.006, 0.004, 1, 1), -0.04, 0.25, PD / 2 + 0.01), WHITE, 0.05), hard(at(rbox(0.08, 0.006, 0.006, 0.004, 1, 1), -0.04, 0.25, PD / 2 + 0.01), WHITE, 0.05), lit=True)
model('pPane', hard(at(card([(x - 0.04, y + 0.25) for x, y in rounded(0.1, 0.02, 4)], 0.004), z=PD / 2 - 0.03), WHITE, 0), hard(at(card([(x + 0.24, y) for x, y in arch(0.1, 0.2, 10)], 0.004), z=PD / 2 - 0.03), WHITE, 0), lit=True)
model('pDoor', hard(card([(x + 0.085, y) for x, y in arch(0.082, 0.196, 10)], 0.007), WHITE, 0.05, crisp=40), hard(at(ball(0.014, 8), 0.14, 0.13, 0.012), GOLD, 0.6), lit=True)
model('pChim', hard(card([(-0.075, -0.16), (-0.075, 0.13), (-0.095, 0.13), (-0.095, 0.18), (0.095, 0.18), (0.095, 0.13), (0.075, 0.13), (0.075, -0.16)], 0.014), WHITE, 0.05, crisp=40), lit=True)
# Smoke is a curl of paper, trees are two cards slotted together, and clouds stand at the back.
def cloud(parts):
    from math import pi
    pts = []
    for cx, cy, r, a0, a1 in parts: pts += [(cx + math.cos(a) * r, cy + math.sin(a) * r) for a in np.linspace(a0, a1, 9)]
    return pts
puff = cloud([(0.34, 0.1, 0.13, -1.5, 1.3), (0.14, 0.2, 0.19, 0.4, 2.4), (-0.16, 0.16, 0.17, 1.0, 3.0), (-0.36, 0.08, 0.11, 1.4, 4.6)])
model('pCloud', hard(card(puff, 0.014), WHITE, 0.0, crisp=40), lit=True)
tree = [(-0.03, 0), (-0.03, 0.14)] + [(-x, y) for x, y in ((0.2, 0.14), (0.1, 0.32), (0.16, 0.32), (0.07, 0.5), (0.11, 0.5), (0, 0.74))] + [(x, y) for x, y in ((0.11, 0.5), (0.07, 0.5), (0.16, 0.32), (0.1, 0.32), (0.2, 0.14))] + [(0.03, 0.14), (0.03, 0)]
model('pTree', hard(card(tree, 0.01), WHITE, 0.05, crisp=40), hard(sideways(card(tree, 0.01), 0), WHITE, 0.05, crisp=40), lit=True)
hills = [(-3.0, 0.0)] + [(x, 0.3 + 0.16 * math.sin(x * 1.9 + 0.6) + 0.07 * math.sin(x * 4.1)) for x in np.linspace(-3.0, 3.0, 60)] + [(3.0, 0.0)]
model('pHills', hard(card(hills, 0.014), WHITE, 0.0, crisp=40), lit=True)
bloom = [(math.cos(a) * r, math.sin(a) * r) for a, r in [(k * math.pi / 15, 0.06 + 0.022 * math.cos(k * math.pi / 3)) for k in range(30)]]
model('pFlower', hard(slab(bloom, 0.005, 0.002), WHITE, 0.0, crisp=40), hard(at(slab(circle(0.022, 12), 0.004, 0.002), y=0.008), '#ffd24a', 0), lit=True)
model('spark4', hard(card([(math.cos(a) * r, math.sin(a) * r) for a, r in [(k * math.pi / 4, 0.11 if k % 2 == 0 else 0.035) for k in range(8)]], 0.006), WHITE, 0.0, crisp=40), lit=True)
print('paper house', PW, PH, PD, PT, 'steep', round(PSTEEP, 4), 'long', round(PLONG, 4))
