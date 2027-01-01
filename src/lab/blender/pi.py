"""Pi, the guide, in its cosy hood. Run by build.py, which has the tools. Smooth all round, and in pieces: ears, cords and mouths move by themselves, since they do the acting."""
SKIN, ROSE, MILK, LILAC, PLUM, GOLD = '#ffc4da', '#ff9dc0', '#fff8f0', '#cbb8ff', '#9c84ec', '#ffcf52'
soft = lambda c, hi: [(lambda x, y, z: ss(-0.1, 0.7, y) * 0.7, hi)]


def hem(shape, n, r, col, pick):
    """A roll of cloth along one ring of a bell. pick says which corners of the ring it runs through."""
    v = shape[0]; k = int(np.argmax([np.hypot(v[i * n:(i + 1) * n, 0], v[i * n:(i + 1) * n, 2]).max() for i in range(14)])); q = v[k * n:(k + 1) * n]; q = q[pick(q)]
    return hard(tube(q, r, 8, len(q)), col, 0.12)


def round_hem(shape, n, r, col): return hem(shape, n, r, col, lambda q: np.append(np.arange(n), [0]))
def back_hem(shape, n, r, col): return hem(shape, n, r, col, lambda q: np.arange(n // 2, n + 1) % n)
def fluff(col, r=0.075, big=0.235, n=15): return melt([(at(ball(r * (1 + 0.16 * (i % 2)), 12), math.cos(a) * big, 0.1 + 0.012 * (i % 3), math.sin(a) * big), col) for i, a in enumerate(np.arange(n) * 2 * math.pi / n)], 0.024, 1200, smooth=3, shine=0.03)
def stitches(col):
    """Little dashes on the hood: one row behind the soft rim, one over the top from front to back."""
    out = []
    for row in (SEW, SEAM):
        for i in range(0, len(row) - 1, 2):
            a, b = row[i], row[i + 1]; m = (a + b) / 2; t = (b - a) / 2; up = m - c * S3; up /= np.linalg.norm(up); t2 = t / np.linalg.norm(t); v, f = ball([np.linalg.norm(t) * 1.05, 0.009, 0.015], 6)
            out.append(hard((m + v @ np.array([t2, up, np.cross(t2, up)]), f), col, 0.05))
    return out


def star_on(shape, y, tilt, col):
    """A star sewn to the back of a cape, right on the cloth."""
    v = shape[0]; k = v[(np.abs(v[:, 0]) < 0.06) & (v[:, 2] < -0.1)]; z = np.interp(y, *(lambda q: (q[:, 1], q[:, 2]))(k[np.argsort(k[:, 1])]))
    return hard(at(puff_shape([[math.cos(a) * (1 if i % 2 == 0 else 0.58), math.sin(a) * (1 if i % 2 == 0 else 0.58)] for i, a in enumerate(np.arange(10) * math.pi / 5 + math.pi / 2)], 0.2, 0.18, 31, 1), 0, y, z - 0.004, rx=tilt, ry=math.pi, s=0.09), col, 0.4)


def bell(pts, n=48, back=False, folds=0.0, count=10):
    """A little skirt. back: only the half behind shows; the front is tucked away inside."""
    v, f = lathe(curve([[r, y, 0] for r, y in pts], 14)[:, :2], n, (lambda a, k: 1 + folds * (k / 13) ** 2 * math.cos(a * count)) if folds else None)
    if back: v[:, 2] = np.where(v[:, 2] > 0, v[:, 2] * 0.1, v[:, 2]); v[:, 0] *= 1 - 0.55 * ss(-0.02, 0.05, v[:, 2])
    return v, f


# A big round head on a tiny body in a bell of a coat.
S3 = np.array([1.06, 0.97, 0.95])
coat = lambda c, trim, fur: [hard(COAT, c, 0.08), round_hem(COAT, 48, 0.03, trim), fluff(fur), *[hard(at(ball(q, 14), 0, y, z), trim, 0.8) for q, y, z in ((0.042, -0.08, 0.27), (0.036, -0.19, 0.31))], hard(at(rbox(0.07, 0.05, 0.014, 0.014, 2, 2), 0.17, -0.26, 0.29, rx=-0.28, ry=0.5), trim, 0.08)]
COAT = bell([[0.12, 0.12], [0.2, 0.05], [0.26, -0.12], [0.36, -0.32], [0.37, -0.38], [0.3, -0.39], [0, -0.36]])
HEAD = at(ball(0.62, 40), 0, 0.6, 0, s=S3)
model('coat', *coat(MILK, GOLD, WHITE), near=[HEAD], reach=0.3)
CAPE = bell([[0.16, 0.13], [0.3, 0.05], [0.4, -0.14], [0.52, -0.4], [0.55, -0.47], [0.5, -0.47], [0.3, -0.2], [0, 0.05]], 60, True, 0.05)
model('cape', hard(CAPE, PLUM, 0.08), back_hem(CAPE, 60, 0.026, GOLD), star_on(CAPE, -0.17, -0.45, GOLD), hard(at(ball([0.17, 0.07, 0.17], 24), 0, 0.12, 0), PLUM, 0.08), near=[HEAD], reach=0.3)
# The hood: a second ball a little behind the first, with a soft roll where they meet.
c = np.array([0, 0.07, -0.16]); nrm = c / np.linalg.norm(c); d = (0.62 ** 2 - 0.69 ** 2 + c @ c) / 2 / np.linalg.norm(c)
u = np.array([1.0, 0, 0]); w = np.cross(nrm, u); q = math.sqrt(0.62 ** 2 - d * d)
ring = [(nrm * d + (u * math.cos(a) + w * math.sin(a)) * (q + 0.02)) * S3 for a in np.linspace(0, 2 * math.pi, 41)]
def on_hood(k, a):  # A circle round the hood, k behind the rim.
    h = d - np.linalg.norm(c) + k; e = math.sqrt(0.692 ** 2 - h * h)
    return (c + nrm * h + (u * math.cos(a) + w * math.sin(a)) * e) * S3
SEW = [on_hood(0.115, a) for a in np.linspace(0, 2 * math.pi, 81)[:-1]]
fwd = -nrm; top = np.cross(u, fwd); top *= np.sign(top[1])
SEAM = [(c + (fwd * math.cos(a) + top * math.sin(a)) * 0.692) * S3 for a in np.linspace(1.42, 3.9, 44)]
RIM = tube(ring, 0.062, 12, 52)
# The soft shade by the rim is painted, not baked: along says how near to it a point is.
along = lambda x, y, z: x * nrm[0] / S3[0] + y * nrm[1] / S3[1] + z * nrm[2] / S3[2]
shade = lambda x, y, z: ss(d - 0.2, d - 0.03, along(x, y, z))
behind = lambda x, y, z: ss(d + 0.17, d + 0.05, along(x, y, z)) * 0.75
model('head', hard(at(ball(0.62, 48), s=S3), SKIN, 0.12, [*soft(SKIN, '#ffe0ec'), (shade, '#f3a4c4')]), lit=True)
hood = lambda col, hi, dim, rim, sew: model('hood' if rim == MILK else 'hood2', *stitches(sew), hard(at(ball(0.69, 48), *c * S3, s=S3), col, 0.06, [(lambda x, y, z: ss(-0.1, 0.8, y) * 0.6, hi), (behind, dim)]), hard(RIM, rim, 0.05), lit=True)
hood(LILAC, '#e2d8ff', '#ad97ec', MILK, '#9b83e6')
# One ear and one cord, each hanging from the place it turns about.
EAR = ball([0.19, 0.22, 0.12], 24)
model('ear', hard(at(EAR, 0, 0.15, 0), LILAC, 0.05), hard(at(ball([0.122, 0.148, 0.045], 22), 0, 0.165, 0.088, rx=-0.12), '#ffb6d2', 0.08), lit=True)
model('cord', hard(tube([[0, 0, 0], [0.012, -0.09, 0.03], [0.0, -0.17, 0.03]], 0.021, 8, 8), MILK, 0.05), hard(at(ball(0.052, 14), 0, -0.2, 0.03), GOLD, 0.6), lit=True)
# Mouths, one across from the middle. A single little fang does all the mischief.
MOUTH, TONGUE = '#8f3a5c', '#ff8fa8'
fang = lambda x, y, s=1: hard(at(ball([0.13 * s, 0.24 * s, 0.1], 12), x, y, 0.12), WHITE, 0.4)
model('grin', hard(puff_shape([[-1, 0.42], [-0.5, 0.2], [0, 0.13], [0.5, 0.2], [1, 0.42], [0.86, -0.2], [0.45, -0.62], [0, -0.74], [-0.45, -0.62], [-0.86, -0.2]], 0.14, 0.1, 46, 3), MOUTH, 0.1, [(lambda x, y, z: ss(0.62, 0.52, np.hypot(x * 0.9, (y + 0.85) * 1.15)) * (z > 0), TONGUE)]), fang(0.5, 0.06), lit=True)
model('smirk', hard(tube([[-0.95, 0.08, 0], [-0.5, -0.16, 0], [0.1, -0.2, 0], [0.62, 0.05, 0], [0.95, 0.5, 0]], [0.1, 0.14, 0.15, 0.14, 0.11], 10, 18), '#7c3d62', 0.1), fang(0.42, -0.24, 0.9), lit=True)
model('blep', hard(tube([[-1, 0.22, 0], [-0.5, -0.02, 0], [0, -0.06, 0], [0.5, -0.02, 0], [1, 0.22, 0]], 0.13, 10, 18), '#7c3d62', 0.1), hard(at(ball([0.42, 0.58, 0.2], 20), 0.12, -0.45, 0.06), TONGUE, 0.5, [(lambda x, y, z: ss(0.06, 0.02, np.abs(x - 0.12)) * (z > 0) * ss(-0.85, -0.6, y), '#ea6f90')]), lit=True)
model('wavy', hard(tube([[x, 0.2 * math.sin(x * 7.5), 0] for x in np.linspace(-1, 1, 13)], 0.12, 9, 36), '#7c3d62', 0.1), lit=True)
model('swirl', hard(tube([[math.cos(a) * a / 14, math.sin(a) * a / 14, 0] for a in np.linspace(0.6, 14, 34)], 0.085, 8, 60), '#5a3f86', 0.1), lit=True)
# The golden pi that floats over it.
model('goldPi', melt([(tube(p, r), GOLD) for p, r in (([[-0.2, 0.09, 0], [-0.12, 0.15, 0], [0.02, 0.13, 0], [0.2, 0.16, 0]], 0.045), ([[-0.07, 0.13, 0], [-0.075, 0, 0], [-0.1, -0.13, 0]], 0.042), ([[0.08, 0.13, 0], [0.08, -0.04, 0], [0.13, -0.13, 0]], 0.042))], 0.014, 1100, shine=0.7), lit=True)
# A little boot with a pale sole, a smooth eye, the edge of an eyelid, a cuff, and the stage they act on.
model('foot', hard(ball([0.155, 0.13, 0.19], 24), ROSE, 0.25), hard(at(ball([0.165, 0.045, 0.2], 24), 0, -0.095, 0), MILK, 0.1), hard(at(tube([[math.cos(a) * 0.1, 0, math.sin(a) * 0.1] for a in np.linspace(0, 2 * math.pi, 17)], 0.035, 8, 24), 0, 0.11, -0.03), MILK, 0.05), lit=True)
model('orb', hard(ball(1, 30), WHITE, 1.0), lit=True)
# A line along the top of an open eye with a flick at the outer end, and a mitten that points up its own arm.
model('liner', hard(tube([[math.cos(a) * q, math.sin(a) * q, 0] for a, q in zip([2.55, 2.1, 1.6, 1.1, 0.62, 0.3], [1, 1, 1, 1, 1.02, 1.2])], [0.02, 0.06, 0.085, 0.1, 0.09, 0.02], 7, 22), WHITE, 0.15), lit=True)
# Blush: a thin dome whose light is really its strength, full in the middle and nothing at the edge.
dome, df = lathe([[q, -q * q] for q in np.linspace(0, 1, 8)], 24)
model('blush', hard((np.stack([dome[:, 0], dome[:, 2], dome[:, 1]], 1), [q[::-1] for q in df]), WHITE, 0), lit=lambda p: ss(1, 0.1, np.hypot(p[:, 0], p[:, 1])))
model('palm', melt([(ball([0.145, 0.155, 0.13], 28), WHITE), (at(ball([0.06, 0.085, 0.062], 18), -0.112, -0.03, 0.025, rz=0.85), WHITE)], 0.012, 800, smooth=14, shine=0.1), lit=True)
model('lash', hard(tube([[math.cos(a), 0, math.sin(a)] for a in np.linspace(-0.12, math.pi + 0.12, 25)], [0.05, 0.12, 0.13, 0.12, 0.05], 8, 32), WHITE, 0.2), lit=True)
model('cuff', hard(tube([[math.cos(a) * 0.125, 0, math.sin(a) * 0.125] for a in np.linspace(0, 2 * math.pi, 17)], 0.055, 9, 24), WHITE, 0.05), lit=True)
rug = lambda x, z: np.hypot(x, z)
model('stage', hard(lathe([[0, 0], [0.6, 0], [1.17, 0], [1.21, 0], [1.6, 0], [1.955, 0], [1.975, 0], [2.065, 0], [2.085, 0], [2.3, 0], [2.36, -0.02], [2.4, -0.08], [2.4, -0.3], [2.3, -0.36]], 96), '#fbe9f4', 0.1, [(lambda x, y, z: (np.abs(rug(x, z) - 2.02) < 0.05) * (y > -0.05), GOLD), (lambda x, y, z: (rug(x, z) < 1.92) * 1.0, '#cdb6f7'), (lambda x, y, z: (rug(x, z) < 1.2) * 1.0, '#e0d0ff'), (lambda x, y, z: (y < -0.05) * 1.0, '#9f86e6')]), lit=True)


def puffy():
    """A star like a cushion: it is shown very large on the results screen, so it has to be round."""
    arms = [(at(tube([[0, 0.1, 0], [0, 0.45, 0], [0, 0.77, 0]], [0.36, 0.3, 0.17], 18, 12), rz=i * 2 * math.pi / 5), GOLD) for i in range(5)]
    v = [(at(ball([0.5, 0.5, 0.42], 30)), GOLD)]
    return melt([((p * [1, 1, 0.8], f), c) for (p, f), c in arms + v], 0.03, 1800, smooth=22, shine=0.55)


model('star', puffy(), lit=True)
# What stands on the islands.
model('ring', hard(tube([[math.cos(a) * 0.42, math.sin(a) * 0.42, 0] for a in np.linspace(0, 2 * math.pi, 25)], 0.075, 12, 40), GOLD, 0.7), hard(tube([[0, -0.46, 0], [0, -0.98, 0]], [0.085, 0.11], 14, 6), PLUM, 0.4), lit=True)
model('pane', hard(ball([0.4, 0.4, 0.06], 28), '#d6f0ff', 1.0), lit=True)
def crown_wall(n=70, tips=5):
    """A gold band that rises into five points and leans outwards, with a thin wall you can see into."""
    v, tops = [], []
    for a in np.arange(n) * 2 * math.pi / n:
        near = abs(((a * tips / (2 * math.pi)) + 0.5) % 1 - 0.5) * 2; h = 0.21 + 0.33 * (1 - near) ** 1.35; out = lambda y: 0.4 + 0.1 * (y / 0.54) ** 1.4
        prof = [(out(y), y) for y in np.linspace(0, h, 9)] + [(out(h) - 0.018, h + 0.012)] + [(out(y) - 0.036, y) for y in np.linspace(h, 0, 6)]
        v += [[math.sin(a) * r, y, math.cos(a) * r] for r, y in prof]
    m = 16; return np.array(v), [(i * m + k, i * m + (k + 1) % m, ((i + 1) % n) * m + (k + 1) % m, ((i + 1) % n) * m + k) for i in range(n) for k in range(m)]


hoop = lambda r, y, t: hard(tube([[math.cos(a) * r, y, math.sin(a) * r] for a in np.linspace(0, 2 * math.pi, 33)], t, 7, 40), '#ffd45e', 1.0)
around = lambda r, y, turn, shape, col: hard(at(at(shape, 0, 0, r), 0, y, 0, ry=turn), col, 0.45 if col == '#fff6e6' else 1.0)
FIFTH = 2 * math.pi / 5
model('crown', hard(crown_wall(), '#ffc83d', 1.0), hoop(0.405, 0.015, 0.034), hoop(0.43, 0.185, 0.02),
      *[around(0.505, 0.58, i * FIFTH, ball(0.056, 14), '#fff6e6') for i in range(5)],
      *[around(0.42, 0.1, i * FIFTH, ball([0.062, 0.052, 0.03], 14), ('#ff4f8b', '#5a8cff')[i % 2] if i else '#ff4f8b') for i in range(5)],
      *[around(0.42, 0.1, (i + 0.5) * FIFTH, ball([0.026, 0.026, 0.02], 10), '#fff6e6') for i in range(5)],
      *[around(0.452, 0.31, i * FIFTH, ball([0.03, 0.042, 0.022], 10), '#7be0d0') for i in range(5)],
      hard(lathe(curve([[0.375, 0.06, 0], [0.37, 0.16, 0], [0.27, 0.27, 0], [0.12, 0.31, 0], [0, 0.31, 0]], 12)[:, :2], 36), '#d9447a', 0.05), reach=0.18)
model('glint', hard(puff_shape([[math.cos(a) * (1 if i % 2 == 0 else 0.24), math.sin(a) * (1 if i % 2 == 0 else 0.24)] for i, a in enumerate(np.arange(8) * math.pi / 4 + math.pi / 2)], 0.05, 0.04, 33, 1), WHITE, 0), lit=True)
model('bellToy', hard(lathe(curve([[0.04, 0.72, 0], [0.24, 0.68, 0], [0.33, 0.4, 0], [0.42, 0.14, 0], [0.55, 0.02, 0], [0.5, -0.03, 0], [0.3, 0.05, 0], [0, 0.1, 0]], 26)[:, :2], 40), '#ffb3cf', 0.6, [(lambda x, y, z: ss(0.13, 0.11, y), MILK)]), hard(at(ball(0.1, 14), 0, 0.78, 0), GOLD, 0.8), hard(at(ball(0.12, 14), 0, -0.02, 0), GOLD, 0.8), lit=True)
# ---------- the naughty twin: the same little body in a rascal's clothes ----------
GRAPE, GRAPE2, CORAL, BERRY = '#7a52ab', '#9a70cc', '#ff9484', '#e2557f'
hood(GRAPE, GRAPE2, '#5f3b91', CORAL, CORAL)
# Ears that come to a soft tip.
v, f = ball(1, 26); h = (v[:, 1] + 1) / 2; k = 1 - 0.62 * h ** 1.3; v = np.stack([v[:, 0] * 0.23 * k + 0.05 * h ** 2, 0.42 * h - 0.05, v[:, 2] * 0.13 * k], 1)
inner = v * [0.62, 0.66, 0.5] + [0.0, 0.035, 0.075]
model('ear2', hard((v, f), GRAPE, 0.05), hard((inner, f), CORAL, 0.08), lit=True)
model('coat2', *coat('#8d66bd', CORAL, '#e9d2f5'), near=[HEAD], reach=0.3)
# A cape cut in scallops, and a collar that stands up.
v, f = bell([[0.16, 0.13], [0.3, 0.05], [0.42, -0.14], [0.6, -0.44], [0.64, -0.52], [0.58, -0.52], [0.34, -0.2], [0, 0.05]], 90, True); a = np.arctan2(v[:, 2], v[:, 0]); v[:, 1] += ss(-0.2, -0.5, v[:, 1]) * 0.13 * np.abs(np.sin(a * 5)); CAPE2 = (v, f)
def collar(n=40, wide=1.62):
    """Stands up behind the head and sinks to nothing at both ends. Gives the cloth and the line along its top."""
    prof = curve([[0.2, 0.0, 0], [0.5, 0.12, 0], [0.7, 0.31, 0], [0.8, 0.46, 0], [0.84, 0.44, 0], [0.75, 0.27, 0], [0.54, 0.06, 0], [0.22, -0.06, 0]], 16)[:, :2]; v, edge = [], []
    for a in np.linspace(-wide, wide, n):
        e = 0.2 + 0.8 * (1 - abs(a / wide) ** 7) ** 0.7; q = np.array([0.2, 0]) + (prof - [0.2, 0]) * e; ring = np.stack([np.sin(a) * q[:, 0], q[:, 1], -np.cos(a) * q[:, 0] - 0.15 * np.clip((q[:, 0] - 0.2) / 0.3, 0, 1)], 1); v += list(ring); edge.append(ring[7])
    m = len(prof); g = [(i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k) for i in range(n - 1) for k in range(m)]
    return (np.array(v), g), edge


wing, edge = collar()
model('cape2', hard(CAPE2, BERRY, 0.08), back_hem(CAPE2, 90, 0.02, '#ffb09f'), star_on(CAPE2, -0.17, -0.5, '#ffb347'), hard(wing, BERRY, 0.08), hard(tube(edge, 0.02, 7, 44), '#ffb09f', 0.1), hard(at(ball([0.17, 0.07, 0.17], 24), 0, 0.12, 0), BERRY, 0.08), near=[HEAD], reach=0.3)

# What hangs in the sky over Home.
# Takes the place of Kitchen's flatter cloud.
model('cloud', melt([(at(ball([r, r * 0.92, r * 0.8], 26), x, y, z), WHITE) for x, y, z, r in ((-1.0, -0.12, 0, 0.42), (-0.45, 0.12, 0, 0.6), (0.2, 0.22, -0.05, 0.72), (0.8, -0.02, 0, 0.52), (1.25, -0.16, 0, 0.34), (0.1, -0.2, 0.1, 0.55))], 0.05, 1300, smooth=16, shine=0.03, paint=[(lambda x, y, z: ss(0.0, -0.55, y) * 0.6, '#ffe3ec')]), lit=True)
model('sunny', hard(ball([1, 1, 0.6], 36), '#ffd34d', 0.2, [(lambda x, y, z: ss(-0.4, 0.9, y) * 0.6, '#fff0a0')]), *[hard(at(at(ball([0.17, 0.3, 0.15], 14), 0, 1.3 + 0.08 * (i % 2), 0), rz=i * math.pi / 6), '#ffb53c', 0.2) for i in range(12)], lit=True)
model('moony', hard(tube([[math.cos(a) * 0.62, math.sin(a) * 0.62, 0] for a in np.linspace(1.05, 5.23, 25)], [0.02, 0.2, 0.33, 0.39, 0.33, 0.2, 0.02], 16, 44, 1.0), '#fff1c4', 0.15), lit=True)
model('wing', hard(ball([0.5, 0.62, 0.05], 18), '#ffffff', 0.2, [(lambda x, y, z: (np.hypot(x / 0.3, (y - 0.15) / 0.3) < 1) * 1.0, '#fff2a8')]), lit=True)
# Ip's things for the building site (Cut): a hard hat to wear between the ears, and a saw, its handle at 0 and its blade along x.
HAT, HAT2 = '#ff9b4a', '#ffc48c'
model('hardhat', hard(lathe(curve([[0.37, 0.0, 0], [0.365, 0.1, 0], [0.32, 0.23, 0], [0.2, 0.32, 0], [0, 0.35, 0]], 9)[:, :2], 26), HAT, 0.8),
      hard(at(lathe(curve([[0.34, 0.0, 0], [0.46, -0.015, 0], [0.49, 0.01, 0], [0.46, 0.035, 0], [0.35, 0.05, 0]], 7)[:, :2], 26), 0, 0, 0.05, s=[1, 1, 1.12]), HAT, 0.8),
      hard(tube([[0, 0.36 * math.sin(a) + 0.0, 0.375 * math.cos(a)] for a in np.linspace(0.18, math.pi - 0.18, 15)], 0.05, 6, 14), HAT2, 0.8), reach=0.2)
TEETH = [[0.16, 0.13], [1.0, 0.07]] + [q for i in range(8) for q in ([1.0 - i * 0.105, -0.07 - i * 0.005], [0.95 - i * 0.105, -0.13 - i * 0.005])] + [[0.16, -0.11]]
model('saw', hard(puff_shape(TEETH[::-1], 0.03, 0.01, 39, 1), '#eaf0f8', 1.0, crisp=40), hard(rbox(0.16, 0.17, 0.06, 0.06, 1, 2), '#927bff', 0.6), hard(at(rbox(0.07, 0.075, 0.068, 0.04, 1, 1), 0, 0, 0), '#e4dcff', 0.4), reach=0.15)
