"""
Robots' cast and pieces, shared by both lab worlds. Run by build.py.

Zip, Bop and Pip are wind-up toys of painted tin with brass fittings: three
outlines, three ways to get about (wheels, treads, feet). Each head is a round
box whose shape robotToys.ts knows too (WHO there, HEADS here), so a face can
sit on it anywhere. A toy stands on 0 and looks towards you. One unit is one
square. Anything over 0.8 wet is metal when the show says shine 2.
"""
BRASS, GOLD, CREAMY = '#e8b04a', '#ffc63d', '#fff3dc'
TIN, METAL = 0.46, 1.0
# Half width, height and depth, how square it is, and how high its middle is.
HEADS = dict(zip=(0.3, 0.33, 0.275, 2.5, 0.43), bop=(0.355, 0.24, 0.29, 3.8, 0.36), pip=(0.245, 0.3, 0.235, 2.1, 0.46))


def plump(a, b, c, e, n=44):
    """A ball pushed out towards a box: e is 2 for an egg and 4 for a cushion."""
    v, f = ball(1.0, n); return v / ((np.abs(v) ** e).sum(1) ** (1 / e))[:, None] * [a, b, c], f


def hoop(head, y, r, n=44, out=0.0):
    """A wire round a head at height y over its middle."""
    a, b, c, e, _ = head; k = (1 - abs(y / b) ** e) ** (1 / e); v, f = [], []
    for t in np.arange(n) * 2 * math.pi / n:
        x, z = math.cos(t), math.sin(t); q = 1 / (abs(x) ** e + abs(z) ** e) ** (1 / e); o = np.array([x * a, 0, z * c]) * q * k; d = np.array([x, 0, z])
        v += [o + d * (math.cos(s) * r + out) + [0, y + math.sin(s) * r, 0] for s in np.arange(6) * math.pi / 3]
    return np.array(v), [(i * 6 + j, i * 6 + (j + 1) % 6, ((i + 1) % n) * 6 + (j + 1) % 6, ((i + 1) % n) * 6 + j) for i in range(n) for j in range(6)]


def step(at_, up=True): return lambda x, y, z: (ss(at_ - 0.012, at_ + 0.012, y) if up else 1 - ss(at_ - 0.012, at_ + 0.012, y))
def dot(p, n, r, h=0.5):
    """A rivet on a surface at p."""
    return hard(at(ball([r, r, r * h], 10), *p, ry=math.atan2(n[0], n[2])), BRASS, METAL)


def toy(name, col, low, line, extra=()):
    h = HEADS[name]; a, b, c, e, cy = h
    skin = hard(at(plump(a, b, c, e), y=cy), col, TIN, [(step(cy + line, False), low)])
    model(name + 'Body', skin, hard(at(hoop(h, line, 0.013), y=cy), BRASS, METAL), *extra, reach=0.35)


a, b, c, e, cy = HEADS['zip']
toy('zip', '#ff7f76', '#fff0d8', -0.15, [dot([s * 0.292, cy + 0.02, 0], [s, 0, 0.01], 0.05, 0.4) for s in (-1, 1)] + [hard(at(rbox(0.2, 0.045, 0.17, 0.04, 3, 3), y=0.105), '#d9534e', TIN)])
a, b, c, e, cy = HEADS['bop']
toy('bop', '#86cff6', '#fff0d8', -0.115, [dot([s * 0.35, cy + 0.03, 0.08 * k], [s, 0, 0.01], 0.026) for s in (-1, 1) for k in (-1, 1)] + [hard(at(rbox(0.24, 0.05, 0.2, 0.04, 3, 3), y=0.12), '#4b9fd0', TIN)])
a, b, c, e, cy = HEADS['pip']
# Pip has little wings, and a paler tummy.
wing = lambda s: hard(at(plump(0.05, 0.1, 0.085, 2.2, 18), s * 0.25, cy - 0.06, -0.01, rz=s * 0.35), '#35b98a', TIN)
toy('pip', '#6fdcb0', '#fff0d8', -0.14, [wing(-1), wing(1)])

# ---------- how they get about ----------
def wheel(r, w, tyre='#4a3b63', hub='#fff0d8'):
    rim = [(0.0, w), (r * 0.5, w * 1.0), (r * 0.56, w * 0.8), (r * 0.62, w * 0.95), (r * 0.9, w * 0.9), (r, w * 0.5), (r, -w * 0.5), (r * 0.9, -w * 0.9), (0, -w * 0.9)]
    spokes = [hard(at(ball([r * 0.1, w * 0.25, r * 0.1], 8), math.cos(t) * r * 0.33, w, math.sin(t) * r * 0.33), BRASS, METAL) for t in np.arange(3) * 2 * math.pi / 3]
    q = [hard(lathe(rim, 26), tyre, 0.25, [(lambda x, y, z: (np.hypot(x, z) < r * 0.58) * 1.0, hub)], crisp=50), hard(at(ball([r * 0.17, w * 0.4, r * 0.17], 10), y=w), BRASS, METAL)] + spokes
    # On its side: the axle runs along x, its good side to the right.
    return [(np.stack([p[:, 1], -p[:, 0], p[:, 2]], 1), np.stack([n[:, 1], -n[:, 0], n[:, 2]], 1), c_, s) for p, n, c_, s in q]
model('wheel', *wheel(0.125, 0.045), lit=True)
model('wheelS', *wheel(0.075, 0.035), lit=True)
# Bop's treads: a belt with pads, one for each side.
belt = [hard(at(rbox(0.055, 0.085, 0.25, 0.08, 2, 5), y=0.088), '#4a3b63', 0.2)] + [hard(at(rbox(0.06, 0.012, 0.02, 0.01, 1, 2), 0, 0.088 + math.sin(t) * 0.085, math.cos(t) * 0.085 + (0.165 if math.cos(t) > 0 else -0.165)), '#6a5a85', 0.2) for t in np.arange(8) * math.pi / 4 + 0.39] + [hard(at(rbox(0.06, 0.012, 0.02, 0.01, 1, 2), 0, y, z), '#6a5a85', 0.2) for z in (-0.1, 0, 0.1) for y in (0.006, 0.172)]
model('tread', *belt, *[hard(at(ball([0.018, 0.045, 0.045], 14), 0.055, 0.088, z), BRASS, METAL) for z in (-0.15, 0, 0.15)], reach=0.12)
model('pad3', hard(at(rbox(0.061, 0.011, 0.018, 0.01, 1, 2)), '#85739f', 0.2), lit=True)
# Pip's feet: three round toes, pointing at you.
model('duckFoot', melt([(at(ball([0.075, 0.032, 0.1], 16), 0, 0.03, 0.03), '#ffb04a')] + [(at(ball([0.035, 0.028, 0.05], 12), x, 0.028, 0.12 - abs(x) * 0.4, ry=x * 6), '#ffb04a') for x in (-0.055, 0, 0.055)], 0.013, 600, 0.01, 3, 0.4), hard(at(tube([[0, 0.04, 0], [0, 0.18, -0.01]], 0.022, 8, 4)), BRASS, METAL), reach=0.12)
# The key: two round loops on a stem. It points along z, and turns round it.
def loop(x):
    t = np.linspace(0, 2 * math.pi, 19)[:-1]; p = [[x + math.cos(s) * 0.082, math.sin(s) * 0.095, 0] for s in t]
    v, f = [], []
    for i, s in enumerate(t):
        o = np.array([math.cos(s), math.sin(s), 0]); v += [np.array(p[i]) + o * math.cos(q) * 0.03 + np.array([0, 0, 1]) * math.sin(q) * 0.024 for q in np.arange(8) * math.pi / 4]
    n = len(t); return np.array(v), [(i * 8 + j, ((i + 1) % n) * 8 + j, ((i + 1) % n) * 8 + (j + 1) % 8, i * 8 + (j + 1) % 8) for i in range(n) for j in range(8)]
model('windKey', hard(at(loop(-0.105), z=0.16), BRASS, METAL), hard(at(loop(0.105), z=0.16), BRASS, METAL), hard(at(ball([0.035, 0.035, 0.035], 12), z=0.16), BRASS, METAL), hard(tube([[0, 0, 0], [0, 0, 0.15]], 0.022, 10, 4), BRASS, METAL), hard(at(lathe([(0, 0.012), (0.045, 0.01), (0.05, -0.01), (0, -0.012)], 16), rx=math.pi / 2), BRASS, METAL), lit=True)
model('mittT', hard(ball([0.068, 0.072, 0.06], 14), WHITE, TIN), lit=True)
model('armT', hard(tube([[0, 0, 0], [0, 1, 0]], 0.022, 8, 4), BRASS, METAL), lit=True)

# ---------- what they wear: each stands on 0 ----------
model('zipHat', hard(lathe([(0, 0.03), (0.05, 0.028), (0.07, 0.012), (0.075, -0.02), (0, -0.02)], 20), '#d9534e', TIN), hard(tube([[0, 0.02, 0], [0, 0.13, 0]], 0.014, 8, 4), BRASS, METAL), lit=True)
model('bulb', hard(ball(0.06, 20), WHITE, 0.6), lit=True)
model('bopHat', melt([(at(ball([0.2, 0.13, 0.19], 22), 0, 0.0, -0.02), '#3f86c6'), (at(ball([0.16, 0.024, 0.13], 18), 0, 0.012, 0.18, rx=0.16), '#2f6ea9')], 0.014, 1100, 0.006, 3, 0.3), hard(at(ball(0.028, 10), 0, 0.135, -0.02), '#fff0d8', 0.4), reach=0.15)
coil = [[math.cos(t) * 0.045, 0.01 + t * 0.0065, math.sin(t) * 0.045] for t in np.linspace(0, 6 * math.pi, 40)]
model('pipSpring', hard(tube(coil, 0.0115, 6, 64), BRASS, METAL), lit=True)
# A tuft of three leaves on the end of the spring.
model('pipTuft', melt([(at(ball([0.033, 0.07, 0.028], 14), x, 0.045 - abs(x) * 0.25, 0, rz=-x * 9), '#35b98a') for x in (-0.055, 0, 0.055)] + [(ball([0.045, 0.028, 0.04], 12), '#35b98a')], 0.011, 500, 0.01, 2, TIN), lit=True)

# ---------- the star and the four pieces ----------
five = [(math.cos(math.pi / 2 + i * math.pi / 5) * (1 if i % 2 == 0 else 0.56) * 0.25, math.sin(math.pi / 2 + i * math.pi / 5) * (1 if i % 2 == 0 else 0.56) * 0.25) for i in range(10)]
model('starT', melt([(puff_shape(five, 0.065, 0.05), GOLD), (ball([0.14, 0.14, 0.09], 18), GOLD)], 0.016, 1500, 0.01, 4, 0.8), lit=True)
# A bumper lies along x: a fat padded roll with a white stripe wound round it, on two springs.
roll = at(tube([[-0.36, 0, 0], [-0.12, 0, 0], [0.12, 0, 0], [0.36, 0, 0]], 0.088, 16, 46), y=0.21)
model('bumpRoll', hard(roll, '#ffc83d', 0.4, [(lambda x, y, z: ss(-0.15, 0.15, np.sin(x * 21 + np.arctan2(z, y - 0.21))) * 0.95, '#fff6dc')]), *[hard(at(ball([0.03, 0.094, 0.094], 16), s * 0.4, 0.21, 0), '#e39a12', 0.45) for s in (-1, 1)], reach=0.2)
coil2 = [[math.cos(t) * 0.055, t * 0.0075, math.sin(t) * 0.055] for t in np.linspace(0, 6 * math.pi, 40)]
model('bumpSpring', hard(tube(coil2, 0.014, 6, 60), '#b9a8d8', METAL), lit=True)
# A door stands across x: two posts, a bar, and a flap hung from 0 whose arrow points along -z (away from you).
model('doorPosts', *[hard(at(rbox(0.04, 0.17, 0.045, 0.03, 2, 3), s * 0.43, 0.17, 0), '#9a85e6', 0.35) for s in (-1, 1)], *[hard(at(ball(0.05, 14), s * 0.43, 0.35, 0), '#c9b8ff', 0.4) for s in (-1, 1)], hard(at(tube([[-0.42, 0, 0], [0.42, 0, 0]], 0.02, 8, 4), y=0.3), BRASS, METAL), lit=True)
model('doorFlap', hard(at(rbox(0.37, 0.12, 0.018, 0.016, 4, 3), y=-0.135), '#d5c8ff', 0.3), *[hard(at(rbox(0.05, 0.05, 0.008, 0.02, 1, 2), x, -0.135, 0.016), '#a892ee', 0.2) for x in (-0.2, 0, 0.2)], lit=True)
chev = [(-0.16, -0.07), (0, 0.07), (0.16, -0.07), (0.16, -0.0), (0, 0.15), (-0.16, -0.0)]
def slab(outline_, thick, edge=0.008, holes=()): return flat(solid(list(holes), np.zeros(3), thick, edge, outline_))
model('chev', hard(slab(chev, 0.008, 0.006), WHITE, 0.2, crisp=40), lit=True)
# A portal: a fat ring like a swimming ring, a dark floor and three arms of a swirl.
def donut(R_, r, n=40, m=14, flat_=0.7):
    v = [[math.cos(t) * (R_ + math.cos(s) * r), math.sin(s) * r * flat_, math.sin(t) * (R_ + math.cos(s) * r)] for t in np.arange(n) * 2 * math.pi / n for s in np.arange(m) * 2 * math.pi / m]
    return np.array(v), [(i * m + j, i * m + (j + 1) % m, ((i + 1) % n) * m + (j + 1) % m, ((i + 1) % n) * m + j) for i in range(n) for j in range(m)]
model('portalRing', hard(at(donut(0.35, 0.06), y=0.03), '#ff8fb8', 0.45, [(lambda x, y, z: (np.sin(np.arctan2(z, x) * 5) > 0) * 1.0, '#ffe3ee')]), reach=0.1)
model('portalHole', hard(at(lathe([(0, 0), (0.33, 0), (0.33, -0.01), (0, -0.01)], 36), y=0.012), WHITE, 0.1, [(lambda x, y, z: 1 - ss(0.05, 0.33, np.hypot(x, z)), '#4a1740'), (lambda x, y, z: ss(0.05, 0.33, np.hypot(x, z)), '#8c2c6b')]), lit=True)
def arm_(k):
    t = np.linspace(0, 1, 9); return tube([[math.cos(k + u * 2.4) * (0.06 + u * 0.22), 0.02, math.sin(k + u * 2.4) * (0.06 + u * 0.22)] for u in t], [0.008, 0.016, 0.02, 0.016, 0.006], 6, 16, 0.35)
model('swirlT', *[hard(arm_(k * 2 * math.pi / 3), '#ff9cc2', 0.3) for k in range(3)], lit=True)
# A sticky pad: a puddle of jelly with two drops beside it.
R = np.random.default_rng(4)
goo = [(at(ball([0.3, 0.05, 0.28], 24), y=0.012), '#a9ec7c')] + [(at(ball([q, 0.045, q], 16), math.cos(t) * d, 0.01, math.sin(t) * d), '#a9ec7c') for t, d, q in [(0.3, 0.27, 0.12), (1.5, 0.27, 0.1), (2.6, 0.29, 0.11), (3.9, 0.26, 0.13), (5.2, 0.27, 0.11)]]
model('goo', melt(goo, 0.02, 1200, 0.01, 4, 0.9), lit=True)

# ---------- marks on the floor ----------
def ringOf(out, inn, h=0.01): return slab([(math.cos(a) * out, math.sin(a) * out) for a in np.arange(48) * math.pi / 24], h, 0.005, [[np.array([math.cos(a) * inn, math.sin(a) * inn, 0]) for a in np.arange(48) * math.pi / 24]])
model('spotRing', hard(ringOf(0.27, 0.19), WHITE, 0.2, crisp=40), lit=True)
model('pickRing', hard(ringOf(0.47, 0.41), WHITE, 0.2, crisp=40), lit=True)
model('disc', hard(lathe([(0, 0.004), (1, 0.004), (1, -0.004), (0, -0.004)], 40), WHITE, 0.1, crisp=40), lit=True)
model('strip', hard(at(rbox(0.5, 0.004, 0.5, 0.004, 1, 1)), WHITE, 0.1), lit=True)
