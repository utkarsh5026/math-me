"""
Wrap's two worlds. Run by build.py. The show prints the numbers on the bellies.

Jelly works: fluted jellies on a glass table lit from below, rollers at the ends
of every line, and the pots and pipes of a small sweet factory.
Burrows: gumdrops made of clay at an oasis at noon, a burrow at the ends of
every line, and the bump of sand somebody makes walking underneath.

One square is 1 wide and its floor is at 0. Everybody looks along +z. White
things are coloured by the show.
"""
def up(pts, n=40): return curve([[r, y, 0] for r, y in pts], n)[:, :2]
def sheet(pts, n=40, wave=None):
    """Lying rings with no lid, which would flicker against them."""
    v, f = lathe(pts, n, wave); return v, [q for q in f if len(q) == 4]

# ---------- the gumdrops: 0.64 tall, 0.4 from the middle to the front ----------
BODY = [[0, 0], [0.3, 0.0], [0.385, 0.035], [0.4, 0.12], [0.385, 0.28], [0.33, 0.45], [0.2, 0.6], [0, 0.64]]
# Jelly from a mould: eight soft flutes that fade out towards the top, and none at the front, where the face is.
def flute(a, k): front = max(0, math.sin(a)) ** 2; return 1 + 0.045 * math.cos(a * 10) * (1 - front) * (k < 13)
model('wJelly', hard(lathe(up(BODY, 22), 50, flute), WHITE, 0.9), lit=lambda p: 1 - 0.25 * ss(0.3, 0.6, p[:, 1]))
# Clay: thrown on a wheel, so rings run round it, with a pale foot where the glaze stops.
def rings(a, k): return 1 + 0.008 * math.sin(k * 1.9)
model('wClay', hard(lathe(up(BODY, 26), 32, rings), WHITE, 0.16, [(lambda x, y, z: 1 - ss(0.05, 0.075, y + 0.012 * np.sin(np.arctan2(z, x) * 5)), '#f2d9bd')]), lit=lambda p: 0.72 + 0.28 * ss(0, 0.2, p[:, 1]))

# A tag for the number, facing +z and bent to fit the belly. The show prints on it.
v, f = at(sheet([[0.165, 0.016], [0.11, 0.016], [0.055, 0.016], [0, 0.016]], 32), rx=math.pi / 2); v[:, 2] -= 0.9 * v[:, 0] ** 2
model('wTag', hard((v, f), WHITE, 0.15), lit=True)

# ---------- hats, standing on 0 ----------
model('wHat0', melt([(at(ball([0.2, 0.13, 0.2], 20), y=0.01), WHITE), (at(ball(0.085, 16), y=0.17), '#fff6ea')], 0.014, 900, smooth=3, shine=0.1, paint=[(lambda x, y, z: (1 - ss(0.02, 0.035, y)) * 1.0, '#fff6ea')]), lit=True)
loop = [[0, 0], [0.1, 0.1], [0.22, 0.1], [0.24, 0], [0.22, -0.1], [0.1, -0.1]]
model('wHat1', *[hard(at(puff_shape([[x * s, y] for x, y in loop], 0.05, 0.04, 30, 3), y=0.07), WHITE, 0.3) for s in (1, -1)], hard(at(ball([0.065, 0.07, 0.07], 14), y=0.07), WHITE, 0.3), lit=True)
leaf = [[0, 0], [0.1, 0.07], [0.22, 0.06], [0.28, 0.0], [0.2, -0.05], [0.09, -0.05]]
model('wHat2', hard(tube([[0, -0.03, 0], [0.01, 0.06, 0], [0, 0.13, 0]], 0.025, 8, 8), '#4fae5c', 0.2), *[hard(at(puff_shape([[x * s, y] for x, y in leaf], 0.02, 0.018, 28, 3), y=0.12, rz=0.35 * s, rx=-0.3), '#6ccf6f', 0.25) for s in (1, -1)], lit=True)
model('wHat3', hard(lathe(up([[0, 0.15], [0.12, 0.13], [0.2, 0.06], [0.215, -0.03], [0.19, -0.04], [0, -0.03]], 24), 28), WHITE, 0.2), hard(at(ball([0.17, 0.022, 0.14], 20), y=-0.015, z=0.19, rx=0.15), WHITE, 0.2), hard(at(ball(0.03, 10), y=0.155), '#fff6ea', 0.2), lit=True)
model('wHat4', hard(tube([[0, -0.03, 0], [-0.09, 0.06, 0], [-0.03, 0.17, 0], [0.08, 0.14, 0], [0.05, 0.07, 0], [0, 0.09, 0]], [0.05, 0.045, 0.038, 0.032, 0.026, 0.02], 10, 26), WHITE, 0.3), lit=True)

# ---------- faces ----------
model('wEye', hard(ball([0.085, 0.095, 0.045], 20), WHITE, 0.7), lit=True)
model('wPupil', hard(ball([0.045, 0.052, 0.025], 14), '#33231f', 0.9), hard(at(ball([0.014, 0.014, 0.008], 8), 0.014, 0.018, 0.022), WHITE, 0), lit=True)
model('wArc', hard(tube([[-0.07, -0.02, 0], [-0.045, 0.025, 0], [0, 0.04, 0], [0.045, 0.025, 0], [0.07, -0.02, 0]], 0.016, 8, 14), '#33231f', 0.3), lit=True)
model('wMouth', hard(ball([0.05, 0.055, 0.02], 16), '#5b2430', 0.5), hard(at(ball([0.032, 0.022, 0.012], 10), 0, -0.026, 0.013), '#ff8d8d', 0.4), lit=True)

# ---------- the jelly works ----------
# A roller for the end of a line, lying along z, 1 long and 1 from its middle to its skin: the show sizes it.
model('wRoller', hard(at(lathe([[0, -0.5], [0.8, -0.5], [0.96, -0.485], [1, -0.45], [1, 0.45], [0.96, 0.485], [0.8, 0.5], [0, 0.5]], 32), rx=math.pi / 2), WHITE, 0.45, [(lambda x, y, z: (np.sin(np.arctan2(y, x) * 8) > 0.55) * (np.abs(z) < 0.452) * 1.0, '#ffd9a0')]), *[hard(at(lathe([[0, -0.03], [0.34, -0.03], [0.4, 0], [0.34, 0.03], [0, 0.03]], 20), rx=math.pi / 2, z=s * 0.51), '#ffb64a', 0.8) for s in (1, -1)], lit=True)
# A tread of the belt: across a line, soft rubber.
model('wTread', hard(rbox(0.085, 0.03, 0.44, 0.03, 2, 3), WHITE, 0.25), lit=True)
# A ring to sit in, so the light comes up through its middle.
model('wRing', hard(tube([[math.cos(a) * 0.42, 0, math.sin(a) * 0.42] for a in np.linspace(0, 2 * math.pi, 41)], 0.018, 8, 60), WHITE, 0.5), lit=True)
# The floor the light comes out of: brightest in the middle, and dark at the walls.
def pool_(x, y, z): return 1 - ss(0.15, 1.0, np.hypot(x / 7.5, z / 7.5))
model('wFloor', hard(sheet([[r, 0] for r in np.linspace(0, 9, 30)][::-1], 60), '#12352c', 0.0, [(lambda x, y, z: pool_(x, y, z) ** 1.3, '#ffe2a6')]), lit=True)
# A tall jar with a cork, and layers of sweets inside, each layer turned a little.
def jar(name, seed, cols):
    r = np.random.default_rng(seed); got = []
    for lay in range(5):
        for i in range(7):
            a = i * math.pi / 3 + lay * 0.5; q = 0 if i == 6 else 0.27
            got.append(hard(at(ball([0.15, 0.14, 0.15], 14), math.cos(a) * q, 0.16 + lay * 0.235 + r.uniform(-0.03, 0.03), math.sin(a) * q), cols[r.integers(len(cols))], 0.9))
    model(name, *got, near=[lathe([[0.5, 0.0], [0.5, -0.02], [0, -0.02]], 24)], reach=0.5)
jar('wSweets0', 1, ['#ff8a3c', '#ffc23d', '#ff5a5f']); jar('wSweets1', 2, ['#b7e04a', '#6fd08c', '#fff0b0'])
model('wJar', hard(lathe(up([[0, 0], [0.44, 0.0], [0.5, 0.06], [0.5, 1.2], [0.47, 1.34], [0.36, 1.44], [0.36, 1.5]], 40), 44), WHITE, 1.0), lit=True)
model('wCork', hard(lathe(up([[0, 1.72], [0.3, 1.72], [0.36, 1.68], [0.33, 1.44], [0, 1.44]], 24), 30), '#d99a5b', 0.1), hard(tube([[math.cos(a) * 0.365, 1.44, math.sin(a) * 0.365] for a in np.linspace(0, 2 * math.pi, 33)], 0.03, 8, 40), '#ffb64a', 0.9), lit=True)
# A copper pot of syrup with a wooden paddle, and a pipe that runs off the picture.
model('wPot', hard(lathe(up([[0, 0], [0.5, 0], [0.75, 0.14], [0.86, 0.42], [0.84, 0.78], [0.93, 0.84], [0.93, 0.9], [0.8, 0.88], [0.78, 0.7]], 40), 48), '#e8874a', 1.0), hard(sheet([[0.8, 0.72], [0, 0.72]], 40), '#ffb52e', 0.9), lit=True)
model('wPaddle', hard(tube([[0, 0, 0], [0, 1.15, 0]], 0.045, 10, 6), '#d9a066', 0.1), hard(at(ball([0.17, 0.26, 0.04], 20), y=-0.05), '#d9a066', 0.1), lit=True)
model('wPipe', hard(tube([[-3.2, 0, 0], [-1.6, 0, 0], [-0.3, 0, 0], [0, 0.3, 0], [0, 1.6, 0], [0, 3, 0]], 0.17, 16, 50), '#e8874a', 1.0), *[hard(at(lathe([[0, -0.07], [0.24, -0.07], [0.25, 0], [0.24, 0.07], [0, 0.07]], 24), x, y, rz=rz), '#ffb64a', 1.0) for x, y, rz in ((-1.9, 0, math.pi / 2), (-0.55, 0, math.pi / 2), (0, 0.75, 0))], lit=True)

# ---------- the burrows ----------
SAND = '#f3c48f'
# The desert: flat where the board is, and rolling away into dunes. Ripples the wind left are in the colour and the shape.
g = 90; line = np.sign(np.linspace(-1, 1, g)) * np.abs(np.linspace(-1, 1, g)) ** 1.5 * 13; gx, gz = np.meshgrid(line, line); far = np.hypot(gx, gz)
dune = ss(4.2, 9, far) * (0.75 + 0.55 * np.sin(gx * 0.55 + 0.6) * np.cos(gz * 0.42 + 0.4) + 0.25 * np.sin(gx * 0.3 - gz * 0.7))
gy = dune + 0.012 * np.sin(gx * 3.4 + 1.6 * np.sin(gz * 1.1) + gz * 1.5) * ss(2.9, 3.6, far)
def shade(x, y, z): return 0.5 + 0.5 * np.sin(x * 3.4 + 1.6 * np.sin(z * 1.1) + z * 1.5)
model('wDesert', hard((np.stack([gx, gy, gz], -1).reshape(-1, 3), [(j * g + i, (j + 1) * g + i, (j + 1) * g + i + 1, j * g + i + 1) for j in range(g - 1) for i in range(g - 1)]), SAND, 0.02, [(lambda x, y, z: 0.35 * shade(x, y, z) * ss(2.9, 3.6, np.hypot(x, z)), '#e0a46c')]), lit=True)
# Somebody walking under the sand: a soft bump, cracked on top.
model('wMound', hard(sheet(up([[0, 0.3], [0.16, 0.285], [0.34, 0.17], [0.5, 0.05], [0.64, -0.01]], 24), 36, lambda a, k: 1 + 0.03 * math.sin(a * 5) * (k > 6)), SAND, 0.02, [(lambda x, y, z: ss(0.2, 0.3, y) * 0.5, '#ffdcae')]), lit=True)
# A burrow: a ring of pushed-up sand and a dark way down.
model('wHole', hard(sheet(up([[0.4, -0.01], [0.33, 0.05], [0.25, 0.085], [0.19, 0.06], [0.17, -0.0]], 24), 34, lambda a, k: 1 + 0.02 * math.sin(a * 3 + 1)), SAND, 0.02), hard(sheet([[0.19, 0.012], [0, 0.012]], 30), '#7c3f2c', 0.0), lit=True)
# A shallow dish of turquoise glaze pressed in the sand, where somebody sits.
model('wDish', hard(lathe(up([[0, 0.006], [0.3, 0.008], [0.39, 0.035], [0.43, 0.04], [0.45, 0.01], [0.44, -0.02]], 26), 44), '#35b5ae', 0.6, [(lambda x, y, z: ss(0.385, 0.4, np.hypot(x, z)), '#c96a45'), (lambda x, y, z: (np.abs(np.hypot(x, z) - 0.27) < 0.02) * 0.7, '#8fe0d6')]), lit=True)
def ribs(a, k): return 1 + 0.07 * math.cos(a * 9)
def cactus_part(h, r): return lathe(up([[0, 0], [r * 0.8, 0], [r, h * 0.2], [r, h * 0.7], [r * 0.7, h * 0.93], [0, h]], 24), 54, ribs)
model('wCactus', hard(cactus_part(1.7, 0.34), '#3fa98c', 0.15), *[hard(tube([[s * 0.2, y, 0], [s * 0.55, y + 0.02, 0], [s * 0.66, y + 0.25, 0], [s * 0.66, y + 0.62, 0]], [0.13, 0.15, 0.16, 0.13], 16, 20), '#4db897', 0.15) for s, y in ((1, 0.6), (-1, 0.85))], near=[rbox(3, 0.01, 3, 0.01)], reach=0.6)
model('wBall', hard(lathe(up([[0, 0], [0.36, 0], [0.47, 0.2], [0.42, 0.45], [0.2, 0.62], [0, 0.6]], 24), 60, ribs), '#57bd98', 0.15), near=[rbox(3, 0.01, 3, 0.01)], reach=0.5)
model('wBloom', *[hard(at(ball([0.1, 0.035, 0.065], 12), math.cos(a) * 0.1, 0.03, math.sin(a) * 0.1, ry=-a, rz=0.45), WHITE, 0.2) for a in np.arange(6) * math.pi / 3], hard(at(ball([0.06, 0.05, 0.06], 12), y=0.04), '#ffcf3d', 0.2), lit=True)
rock = lathe(up([[0, 0], [0.5, 0], [0.56, 0.16], [0.42, 0.36], [0, 0.42]], 20), 30, lambda a, k: 1 + 0.07 * math.sin(a * 2 + 1) + 0.03 * math.sin(a * 5))
model('wRock', hard(rock, '#d77b52', 0.05, [(lambda x, y, z: (np.sin(y * 26) > 0.2) * 0.4, '#eba075')]), lit=lambda p: 0.55 + 0.45 * ss(0, 0.25, p[:, 1]))
# The spring, its wet edge, and a palm that leans over it.
model('wPool', hard(sheet([[r, 0.02] for r in (1.5, 1.2, 0.8, 0.4, 0)], 48, lambda a, k: 1 + 0.06 * math.sin(a * 3)), '#2fc4bd', 0.9, [(lambda x, y, z: ss(1.05, 1.5, np.hypot(x, z)), '#9ff0e0')]), hard(sheet([[1.75, 0.005], [1.5, 0.03], [1.45, 0.01]], 48, lambda a, k: 1 + 0.06 * math.sin(a * 3)), '#d39a63', 0.3), lit=True)
trunk = curve([[0, 0, 0], [0.1, 0.9, 0], [0.35, 1.8, 0], [0.75, 2.6, 0]], 26)
def frond(a):
    """A flat leaf that rises, droops at its tip and folds down along its middle, turned by a."""
    v, f = puff_shape([[0, 0.03], [0.4, 0.17], [0.9, 0.14], [1.35, 0], [0.9, -0.14], [0.4, -0.17]], 0.02, 0.018, 40, 6); x, w, h = v[:, 0], v[:, 1], v[:, 2]
    bent = np.stack([x, 0.28 * np.sin(np.clip(x, 0, 2) * 1.6) - 0.3 * x ** 2 + h - 0.5 * np.abs(w), w], 1)
    return at((bent, f), 0.75, 2.62, 0, ry=a)


model('wPalm', hard(tube(trunk, [0.17 * (1 - 0.35 * t) * (1 + 0.1 * math.cos(i * math.pi)) for i, t in enumerate(np.linspace(0, 1, 26))], 14, 52), '#c98a5c', 0.05),
      *[hard(frond(a), ['#43b07c', '#57c48a'][i % 2], 0.2) for i, a in enumerate(np.arange(7) * 2 * math.pi / 7)],
      *[hard(at(ball(0.13, 14), 0.75 + math.cos(a) * 0.15, 2.5, math.sin(a) * 0.15), '#9a5a36', 0.3) for a in (0.3, 2.4, 4.4)], lit=True)
model('wVase', hard(lathe(up([[0, 0], [0.24, 0], [0.42, 0.25], [0.4, 0.5], [0.2, 0.75], [0.2, 0.86], [0.28, 0.92], [0.22, 0.91], [0.14, 0.8], [0, 0.5]], 44), 40), '#d77b52', 0.2, [(lambda x, y, z: (np.abs(y - 0.4) < 0.07) * 1.0, '#35b5ae'), (lambda x, y, z: (np.abs(y - 0.4) < 0.1) * (np.abs(y - 0.4) > 0.08) * 1.0, '#fff0d8')]), lit=True)
