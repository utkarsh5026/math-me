"""
Past Me's two worlds. Run by build.py (needs FONT, see slide.py).

Footprints: a snowy garden at dusk. Pillows of snow to step on, snowed-in
bushes and logs, blocks of coloured ice for doors, a snow arch with a warm light.
Clockwork: the top of a giant clock. Enamel tiles, stacks of gears, painted
shutters, a cuckoo's little house to get out by, and a dial with one hand.

One square is 1 wide and its floor is at 0. Nothing on a square is taller than
0.75, so it can't hide the pad behind it. White things are coloured by the show.
"""
face_font = bpy.data.fonts.load(os.environ.get('FONT', '/tmp/fredoka.ttf'))
ZERO = np.zeros(3); R = np.random.default_rng(5)
SNOW, ICE, BARK, PINE, BRASS, COPPER, TEAL, CREAMY = '#f4f1ff', '#ffffff', '#8a5a48', '#4f8a7c', '#f0b84a', '#d9824e', '#1f6b70', '#fff1d6'


def circle(r, n=32): return [(math.cos(a) * r, math.sin(a) * r) for a in np.arange(n) * 2 * math.pi / n]
def hole(r, x=0, y=0, n=18): return [np.array([x + math.cos(a) * r, y + math.sin(a) * r, 0]) for a in np.arange(n) * 2 * math.pi / n]
def slab(outline_, thick, edge=0.012, holes=()): return flat(solid(list(holes), ZERO, thick, edge, outline_))


def gear(r, teeth, deep=0.16, thick=0.05, hub=0.24, holes=5):
    """A cog lying down, with round holes in it."""
    o = []
    for i in range(teeth):
        a = i * 2 * math.pi / teeth; w = 2 * math.pi / teeth
        for q, k in ((0.02, 1 - deep), (0.2, 1 - deep), (0.32, 1), (0.68, 1), (0.8, 1 - deep), (0.98, 1 - deep)): o.append((math.cos(a + w * q) * r * k, math.sin(a + w * q) * r * k))
    h = [hole(r * hub * 0.45)] + [hole(r * 0.17, math.cos(a) * r * 0.52, math.sin(a) * r * 0.52, 14) for a in np.arange(holes) * 2 * math.pi / holes]
    return slab(o, thick, 0.014, h)


# ---------- marks: one shape for each door and its pad ----------
model('mark0', hard(slab(circle(0.2), 0.02), WHITE, 0.3, crisp=40), lit=True)
model('mark1', hard(slab([(math.sin(a) * 0.25, math.cos(a) * 0.25 - 0.04) for a in (0, 2 * math.pi / 3, 4 * math.pi / 3)], 0.02, 0.018), WHITE, 0.3, crisp=40), lit=True)
model('mark2', hard(slab(rounded(0.175, 0.04, 4), 0.02), WHITE, 0.3, crisp=40), lit=True)
# A round tag with the take's number on it, facing you.
def upright(s, z=0.0):
    v, f = s; return np.stack([v[:, 0], -v[:, 2], v[:, 1] + z], 1), f
model('tag', hard(upright(slab(circle(0.2, 28), 0.025, 0.02)), WHITE, 0.3, crisp=40), lit=True)
for d in '123':
    lines, mid = outline(d, 0.34); model('tag' + d, hard(upright(flat(solid(lines, mid, 0.012, 0.008)), 0.03), INK, 0.1, crisp=40), lit=True)
model('tilePaint', hard(rbox(0.46, 0.012, 0.46, 0.012, 3, 2), WHITE, 0.1), lit=True)
model('ringUp', hard(slab(circle(0.47, 40), 0.014, 0.01, [hole(0.4, n=40)]), WHITE, 0.2, crisp=40), lit=True)

# ---------- footprints: snow ----------
def lumpy(s, amount, f=5.0):
    v, q = s; v = v.copy(); n = sum(np.sin(v @ d * f + i) for i, d in enumerate(R.normal(size=(5, 3)))) / 5; return v * (1 + amount * n[:, None]), q
model('snowTile', hard(rbox(0.475, 0.07, 0.475, 0.068, 5, 5), WHITE, 0.12), reach=0.3)
g = 60; xs = np.linspace(-9, 9, g)
def rise(x, z):
    out = np.maximum(np.maximum(np.abs(x), np.abs(z)) - 1.0, 0)
    return -0.12 + 0.05 * np.sin(x * 1.3 + 1) * np.cos(z * 1.1) + 0.05 * np.sin(x * 2.7) * np.sin(z * 2.1 + 2) + np.minimum(out, 1.2) * 0.02
model('snowField', hard((np.array([[x, rise(x, z), z] for z in xs for x in xs]), [(j * g + i, (j + 1) * g + i, (j + 1) * g + i + 1, j * g + i + 1) for j in range(g - 1) for i in range(g - 1)]), SNOW, 0.1, tidy=False), lit=True)
leaf = lambda y, r, h: (at(lathe(curve([[0.02, h, 0], [r * 0.35, h * 0.62, 0], [r * 0.8, h * 0.2, 0], [r, 0.02, 0], [r * 0.86, -0.05, 0], [0, -0.02, 0]], 18)[:, :2], 22, lambda a, k: 1 + 0.07 * math.sin(a * 7 + k * 0.2)), y=y), PINE)
def snowy(y0, y1): return lambda x, y, z: ss(y0, y1, y + 0.05 * np.sin(x * 14) * np.cos(z * 13)) * 0.98
caps = lambda x, y, z: np.maximum.reduce([ss(a, a + 0.05, y) * (1 - ss(b - 0.03, b, y)) for a, b in ((0.13, 0.3), (0.34, 0.5), (0.54, 0.9))])
model('pine', melt([leaf(0.06, 0.42, 0.34), leaf(0.27, 0.34, 0.32), leaf(0.46, 0.24, 0.3)], 0.02, 2200, 0.01, 4, 0.1, [(caps, SNOW)]), reach=0.35)
model('bush', melt([(ball([0.4, 0.28, 0.38], 22), PINE), (at(ball([0.28, 0.24, 0.28], 18), -0.12, 0.2, 0.03), PINE), (at(ball([0.22, 0.2, 0.22], 18), 0.18, 0.15, -0.05), PINE), (at(ball([0.36, 0.17, 0.34], 20), 0, 0.3, 0), SNOW)], 0.022, 1500, 0.03, 6, 0.1), reach=0.35)
log = lambda x, y, z: hard(at(lathe([[0, -0.42], [0.13, -0.42], [0.15, -0.4], [0.15, 0.4], [0.13, 0.42], [0, 0.42]], 18), x, y, z, rz=math.pi / 2), BARK, 0.1, [(lambda px, py, pz: (np.abs(px) > 0.405) * 1.0, '#f0cfa0')])
model('logs', log(0, 0.15, 0.16), log(0, 0.15, -0.16), log(0, 0.41, 0), melt([(at(ball([0.38, 0.08, 0.17], 20), 0, 0.56, 0), SNOW)], 0.02, 500, 0.02, 4, 0.1), reach=0.35)
ice = rbox(0.44, 0.31, 0.44, 0.07, 4, 3); iv, iq = ice; iv = iv + 0.022 * np.stack([np.sin(iv[:, 1] * 9 + iv[:, 2] * 5), np.sin(iv[:, 0] * 7 + iv[:, 2] * 6) * 0.7, np.sin(iv[:, 1] * 8 + iv[:, 0] * 6)], 1)
model('iceDoor', hard(at((iv, iq), y=0.31), ICE, 0.95, [(lambda x, y, z: (1 - ss(0.0, 0.6, y)) * 0.32, '#a9a4e8'), (lambda x, y, z: ss(0.52, 0.62, y) * 0.55, WHITE)], crisp=50), reach=0.4)
model('stone', hard(lathe(curve([[0, 0.1, 0], [0.3, 0.1, 0], [0.38, 0.07, 0], [0.4, 0.0, 0], [0.38, -0.08, 0], [0, -0.08, 0]], 30)[:, :2], 32), WHITE, 0.3), lit=True)
arch = [at(ball([0.17, 0.15, 0.17], 16), math.cos(a) * 0.36, 0.1 + math.sin(a) * 0.5, -0.24) for a in np.linspace(-0.1, math.pi + 0.1, 9)]
model('snowArch', melt([(q, SNOW) for q in arch], 0.024, 1700, 0.03, 5, 0.1), reach=0.4)
model('doorGlow', hard(upright(slab([(-0.27, 0)] + [(-math.cos(a) * 0.27, 0.27 + math.sin(a) * 0.27) for a in np.linspace(0, math.pi, 16)] + [(0.27, 0)], 0.01, 0.006)), WHITE, 0), lit=True)
model('print', hard(ball([0.085, 0.012, 0.12], 14), WHITE, 0), lit=True)
model('lantern', hard(lathe([[0, 0], [0.09, 0], [0.09, 0.03], [0.07, 0.04]], 14), '#6b4a7e', 0.5), hard(lathe([[0.04, 0.25], [0.075, 0.26], [0.03, 0.31], [0, 0.32]], 14), '#6b4a7e', 0.5), lit=True)
model('flame', hard(ball([0.105, 0.115, 0.105], 16), WHITE, 0), lit=True)

# What a snow Pi wears: a carrot for a nose, two twigs, and a scarf in its take's colour.
model('carrot', hard((lambda q: (np.stack([q[0][:, 0], q[0][:, 2], q[0][:, 1]], 1), q[1][:, ::-1] if isinstance(q[1], np.ndarray) else [f[::-1] for f in q[1]]))(lathe(curve([[0, 0.25, 0], [0.022, 0.235, 0], [0.05, 0.12, 0], [0.066, 0.02, 0], [0, 0, 0]], 14)[:, :2], 14, lambda a, k: 1 + 0.05 * math.sin(k * 2.4))), '#ff8a3c', 0.25), lit=True)
model('twig', *[hard(tube(p, w, 7, 6), '#8a5a48', 0.1) for p, w in (([[0, 0, 0], [0.04, 0.17, 0], [0.03, 0.34, 0.01]], 0.028), ([[0.035, 0.17, 0], [0.13, 0.27, 0.02]], 0.02), ([[0.03, 0.24, 0], [-0.05, 0.34, 0]], 0.017))], lit=True)
wrap = [[math.cos(t) * 0.36, 0.015 * math.sin(3 * t), math.sin(t) * 0.33] for t in np.linspace(0, 2 * math.pi, 25)]
model('scarf', melt([(tube(wrap, 0.085, 24, 10), WHITE), (at(rbox(0.085, 0.15, 0.035, 0.03, 4, 3), -0.2, -0.16, 0.36, rz=-0.18), WHITE), (at(ball(0.095, 12), -0.17, -0.01, 0.31), WHITE)], 0.02, 900, 0.008, 9, 0.15), lit=True)

# ---------- clockwork ----------
model('enamel', hard(rbox(0.47, 0.05, 0.47, 0.03, 4, 3), WHITE, 0.6), reach=0.2)
stack = [(gear(0.45, 12, 0.17, 0.07), 0.07, BRASS), (gear(0.34, 10, 0.18, 0.065), 0.22, COPPER), (gear(0.24, 8, 0.2, 0.06), 0.35, BRASS)]
for i, (s, y, c) in enumerate(stack): model(f'cog{i}', hard(at(s, y=y), c, 0.9, crisp=35), near=[at(ball([0.3, 0.02, 0.3], 12), y=y - 0.12)], reach=0.3)
model('axle', hard(lathe([[0, 0.56], [0.05, 0.55], [0.075, 0.5], [0.06, 0.44], [0.06, 0], [0, 0]], 16), CREAMY, 0.8), lit=True)
model('shutter', hard(at(rbox(0.42, 0.29, 0.42, 0.05, 4, 4), y=0.29), WHITE, 0.55), reach=0.35)
band = lambda y: hard(at(slab(rounded(0.45, 0.07), 0.03, 0.014, [[np.array([x, z, 0]) for x, z in rounded(0.4, 0.05)]]), y=y), BRASS, 0.95, crisp=40)
model('shutterRim', band(0.05), band(0.53), *[hard(at(ball(0.035, 10), x, 0.29, z), BRASS, 0.95) for x, z in [(s * 0.42, t * 0.28) for s in (-1, 1) for t in (-1, 1)] + [(t * 0.28, 0.42) for t in (-1, 1)]], lit=True)
model('button', hard(lathe(curve([[0, 0.12, 0], [0.24, 0.11, 0], [0.33, 0.06, 0], [0.34, -0.06, 0], [0, -0.06, 0]], 26)[:, :2], 30), WHITE, 0.6), lit=True)
model('buttonRim', hard(lathe([[0.36, -0.05], [0.36, 0.03], [0.39, 0.055], [0.43, 0.03], [0.44, -0.05]], 32), BRASS, 0.95), lit=True)
house = [(-0.36, 0), (-0.36, 0.42), (0, 0.72), (0.36, 0.42), (0.36, 0)]
roof = [hard(at(rbox(0.3, 0.035, 0.17, 0.03, 3, 3), s * 0.2, 0.6, -0.25, rz=-s * 0.7), '#d8573f', 0.5) for s in (-1, 1)]
model('cuckoo', hard(at(upright(slab(house, 0.1, 0.02)), z=-0.27), '#9a5b34', 0.35, crisp=35), *roof, hard(at(ball(0.05, 12), 0, 0.77, -0.2), BRASS, 0.95), reach=0.3)
ticks = [hard(at(rbox(0.035 if k % 3 else 0.075, 0.02, 0.2 if k % 3 else 0.27, 0.018, 1, 2), math.sin(a) * 4.42, 0.03, -math.cos(a) * 4.42, ry=-a), INK, 0.4) for k, a in enumerate(np.arange(12) * math.pi / 6)]
model('dial', hard(lathe([[0, 0], [4.85, 0], [4.88, -0.1], [0, -0.1]], 72), CREAMY, 0.45), *ticks, lit=True)
model('dialRim', hard(lathe(curve([[4.84, -0.1, 0], [4.86, 0.16, 0], [5.0, 0.24, 0], [5.16, 0.16, 0], [5.2, -0.3, 0]], 16)[:, :2], 80), BRASS, 0.95), lit=True)
model('hand', hard(slab([(-0.09, 0), (-0.11, 3.6), (-0.3, 3.75), (0, 4.6), (0.3, 3.75), (0.11, 3.6), (0.09, 0)], 0.035, 0.02), '#d8573f', 0.6, crisp=35), lit=True)
model('bigGear', hard(gear(2.0, 20, 0.12, 0.12, 0.2, 6), WHITE, 0.8, crisp=35), reach=0.6)
key = [hard(tube([[0, 0, 0], [0, 0, -0.26]], 0.045, 10, 5), BRASS, 0.95)] + [hard(at((lambda q: (np.stack([q[0][:, 0], q[0][:, 2], q[0][:, 1]], 1), q[1]))(lathe([[0.075, -0.03], [0.15, -0.03], [0.16, 0], [0.15, 0.03], [0.075, 0.03], [0.065, 0], [0.075, -0.03]], 20)), s * 0.14, 0, -0.32), BRASS, 0.95) for s in (-1, 1)]
model('windKey', *key, lit=True)
