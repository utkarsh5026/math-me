"""Pi, the guide, in its cosy hood. Run by build.py, which has the tools. Smooth all round, and in pieces: ears, cords and mouths move by themselves, since they do the acting."""
SKIN, ROSE, MILK, LILAC, PLUM, GOLD = '#ffc4da', '#ff9dc0', '#fff8f0', '#cbb8ff', '#9c84ec', '#ffcf52'
soft = lambda c, hi: [(lambda x, y, z: ss(-0.1, 0.7, y) * 0.7, hi)]


def bell(pts, n=48, back=False, folds=0.0, count=10):
    """A little skirt. back: only the half behind shows; the front is tucked away inside."""
    v, f = lathe(curve([[r, y, 0] for r, y in pts], 14)[:, :2], n, (lambda a, k: 1 + folds * (k / 13) ** 2 * math.cos(a * count)) if folds else None)
    if back: v[:, 2] = np.where(v[:, 2] > 0, v[:, 2] * 0.1, v[:, 2]); v[:, 0] *= 1 - 0.55 * ss(-0.02, 0.05, v[:, 2])
    return v, f


# A big round head on a tiny body in a bell of a coat.
S3 = np.array([1.06, 0.97, 0.95])
model('head', hard(at(ball(0.62, 56), s=S3), SKIN, 0.12, soft(SKIN, '#ffe0ec')), lit=True)
coat = lambda c, trim: hard(bell([[0.12, 0.12], [0.2, 0.05], [0.26, -0.12], [0.36, -0.32], [0.37, -0.38], [0.3, -0.39], [0, -0.36]]), c, 0.08, [(lambda x, y, z: ss(-0.285, -0.3, y), trim)])
model('coat', coat(MILK, GOLD), hard(at(ball(0.045, 12), 0, -0.06, 0.25), GOLD, 0.8), hard(at(ball(0.035, 12), 0, -0.18, 0.3), GOLD, 0.8), reach=0.3)
model('cape', hard(bell([[0.16, 0.13], [0.3, 0.05], [0.4, -0.14], [0.52, -0.4], [0.55, -0.47], [0.5, -0.47], [0.3, -0.2], [0, 0.05]], 60, True, 0.05), PLUM, 0.08, [(lambda x, y, z: ss(-0.37, -0.39, y), GOLD)]), hard(at(ball([0.17, 0.07, 0.17], 24), 0, 0.12, 0), PLUM, 0.08), reach=0.3)
# The hood: a second ball a little behind the first, with a soft roll where they meet.
c = np.array([0, 0.07, -0.16]); nrm = c / np.linalg.norm(c); d = (0.62 ** 2 - 0.69 ** 2 + c @ c) / 2 / np.linalg.norm(c)
u = np.array([1.0, 0, 0]); w = np.cross(nrm, u); q = math.sqrt(0.62 ** 2 - d * d)
ring = [(nrm * d + (u * math.cos(a) + w * math.sin(a)) * (q + 0.02)) * S3 for a in np.linspace(0, 2 * math.pi, 41)]
model('hood', hard(at(ball(0.69, 60), *c * S3, s=S3), LILAC, 0.06, [(lambda x, y, z: ss(-0.1, 0.8, y) * 0.6, '#e2d8ff')]), hard(tube(ring, 0.062, 12, 60), MILK, 0.05), lit=True)
# One ear and one cord, each hanging from the place it turns about.
model('ear', hard(at(ball([0.19, 0.22, 0.12], 24), 0, 0.15, 0), LILAC, 0.05, [(lambda x, y, z: ss(-0.0, 0.05, z) * ss(1.0, 0.8, np.hypot(x / 0.13, (y - 0.17) / 0.15)), '#ffc3da')]), lit=True)
model('cord', hard(tube([[0, 0, 0], [0.03, -0.16, 0.05], [0.02, -0.3, 0.05]], 0.028, 8, 8), MILK, 0.05), hard(at(ball(0.085, 16), 0.02, -0.34, 0.05), GOLD, 0.2), lit=True)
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
model('foot', hard(ball([0.15, 0.11, 0.18], 18), ROSE, 0.1), lit=True)
model('star', hard(puff_shape([[math.cos(a) * (1 if i % 2 == 0 else 0.58), math.sin(a) * (1 if i % 2 == 0 else 0.58)] for i, a in enumerate(np.arange(10) * math.pi / 5 + math.pi / 2)], 0.3, 0.25, 31, 1), GOLD, 0.4), lit=True)
# What stands on the islands.
model('ring', hard(tube([[math.cos(a) * 0.42, math.sin(a) * 0.42, 0] for a in np.linspace(0, 2 * math.pi, 25)], 0.075, 12, 40), GOLD, 0.7), hard(tube([[0, -0.46, 0], [0, -0.98, 0]], [0.085, 0.11], 14, 6), PLUM, 0.4), lit=True)
model('pane', hard(ball([0.4, 0.4, 0.06], 28), '#d6f0ff', 1.0), lit=True)
model('crown', hard(lathe([[0.42, 0], [0.47, 0.05], [0.47, 0.2], [0.42, 0.25], [0.3, 0.2], [0, 0.2]], 40), GOLD, 0.8), *[hard(at(ball([0.13, 0.27, 0.1], 14), math.cos(a) * 0.42, 0.3, math.sin(a) * 0.42, ry=-a), GOLD, 0.8) for a in np.arange(6) * math.pi / 3], *[hard(at(ball(0.07, 12), math.cos(a) * 0.46, 0.6, math.sin(a) * 0.46), '#ff9dc0', 0.9) for a in np.arange(6) * math.pi / 3], reach=0.4)
model('bellToy', hard(lathe(curve([[0.04, 0.72, 0], [0.24, 0.68, 0], [0.33, 0.4, 0], [0.42, 0.14, 0], [0.55, 0.02, 0], [0.5, -0.03, 0], [0.3, 0.05, 0], [0, 0.1, 0]], 26)[:, :2], 40), '#ffb3cf', 0.6, [(lambda x, y, z: ss(0.13, 0.11, y), MILK)]), hard(at(ball(0.1, 14), 0, 0.78, 0), GOLD, 0.8), hard(at(ball(0.12, 14), 0, -0.02, 0), GOLD, 0.8), lit=True)
# ---------- the naughty twin: the same little body in a rascal's clothes ----------
GRAPE, GRAPE2, CORAL, BERRY = '#7a52ab', '#9a70cc', '#ff9484', '#e2557f'
model('hood2', hard(at(ball(0.69, 60), *c * S3, s=S3), GRAPE, 0.06, [(lambda x, y, z: ss(-0.1, 0.8, y) * 0.7, GRAPE2)]), hard(tube(ring, 0.062, 12, 60), CORAL, 0.05), lit=True)
# Ears that come to a soft tip.
v, f = ball(1, 26); h = (v[:, 1] + 1) / 2; k = 1 - 0.62 * h ** 1.3; v = np.stack([v[:, 0] * 0.23 * k + 0.05 * h ** 2, 0.42 * h - 0.05, v[:, 2] * 0.13 * k], 1)
model('ear2', hard((v, f), GRAPE, 0.05, [(lambda x, y, z: ss(0.0, 0.04, z) * ss(1.0, 0.75, np.hypot((x - 0.01) / 0.13, (y - 0.13) / 0.17)), CORAL)]), lit=True)
model('coat2', coat('#8d66bd', CORAL), hard(at(ball(0.045, 12), 0, -0.06, 0.25), CORAL, 0.8), hard(at(ball(0.035, 12), 0, -0.18, 0.3), CORAL, 0.8), reach=0.3)
# A cape cut in scallops, and a collar that stands up.
v, f = bell([[0.16, 0.13], [0.3, 0.05], [0.42, -0.14], [0.6, -0.44], [0.64, -0.52], [0.58, -0.52], [0.34, -0.2], [0, 0.05]], 90, True); a = np.arctan2(v[:, 2], v[:, 0]); v[:, 1] += ss(-0.2, -0.5, v[:, 1]) * 0.13 * np.abs(np.sin(a * 5))
wing, g = lathe([[0.2, 0.0], [0.5, 0.16], [0.74, 0.42], [0.79, 0.44], [0.78, 0.38], [0.55, 0.1], [0.2, -0.06]], 60); a = np.arctan2(wing[:, 2], wing[:, 0]); wing[:, 2] = np.where(wing[:, 2] > 0, wing[:, 2] * 0.05, wing[:, 2] * 0.8)
model('cape2', hard((v, f), BERRY, 0.08), hard((wing, g), BERRY, 0.08), hard(at(ball([0.17, 0.07, 0.17], 24), 0, 0.12, 0), BERRY, 0.08), lit=True)
