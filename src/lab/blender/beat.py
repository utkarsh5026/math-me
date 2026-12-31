"""
Beat Tables: a xylophone, answers on wheels, a music-box drum, a bandstand and the band's instruments.
Run by build.py. White things take the colour the scene gives them. The players themselves are cast.py's.
"""
WOOD, WOOD2, DARKW, BRASS = '#f3cd9c', '#e6b684', '#c98d5c', '#ffc94d'


def turned(pts, n=36, steps=30, **k):
    return lathe(curve([[r, y, 0] for r, y in pts], steps)[:, :2], n, **k)


# ---------- the xylophone ----------
# A bar as long as 1.7, struck in the middle, its top at 0. It is hollowed a little underneath, like a real one.
bar = rbox(0.56, 0.11, 0.86, 0.09, 5, 3); v = bar[0].copy(); v[:, 1] += -0.11 + 0.035 * (1 - (v[:, 2] / 0.86) ** 2) - 0.035
model('key', hard((v, bar[1]), WHITE, 0.55), *[hard(at(ball(0.075, 16), 0, 0.0, z, s=(1, 0.6, 1)), '#fff3d0', 0.9) for z in (-0.66, 0.66)], lit=True)
model('frame',
      *[hard(at(rbox(2.02, 0.12, 0.1, 0.06, 2, 3), z=z, y=-0.36), WOOD, 0.3) for z in (-0.66, 0.66)],
      *[hard(at(rbox(0.13, 0.2, 0.98, 0.09, 3, 3), x=x, y=-0.34), '#b79cf0', 0.4) for x in (-2.02, 2.02)], reach=0.4)
# Held from below: the head's middle is at 0.
model('mallet', hard(ball(0.2, 24), '#ffffff', 0.3, [(lambda x, y, z: (np.abs(y) < 0.05) * 0.5, '#ffd0de')]), hard(tube([[0, 0, 0.1], [0, 0.06, 1.0], [0, 0.1, 1.9]], 0.05, 10, 8), WOOD2, 0.3), lit=True)

# ---------- answers ----------
LEAN = 0.42
model('cart', hard(at(rbox(0.55, 0.42, 0.2, 0.15, 2, 3), y=0.56, rx=-LEAN), WHITE, 0.35), hard(at(rbox(0.46, 0.07, 0.36, 0.06, 1, 2), y=0.17), '#fff1dc', 0.3), lit=True)
wheel = hard(at(turned([[0, 0.07], [0.12, 0.075], [0.17, 0.03], [0.17, -0.03], [0.12, -0.075], [0, -0.07]], 16, 10), rz=math.pi / 2), WHITE, 0.4)
model('wheel', wheel, *[hard(at(ball(0.035, 6), 0.07, math.cos(a) * 0.1, math.sin(a) * 0.1), '#fff6e0', 0.4) for a in np.arange(4) * math.pi / 2], hard(at(ball(0.05, 10), 0.07), BRASS, 0.9), lit=True)
model('tile', hard(rbox(0.56, 0.42, 0.13, 0.11, 2, 3), WHITE, 0.4), lit=True)

# ---------- the road ----------
model('slat', hard(rbox(1.98, 0.05, 0.2, 0.045, 1, 2), WHITE, 0.2), lit=True)
model('rail', hard(tube([[0, 0, 0.4], [0, 0, -6], [0, 0, -12.4]], 0.09, 12, 20), '#b79cf0', 0.5), lit=True)
lawn = lathe([[0, 0], [4, 0], [8, -0.02], [14, -0.1], [22, -0.8], [30, -3]], 72)
model('lawn', hard(lawn, '#bfe9c4', 0.02, [(lambda x, y, z: (0.5 + 0.5 * np.sin(x * 0.7) * np.sin(z * 0.6 + 1)) * 0.5, '#d9f3cf')]), lit=True)
model('hill', hard(at(ball(1, 28), s=(1, 0.55, 0.7)), '#c9eecb', 0.02, [(lambda x, y, z: ss(0.1, 0.5, y), '#e4f8da')]), lit=True)

# ---------- the bandstand ----------
drum_top = [[0, 0], [2.6, 0], [3.0, 0], [3.1, -0.05], [3.12, -0.12], [3.06, -0.2], [3.0, -0.24], [3.0, -0.62], [3.08, -0.7], [0, -0.7]]
model('deck', hard(lathe(drum_top, 72), '#ffe3c4', 0.35, [(lambda x, y, z: (y < -0.22) * (0.5 + 0.5 * np.sign(np.sin(np.arctan2(z, x) * 18))), '#ff9dba'), (lambda x, y, z: (y < -0.22) * (0.5 - 0.5 * np.sign(np.sin(np.arctan2(z, x) * 18))), '#fff4e6'), (lambda x, y, z: (y > -0.01) * (np.abs(np.hypot(x, z) - 2.45) < 0.12), '#ffb9cf')]), lit=True)
# A shell: ribs that fan out from the middle of the floor and lean over the band.
def shell():
    n, m = 91, 16; v = []; f = []
    for j in range(m + 1):
        u = j / m
        for i in range(n):
            a = math.pi * i / (n - 1); rib = abs(math.sin(a * 4.5)); r = 0.5 + 2.55 * u * (0.93 + 0.07 * rib)
            v.append([-math.cos(a) * r * 1.06, math.sin(a) * r * 1.02, -1.0 - 0.95 * math.cos(u * 1.45) + 0.16 * rib * u])
    for j in range(m): f += [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for i in range(n - 1)]
    k = len(v); v = np.array(v + [[x * 0.985, y * 0.985, z - 0.1] for x, y, z in v]); f += [tuple(k + q for q in face[::-1]) for face in f]
    rim = [(m * n + i, m * n + i + 1, k + m * n + i + 1, k + m * n + i) for i in range(n - 1)]
    return v, f + rim
def rib_paint(x, y, z): a = np.arctan2(y, -x); return np.floor(a / math.pi * 4.5 + 0.5) % 2
model('shell', hard(shell(), '#fff0f5', 0.3, [(rib_paint, '#ffc3d6')], tidy=True), lit=lambda p: 0.72 + 0.28 * np.clip((p[:, 2] + 1.95) / 1.0, 0, 1))
model('bulb', hard(ball(0.085, 12), WHITE, 0.6), lit=True)

# Thrown in the air by the dozen, so as few corners as they can be.
model('chip', hard(([[-0.6, 0, -1], [0.6, 0, -1], [0.6, 0, 1], [-0.6, 0, 1], [-0.6, 0.06, -1], [0.6, 0.06, -1], [0.6, 0.06, 1], [-0.6, 0.06, 1]], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]), WHITE, 0.3, crisp=30), lit=True)
tip = [[math.sin(a) * (1 if i % 2 == 0 else 0.5), math.cos(a) * (1 if i % 2 == 0 else 0.5), 0] for i, a in enumerate(np.arange(10) * math.pi / 5)]
model('spark', hard((tip + [[0, 0, 0.32], [0, 0, -0.32]], [q for i in range(10) for q in ((i, (i + 1) % 10, 10), ((i + 1) % 10, i, 11))]), WHITE, 0.5), lit=True)

# ---------- the instruments ----------
star5 = [(math.sin(a) * (0.2 if i % 2 == 0 else 0.095), math.cos(a) * (0.2 if i % 2 == 0 else 0.095)) for i, a in enumerate(np.arange(10) * math.pi / 5)]
model('kick', hard(at(turned([[0, 0.26], [0.44, 0.26], [0.47, 0.25], [0.48, 0.2], [0.46, 0.17], [0.46, -0.17], [0.48, -0.2], [0.47, -0.25], [0, -0.26]], 40, 40), rx=math.pi / 2), '#7cc4f5', 0.5, [(lambda x, y, z: (np.hypot(x, y) < 0.43) * (np.abs(z) > 0.24), '#fff8ea'), (lambda x, y, z: (np.abs(z) > 0.165) * (np.hypot(x, y) >= 0.43), '#ffd978')]),
      hard(at(puff_shape(star5, 0.03, 0.02, 50, 2), z=0.27), '#ff8fb0', 0.4), lit=True)
model('snare', hard(turned([[0, 0], [0.27, 0], [0.29, -0.02], [0.29, -0.06], [0.27, -0.08], [0.27, -0.2], [0.29, -0.22], [0.27, -0.26], [0, -0.26]], 32, 30), '#ff9dba', 0.5, [(lambda x, y, z: (y > -0.015), '#fff8ea'), (lambda x, y, z: (np.hypot(x, z) > 0.278) * 1.0, '#ffd978')]), hard(tube([[0, -0.2, 0], [0, -0.7, 0]], 0.03, 8, 4), '#d9c8f5', 0.6), lit=True)
model('cymbal', hard(turned([[0, 0.07], [0.06, 0.06], [0.1, 0.03], [0.3, 0.0], [0.34, -0.015], [0.3, -0.02], [0, 0.0]], 36, 24), BRASS, 1.0), lit=True)
model('stand', hard(tube([[0, 0, 0], [0, 0.5, 0], [0, 1, 0]], 0.025, 8, 5), '#d9c8f5', 0.6), lit=True)
model('stick', hard(tube([[0, 0, 0], [0, 0.3, 0], [0, 0.55, 0]], [0.028, 0.028, 0.02], 8, 6), WOOD, 0.3), hard(at(ball(0.04, 10), y=0.57), WOOD2, 0.3), lit=True)
# A double bass, its foot at 0, strings towards you.
waist = [(0, 0.02), (0.3, 0.06), (0.4, 0.28), (0.3, 0.5), (0.2, 0.6), (0.27, 0.74), (0.27, 0.92), (0.12, 1.04), (0, 1.05), (-0.12, 1.04), (-0.27, 0.92), (-0.27, 0.74), (-0.2, 0.6), (-0.3, 0.5), (-0.4, 0.28), (-0.3, 0.06)]
model('bass', hard(puff_shape(waist, 0.13, 0.07, 90, 5), '#f0a860', 0.6, [(lambda x, y, z: (z > 0.1) * (np.hypot((np.abs(x) - 0.17) * 2.4, (y - 0.5)) < 0.09), '#8a5230'), (lambda x, y, z: ss(0.1, 0.02, np.abs(z)) * 0.45, '#c97a3c')]),
      hard(at(rbox(0.05, 0.5, 0.035, 0.03, 4, 3), y=1.38, z=0.1), '#7a4a35', 0.4), hard(at(ball(0.09, 16), y=1.92, z=0.08), '#f0a860', 0.6), hard(at(rbox(0.11, 0.03, 0.05, 0.02, 3, 2), y=0.36, z=0.17), '#fff0d0', 0.4),
      *[hard(tube([[x, 0.3, 0.19], [x * 0.7, 1.86, 0.15]], 0.007, 5, 3), '#fffbe8', 0.7) for x in (-0.045, -0.015, 0.015, 0.045)], *[hard(at(ball(0.035, 8), s_ * 0.1, y, 0.08), BRASS, 0.9) for s_ in (-1, 1) for y in (1.8, 1.9)], lit=True)
# A horn: blown at 0, opening towards you.
model('horn', hard(at(lathe(curve([[0.035, 0, 0], [0.035, 0.3, 0], [0.04, 0.55, 0], [0.09, 0.75, 0], [0.27, 0.9, 0], [0.3, 0.915, 0], [0.26, 0.9, 0], [0.08, 0.72, 0], [0, 0.6, 0]], 40)[:, :2], 30), rx=math.pi / 2), BRASS, 1.0, [(lambda x, y, z: ss(0.84, 0.7, z) * (np.hypot(x, y) < 0.1) * ss(0.55, 0.65, z) * 0.0, BRASS)]),
      hard(tube([[0, 0, 0.12], [0, -0.13, 0.16], [0, -0.15, 0.34], [0, -0.12, 0.5], [0, 0, 0.52]], 0.03, 9, 22), BRASS, 1.0), *[hard(tube([[0, -0.05, z], [0, 0.1, z]], 0.032, 9, 4), '#fff0c0', 0.9) for z in (0.24, 0.32, 0.4)], hard(at(ball(0.05, 12), z=-0.01), '#ffe49a', 1.0), lit=True)
model('maraca', hard(at(ball([0.15, 0.18, 0.15], 22), y=0.36), WHITE, 0.4, [(lambda x, y, z: (np.abs(y - 0.36) < 0.035) * 1.0, '#fff3c8')]), hard(tube([[0, -0.08, 0], [0, 0.1, 0], [0, 0.24, 0]], [0.04, 0.03, 0.04], 10, 6), WOOD2, 0.3), lit=True)
q = tube([[-0.06, 0.02, 0], [-0.06, 0.2, 0], [-0.06, 0.42, 0]], 0.022, 8, 5)
model('quaver', hard(at(ball([0.11, 0.08, 0.07], 16), -0.15, 0, rz=0.35), WHITE, 0.4), hard(q, WHITE, 0.4), hard(tube([[-0.06, 0.42, 0], [0.05, 0.34, 0], [0.09, 0.2, 0]], [0.035, 0.04, 0.015], 8, 10), WHITE, 0.4), lit=True)

# ---------- the music box ----------
RAD = 2.0
prof = [[0, -2.12], [RAD - 0.06, -2.12], [RAD, -2.06]]
for e in (-0.66, 0.66): prof += [[RAD, e - 0.07], [RAD + 0.035, e - 0.05], [RAD + 0.035, e + 0.05], [RAD, e + 0.07]]
prof += [[RAD, 2.06], [RAD - 0.06, 2.12], [0, 2.12]]
def wood(x, y, z): return 0.5 + 0.5 * np.sign(np.sin(np.arctan2(y, z) * 18))
pins = [hard(at(ball(0.05, 8), x, math.cos(a) * (RAD + 0.01), math.sin(a) * (RAD + 0.01)), BRASS, 1.0) for i, a in enumerate(np.arange(24) * math.pi / 12) for x in ((-1.92, 1.92) if i % 2 else (-0.66, 0.66, -1.8, 1.8))]
model('barrel', hard(at(lathe(prof, 108), rz=math.pi / 2), '#ffe2bd', 0.35, [(wood, '#f9d3a4'), (lambda x, y, z: (np.hypot(y, z) > RAD + 0.01) * 1.0, BRASS)], crisp=50), *pins, lit=True)
model('side', hard(at(turned([[0, 0.13], [2.2, 0.13], [2.36, 0.1], [2.4, 0], [2.36, -0.1], [2.2, -0.13], [0, -0.13]], 64, 34), rz=math.pi / 2), '#b79cf0', 0.4, [(lambda x, y, z: (np.abs(np.hypot(y, z) - 1.75) < 0.1) * 1.0, '#ffe08a')]), hard(at(ball([0.12, 0.3, 0.3], 20), 0.14), BRASS, 1.0), hard(at(ball([0.12, 0.3, 0.3], 20), -0.14), BRASS, 1.0), lit=True)
model('case', hard(at(rbox(2.72, 0.75, 0.3, 0.16, 16, 4), z=0.0), '#ff9dba', 0.4, [(lambda x, y, z: (np.abs(np.abs(y) - 0.52) < 0.045) * (np.abs(x) < 2.45) * (z > 0.25), '#ffe08a')]), lit=True)
model('shelf', hard(rbox(2.9, 0.14, 1.0, 0.1, 2, 3), '#c9b2f7', 0.4), lit=True)
