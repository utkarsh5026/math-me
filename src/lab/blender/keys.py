"""
Keys' two worlds. Run by build.py (needs FONT, see slide.py).

Deep sea (names start with ks): a station on the sea bed. Hatches, portholes,
dials. Behind the skirting (km): mouse-sized rooms in the wall of a house,
made of things that fell down there: biscuit tins, pencils, twine, a ruler.
Both share the keys (k).

Sizes come from keysShow.ts: U pixels of its picture are 1 here, a door's face
is at z = 0 with its middle at 0, and it faces you.
"""
face_font = bpy.data.fonts.load(os.environ.get('FONT', '/tmp/fredoka.ttf'))
ZERO = np.zeros(3); U = 62.5
R, FLOOR = 100 / U, -122 / U
BRASS, STEEL, CREAMY, RED = '#e0a63c', '#9fb2b8', '#fff6e2', '#e2483d'


def stand(shape, z=0.0, x=0.0, y=0.0):
    v, f = shape
    return np.stack([v[:, 0] + x, -v[:, 2] + y, v[:, 1] + z], 1), f
def round_(r, n=40, x=0, y=0): return [np.array([x + math.cos(a) * r, y + math.sin(a) * r, 0]) for a in np.arange(n) * 2 * math.pi / n]
def faced(pts, n=40, z=0): return at(lathe(pts, n), z=z, rx=math.pi / 2)          # spun round the line towards you
def hoop(pts, n=40, z=0):
    """The same with nothing across the middle: lathe puts a lid on a line that doesn't start there."""
    v, f = lathe(pts, n); return at((v, [q for q in f if max(q) < len(pts) * n]), z=z, rx=math.pi / 2)
def torus(r, q, n=48, m=10, squash=1.0):
    v = [[math.cos(a) * (r + math.cos(b) * q), math.sin(a) * (r + math.cos(b) * q), math.sin(b) * q * squash] for a in np.arange(n) * 2 * math.pi / n for b in np.arange(m) * 2 * math.pi / m]
    return np.array(v), [(i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + (j + 1) % m, i * m + (j + 1) % m) for i in range(n) for j in range(m)]
def around(shape, r, n, a0=0.0): return [at((shape[0] + [r, 0, 0], shape[1]), rz=a0 + k * 2 * math.pi / n) for k in range(n)]
def sheet(lines, mid, thick, edge, plate=None, z=0.0): return stand(flat(solid(lines, mid, thick, edge, plate)), z)


# ---------- the keys: tip at 0, bow to the left ----------
def small(*pieces): return [(p / U, *rest) for p, *rest in pieces]          # the keys are written in pixels
bow = [[0, 3.2], [11.6, 3.2], [12.2, 3.6], [12.6, 4.6], [13.6, 5], [14.7, 4.5], [15.2, 3], [15.2, -3], [14.7, -4.5], [13.6, -5], [12.6, -4.6], [12.2, -3.6], [11.6, -3.2], [0, -3.2]]
model('kBow', *small(hard(at(hoop(bow[2:12], 44), x=-42, s=1), BRASS, 0.9), hard(at(lathe([[0, 0], [3.4, 0], [4.4, 1], [4.4, 3], [3.4, 4], [0, 4]], 20), x=-23, rz=math.pi / 2), BRASS, 0.9)))
model('kFace', *small(hard(at(faced([[0, 3.5], [12.3, 3.5], [12.3, -3.5], [0, -3.5]], 36), x=-42), WHITE, 0.45, crisp=40)), lit=True)
# The shaft is in two halves, so a worn-out key can bend.
model('kRoot', *small(hard(at(tube([[-27, 0, 0], [-20, 0, 0], [-14, 0, 0]], 3.1, 14, 6), 0), BRASS, 0.9)), lit=True)
model('kTip', *small(hard(tube([[0, 0, 0], [6, 0, 0], [14, 0, 0]], [3.1, 3.1, 2.7], 14, 6), BRASS, 0.9)), lit=True)
model('kTooth', *small(hard(at(rbox(2.6, 5.6, 2, 0.9, 1, 2), y=-6), '#ffe27a', 0.5)), lit=True)
def scaled(p): return [np.array([(x - 12) * 0.82, (12 - y) * 0.82, 0]) for x, y in p]
star = [(12, 2.8), (14.7, 8.6), (21, 9.3), (16.3, 13.6), (17.6, 19.9), (12, 16.7), (6.4, 19.9), (7.7, 13.6), (3, 9.3), (9.3, 8.6)]
def bez(a, b, c, d, n=10): return [tuple((1 - t) ** 3 * np.array(a) + 3 * (1 - t) ** 2 * t * np.array(b) + 3 * (1 - t) * t * t * np.array(c) + t ** 3 * np.array(d)) for t in np.arange(n) / n]
heart = bez((12, 20.5), (12, 20.5), (4, 15.6), (4, 9.9)) + bez((4, 9.9), (4, 5.2), (10, 4), (12, 7.3)) + bez((12, 7.3), (14, 4), (20, 5.2), (20, 9.9)) + bez((20, 9.9), (20, 15.6), (12, 20.5), (12, 20.5))
moon = [(12 + 8.8 * math.cos(a), 12.2 + 8.8 * math.sin(a)) for a in np.linspace(math.radians(30), math.radians(292), 26)]; moon += bez(moon[-1], (11.2, 7.4), (13.6, 14.6), moon[0])[1:]
drop = bez((12, 2.8), (16.3, 8), (18.5, 11.4), (18.5, 14.5)) + [(12 + 6.5 * math.cos(a), 14.5 + 6.5 * math.sin(a)) for a in np.linspace(0, math.pi, 14)][:-1] + bez((5.5, 14.5), (5.5, 11.4), (7.7, 8), (12, 2.8))
for i, s in enumerate([star, heart, moon, drop, [(12, 2.5), (20.5, 12), (12, 21.5), (3.5, 12)], [(12, 3.5), (21, 19.5), (3, 19.5)]]):
    p = [q for k, q in enumerate(s) if k == 0 or math.dist(q, s[k - 1]) > 0.05]
    if i < 4 and math.dist(p[0], p[-1]) < 0.05: p = p[:-1]
    model(f'kPic{i}', *small(hard(sheet([scaled(p)], ZERO, 0.9, 0.5), WHITE, 0.5, crisp=40)), lit=True)
# Digits 1 tall, with their middle at 0.
wide = []
for d in range(10):
    lines, mid = outline(str(d), 1.38); q = np.array([x for l in lines for x in l]); wide.append(round(float(np.ptp(q[:, 0])), 3))
    model(f'kd{d}', hard(sheet(lines, mid, 0.035, 0.025), WHITE, 0.5, crisp=40), lit=True)
print('DIGITS', wide)

model('kHalo', hard(torus(0.53, 0.03, 44, 8), WHITE, 0.3), lit=True)
model('kTick', hard(sheet([[np.array([x, y, 0]) for x, y in ((-0.5, 0.02), (-0.34, 0.18), (-0.13, -0.05), (0.33, 0.4), (0.5, 0.23), (-0.13, -0.4))]], ZERO, 0.035, 0.03), WHITE, 0.5, crisp=40), lit=True)

# ---------- what may be waiting in the next room, 1.4 tall ----------
tiers = [hard(at(lathe(curve([[0, 0, 0], [r, 0, 0], [r + 0.02, h * 0.5, 0], [r, h * 0.94, 0], [r - 0.05, h, 0], [0, h, 0]], 30)[:, :2], 32), y=y), c, 0.35) for r, h, y, c in ((0.68, 0.42, 0, '#ff9fc0'), (0.48, 0.36, 0.42, '#ffe0a0'), (0.29, 0.3, 0.78, '#a5dcff'))]
icing = [hard(at(lathe([[0, 0.05], [r - 0.06, 0.05], [r, 0.03], [r + 0.045, -0.02], [r + 0.03, -0.1], [r - 0.02, -0.1]], 48, lambda a, k: 1 + (0.03 * math.cos(a * 11) if k > 2 else 0)), y=y), '#fffaf2', 0.5) for r, y in ((0.68, 0.42), (0.48, 0.78), (0.29, 1.08))]
model('kCake', *tiers, *icing, *[hard(at(tube([[0, 0, 0], [0, 0.1, 0], [0, 0.22, 0]], 0.026, 8, 4), x=math.cos(a) * 0.15, y=1.1, z=math.sin(a) * 0.15), '#7b61ff', 0.4) for a in (0.5, 2.6, 4.7)], *[hard(at(ball((0.035, 0.06, 0.035), 10), x=math.cos(a) * 0.15, y=1.38, z=math.sin(a) * 0.15), '#ffb648', 0.2) for a in (0.5, 2.6, 4.7)], *[hard(at(ball(0.07, 12), x=math.cos(a) * 0.58, y=0.5, z=math.sin(a) * 0.58), RED, 0.9) for a in np.arange(8) * math.pi / 4])
Y = '#ffd23f'
model('kDuck', melt([(at(ball((0.66, 0.4, 0.5), 28), y=0.4), Y), (at(ball(0.36, 26), x=-0.28, y=0.96), Y), (at(ball((0.2, 0.16, 0.16), 18), x=0.6, y=0.62, rz=0.7), Y)], 0.035, 2600, shine=0.9),
      *[hard(at(ball((0.34, 0.2, 0.09), 18), x=0.12, y=0.46, z=s * 0.46, rx=-s * 0.3, rz=0.2), '#ffc21f', 0.9) for s in (-1, 1)], hard(at(ball((0.19, 0.05, 0.15), 18), x=-0.63, y=0.93), '#ff8a3d', 0.8), hard(at(ball((0.16, 0.04, 0.12), 18), x=-0.61, y=0.87), '#e56a22', 0.8),
      *[hard(at(ball((0.03, 0.062, 0.05), 12), x=-0.545, y=1.05, z=s * 0.2, ry=s * 0.5), INK, 1) for s in (-1, 1)], *[hard(at(ball(0.018, 8), x=-0.575, y=1.075, z=s * 0.205), WHITE, 1) for s in (-1, 1)])
model('kToad', hard(lathe(curve([[0, 0, 0], [0.34, 0, 0], [0.33, 0.2, 0], [0.25, 0.5, 0], [0.27, 0.72, 0], [0, 0.72, 0]], 24)[:, :2], 28), '#fff1d8', 0.2), hard(at(lathe(curve([[0, 0.66, 0], [0.45, 0.6, 0], [0.5, 0, 0], [0.74, -0.03, 0], [0.76, 0.1, 0], [0.56, 0.46, 0], [0.28, 0.64, 0], [0, 0.68, 0]][2:], 30)[:, :2], 36), y=0.66), '#ef5350', 0.6),
      *[hard(at(ball((0.12, 0.05, 0.12), 14), x=math.cos(a) * r, y=y, z=math.sin(a) * r, rx=math.sin(a) * t, rz=-math.cos(a) * t), '#fffaf0', 0.4) for a, r, y, t in ((1.2, 0.56, 1.14, 0.8), (2.6, 0.5, 1.2, 0.7), (0.1, 0.5, 1.2, 0.7), (4.2, 0.5, 1.2, 0.7), (1.9, 0.16, 1.34, 0.2))],
      *[hard(at(ball((0.035, 0.055, 0.02), 10), x=s * 0.11, y=0.4, z=0.28), INK, 1) for s in (-1, 1)], hard(tube([[-0.05, 0.3, 0.29], [0, 0.27, 0.3], [0.05, 0.3, 0.29]], 0.013, 6, 6), INK, 0.5))

# A heap of gold, with a gem on top and two that rolled down.
coin = lathe([[0, -0.022], [0.1, -0.022], [0.115, -0.012], [0.115, 0.012], [0.1, 0.022], [0, 0.022]], 9)
spill = [(a * 2.4, 0.16 + 0.56 * ((a * 7) % 24) / 24) for a in range(38)]
gem = lathe([[0, -0.16], [0.13, 0.03], [0.08, 0.1], [0, 0.1]], 6)
model('kGold', hard(lathe(curve([[0.74, 0, 0], [0.56, 0.16, 0], [0.34, 0.42, 0], [0.12, 0.6, 0], [0, 0.62, 0]], 14)[:, :2], 30), '#f0aa1c', 0.9),
      *[hard(at(coin, x=math.cos(a) * r, y=0.66 * (1 - r / 0.8) ** 0.8 + 0.03, z=math.sin(a) * r, rx=math.sin(a * 3) * 0.7, rz=-math.cos(a) * 0.55), '#ffcf45' if i % 3 else '#ffe08a', 1) for i, (a, r) in enumerate(spill)],
      *[hard(at(gem, x=x, y=y, z=z, s=k, rx=0.3, rz=t), c, 1, crisp=20) for x, y, z, k, t, c in ((0, 0.78, 0.04, 1.3, 0.15, '#ff6b9d'), (-0.44, 0.38, 0.38, 0.95, 0.5, '#4cc3f0'), (0.4, 0.4, 0.36, 0.95, -0.4, '#2fce9f'))])
# A sleepy dragon, curled up, its chin on the deck.
GREEN, BELLY = '#2fc79a', '#b5f2d8'
lid = lambda x, y, z: hard(tube([[x - 0.06, y, z - 0.02], [x, y - 0.045, z + 0.015], [x + 0.06, y, z]], 0.014, 6, 6), INK, 0.4)
model('kDragon', melt([(at(ball((0.62, 0.42, 0.46), 28), x=0.1, y=0.4), GREEN), (at(ball((0.34, 0.29, 0.32), 26), x=-0.46, y=0.33, z=0.16), GREEN), (at(ball((0.2, 0.14, 0.2), 20), x=-0.66, y=0.24, z=0.3), BELLY), (tube([[0.5, 0.25, 0.1], [0.82, 0.14, 0.22], [0.86, 0.16, 0.5], [0.52, 0.12, 0.62]], [0.2, 0.14, 0.1, 0.05], 14, 20), GREEN)], 0.035, 2200, shine=0.5),
      *[hard(at(lathe([[0.1, 0], [0.07, 0.1], [0, 0.22]], 10), x=-0.3 + i * 0.2, y=0.74 + [-0.05, 0.05, 0.05, -0.04, -0.2][i], rz=0.35 - i * 0.28), '#ffc83d', 0.6) for i in range(5)],
      *[hard(at(lathe([[0.055, 0], [0.045, 0.1], [0, 0.2]], 10), x=-0.42 + s * 0.14, y=0.56, z=0.14 - s * 0.04, rz=-s * 0.3), '#fff1d0', 0.5) for s in (-1, 1)],
      lid(-0.6, 0.42, 0.42), lid(-0.37, 0.42, 0.475), *[hard(at(ball((0.018, 0.014, 0.012), 8), x=x, y=0.28, z=z), '#1b7d62', 0.3) for x, z in ((-0.74, 0.47), (-0.64, 0.5))])
# A gumball machine. Its glass is drawn over it by the show.
GUMS = ['#ff6b6b', '#ffc83d', '#6fd3ff', '#7be0a4', '#c39bff', '#ff8fb8']
packed = [(math.sqrt(max(0, 1 - y * y)) * math.cos(i * 2.4), y, math.sqrt(max(0, 1 - y * y)) * math.sin(i * 2.4)) for i in range(64) for y in [1 - 2 * (i + 0.5) / 64] if y < 0.5]
model('kGum', hard(lathe([[0, 0], [0.42, 0], [0.43, 0.06], [0.34, 0.12], [0.27, 0.42], [0.32, 0.5], [0.3, 0.56], [0, 0.56]], 34), RED, 0.9), hard(at(rbox(0.13, 0.1, 0.04, 0.03, 2, 3), y=0.3, z=0.29), STEEL, 0.9), hard(at(faced([[0, 0.05], [0.055, 0.05], [0.06, 0], [0, 0]], 16), y=0.31, z=0.33), '#fff6e2', 0.8),
      *[hard(at(ball(0.088, 7), x=x * 0.33, y=0.93 + y * 0.33, z=z * 0.33), GUMS[i % 6], 0.9) for i, (x, y, z) in enumerate(packed)], hard(at(ball((0.3, 0.1, 0.3), 16), y=1.06), '#ffd98a', 0.5),
      hard(at(lathe([[0.22, 0], [0.24, 0.04], [0.16, 0.12], [0.06, 0.14], [0.07, 0.2], [0, 0.23]], 26), y=1.33), RED, 0.9))

# ====================== deep sea ======================
YEL, HULL, HULL2 = '#ffb91f', '#f6ead6', '#5aa9a6'
PORT = 30 / U; PX, PY = 139 / U, 104 / U
# A hatch: pressed steel, with a lip, a dish and a raised collar for the wheel.
prof = [[0, 0.02], [0.5, 0.02], [0.56, -0.02], [1.2, -0.03], [1.27, 0.0], [1.3, 0.07], [1.36, 0.1], [1.5, 0.1], [1.555, 0.07], [1.575, 0.0], [1.575, -0.28], [1.5, -0.33], [0, -0.33]]
model('ksHatch', hard(faced(prof, 72), YEL, 0.75, crisp=45), *[hard(q, '#fff0c0', 0.9) for q in around(at(ball((0.045, 0.045, 0.03), 10), z=0.1), 1.43, 20, 0.157)], *[hard(q, '#f2b01c', 0.75) for q in around(at(rbox(0.33, 0.05, 0.025, 0.024, 2, 2), z=-0.01), 0.86, 4, 0)], reach=0.4)
model('ksRim', hard(hoop([[1.585, -0.3], [1.585, 0.06], [1.62, 0.14], [1.7, 0.18], [1.82, 0.16], [1.88, 0.08], [1.88, -0.1]], 72), STEEL, 0.8), *[hard(q, '#dfe9ea', 0.9) for q in around(at(at(lathe([[0, 0.06], [0.05, 0.06], [0.06, 0.04], [0.06, 0], [0, 0]], 6), rx=math.pi / 2), z=0.15), 1.75, 16, 0.196)], reach=0.35)
# A bulkhead: a wall with the doorway and two portholes cut in it.
wall = solid([round_(1.6, 64), round_(PORT + 0.02, 32, -PX, PY), round_(PORT + 0.02, 32, PX, PY)], ZERO, 0.09, 0.02, [(-3.4, -2.2), (3.4, -2.2), (3.4, 2.75), (-3.4, 2.75)])
model('ksWall', hard(stand(flat(wall), -0.13), HULL, 0.5, [(lambda x, y, z: 1 - ss(-1.02, -1.0, y), HULL2), (lambda x, y, z: (1 - ss(-0.96, -0.94, y)) * ss(-1.02, -1.0, y), '#f7b733')], crisp=40), lit=lambda q: 0.55 + 0.45 * ss(1.7, 2.5, np.hypot(q[:, 0], q[:, 1])))
model('ksPort', hard(hoop([[PORT - 0.03, -0.1], [PORT - 0.03, 0.04], [PORT, 0.09], [PORT + 0.07, 0.1], [PORT + 0.13, 0.06], [PORT + 0.14, -0.05]], 40), BRASS, 0.9), *[hard(q, '#ffdf8f', 0.9) for q in around(at(ball((0.028, 0.028, 0.02), 8), z=0.09), PORT + 0.055, 8, 0.39)], reach=0.3)


def hull(hx, lo, hi, r, long, ribs, deep=0.14, n=7):
    """The inside of a round-cornered room, with ribs."""
    prof = [(math.cos(a) * r + sx * (hx - r), math.sin(a) * r + (hi - r if sy > 0 else lo + r)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 1.5 * math.pi)) for a in np.linspace(a0, a0 + math.pi / 2, n)]
    mid = np.array([0, (lo + hi) / 2]); z, d = [0.0], [0.0]
    for k in range(ribs):
        c = long * (k + 0.5) / ribs
        for dz, q in ((-0.2, 0), (-0.16, 1), (0.16, 1), (0.2, 0)): z.append(c + dz); d.append(q * deep)
    z.append(long); d.append(0.0); v = []; col = []
    for zz, dd in zip(z, d):
        for x, y in prof:
            q = np.array([x, y]) - mid; q = q / np.array([hx, (hi - lo) / 2]); u = np.array([x, y]) - q * dd * (1 if y > lo + 0.2 else 0); v.append([u[0], u[1], zz])
    m = len(prof); return np.array(v), [(k * m + i, k * m + (i + 1) % m, (k + 1) * m + (i + 1) % m, (k + 1) * m + i) for k in range(len(z) - 1) for i in range(m)]


room = hull(3.3, FLOOR, 2.7, 0.8, 7.0, 4); ribs = lambda x, y, z: np.clip((np.abs(((z / 7.0 * 4) % 1) - 0.5) < 0.1) * (y > FLOOR + 0.2), 0, 1).astype(float)
model('ksRoom', hard(room, HULL, 0.35, [(lambda x, y, z: 1 - ss(-1.02, -1.0, y), HULL2), (ribs, YEL)], crisp=40, tidy=False), lit=True)
tunnel = hull(1.9, FLOOR, 1.9, 1.2, 3.4, 2, 0.12, 10); model('ksTube', hard(tunnel, '#cfe8e2', 0.35, [(lambda x, y, z: (np.abs(((z / 3.4 * 2) % 1) - 0.5) < 0.12).astype(float), YEL)], crisp=40, tidy=False), lit=True)
# The deck: tread plates with a raised edge.
plates = [hard(at(rbox(0.78, 0.04, 0.55, 0.035, 2, 2), x=(i - 1.5) * 1.62, z=j * 1.16 + 0.58), '#4f8f93' if (i + j) % 2 else '#5f9fa1', 0.55) for i in range(4) for j in range(3)]
model('ksDeck', *plates, lit=True)
# A dial for a lock: a brass case, a cream face, an arch of ticks and a notch at the top where the needle has to stop.
ticks = [hard(at(rbox(0.008, 0.02, 0.004, 0.004, 1, 1), x=math.sin(a) * 0.335, y=math.cos(a) * 0.335, z=0.245, rz=-a), '#6b8288', 0.1) for a in np.linspace(-math.pi, math.pi, 25)[1:-1] if abs(a) > 0.3]
model('ksDial', hard(faced([[0, 0.24], [0.372, 0.24], [0.385, 0.27], [0.415, 0.285], [0.45, 0.25], [0.46, 0.17], [0.44, 0.03], [0.48, 0]], 44), BRASS, 0.9, [(lambda x, y, z: 1 - ss(0.37, 0.38, np.hypot(x, y)), CREAMY)]), *ticks, *[hard(at(rbox(0.1, 0.12, 0.1, 0.05, 2, 3), x=s * 0.45, z=0.14), BRASS, 0.9) for s in (-1, 1)], *[hard(at(ball((0.02, 0.06, 0.06), 12), x=s * 0.545, z=0.14), INK, 0.2) for s in (-1, 1)], lit=True)
model('ksNotch', hard(sheet([[np.array([-0.05, 0.05, 0]), np.array([0, -0.045, 0]), np.array([0.05, 0.05, 0])]], ZERO, 0.02, 0.008), WHITE, 0.4, crisp=40), lit=True)
model('ksWheel', hard(torus(0.36, 0.062, 44, 12), RED, 0.9), *[hard(at(tube([[0.05, 0, 0.0], [0.2, 0, 0.0], [0.36, 0, 0]], 0.042, 10, 6), rz=a), RED, 0.9) for a in np.arange(5) * 2 * math.pi / 5], hard(at(ball((0.13, 0.13, 0.09), 20), z=0.02), BRASS, 0.9), reach=0.3)
model('ksAxle', hard(faced([[0, 0.5], [0.09, 0.5], [0.1, 0.1], [0.24, 0.04], [0.26, 0], [0, 0]], 24), STEEL, 0.9), lit=True)
model('ksBolt', hard(at(lathe([[0, 0], [0.11, 0], [0.13, 0.03], [0.13, 0.52], [0.1, 0.6], [0, 0.6]], 20), rz=-math.pi / 2), '#e9eff0', 0.9, [(lambda x, y, z: ss(0.4, 0.42, x), RED)]), lit=True)
model('ksGuide', hard(at(rbox(0.11, 0.19, 0.12, 0.05, 2, 3), z=0.06), BRASS, 0.9), lit=True)
model('ksBar', hard(rbox(2.28, 0.2, 0.09, 0.05, 3, 3), YEL, 0.6), *[hard(sheet([[np.array([x - 0.2, -0.16, 0]), np.array([x, -0.16, 0]), np.array([x + 0.2, 0.16, 0]), np.array([x, 0.16, 0])]], ZERO, 0.008, 0.004, z=0.09), '#31404a', 0.3, crisp=40) for x in np.arange(-4, 5) * 0.42], *[hard(at(ball((0.06, 0.06, 0.04), 12), x=s * 2.14, z=0.09), '#dfe9ea', 0.9) for s in (-1, 1)], lit=True)
model('ksHook', hard(at(rbox(0.2, 0.34, 0.1, 0.06, 2, 3)), STEEL, 0.8), lit=True)
# One plain lens that fills its base: a dot with a ring round it is an eye.
model('ksLamp', hard(lathe([[0, 0], [0.2, 0], [0.2, 0.05], [0, 0.06]], 24), STEEL, 0.8), lit=True)
model('ksBulb', hard(lathe(curve([[0.19, 0.04, 0], [0.18, 0.1, 0], [0.11, 0.17, 0], [0, 0.19, 0]], 12)[:, :2], 24), WHITE, 0.8), lit=True)
model('ksCrate', hard(at(rbox(0.72, 0.24, 0.55, 0.08, 3, 4), y=0.24), YEL, 0.6), *[hard(at(rbox(0.05, 0.25, 0.56, 0.04, 2, 3), x=s * 0.5, y=0.245), STEEL, 0.8) for s in (-1, 1)], reach=0.4)
pipe = tube([[-3.2, 2.02, 0.16], [-1.2, 2.02, 0.16], [1.2, 2.02, 0.16], [3.2, 2.02, 0.16]], 0.075, 12, 20); model('ksPipe', hard(pipe, '#e9786c', 0.8), *[hard(at(torus(0.1, 0.035, 20, 8), x=x, y=2.02, z=0.16, ry=math.pi / 2), STEEL, 0.8) for x in (-2.3, -0.9, 0.9, 2.3)], lit=True)
fin = lambda s: hard(at(ball((0.16, 0.09, 0.02), 12), x=-0.02, y=-0.03, z=s * 0.15, ry=s * 0.5, rz=-0.4), '#ffe3b0', 0.5)
model('ksFish', melt([(ball((0.32, 0.22, 0.15), 24), WHITE), (at(ball((0.13, 0.2, 0.04), 16), x=-0.38), '#ffe3b0'), (at(ball((0.16, 0.1, 0.03), 14), y=0.2, x=-0.03), '#ffe3b0')], 0.022, 1000, shine=0.6, paint=[(lambda x, y, z: (((x * 5.2) % 1) < 0.32) * (x > -0.24) * (x < 0.14), '#fff7e6')]), fin(1), fin(-1), *[hard(at(ball(0.036, 10), x=0.2, y=0.05, z=s * 0.115), INK, 1) for s in (-1, 1)], lit=True)
model('ksJelly', hard(lathe(curve([[0, 0.3, 0], [0.2, 0.25, 0], [0.33, 0.06, 0], [0.34, -0.04, 0], [0.28, -0.02, 0], [0, 0.06, 0]], 24)[:, :2], 30, lambda a, k: 1 + 0.03 * math.cos(a * 8)), WHITE, 0.6), *[hard(tube([[math.cos(a) * 0.18, 0, math.sin(a) * 0.18], [math.cos(a) * 0.24, -0.25, math.sin(a) * 0.2], [math.cos(a) * 0.15, -0.5, math.sin(a) * 0.16], [math.cos(a) * 0.22, -0.75, math.sin(a) * 0.2]], [0.035, 0.03, 0.02, 0.01], 7, 12), WHITE, 0.5) for a in np.arange(6) * math.pi / 3], lit=True)
def trim(hx, hy, r, wide):
    """A thin raised line round a panel."""
    edge = lambda g: [(math.cos(t) * (r - g) + sx * (hx - r), math.sin(t) * (r - g) + sy * (hy - r)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, math.pi / 2), (-1, -1, math.pi), (1, -1, 1.5 * math.pi)) for t in np.linspace(a0, a0 + math.pi / 2, 6)]
    a, b = edge(0), edge(wide); n = len(a); return np.array([[x, y, z] for g, z in ((a, 0), (a, 0.03), (b, 0.03), (b, 0)) for x, y in g]), [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(3) for i in range(n)]


# The panel you carry, with a pair of pegs for each key.
model('ksPanel', hard(rbox(2.3, 1.06, 0.08, 0.075, 4, 4), '#2f5f8c', 0.3), hard(at(trim(2.24, 1.0, 0.12, 0.03), z=0.07), '#ffe08a', 0.6, tidy=False), *[hard(at(ball((0.05, 0.05, 0.03), 10), x=sx * 2.19, y=sy * 0.96, z=0.08), '#fff0c0', 0.9) for sx in (-1, 1) for sy in (-1, 1)], lit=True)
model('kPeg', hard(faced([[0, 0.19], [0.035, 0.19], [0.05, 0.17], [0.05, 0.15], [0.028, 0.13], [0.028, 0.01], [0.055, 0]], 14), WHITE, 0.9), lit=True)

# ====================== behind the skirting ======================
# The lid of a biscuit tin: rolled edge, a step, and a flat top that wears a printed picture.
model('kmLid', hard(hoop([[1.3, 0.085], [1.34, 0.12], [1.42, 0.125], [1.47, 0.08], [1.5, 0.06], [1.545, 0.05], [1.575, 0.0], [1.575, -0.34], [1.55, -0.37], [1.52, -0.34], [1.52, 0]], 84), WHITE, 0.85), lit=True)
model('kmTop', hard(faced([[0, 0.05], [0.6, 0.05], [1.3, 0.05], [1.32, 0.085]], 72), WHITE, 0.6), lit=True)
model('kmBack', hard(faced([[0, -0.06], [1.5, -0.06]], 48), '#d6d9df', 0.9), lit=True)
# Kitchen twine round the hole: two strands twisted together.
tw = [hard(tube([[math.cos(a) * (1.72 + 0.055 * math.cos(a * 26 + o)), math.sin(a) * (1.72 + 0.055 * math.cos(a * 26 + o)), 0.07 + 0.055 * math.sin(a * 26 + o)] for a in np.linspace(0, 2 * math.pi, 210)], 0.07, 6, 320), c, 0.05) for o, c in ((0, '#f0d9ae'), (math.pi, '#e2674f'))]
model('kmTwine', *tw, lit=True)
wall = solid([round_(1.6, 64)], ZERO, 0.11, 0.02, [(-3.4, -2.2), (3.4, -2.2), (3.4, 2.75), (-3.4, 2.75)])
model('kmWall', hard(stand(flat(wall), -0.15), WHITE, 0.05, crisp=40), lit=lambda q: 0.5 + 0.5 * ss(1.65, 2.6, np.hypot(q[:, 0], q[:, 1])))
boards = [hard(at(rbox(0.4, 0.06, 1.74, 0.04, 2, 3), x=(i - 3.5) * 0.83, z=1.75), c, 0.15) for i, c in enumerate(['#a9805c', '#9a7250', '#b48a64', '#a07753', '#ad8460', '#98704e', '#b18862', '#9f7652'])]
model('kmFloor', *boards, lit=True)
# A pencil stands in for a post, and a stub of one for a bolt.
def pencil(long, col, tip=True):
    hexa = [[0, 0], [0.16, 0], [0.16, long]]; out = [hard(lathe(hexa, 6), col, 0.45, crisp=30)]
    if tip: out += [hard(at(lathe([[0.16, 0], [0.055, 0.27]], 12), y=long), '#f1cf9f', 0.1, crisp=40), hard(at(lathe([[0.055, 0], [0, 0.13]], 12), y=long + 0.27), '#3b3350', 0.4)]
    return out
model('kmPost', *pencil(4.9, WHITE, False), hard(at(lathe([[0.17, 0], [0.18, 0.04], [0.17, 0.08], [0.18, 0.12], [0.17, 0.16], [0.18, 0.2], [0.17, 0.24]], 20), y=0.3), '#c9ced6', 1), hard(at(lathe([[0, 0], [0.16, 0], [0.17, 0.05], [0.17, 0.3]], 20)), '#f08a94', 0.1), lit=True)
def lay(piece): p, q, c, s = piece; return np.stack([p[:, 1], -p[:, 0], p[:, 2]], 1), np.stack([q[:, 1], -q[:, 0], q[:, 2]], 1), c, s
model('kmStub', *[(p * [1, 0.85, 0.85], q, c, s) for p, q, c, s in map(lay, pencil(0.36, WHITE))], lit=True)
# Staples hold the stubs, a coat button is the wheel, and the locks are jam-jar labels on bottle caps.
model('kmStaple', hard(tube([[0, -0.22, 0], [0, -0.21, 0.17], [0, 0, 0.19], [0, 0.21, 0.17], [0, 0.22, 0]], 0.032, 8, 16), '#cfd5dc', 1), lit=True)
button = solid([round_(0.055, 12, x, y) for x in (-0.1, 0.1) for y in (-0.1, 0.1)], ZERO, 0.02, 0.014, [(math.cos(a) * 0.27, math.sin(a) * 0.27) for a in np.arange(36) * 2 * math.pi / 36])
model('kmButton', hard(stand(flat(button), 0.05), '#ffd66e', 0.7, crisp=40), hard(hoop([[0.25, 0.05], [0.28, 0.1], [0.34, 0.125], [0.4, 0.1], [0.42, 0.04], [0.4, 0], [0, 0]], 40), '#ffd66e', 0.7), *[hard(tube([[-0.1, s * 0.1, 0.05], [-0.05, s * 0.05, 0.1], [0.05, -s * 0.05, 0.1], [0.1, -s * 0.1, 0.05]], 0.026, 7, 10), RED, 0.05) for s in (-1, 1)], reach=0.25)
model('kmCap', hard(at(lathe([[0, 0.15], [0.35, 0.15], [0.38, 0.17], [0.42, 0.14], [0.47, 0.0]], 84, lambda a, k: 1 + (0.035 * math.cos(a * 21) * (k - 2) / 2 if k > 2 else 0)), rx=math.pi / 2), WHITE, 0.9), *[hard(at(rbox(0.07, 0.1, 0.07, 0.03, 2, 2), x=s * 0.46, z=0.1), '#c9ced6', 1) for s in (-1, 1)], *[hard(at(ball((0.02, 0.05, 0.05), 12), x=s * 0.525, z=0.1), INK, 0.2) for s in (-1, 1)], lit=True)
model('kmLabel', hard(faced([[0, 0.16], [0.325, 0.16], [0.33, 0.15], [0, 0.15]], 36), WHITE, 0.05), lit=True)
# A ruler to bar the door.
marks = [hard(at(rbox(0.008, 0.05 if k % 5 else 0.09, 0.004, 0.004, 1, 1), x=-2.1 + k * 0.14, y=0.13 if k % 5 else 0.09, z=0.07), '#7a4a20', 0.05) for k in range(31)]
model('kmRuler', hard(rbox(2.28, 0.2, 0.065, 0.03, 10, 3), '#f3c26b', 0.35), *marks, lit=True)
model('kmPin', hard(faced([[0, 0.24], [0.1, 0.24], [0.13, 0.2], [0.07, 0.15], [0.07, 0.07], [0.15, 0.03], [0.15, 0], [0, 0]], 24), WHITE, 0.7), lit=True)
model('kmReel', hard(lathe(curve([[0, 0, 0], [0.62, 0, 0], [0.64, 0.05, 0], [0.5, 0.12, 0], [0.42, 0.14, 0], [0.42, 0.36, 0], [0.5, 0.38, 0], [0.64, 0.45, 0], [0.62, 0.5, 0], [0, 0.5, 0]], 48)[:, :2], 36), '#e3b077', 0.2), hard(lathe([[0.45, 0.13]] + [[0.52 + 0.02 * (k % 2), 0.14 + k * 0.02] for k in range(12)] + [[0.45, 0.37]], 36), '#3f9fd0', 0.3), lit=True)
# Fairy lights: a wire that hangs in loops, and a bulb with its cap.
hang = [[x, 2.02 - 0.3 * math.sin((x / 1.3 % 1) * math.pi), 0.42] for x in np.linspace(-3.25, 3.25, 41)]
model('kmWire', hard(tube(hang, 0.022, 6, 90), '#3f7a5c', 0.3), lit=True)
model('kmFairy', hard(at(lathe(curve([[0, -0.3, 0], [0.05, -0.26, 0], [0.11, -0.13, 0], [0.09, -0.02, 0], [0.05, 0, 0], [0, 0, 0]], 20)[:, :2], 18)), WHITE, 0.8), lit=True)
model('kmSocket', hard(lathe([[0, 0.1], [0.05, 0.1], [0.06, 0.08], [0.06, -0.03], [0, -0.03]], 14), '#3f7a5c', 0.4), lit=True)
# Matchboxes, stacked against the wall, and the cork you carry.
model('kmBox', hard(at(rbox(0.5, 0.2, 0.34, 0.02, 2, 2), y=0.2), '#f4d9a0', 0.05), hard(at(rbox(0.36, 0.13, 0.01, 0.008, 1, 1), y=0.2, z=0.338), RED, 0.1), hard(at(rbox(0.24, 0.05, 0.01, 0.008, 1, 1), y=0.2, z=0.346), '#fff3dc', 0.1), hard(at(rbox(0.46, 0.16, 0.3, 0.02, 2, 2), x=0.14, y=0.2), '#fff3dc', 0.05), lit=True)
model('kmCork', hard(rbox(2.16, 0.94, 0.06, 0.03, 3, 2), WHITE, 0.02), lit=True)
model('kmEdge', *[hard(at(rbox(sx, sy, 0.1, 0.05, 6, 3), x=x, y=y), c, 0.25) for sx, sy, x, y, c in ((2.3, 0.09, 0, 0.98, '#5b8fd6'), (2.3, 0.09, 0, -0.98, '#5b8fd6'), (0.09, 1.05, -2.23, 0, '#5b8fd6'), (0.09, 1.05, 2.23, 0, '#5b8fd6'))], lit=True)


# ---------- pictures ----------
def sea(node, co):
    """Light that has come down through waves: bright lines where they focus it."""
    got = None
    for scale, seed in ((3.0, 0.0), (4.4, 3.7)):
        warp = node('TexNoise', [(0, co)], Scale=2.2); mixed = node('VectorMath', [(0, co)], _operation='ADD'); s = node('VectorMath', [(0, warp.outputs[1])], _operation='SCALE', Scale=0.32); mixed.id_data.links.new(s.outputs[0], mixed.inputs[1])
        off = node('VectorMath', [(0, mixed.outputs[0])], _operation='ADD', i1=(seed, seed * 1.7, seed))
        v = node('TexVoronoi', [(0, off.outputs[0])], _feature='DISTANCE_TO_EDGE', Scale=scale); line = ramp(node, v.outputs[0], [(0.0, 1.0), (0.05, 0.55), (0.16, 0.12), (1.0, 0.0)])
        if got is None: got = line
        else: q = node('Math', _operation='ADD'); q.id_data.links.new(got, q.inputs[0]); q.id_data.links.new(line, q.inputs[1]); got = q.outputs[0]
    return ramp(node, got, [(0.0, (0.52, 0.62, 0.68)), (0.35, (0.72, 0.84, 0.86)), (1.0, (1.0, 1.0, 1.0))])
picture('keys-sea', sea, 512, 72)


def draw(name, size, paint_, quality=84):
    """A print worked out dot by dot: paint_(x, y) from -1 to 1 gives colours."""
    y, x = np.mgrid[1:-1:size * 1j, -1:1:size * 1j]; c = np.clip(paint_(x, y), 0, 1); img = bpy.data.images.new(name, size, size); img.pixels[:] = np.concatenate([c[::-1], np.ones((size, size, 1))], 2).astype(np.float32).ravel()
    s = bpy.context.scene.render.image_settings; s.file_format = 'WEBP'; s.quality = quality; path = os.path.join(HERE, name + '.webp'); img.file_format = 'WEBP'; img.filepath_raw = path; img.save(quality=quality); print(name, os.path.getsize(path) // 1024, 'KB')
def over(c, k, col): return c * (1 - k[..., None]) + rgb(col) * k[..., None]
AA = 0.012
def lidprint(x, y):
    """White print on tin, so the tin's colour shows through: petals, a ring of dots and a scalloped edge. The middle stays plain, for the locks."""
    r, a = np.hypot(x, y), np.arctan2(y, x); c = np.ones(x.shape + (3,)) * 0.84
    scal = 0.9 + 0.045 * np.abs(np.cos(a * 12)); c = over(c, ss(scal, scal + AA, r), '#ffffff'); c = over(c, 1 - ss(0.008, 0.008 + AA, np.abs(r - scal + 0.05)), '#ffffff')
    pet = np.abs(np.sin(a * 4)) * 0.3 + 0.36; c = over(c, (1 - ss(pet - AA, pet, r)) * 0.45, '#ffffff'); c = over(c, 1 - ss(0.006, 0.006 + AA, np.abs(r - pet)), '#ffffff')
    for n, rr_, q, o in ((48, 0.79, 0.017, 0), (8, 0.55, 0.045, math.pi / 8 * 0), (8, 0.68, 0.03, math.pi / 8)):
        s = 2 * math.pi / n; b = ((a - o + s / 2) % s) - s / 2; c = over(c, 1 - ss(q - AA, q, np.hypot(r * np.cos(b) - rr_, r * np.sin(b))), '#ffffff')
    return c
# draw('keys-lid', 640, lidprint, 80)   # for the rooms behind the skirting board, which lost the pick
def paper(x, y):
    """Old wallpaper. The painter lays a picture on a wall with up across, so the stripes run along x."""
    c = np.ones(x.shape + (3,)) * rgb('#f7e7c4'); k = (y * 3) % 1; c = over(c, ss(0.0, 0.01, k) * (1 - ss(0.5, 0.51, k)), '#f1d9a6'); c = over(c, 1 - ss(0.012, 0.024, np.abs(k - 0.56)), '#d98f6b'); c = over(c, 1 - ss(0.012, 0.024, np.abs(k - 0.94)), '#d98f6b')
    u, v = ((x * 2.5 + np.floor(y * 3) * 0.5) % 1) - 0.5, k - 0.25; r, a = np.hypot(u / 2.5, v / 3), np.arctan2(v / 3, u / 2.5)
    c = over(c, 1 - ss(0.034, 0.04, r / (0.75 + 0.25 * np.abs(np.cos(a * 2.5)))), '#e77f67'); c = over(c, 1 - ss(0.01, 0.014, r), '#fff3d0')
    for s in (-1, 1): c = over(c, 1 - ss(0.95, 1.1, np.hypot((u / 2.5 + 0.075) / 0.032, (v / 3 - s * 0.022) / 0.014)), '#7ea37a')
    return c
# draw('keys-paper', 512, paper, 78)   # for the rooms behind the skirting board, which lost the pick
def cork(x, y):
    rng = np.random.default_rng(4); c = np.ones(x.shape + (3,)) * rgb('#dcaa70')
    for n, big, col in ((260, 0.05, '#c98f55'), (240, 0.032, '#e9c08a'), (150, 0.026, '#9a6537')):
        for px, py, q, e, a in zip(rng.uniform(-1, 1, n), rng.uniform(-1, 1, n), rng.uniform(0.35, 1, n) * big, rng.uniform(0.5, 1, n), rng.uniform(0, 3, n)):
            u, v = x - px, y - py; c = over(c, 1 - ss(0.75, 1.1, np.hypot((u * math.cos(a) + v * math.sin(a)) / q, (v * math.cos(a) - u * math.sin(a)) / q / e)), col)
    return c
# draw('keys-cork', 384, cork, 70)   # for the rooms behind the skirting board, which lost the pick
