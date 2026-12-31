"""
Pour's elephants and their glowing pool, for the lab. Run by build.py.

A jar is 1 across and stands on 0. Glass can't be stretched without bending its
round foot and its lip, so there is one for each of the TALL heights and the
page takes the nearest. The water inside has the same shape, a little smaller,
and the painter cuts it off flat at the exact amount. (Jugs with handles, a
tiled wash-house and a hill are in this file in commit 1d7375d.)
"""
TALL = [0.3, 0.4, 0.54, 0.72, 0.94, 1.2, 1.5, 1.85, 2.3]


def jug(h, wall=0.0):
    """Half the outline of a blown glass, foot to lip. The sides are straight where the water is read."""
    r, foot = 0.5 - wall, min(0.16, h * 0.32)
    side = [(r - foot + math.sin(a) * foot, foot - math.cos(a) * foot + wall) for a in np.linspace(0, math.pi / 2, 9)]
    return [(0, wall), (r * 0.35, wall), *side, *[(r, y) for y in np.linspace(foot + wall, h - 0.03, max(3, int(h * 6)))[1:]]]


for i, h in enumerate(TALL):
    # Out over a fat rolled lip and down the inside again.
    lip = [(0.5 + 0.032 * math.sin(a) + 0.0, h + 0.032 * math.cos(a) - 0.01) for a in np.linspace(2.4, -2.2, 9)]
    out = jug(h)[:-1] + lip
    v, f = lathe(out, 44); keep = len(out) * 44
    # Blown by mouth: a slight wave in the sides that catches the light.
    a = np.arctan2(v[:, 2], v[:, 0]); k = 1 + 0.006 * np.sin(a * 3 + v[:, 1] * 4) * (v[:, 1] < h - 0.05)
    v[:, 0] *= k; v[:, 2] *= k
    model(f'glass{i}', hard((v[:keep], [q for q in f if max(q) < keep]), WHITE, 1), lit=True)
    ins = jug(h, 0.028); model(f'water{i}', hard(lathe(ins + [(0, h - 0.03)], 40), WHITE, 0.8), lit=True)

# ---------- the face, for a glass 1 across ----------
model('pupil', hard(ball([0.5, 0.5, 0.2], 20), '#2a1f5c', 1), hard(at(ball([0.17, 0.17, 0.08], 12), -0.14, 0.18, 0.16), WHITE, 1), hard(at(ball([0.08, 0.08, 0.05], 10), 0.17, -0.16, 0.17), WHITE, 1), lit=True)

model('arc', hard(tube([[math.cos(a) * 0.5, -math.sin(a) * 0.34, 0] for a in np.linspace(0.1, math.pi - 0.1, 9)], 0.085, 9, 20), '#2a1f5c', 0.6), lit=True)

# ---------- the elephants ----------
CLAY = WHITE  # smooth and wet; each one gets its colour in the game
skull = [(at(ball([0.36, 0.32, 0.32], 30), 0, 0.3, 0), CLAY), (at(ball([0.2, 0.17, 0.17], 22), -0.17, 0.2, 0.17), CLAY), (at(ball([0.2, 0.17, 0.17], 22), 0.17, 0.2, 0.17), CLAY), (at(ball([0.15, 0.14, 0.15], 20), 0, 0.22, 0.27), CLAY), (at(ball([0.45, 0.09, 0.42], 28), 0, 0.045, 0), CLAY)]
model('eleHead', melt(skull, 0.024, 2600, soft=0.03, smooth=8, shine=0.08), reach=0.5)
# An ear hangs from (0, 0) out along x: felt behind, pink in front.
ear_o = [(0, 0.13), (0.2, 0.25), (0.42, 0.18), (0.5, -0.08), (0.36, -0.34), (0.14, -0.33), (0, -0.12)]
model('eleEar', hard(puff_shape(ear_o, 0.045, 0.04, 44, 5), CLAY, 0.08), lit=True)
model('eleEarIn', hard(at(puff_shape([(x * 0.74 + 0.04, y * 0.72 - 0.01) for x, y in ear_o], 0.02, 0.018, 40, 5), 0, 0, 0.042), WHITE, 0.08), lit=True)
model('eleFoot', hard(lathe(curve([[0, 0, 0], [0.15, 0, 0], [0.185, 0.05, 0], [0.17, 0.16, 0], [0.13, 0.26, 0], [0, 0.29, 0]], 16)[:, :2], 22), CLAY, 0.08), *[hard(at(ball([0.045, 0.045, 0.03], 12), math.sin(a) * 0.165, 0.055, math.cos(a) * 0.165, ry=a), '#fff3e2', 0.4) for a in (-0.55, 0, 0.55)], lit=True)
model('tail', hard(tube([[0, 0, 0], [0.12, -0.02, 0], [0.2, 0.08, 0], [0.26, 0.2, 0]], [0.045, 0.035, 0.03, 0.03], 9, 14), CLAY, 0.08), hard(at(ball(0.065, 14), 0.27, 0.23, 0), CLAY, 0.08), lit=True)
model('trunkbit', hard(lathe([[1, 0], [1, 1]], 18), CLAY, 0.08), lit=True)
model('knob', hard(ball(1, 16), CLAY, 0.08), lit=True)
# The hat its water goes into: a trumpet flower with five soft lobes.
model('cup', hard(lathe(curve([[0.045, 0, 0], [0.055, 0.1, 0], [0.11, 0.18, 0], [0.2, 0.28, 0], [0.27, 0.3, 0], [0.25, 0.27, 0]], 16)[:, :2], 40, lambda a, k: 1 + 0.11 * max(0, k - 7) / 8 * math.cos(a * 5)), WHITE, 0.4, [(lambda x, y, z: ss(0.2, 0.05, y), '#ffb07a')]), lit=True)

# ---------- the pool at night ----------
# A light with no edge: solid in the middle, nothing at its rim. Lying down, and standing up.
fade_ = lambda p: np.clip(1 - np.linalg.norm(p, axis=1), 0, 1) ** 1.8
rings = [[r, 0] for r in np.linspace(0, 1, 9)]
hv, hf = lathe(rings, 28); hv, hf = hv[:9 * 28], [q for q in hf if max(q) < 9 * 28]
model('halo', hard((hv, hf), WHITE, 0), lit=fade_); model('haloUp', hard(at((hv, hf), rx=math.pi / 2), WHITE, 0), lit=fade_)
pv, pf = lathe([[r, 0] for r in (0, 0.15, 0.4, 0.7, 1)], 40); model('pool', hard((pv[:200], [q for q in pf if max(q) < 200]), WHITE, 1), lit=True)
rk = lathe(curve([[0, 0, 0], [0.5, 0.0, 0], [0.7, -0.04, 0], [0.78, -0.14, 0], [0.74, -0.3, 0], [0.5, -0.4, 0]], 18)[:, :2], 40, lambda a, k: 1 + 0.05 * math.sin(a * 2 + 1) + 0.035 * math.sin(a * 5))
model('stone', hard(rk, WHITE, 0.85, [(lambda x, y, z: ss(-0.02, -0.16, y), '#6f7fc4')]), lit=True)


def leafy(outline, bend, rib, tris=0, wave=0.0):
    """A big leaf growing up from 0, bent forward over its tip, with a pale rib."""
    v, f = puff_shape(outline, 0.022, 0.02, 60, 7); hi = v[:, 1].max(); k = np.clip(v[:, 1] / hi, 0, 1)
    v[:, 2] += bend * k ** 2 * hi - 0.35 * np.abs(v[:, 0]) + wave * np.sin(v[:, 1] * 9) * np.abs(v[:, 0]); v[:, 1] -= 0.35 * bend * k ** 2.5 * hi
    return hard((v, f), WHITE, 0.75, [(lambda x, y, z: ss(0.05, 0.012, np.abs(x)) * 0.7, rib), (lambda x, y, z: (np.abs(np.sin(y * 9 - np.abs(x) * 9)) < 0.13) * ss(0.02, 0.08, np.abs(x)) * 0.4, rib)])


broad = [(0, 0), (0.2, 0.22), (0.43, 0.7), (0.42, 1.2), (0.2, 1.7), (0, 1.95), (-0.2, 1.7), (-0.42, 1.2), (-0.43, 0.7), (-0.2, 0.22)]
split = [(0, 0), (0.36, -0.12), (0.62, 0.18), (0.36, 0.34), (0.66, 0.52), (0.34, 0.66), (0.56, 0.92), (0.24, 0.96), (0, 1.35), (-0.24, 0.96), (-0.56, 0.92), (-0.34, 0.66), (-0.66, 0.52), (-0.36, 0.34), (-0.62, 0.18), (-0.36, -0.12)]
model('broad', leafy(broad, 0.42, '#d6fff0', wave=0.12), lit=True); model('split', leafy(split, 0.3, '#d6fff0'), lit=True)
pa = [(math.cos(a), math.sin(a)) for a in np.linspace(0.22, 2 * math.pi - 0.22, 20)] + [(0.12, 0)]
pd = at(puff_shape(pa, 0.035, 0.03, 60, 5), rx=-math.pi / 2); pd[0][:, 1] += 0.09 * ss(0.8, 1, np.hypot(pd[0][:, 0], pd[0][:, 2]))
model('lilypad', hard(pd, WHITE, 0.8, [(lambda x, y, z: ss(0.1, 0.0, np.abs(np.sin(np.arctan2(z, x) * 5))) * ss(0.95, 0.5, np.hypot(x, z)) * 0.5, '#d6fff0')]), lit=True)
petal = [(0, 0), (0.13, 0.16), (0.12, 0.36), (0, 0.52), (-0.12, 0.36), (-0.13, 0.16)]
pet = lambda a, t, k: at(puff_shape(petal, 0.022, 0.02, 12, 1), 0, 0, 0.05, rx=t, ry=a, s=k)
model('lotus', *[hard(pet(a + o, t, k), c, 0.4, [(lambda x, y, z: ss(0.12, 0.3, y) * 0.8, '#ff9d6b')]) for n, t, k, o, c in ((7, 1.05, 1, 0, '#ffe3cf'), (5, 0.65, 0.9, 0.4, '#ffeadb'), (5, 0.25, 0.75, 0.1, '#fff3e8')) for a in np.arange(n) * 2 * math.pi / n], hard(at(ball([0.08, 0.06, 0.08], 14), y=0.08), '#ffd34d', 0.4), lit=True)
# The blossom the water comes from. It hangs from its stalk: its mouth is at 0 and it opens downwards.
bell = curve([[0.03, 0.74, 0], [0.13, 0.7, 0], [0.2, 0.56, 0], [0.2, 0.36, 0], [0.26, 0.16, 0], [0.42, 0.02, 0], [0.45, 0.04, 0], [0.38, 0.07, 0], [0.2, 0.22, 0], [0.15, 0.4, 0]], 30)[:, :2]
model('bloom', hard(lathe(bell, 48, lambda a, k: 1 + 0.13 * math.exp(-((k - 17) / 6) ** 2) * math.cos(a * 6)), '#ff9a62', 0.55, [(lambda x, y, z: ss(0.3, 0.0, y) * 0.75, '#ffe0b0')]), *[hard(at(puff_shape([(0, 0), (0.09, 0.12), (0, 0.36), (-0.09, 0.12)], 0.02, 0.018, 20, 3), 0, 0.72, 0.03, rx=2.35, ry=a), '#2fb59a', 0.5) for a in np.arange(5) * 2 * math.pi / 5], lit=True)
model('stamen', *[hard(tube([[math.cos(a) * 0.05, 0.3, math.sin(a) * 0.05], [math.cos(a) * 0.1, 0.0, math.sin(a) * 0.1]], 0.016, 6, 6), '#fff0b0', 0.4) for a in np.arange(4) * math.pi / 2 + 0.4], *[hard(at(ball(0.04, 10), math.cos(a) * 0.1, -0.01, math.sin(a) * 0.1), '#ffd34d', 0.4) for a in np.arange(4) * math.pi / 2 + 0.4], lit=True)
vx = np.linspace(-4.2, 4.2, 15); model('branch', hard(tube([[x, 0.05 * math.sin(x * 1.7), 0.05 * math.cos(x * 2.3)] for x in vx], 0.075, 9, 60), '#8a5d86', 0.4), *[hard(at(puff_shape([(0, 0), (0.09, 0.14), (0, 0.36), (-0.09, 0.14)], 0.02, 0.016, 20, 3), x, 0.02, 0.05, rx=2.4 + 0.3 * math.sin(x * 5), ry=math.sin(x * 9) * 0.9), '#2f9f94', 0.6) for x in (-3.4, -2.6, -2.1, -1.5, -0.45, 0.5, 1.2, 1.75, 2.4, 3.1)], lit=True)


def ripples(node, co):
    """Light on the bed of a pool: thin bright threads round soft dark cells."""
    warp = node('MixRGB', [(1, co), (2, node('TexNoise', [('Vector', co)], Scale=2.5, Detail=1.0).outputs[1])], i0=0.14).outputs[0]
    far = lambda sc: node('TexVoronoi', [('Vector', warp)], Scale=sc, _feature='DISTANCE_TO_EDGE').outputs[0]
    line = lambda sc, w: ramp(node, far(sc), [(0, 1.0), (w, 0.25), (w * 3, 0.0)])
    both = node('MixRGB', [(1, line(3.0, 0.05)), (2, line(5.5, 0.04))], i0=0.5, _blend_type='ADD').outputs[0]
    return ramp(node, both, [(0, (0.3, 0.42, 0.52)), (0.35, (0.45, 0.72, 0.75)), (1, (1, 1, 1))])


picture('pour-ripples', ripples, 512, to='.')
