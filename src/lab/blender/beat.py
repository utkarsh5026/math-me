"""
Beat Tables' pier: a xylophone of sea glass, answers on trolleys, old boards over the water, a bandstand and the band's instruments.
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
      *[hard(at(rbox(2.02, 0.12, 0.1, 0.06, 2, 3), z=z, y=-0.36), '#a87f63', 0.1) for z in (-0.66, 0.66)],
      *[hard(at(rbox(0.13, 0.2, 0.98, 0.09, 3, 3), x=x, y=-0.34), '#8f6449', 0.1) for x in (-2.02, 2.02)], reach=0.4)
# Held from below: the head's middle is at 0.
model('mallet', hard(ball(0.2, 24), WHITE, 0.2), hard(tube([[0, 0, 0.1], [0, 0.06, 1.0], [0, 0.1, 1.9]], 0.05, 10, 8), WOOD2, 0.3), lit=True)

# ---------- answers ----------
# A pane of glass off the beach, leaning back in a brass trolley.
LEAN = 0.3
model('slab', hard(at(rbox(0.57, 0.44, 0.15, 0.14, 2, 3), y=0.62, rx=-LEAN), WHITE, 0.9), lit=True)
model('trolley', hard(at(rbox(0.5, 0.05, 0.3, 0.045, 1, 1), y=0.2), BRASS, 0.9), *[hard(tube([[s_ * 0.5, 0.2, 0.02], [s_ * 0.56, 0.3, 0.0], [s_ * 0.575, 0.5, -0.06]], 0.045, 6, 5), BRASS, 0.9) for s_ in (-1, 1)], lit=True)
# There are thirty of these at once, so each is made of very little.
model('wheel', hard(at(turned([[0, 0.06], [0.12, 0.065], [0.17, 0.03], [0.17, -0.03], [0.12, -0.065], [0, -0.06]], 12, 7), rz=math.pi / 2), '#7a4a35', 0.4), *[hard(at(ball(0.035, 4), 0.06, math.cos(a) * 0.1, math.sin(a) * 0.1), BRASS, 0.9) for a in np.arange(4) * math.pi / 2], hard(at(ball(0.05, 6), 0.06), BRASS, 0.9), lit=True)

# ---------- the pier ----------
# Old boards: worn round at the ends, never quite flat.
old = rbox(1.98, 0.05, 0.2, 0.05, 4, 1); v = old[0].copy(); v[:, 1] += 0.012 * np.sin(v[:, 0] * 2.1 + 1); v[:, 2] += 0.012 * np.sin(v[:, 0] * 3.0)
model('slat', hard((v, old[1]), WHITE, 0.05), lit=True)
model('beam', hard(at(rbox(0.11, 0.14, 7.2, 0.05, 2, 2), z=-6.2), '#a87f63', 0.05), lit=True)
# A post stands in the sea, a rope tied twice round it. Its top is 1.15 over the boards.
model('pile', hard(turned([[0, 1.15], [0.1, 1.15], [0.155, 1.08], [0.16, 0.6], [0.17, 0.0], [0.17, -1.2], [0, -1.2]], 14, 13), '#b08a6c', 0.05, [(lambda x, y, z: ss(-0.5, -0.9, y), '#4f7d73'), (lambda x, y, z: ss(0.98, 1.06, y), '#fff0dc')]),
      *[hard(tube([[math.cos(a) * 0.175, y + 0.01 * a, math.sin(a) * 0.175] for a in np.linspace(0, 6.4, 15)], 0.035, 5, 13), '#f1ddb6', 0.05) for y in (0.62, 0.7)], lit=True)
# A string of lights between two posts one apart; the scene stretches it.
droop = [[0, -0.34 * (1 - (2 * t - 1) ** 2), -t] for t in np.linspace(0, 1, 9)]
model('string', hard(tube(droop, 0.016, 5, 16), '#5b4a5e', 0.1), lit=True)
model('water', hard(lathe([[0, 0], [6, 0], [14, 0], [30, 0], [58, 0]], 120), WHITE, 0.0), lit=True)
model('disc', hard(ball(1, 28), WHITE, 0.0), lit=True)
# The glow round a low sun: full in the middle and nothing at the edge.
model('halo', hard(at(lathe([[r, 0] for r in np.linspace(0, 1, 18)], 48), rx=math.pi / 2), WHITE, 1.0), lit=lambda p: (1 - np.clip(np.hypot(p[:, 0], p[:, 1]), 0, 1)) ** 2)
# The same glow for small lights on the water.
model('haze', hard(at(lathe([[r, 0] for r in np.linspace(0, 1, 7)], 20), rx=math.pi / 2), WHITE, 1.0), lit=lambda p: (1 - np.clip(np.hypot(p[:, 0], p[:, 1]), 0, 1)) ** 2)
model('boat', hard(puff_shape([(-0.62, 0.2), (-0.42, -0.08), (0.36, -0.08), (0.62, 0.22)], 0.16, 0.05, 22, 1), '#ff8a73', 0.3, [(lambda x, y, z: ss(0.1, 0.14, y), '#fff4e6')]), hard(tube([[0, 0.1, 0], [0, 0.8, 0], [0, 1.5, 0]], 0.025, 6, 5), '#a87f63', 0.2),
      hard(puff_shape([(0.06, 0.3), (0.62, 0.34), (0.3, 0.9), (0.06, 1.42)], 0.03, 0.02, 16, 1), '#fff4e6', 0.1), hard(puff_shape([(-0.06, 0.34), (-0.06, 1.2), (-0.26, 0.75), (-0.42, 0.36)], 0.03, 0.02, 16, 1), '#ffd08a', 0.1), lit=True)
# A gull who has seen every show. Stands at 0.
model('gull', melt([(at(ball([0.2, 0.19, 0.3], 20), y=0.27, rx=0.15), '#ffffff'), (at(ball(0.165, 18), y=0.52, z=0.17), '#ffffff'), (tube([[0, 0.3, -0.2], [0, 0.33, -0.36], [0, 0.35, -0.46]], [0.12, 0.08, 0.04], flat=0.5), '#8fa3b5')], 0.022, 900, shine=0.1),
      *[hard(at(ball([0.06, 0.13, 0.25], 14), s_ * 0.19, 0.29, -0.05, rx=0.2), '#a9bccb', 0.1) for s_ in (-1, 1)], hard(at(ball([0.045, 0.04, 0.1], 12), y=0.49, z=0.36), '#ffb03b', 0.4),
      *[hard(at(ball(0.026, 8), s_ * 0.075, 0.56, 0.3), '#3b2857', 0.9) for s_ in (-1, 1)], *[hard(tube([[s_ * 0.07, 0.12, 0.03], [s_ * 0.07, 0.05, 0.03], [s_ * 0.07, 0, 0.06]], 0.018, 6, 5), '#ffb03b', 0.3) for s_ in (-1, 1)], lit=True)

# The light that comes through a pane and lies on the boards: from the pane's foot at z 0 to 1, soft at its sides.
g = np.linspace(-1, 1, 13); model('pool', hard(([[x * 0.62, 0, z] for z in np.linspace(0, 1, 13) for x in g], [(j * 13 + i, (j + 1) * 13 + i, (j + 1) * 13 + i + 1, j * 13 + i + 1) for j in range(12) for i in range(12)]), WHITE, 0.0),
      lit=lambda p: (1 - ss(0.62, 1.0, np.abs(p[:, 0]) / 0.62)) * ss(0, 0.05, p[:, 2]) * (1 - ss(0.72, 1.0, p[:, 2])))
# A flat card for the sky, twice as wide as it is tall.
model('card', hard(([[-1, -0.5, 0], [1, -0.5, 0], [1, 0.5, 0], [-1, 0.5, 0]], [(0, 1, 2, 3)]), WHITE, 0.0), lit=True)
model('foam', hard(lathe([[r, 0] for r in np.linspace(0.6, 1, 5)], 24), WHITE, 0.0), lit=lambda p: (1 - np.abs(np.hypot(p[:, 0], p[:, 2]) - 0.8) / 0.2).clip(0, 1))
# The moon: a flat round face with a few soft dents painted on.
def dents(x, y, z): return sum((1 - ss(r * 0.75, r, np.hypot(x - a, y - b))) for a, b, r in [(-0.35, 0.3, 0.24), (0.3, 0.42, 0.13), (0.22, -0.2, 0.3), (-0.4, -0.35, 0.15), (0.62, 0.1, 0.12), (-0.05, 0.68, 0.1)]).clip(0, 1) * 0.6
model('moon', hard(at(lathe([[r, 0.02] for r in np.linspace(0, 1, 18)], 48), rx=math.pi / 2), '#fff8e4', 0.0, [(dents, '#e6d9d2')]), lit=True)
# A paper lantern on a round leaf, afloat. The light in it is the scene's.
model('lily', hard(at(turned([[0, 0.05], [0.4, 0.05], [0.46, 0.08], [0.46, 0.03], [0, 0]], 18, 6)), '#3fae93', 0.3), *[hard(at(ball([0.1, 0.05, 0.17], 6), math.sin(a) * 0.3, 0.12, math.cos(a) * 0.3, ry=a, rx=-0.5), '#ff9fb0', 0.2) for a in np.arange(8) * math.pi / 4], lit=True)
model('glow', hard(turned([[0, 0.08], [0.17, 0.08], [0.23, 0.2], [0.24, 0.34], [0.19, 0.48], [0.1, 0.52], [0, 0.52]], 14, 9), WHITE, 0.0), lit=lambda p: 0.55 + 0.45 * (1 - np.abs(p[:, 1] - 0.27) / 0.27).clip(0, 1))
# A round little fish, its nose towards x, its middle at 0.
model('fish', melt([(ball([0.34, 0.25, 0.2], 24), '#ff8a6e'), (at(ball([0.2, 0.15, 0.17], 16), 0.06, -0.09), '#ffe3c2'), (tube([[-0.25, 0, 0], [-0.36, 0.02, 0]], [0.12, 0.07]), '#ff8a6e')], 0.022, 900, shine=0.8),
      *[hard(at(ball([0.17, 0.08, 0.035], 14), -0.46, s_ * 0.1, rz=-s_ * 0.8), '#ffc14a', 0.6) for s_ in (-1, 1)], hard(at(ball([0.13, 0.1, 0.03], 14), -0.02, 0.24, rz=0.5), '#ffc14a', 0.6), *[hard(at(ball([0.1, 0.05, 0.025], 12), 0.0, -0.04, s_ * 0.2, rz=0.5, ry=s_ * 0.5), '#ffc14a', 0.6) for s_ in (-1, 1)],
      *[hard(at(ball(0.052, 12), 0.2, 0.07, s_ * 0.145), '#2a1f5c', 0.95) for s_ in (-1, 1)], *[hard(at(ball(0.017, 8), 0.225, 0.095, s_ * 0.19), WHITE, 0.9) for s_ in (-1, 1)], lit=True)

# ---------- the bandstand ----------
drum_top = [[0, 0], [2.6, 0], [3.0, 0], [3.1, -0.05], [3.12, -0.12], [3.06, -0.2], [3.0, -0.24], [3.0, -0.62], [3.08, -0.7], [0, -0.7]]
model('deck', hard(lathe(drum_top, 72), '#e9c9a2', 0.1, [(lambda x, y, z: (y < -0.22) * (0.5 + 0.5 * np.sign(np.sin(np.arctan2(z, x) * 18))), '#2f9c99'), (lambda x, y, z: (y < -0.22) * (0.5 - 0.5 * np.sign(np.sin(np.arctan2(z, x) * 18))), '#fff4e6'), (lambda x, y, z: (y > -0.01) * (np.abs(np.hypot(x, z) - 2.45) < 0.1), '#fff0dc')]), lit=True)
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
model('shell', hard(shell(), '#fff0dc', 0.2, [(rib_paint, '#ff9a80')], tidy=True), lit=lambda p: 0.8 + 0.2 * np.clip((p[:, 2] + 1.95) / 1.0, 0, 1))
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

