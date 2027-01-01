"""
The two worlds Robots is tried in. Run by build.py.

Playroom: a quilted mat on the floorboards, with crayons for walls. Moon: a
world so small that you see it curve away. In both the board is always six
units across and its squares are sized to fit, so the camera and everything
round the board can stay where they are.
"""
R = np.random.default_rng(7)
H6 = 3.0
def slab(outline_, thick, edge=0.01, holes=()): return flat(solid(list(holes), np.zeros(3), thick, edge, outline_))
def noise(v, f, seed=0, n=6): g = np.random.default_rng(seed); return sum(np.sin(v @ d * f + i * 1.7) for i, d in enumerate(g.normal(size=(n, 3)))) / n
def lumpy(s, amount, f=5.0, seed=0): v, q = s; return v * (1 + amount * noise(v, f, seed)[:, None]), q
def plump(a, b, c, e, n=30): v, f = ball(1.0, n); return v / ((np.abs(v) ** e).sum(1) ** (1 / e))[:, None] * [a, b, c], f

# ---------- both: one square of floor, stuffed a little, with its top at 0 ----------
def cushion(puff, half=0.494, n=10):
    g = np.linspace(-1, 1, n + 1); v = [[x * half, -puff * (1 - (1 - abs(x) ** 7) * (1 - abs(z) ** 7)) - 0.0, z * half] for z in g for x in g]
    return np.array(v), [(j * (n + 1) + i, (j + 1) * (n + 1) + i, (j + 1) * (n + 1) + i + 1, j * (n + 1) + i + 1) for j in range(n) for i in range(n)]
shadeIn = lambda p: np.clip(1 - 0.55 * np.maximum(ss(0.4, 0.494, np.abs(p[:, 0])), ss(0.4, 0.494, np.abs(p[:, 2]))), 0, 1)
model('quilt', hard(cushion(0.05), WHITE, 0.0, tidy=False), lit=shadeIn)
model('dustTile', hard(cushion(0.016), WHITE, 0.0, tidy=False), lit=lambda p: 1 - 0.3 * (1 - shadeIn(p)))

# ---------- the playroom ----------
def squareTube(h, r, n=14, side=20, round_=0.3, flat_=1.0):
    """A bolster round a square."""
    line = []
    for k in range(4):
        a0 = k * math.pi / 2; c_ = [(h - round_) * s for s in ((1, 1), (-1, 1), (-1, -1), (1, -1))[k]]
        line += [(c_[0] + math.cos(a) * round_, c_[1] + math.sin(a) * round_) for a in np.linspace(a0, a0 + math.pi / 2, 9)]
        nx = [(h - round_) * s for s in ((-1, 1), (-1, -1), (1, -1), (1, 1))[k]]; e = (math.cos(a0 + math.pi / 2) * round_, math.sin(a0 + math.pi / 2) * round_)
        line += [(c_[0] + e[0] + (nx[0] - c_[0]) * u, c_[1] + e[1] + (nx[1] - c_[1]) * u) for u in np.linspace(0, 1, side + 2)[1:-1]]
    p = np.array(line); d = np.roll(p, -1, 0) - np.roll(p, 1, 0); d /= np.linalg.norm(d, axis=1)[:, None]; o = np.stack([d[:, 1], -d[:, 0]], 1); v = []
    for i in range(len(p)):
        for s in np.arange(n) * 2 * math.pi / n: v.append([p[i, 0] + o[i, 0] * math.cos(s) * r, math.sin(s) * r * flat_, p[i, 1] + o[i, 1] * math.cos(s) * r])
    m = len(p); return np.array(v), [(i * n + j, i * n + (j + 1) % n, ((i + 1) % m) * n + (j + 1) % n, ((i + 1) % m) * n + j) for i in range(m) for j in range(n)], p
v, f, mid = squareTube(H6 + 0.19, 0.17)
# Buttons where a real one would be sewn, and a line of piping where it meets the floor.
buttons = [hard(at(ball([0.06, 0.03, 0.06], 14), x, 0.2, z), '#fff0d8', 0.3) for s in (-1, 1) for x, z in [(s * (H6 + 0.19), q) for q in (-2, 0, 2)] + [(q, s * (H6 + 0.19)) for q in (-2, 0, 2)]]
model('matRim', hard(at((v, f), y=0.04), '#e9a63c', 0.05, [(lambda x, y, z: ss(0.1, 0.16, np.abs(np.sin(x * 5.2) * np.sin(z * 5.2))) * 0.0, WHITE)]), *buttons, reach=0.4)
model('matBase', hard(at(rbox(H6 + 0.24, 0.05, H6 + 0.24, 0.05, 4, 3), y=-0.1), '#c98a5c', 0.0), lit=True)
# A crayon lies along x, 0.96 long: wax, a paper sleeve with a wavy line, and a blunt tip. White is coloured by the show.
r = 0.088
wax = lathe([(0, -0.48), (r * 0.86, -0.478), (r * 0.92, -0.465), (r * 0.92, 0.3), (r * 0.9, 0.318), (r * 0.42, 0.455), (r * 0.3, 0.474), (0, 0.48)], 22)
sleeve = lathe([(r * 0.93, -0.41), (r, -0.405), (r, 0.25), (r * 0.93, 0.255)], 22)
lie = lambda q: (np.stack([q[0][:, 1], q[0][:, 0] + r, q[0][:, 2]], 1), q[1])
bands = [hard(lie(lathe([(r * 1.0, y - 0.012), (r * 1.02, y - 0.01), (r * 1.02, y + 0.01), (r * 1.0, y + 0.012)], 22)), '#3d2f55', 0.1, crisp=40) for y in (-0.36, 0.2)]
model('crayon', hard(lie(wax), WHITE, 0.35, crisp=40), hard(lie(sleeve), [0.93, 0.93, 0.93], 0.06, crisp=40), *bands, lit=True)
# Floorboards: long planks that don't quite match, darker where the mat lies on them.
planks = []
def sheet(hx, hz, nx, nz):
    """The top of a plank: only what is seen, with its edges turned down."""
    xs, zs = np.concatenate([[-hx], np.linspace(-hx + 0.02, hx - 0.02, nx), [hx]]), np.concatenate([[-hz], np.linspace(-hz + 0.02, hz - 0.02, nz), [hz]])
    v = [[x, -0.03 if abs(x) == hx or abs(z) == hz else 0, z] for z in zs for x in xs]; m = len(xs)
    return np.array(v), [(j * m + i, (j + 1) * m + i, (j + 1) * m + i + 1, j * m + i + 1) for j in range(len(zs) - 1) for i in range(m - 1)]
plank = sheet(3.43, 0.38, 14, 3)
for i in range(18):
    z = -8.3 + i * 0.78
    for k, x in enumerate((-9.9 + (i * 2.7) % 3, -3.0 + (i * 2.7) % 3, 3.9 + (i * 2.7) % 3, 10.8 + (i * 2.7) % 3)):
        c = rgb('#d99a5f') * (0.93 + 0.12 * R.random()) * [1, 0.98 + 0.04 * R.random(), 0.96 + 0.06 * R.random()]
        planks.append(hard(at(plank, x, -0.15, z), np.clip(c, 0, 1), 0.3, tidy=False))
model('boards', *planks, near=[at(rbox(H6 + 0.3, 0.15, H6 + 0.3, 0.1, 2, 2), y=-0.02)], reach=0.9)
# A bunny slipper as big as a car, toe towards you. Its ears are apart, so they can prick up.
fluff = '#ffe1e6'
slip = melt([(at(plump(0.62, 0.42, 0.72, 2.3), 0, 0.42, 0.25), fluff), (at(plump(0.55, 0.3, 0.95, 2.6), 0, 0.28, -0.6), fluff)], 0.05, 2200, 0.05, 6, 0.05)
model('slipper', slip, hard(at(rbox(0.57, 0.06, 1.18, 0.06, 3, 3), 0, 0.03, -0.37), '#c98aa0', 0.1), hard(at(ball([0.085, 0.06, 0.05], 14), 0, 0.5, 0.95), '#f2879f', 0.4), reach=0.6)
model('bunnyEar', hard(at(plump(0.15, 0.46, 0.085, 2.1), y=0.42), fluff, 0.05), hard(at(plump(0.085, 0.33, 0.03, 2.1), 0, 0.42, 0.072), '#f7a3b5', 0.05), lit=True)
# Rings on a post, a striped ball, two letter blocks without letters, and the lamp.
tower = [('#ff8f86', 0.78, 0.2), ('#ffc35a', 0.66, 0.56), ('#8fd9b6', 0.54, 0.88), ('#8cc7f2', 0.43, 1.16)]
def donut(R_, r_, n=34, m=14): v = [[math.cos(t) * (R_ + math.cos(s) * r_), math.sin(s) * r_, math.sin(t) * (R_ + math.cos(s) * r_)] for t in np.arange(n) * 2 * math.pi / n for s in np.arange(m) * 2 * math.pi / m]; return np.array(v), [(i * m + j, i * m + (j + 1) % m, ((i + 1) % n) * m + (j + 1) % m, ((i + 1) % n) * m + j) for i in range(n) for j in range(m)]
model('ringTower', *[hard(at(donut(q * 0.62, q * 0.3 if q > 0.5 else 0.15), y=y), c, 0.45) for c, q, y in tower], hard(at(ball([0.2, 0.22, 0.2], 20), y=1.48), '#fff0d8', 0.4), reach=0.5)
model('beachBall', hard(at(ball(0.62, 48), y=0.62), '#fff3dc', 0.5, [(lambda x, y, z: (np.sin(np.arctan2(z, x) * 3 + 0.5) > 0) * 1.0, '#ff9a6b'), (lambda x, y, z: (np.abs(y - 0.62) > 0.585) * 1.0, '#7fcdb8')]), reach=0.6)
model('block', hard(at(rbox(0.42, 0.42, 0.42, 0.07, 5, 3), y=0.42), WHITE, 0.2), reach=0.5)
model('lampStem', hard(lathe(curve([[0.42, 0, 0], [0.4, 0.07, 0], [0.24, 0.16, 0], [0.19, 0.5, 0], [0.22, 0.85, 0]], 16)[:, :2], 28), '#fff0d8', 0.35), reach=0.5)
model('lampCap', hard(lathe(curve([[0.0, 1.42, 0], [0.38, 1.33, 0], [0.64, 1.02, 0], [0.66, 0.84, 0], [0.56, 0.76, 0], [0.2, 0.8, 0], [0, 0.82, 0]], 26)[:, :2], 34), WHITE, 0.3), lit=True)
model('lampSpot', hard(ball([0.13, 0.05, 0.13], 14), WHITE, 0.2), lit=True)

# ---------- the moon ----------
BONE, DUSTY = '#e6d9cf', '#cdbcb6'
CRATERS = [(-4.6, -3.2, 0.95), (4.9, -2.3, 0.75), (-5.2, 1.4, 0.7), (1.6, -5.6, 1.1), (5.1, 2.4, 1.0), (-2.4, -6.7, 0.8), (-4.3, 4.6, 0.8), (3.2, -4.45, 0.4), (-3.9, -4.9, 0.42), (-1.0, -4.5, 0.36), (4.35, 0.3, 0.33)]
def ground(x, z):
    r_ = np.hypot(x, z); edge = np.maximum(np.maximum(np.abs(x), np.abs(z)) - (H6 + 0.35), 0); y = -(np.maximum(r_ - 4.1, 0) ** 2) / 9.0 - 0.06 + 0.0
    for a, b, q in CRATERS:
        d = np.hypot(x - a, z - b) / q; y = y - 0.24 * q * np.exp(-(d / 0.62) ** 4) + 0.15 * q * np.exp(-((d - 0.95) / 0.22) ** 2)
    bump = noise(np.stack([x, z * 0, z], 1), 1.5, 3) * 0.06 + noise(np.stack([x, z * 0, z], 1), 4.0, 5) * 0.022
    return y + bump * np.clip(edge * 2.5, 0, 1)
def globe(n=120, m=70, far=9.4):
    v = [[0, -0.06, 0]]; rr = np.concatenate([np.linspace(0.6, 3.4, 6), np.linspace(3.5, far, m - 6)])
    for q in rr: v += [[math.cos(t) * q, 0, math.sin(t) * q] for t in np.arange(n) * 2 * math.pi / n]
    v = np.array(v); v[:, 1] = ground(v[:, 0], v[:, 2]); f = [(0, 1 + (i + 1) % n, 1 + i) for i in range(n)]
    for j in range(len(rr) - 1): f += [(1 + j * n + i, 1 + j * n + (i + 1) % n, 1 + (j + 1) * n + (i + 1) % n, 1 + (j + 1) * n + i) for i in range(n)]
    return v, f
deep = lambda x, y, z: np.clip(sum(np.exp(-((np.hypot(x - a, z - b) / q) / 0.7) ** 4) for a, b, q in CRATERS), 0, 1)
model('moonGround', hard(globe(), BONE, 0.0, [(lambda x, y, z: np.clip(noise(np.stack([x, y, z], 1), 1.1, 9) * 0.8 + 0.3, 0, 1) * 0.6, DUSTY), (deep, '#b7a1a3')]), reach=1.2)
def rock(x, y, z, s, seed, col=BONE): return (at(lumpy(plump(s[0], s[1], s[2], 2.6, 18), 0.09, 5 / max(s), seed), x, y, z, ry=seed), col)
ring = []
for k in range(4):
    u = -H6 - 0.15
    while u < H6 + 0.1:
        w = 0.2 + R.random() * 0.11; p, q = u + w, H6 + 0.2; x, z = [(p, -q), (q, p), (-p, q), (-q, -p)][k]; tall = 0.16 + R.random() * 0.07
        ring.append(rock(x, 0.06, z, (w * 1.1, tall, 0.17) if k % 2 == 0 else (0.17, tall, w * 1.1), len(ring), BONE if len(ring) % 3 else DUSTY)); ring[-1] = ((ring[-1][0]), ring[-1][1]); u += w * 1.9
ring = [(at(lumpy(plump(*s, 2.6, 18), 0.07, 9, i), *c_), col) for i, (s, c_, col) in enumerate([((abs(q[0][0][:, 0]).max() and (q[0][0][:, 0].max() - q[0][0][:, 0].min()) / 2, (q[0][0][:, 1].max() - q[0][0][:, 1].min()) / 2, (q[0][0][:, 2].max() - q[0][0][:, 2].min()) / 2), (q[0][0].max(0) + q[0][0].min(0)) / 2, q[1]) for q in ring])]
model('rockRing', melt(ring, 0.045, 9000, 0.03, 3, 0.0), reach=0.5)
for i in range(2):
    model(f'ridge{i}', melt([(at(lumpy(plump(w, h, d, 2.6, 18), 0.08, 9, i * 5 + k), x, h * 0.75, z), c) for k, (x, z, w, h, d, c) in enumerate([(-0.33, 0.01, 0.17, 0.13, 0.085, BONE), (-0.02, -0.01, 0.19, 0.16, 0.09, '#dccabf'), (0.32, 0.01, 0.17, 0.12, 0.085, BONE)] if i else [(-0.3, 0, 0.2, 0.15, 0.09, '#dccabf'), (0.06, 0.01, 0.17, 0.12, 0.085, BONE), (0.35, -0.01, 0.14, 0.15, 0.09, BONE)])], 0.022, 900, 0.02, 3, 0.0), lit=lambda p: 0.55 + 0.45 * ss(-0.02, 0.14, p[:, 1]))
land = lambda x, y, z: ss(0.02, 0.1, noise(np.stack([x, y, z], 1), 2.6, 21)); swirl = lambda x, y, z: ss(0.22, 0.34, noise(np.stack([x * 0.7, y * 2.4, z * 0.7], 1), 3.2, 33)) * 0.95
model('earth', hard(ball(1.0, 96), '#6ec3ef', 0.35, [(land, '#8ed39a'), (lambda x, y, z: ss(0.86, 0.93, np.abs(y)), '#ffffff'), (swirl, '#ffffff')]), lit=True)
# A little lander on three legs, wrapped in gold, its ladder down, and a flag.
legs = [hard(tube([[math.cos(t) * 0.3, 0.5, math.sin(t) * 0.3], [math.cos(t) * 0.62, 0.2, math.sin(t) * 0.62], [math.cos(t) * 0.72, 0.03, math.sin(t) * 0.72]], 0.035, 8, 10), '#e8b04a', 1.0) for t in (0.5, 2.6, 4.7)] + [hard(at(ball([0.14, 0.045, 0.14], 14), math.cos(t) * 0.74, 0.03, math.sin(t) * 0.74), '#fff0d8', 0.3) for t in (0.5, 2.6, 4.7)]
model('lander', hard(at(plump(0.46, 0.24, 0.46, 3.2), y=0.55), '#f0b44c', 1.0), hard(at(plump(0.37, 0.36, 0.36, 2.4), y=0.98), '#fff0e2', 0.4), hard(at(ball([0.17, 0.17, 0.08], 20), 0.02, 1.02, 0.31), '#7a5a86', 0.9), hard(at(donut(0.175, 0.03, 26, 8), 0.02, 1.02, 0.325, rx=math.pi / 2), '#ff9a5c', 0.4), *legs, reach=0.5)
sheet = puff_shape([(0, 0), (0.24, 0.03), (0.5, 0), (0.5, 0.17), (0.5, 0.34), (0.25, 0.37), (0, 0.34), (0, 0.17)], 0.012, 0.01, 60)
model('flagT', hard(tube([[0, 0, 0], [0, 1.15, 0]], 0.022, 8, 4), '#fff0d8', 0.4), hard(at(sheet, 0.02, 0.74, 0), '#ff9a5c', 0.1), lit=True)
model('track', hard(at(rbox(0.035, 0.003, 0.011, 0.003, 1, 1)), WHITE, 0.0), lit=True)
