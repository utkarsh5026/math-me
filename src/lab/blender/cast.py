"""The cast itself. Run by build.py, which has the tools."""
WOOD, WOOD2 = '#e2a566', '#c98848'
FLOOR = [at(rbox(3, 0.05, 3, 0.02, 2, 1), 0, -0.05, 0)]

# ---------- Chop, the cleaver ----------
grain = lambda x, y, z: 0.55 * ss(0.15, 0.75, np.sin(z * 34 + np.sin(x * 5) * 1.6) * 0.5 + 0.5)
model('board',
      hard(rbox(0.82, 0.1, 0.56, 0.1, 6), '#4fb3f0', 0.5),
      hard(at(rbox(0.75, 0.09, 0.5, 0.07, 14), 0, 0.13, 0), '#f4cf95', 0.35, [(grain, '#e3b26e'), (lambda x, y, z: (np.maximum(np.abs(x) / 0.75, np.abs(z) / 0.5) > 0.985) * 0.6, '#c98f4e')]),
      hard(at(tube([[0.8, 0, -0.2], [1.02, 0.02, -0.12], [1.02, 0.02, 0.12], [0.8, 0, 0.2]], 0.065), 0, 0.02, 0), '#3795d6', 0.5),
      *[hard(at(ball([0.1, 0.07, 0.1], 12), x, -0.1, z), '#2f86c4') for x in (-0.6, 0.6) for z in (-0.36, 0.36)],
      near=[at(rbox(3, 0.05, 3, 0.02, 2, 1), 0, -0.2, 0)])

blade = [[math.copysign(abs(math.cos(a)) ** 0.42, math.cos(a)) * 0.6 - 0.07, math.copysign(abs(math.sin(a)) ** 0.42, math.sin(a)) * (0.37 + 0.03 * math.cos(a)) + 0.01] for a in np.arange(28) * math.pi / 14 + 0.11]
model('cleaver',
      hard(puff_shape(blade, 0.115, 0.05, 84), '#c3d0ea', 1.0, [
          (lambda x, y, z: ss(-0.19, -0.215, y + np.sin(x * 9) * 0.012), '#f4f8ff'),
          (lambda x, y, z: ss(0.29, 0.35, y) * 0.5, '#93a5cf')]),
      hard(at(lathe([[0.05, -0.13], [0.105, -0.13], [0.105, 0.13], [0.05, 0.13]], 20), -0.53, 0.24, 0, math.pi / 2), '#7f92bf', 0.9, crisp=40),
      hard(at(ball([0.052, 0.052, 0.14], 14), -0.53, 0.24, 0), '#39466f', 0.1),
      # A collar, and a handle with a waist, three rivets and a round end.
      hard(at(rbox(0.07, 0.15, 0.13, 0.05), 0.54, 0.19, 0, rz=0.06), '#ffc83d', 1.0),
      melt([(tube([[0.58, 0.19, 0], [0.75, 0.2, 0], [0.95, 0.19, 0], [1.13, 0.22, 0]], [0.115, 0.135, 0.105, 0.135]), '#b8683a'), (at(ball(0.15, 16), 1.17, 0.22, 0), '#9c5230')], 0.018, 1500, shine=0.7, soft=0.03,
           paint=[(lambda x, y, z: 0.5 * ss(0.4, 0.9, np.sin(y * 70 + np.sin(x * 9) * 2)), '#96502c')]),
      *[hard(at(ball([0.036, 0.036, 0.03], 12), x, 0.2, 0.118 if x != 0.9 else 0.106), '#ffe08a', 1.0) for x in (0.74, 0.9, 1.05)])

# A tall chef's hat. Pleats and three soft lumps on top.
pleat = lambda a, k: 1 + 0.035 * math.cos(a * 14)
model('toque',
      hard(lathe([[0.2, 0], [0.245, 0.0], [0.255, 0.03], [0.255, 0.13], [0.245, 0.15], [0.2, 0.15]], 30), '#58b7ef', 0.4),
      hard(lathe([[0.22, 0.12], [0.225, 0.2], [0.235, 0.32], [0.27, 0.4]], 56, pleat), '#f6f3ff', 0.15),
      melt([(at(ball([0.21, 0.17, 0.2]), x, y, z), WHITE) for x, y, z in ((-0.15, 0.45, 0.06), (0.15, 0.46, 0.08), (0.0, 0.55, -0.02), (-0.06, 0.44, -0.14), (0.14, 0.45, -0.12))], 0.025, 1500, shine=0.15), reach=0.35)

model('moustache',
      melt([(tube([[0, 0, 0], [s * 0.13, -0.045, 0.02], [s * 0.27, -0.02, 0.0], [s * 0.345, 0.075, -0.02], [s * 0.29, 0.125, -0.01]], [0.06, 0.072, 0.052, 0.03, 0.016]), '#5b3a6e') for s in (-1, 1)], 0.011, 1300, shine=0.5,
           paint=[(lambda x, y, z: 0.4 * ss(0.3, 0.9, np.sin(y * 150 + np.abs(x) * 40)), '#7d5794')]), reach=0.2)
model('brow', melt([(tube([[-0.13, -0.01, 0], [0, 0.035, 0.015], [0.13, 0.0, 0]], [0.028, 0.045, 0.022]), '#5b3a6e')], 0.01, 260), lit=True)

# ---------- Sizzle, the stove ----------
model('stove',
      melt([(at(rbox(0.68, 0.2, 0.5, 0.18), 0, 0.36, 0), '#ff9a50'), (at(ball([0.78, 0.27, 0.6]), 0, 0.26, 0.01), '#ff9a50')], 0.028, 3400, shine=0.6,
           paint=[(lambda x, y, z: ss(0.155, 0.135, y), '#ffd9a8'), (lambda x, y, z: ss(0.17, 0.12, np.hypot((np.abs(x) - 0.47) / 1.1, y - 0.22)) * (z > 0.2) * 0.75, '#ff6f61')]),
      hard(at(lathe([[0, 0], [0.56, 0], [0.6, 0.02], [0.6, 0.06], [0.55, 0.085], [0.46, 0.07], [0.42, 0.03], [0, 0.03]], 44), 0, 0.53, 0.04), '#6b4a63', 0.8, crisp=60),
      *[hard(at(rbox(0.27, 0.02, 0.028, 0.015, 3, 2), math.cos(a) * 0.32, 0.605, 0.04 + math.sin(a) * 0.32, 0, -a, 0), '#4b3350', 0.6) for a in np.arange(6) * math.pi / 3 + 0.26],
      *[hard(at(ball([0.13, 0.11, 0.13], 14), x, 0.05, z), '#d8662a', 0.5) for x in (-0.48, 0.48) for z in (-0.28, 0.34)],
      *[hard(at(ball([0.018, 0.014, 0.01], 8), s * (0.43 + a), 0.24 + b, 0.51 - a * 0.9), '#d8662a', 0.2) for s in (-1, 1) for a, b in ((0, 0.02), (0.06, 0.035), (0.045, -0.02))],
      # Two dials with a white mark.
      *[hard(at(lathe([[0, 0], [0.085, 0], [0.09, 0.02], [0.08, 0.07], [0, 0.075]], 20), s * 0.62, 0.42, 0.42, math.pi / 2 - 0.2, 0, -s * 0.55), '#fff4e2', 0.8, crisp=50) for s in (-1, 1)],
      near=FLOOR)
model('knob', hard(at(rbox(0.018, 0.07, 0.028, 0.012, 2, 2), 0, 0, 0.09), '#ff5b45', 0.6), lit=True)
model('tooth', hard(rbox(0.05, 0.05, 0.025, 0.022, 2, 3), WHITE, 1.0), hard(at(rbox(0.05, 0.05, 0.025, 0.022, 2, 3), 0.104, 0, 0), WHITE, 1.0), lit=True)
model('pan',
      hard(lathe([[0, -0.02], [0.44, -0.02], [0.53, 0.0], [0.6, 0.06], [0.67, 0.2], [0.705, 0.25], [0.7, 0.275], [0.665, 0.275], [0.63, 0.22], [0.56, 0.1], [0.5, 0.065], [0.4, 0.055], [0.2, 0.055], [0, 0.055]], 48), '#5a4a80', 0.9,
           [(lambda x, y, z: ss(0.05, 0.02, y) * ss(0.3, 0.45, np.hypot(x, z)), '#d98a5a'), (lambda x, y, z: (np.hypot(x, z) < 0.6) * (y > 0.04) * (y < 0.21), '#3b3058'), (lambda x, y, z: ss(0.235, 0.255, y), '#8a78b8')]),
      melt([(tube([[0.5, 0.2, 0.4], [0.68, 0.28, 0.54], [0.95, 0.32, 0.74], [1.18, 0.3, 0.92]], [0.05, 0.07, 0.075, 0.09], flat=0.7), '#ff7a4a'), (at(ball([0.12, 0.07, 0.12], 14), 1.2, 0.3, 0.935), '#ff7a4a')], 0.018, 900, shine=0.6,
           paint=[(lambda x, y, z: ss(0.72, 0.68, x), '#8a78b8')]),
      *[hard(at(ball([0.03, 0.03, 0.03], 8), x, y, z), '#d9cdf5', 1.0) for x, y, z in ((0.55, 0.275, 0.46), (0.49, 0.265, 0.35))], reach=0.5)
model('flame', melt([(at(ball([0.5, 0.42, 0.5]), 0, 0.36, 0), '#ff7a36'), (tube([[0, 0.4, 0], [0.05, 0.85, 0], [-0.06, 1.25, 0]], [0.4, 0.2, 0.03]), '#ffd23d')], 0.06, 260, soft=0.2, paint=[(lambda x, y, z: ss(0.55, 0.1, y), '#ffe98a')]), lit=True)

# ---------- Rosie, the oven ----------
brick = lambda x, y, z: ((np.abs(((y * 5.2) % 1) - 0.5) > 0.44) | (np.abs((((x + z) * 2.6 + np.floor(y * 5.2) * 0.5) % 1) - 0.5) > 0.47)) * 1.0
model('oven',
      melt([(at(rbox(0.83, 0.68, 0.6, 0.24), 0, 0.74, -0.1), '#ff8fba'), (at(ball([0.83, 0.62, 0.6]), 0, 1.24, -0.1), '#ff8fba')], 0.032, 4000, shine=0.65,
           paint=[(lambda x, y, z: ss(0.2, 0.17, y), '#fff0f5'), (lambda x, y, z: ss(0.13, 0.08, np.hypot(np.abs(x) - 0.62, (y - 1.13) * 1.35)) * (z > 0) * 0.85, '#ff5c92')]),
      # A shelf over the mouth, a pipe with a bend and a cap.
      hard(at(tube([[0.38, 1.62, -0.32], [0.38, 1.98, -0.32], [0.44, 2.14, -0.32], [0.6, 2.2, -0.32]], [0.115, 0.115, 0.12, 0.13], 18, 16)), '#c9608f', 0.8),
      hard(at(lathe([[0.1, -0.05], [0.16, -0.05], [0.175, 0], [0.16, 0.05], [0.1, 0.05]], 22), 0.38, 1.82, -0.32), '#ffc83d', 1.0),
      hard(at(lathe([[0.1, -0.05], [0.17, -0.05], [0.19, 0], [0.17, 0.05], [0.12, 0.05]], 22), 0.68, 2.22, -0.32, 0, 0, -1.35), '#ffc83d', 1.0),
      *[hard(at(ball([0.16, 0.13, 0.16], 14), x, 0.07, z), '#b84a7a', 0.5) for x in (-0.55, 0.55) for z in (-0.45, 0.28)],
      *[hard(at(rbox(0.012, 0.035, 0.17, 0.012, 2, 2), s * 0.835, 0.55 + i * 0.12, -0.15), '#d8528a') for s in (-1, 1) for i in range(3)],
      near=FLOOR, reach=0.9)
lips = [[math.cos(a) * 0.62, math.sin(a) * 0.39 + (0.055 * math.exp(-((math.cos(a) * 3.2 - 0.75) ** 2) * 3) + 0.055 * math.exp(-((math.cos(a) * 3.2 + 0.75) ** 2) * 3) if math.sin(a) > 0 else -0.02), 0] for a in np.arange(20) * math.pi / 10]
ring = tube(lips + [lips[0]], 0.085, 10, 48, 1.1)
model('lips', hard(ring, '#e23f78', 1.0), reach=0.3)
model('mouth', hard(puff_shape([[a, b] for a, b, _ in lips], 0.04, 0.02, 32, 1), WHITE, 0.1), lit=True)
model('teeth', *[hard(at(rbox(0.095, 0.085 - abs(x) * 0.05, 0.045, 0.04, 1, 3), x, -abs(x) * 0.1, 0), WHITE, 1.0) for x in (-0.3, -0.1, 0.1, 0.3)], reach=0.15)
model('bow',
      melt([(at(ball([0.23, 0.17, 0.09]), s * 0.22, 0.02, 0, 0, 0, s * 0.25), '#ffd23d') for s in (-1, 1)] + [(tube([[0, 0, 0.0], [s * 0.1, -0.12, 0.02], [s * 0.2, -0.24, 0.0]], [0.04, 0.06, 0.075], flat=0.5), '#ffd23d') for s in (-1, 1)], 0.016, 2600, shine=0.3),
      *[hard(at(ball([0.036, 0.036, 0.014], 10), s * x, y, z, 0, s * ry, 0), WHITE) for s in (-1, 1) for x, y, z, ry in ((0.2, 0.06, 0.088, 0), (0.31, 0.1, 0.072, 0.5), (0.29, -0.01, 0.083, 0.3), (0.12, -0.02, 0.078, -0.3), (0.2, 0.14, 0.055, 0))],
      hard(at(ball([0.075, 0.09, 0.09], 16), 0, 0, 0.03), '#f0a820', 0.3), reach=0.25)
model('lashes', *[hard(tube([[x, 0.0, 0], [x * 1.25, 0.09, 0.05], [x * 1.55 + 0.02, 0.17, 0.05]], [0.022, 0.016, 0.006], 6, 6), INK) for x in (-0.05, 0.05, 0.14)], lit=True)
model('mitt',
      melt([(at(ball([0.17, 0.21, 0.1]), 0, 0.2, 0), '#ff5c7f'), (at(ball([0.075, 0.13, 0.075]), 0.17, 0.15, 0.01, 0, 0, -0.75), '#ff5c7f')], 0.016, 1000, shine=0.15),
      hard(at(tube([[-0.13, 0, 0], [0, -0.01, 0.0], [0.13, 0, 0]], 0.062, 12, 8, 1.1)), '#fff2da', 0.15), reach=0.25)

# ---------- the guests ----------
def bib(x, y, z): return ss(0.33, 0.31, np.hypot(x, (y - 0.42) * 0.85)) * (z > 0.05)
def check(x, y, z): return bib(x, y, z) * (((np.floor(x * 9) + np.floor(y * 9)) % 2) == 0)
def belly(x, y, z): return ss(0.42, 0.36, np.hypot(x, (y - 0.08) * 0.75)) * (z > 0)

BEAR, CAT, FROG, BUN = '#f0a55a', '#b195ff', '#74d298', '#f7f3ff'
def body(name, col, dark, tum, extra=(), paint=()):
    model(name, melt([(at(ball([0.55, 0.6, 0.48]), 0, 0.06, 0), col), (at(ball([0.4, 0.5, 0.37]), 0, 0.42, 0), col), (at(ball([0.2, 0.16, 0.18]), -0.42, 0.52, 0.02), col), (at(ball([0.2, 0.16, 0.18]), 0.42, 0.52, 0.02), col)], 0.03, 2200, paint=[(belly, tum), *paint]), *extra)
body('bearBody', BEAR, '#c9793a', '#ffe3bd', [melt([(tube([[math.cos(a) * 0.4, 0.74 - 0.08 * math.sin(a), math.sin(a) * 0.38] for a in np.linspace(0, 2 * math.pi, 13)], 0.075, 10, 40), '#ff5f5f')], 0.02, 1100, paint=[(lambda x, y, z: (np.sin(np.arctan2(z, x) * 14) > 0.35) * 1.0, WHITE)]), melt([(at(rbox(0.12, 0.2, 0.05, 0.05), 0.14, 0.5, 0.42, -0.25, 0.1, 0.25), '#ff5f5f')], 0.02, 400, paint=[(lambda x, y, z: ss(0.42, 0.4, y) * ss(0.36, 0.38, y), WHITE)])])
body('catBody', CAT, '#8d6fe0', '#efe6ff', [hard(tube([[math.cos(a) * 0.37, 0.8 - 0.05 * math.sin(a), math.sin(a) * 0.35] for a in np.linspace(0, 2 * math.pi, 13)], 0.045, 8, 36), '#ff6fa0', 0.6), hard(at(ball(0.085, 16), 0, 0.7, 0.42), '#ffd23d', 1.0, [(lambda x, y, z: (np.abs(y - 0.69) < 0.012) * 1.0, '#a8740a')])],
     [(lambda x, y, z: ss(0.5, 0.8, np.sin(y * 17)) * (np.abs(x) > 0.36) * 0.9, '#8d6fe0')])
body('frogBody', FROG, '#3fa56e', '#eaffd2', [melt([(at(ball([0.15, 0.1, 0.06]), s * 0.14, 0.74, 0.4, 0, 0, s * 0.2), '#4f7bff') for s in (-1, 1)], 0.014, 700, shine=0.5), hard(at(ball([0.055, 0.065, 0.06], 12), 0, 0.74, 0.43), '#2f55d0', 0.5)])
body('bunBody', BUN, '#d8d2ee', '#ffe1ea', [melt([(at(rbox(0.3, 0.24, 0.07, 0.07), 0, 0.3, 0.42, -0.14), '#4fc0c8')] + [(tube([[s * 0.2, 0.48, 0.4], [s * 0.27, 0.74, 0.3], [s * 0.27, 0.86, 0.0]], 0.05, flat=0.6), '#4fc0c8') for s in (-1, 1)], 0.018, 1100, paint=[(lambda x, y, z: ss(0.11, 0.095, np.hypot(x, y - 0.27)) * (z > 0.3), '#ff9d4a')]), *[hard(at(ball([0.045, 0.045, 0.03], 12), s * 0.21, 0.47, 0.475), '#ffd23d', 1.0) for s in (-1, 1)]],
     [(lambda x, y, z: ss(0.12, 0.1, y), '#4fc0c8')])

def stroke(r, line, w, lift=0.0):
    """A brush stroke lying on the front of an egg of these radii."""
    q = curve([[a, b, 0] for a, b in line], 9)
    q[:, 2] = r[2] * np.sqrt(np.maximum(0.004, 1 - (q[:, 0] / r[0]) ** 2 - (q[:, 1] / r[1]) ** 2)) + lift
    return tube(q, [w * 0.5, w, w, w * 0.4], 8, 9)


model('bearHead',
      melt([(ball([0.6, 0.5, 0.46]), BEAR), (at(ball([0.5, 0.33, 0.4]), 0, -0.16, 0.05), BEAR), (at(ball([0.25, 0.185, 0.2]), 0, -0.13, 0.38), '#ffe3bd')] + [(at(ball([0.2, 0.2, 0.11]), s * 0.43, 0.42, -0.04), BEAR) for s in (-1, 1)] + [(tube([[0, 0.46, 0.1], [0.03, 0.58, 0.08], [0.1, 0.62, 0.06]], [0.07, 0.05, 0.015]), BEAR), (tube([[-0.04, 0.46, 0.1], [-0.06, 0.55, 0.08], [-0.13, 0.57, 0.06]], [0.06, 0.04, 0.015]), BEAR)], 0.024, 3400,
           paint=[(lambda x, y, z: ss(0.125, 0.1, np.hypot(np.abs(x) - 0.43, y - 0.42)) * (z > -0.02), '#ffc9a0'), (lambda x, y, z: ss(0.12, 0.05, np.hypot(np.abs(x) - 0.43, (y + 0.12) * 1.3)) * (z > 0) * 0.7, '#ff7f7a')]),
      melt([(at(ball([0.1, 0.07, 0.07]), 0, -0.02, 0.555), '#5a3420'), (at(ball([0.05, 0.06, 0.05]), 0, -0.06, 0.55), '#5a3420')], 0.012, 320, shine=1.0), reach=0.45)
model('catHead',
      melt([(ball([0.58, 0.46, 0.44]), CAT), (at(ball([0.5, 0.27, 0.36]), 0, -0.17, 0.04), CAT)] + [(at(ball([0.13, 0.105, 0.12]), s * 0.095, -0.15, 0.4), '#f4ecff') for s in (-1, 1)] + [(at(ball([0.08, 0.06, 0.08]), 0, -0.25, 0.37), '#f4ecff')] + [(tube([[s * 0.34, 0.28, -0.02], [s * 0.42, 0.52, -0.03], [s * 0.47, 0.72, -0.04]], [0.2, 0.12, 0.02], flat=0.6), CAT) for s in (-1, 1)], 0.023, 3400,
           paint=[(lambda x, y, z: ss(0.09, 0.06, np.abs(np.abs(x) - 0.415 - (y - 0.5) * 0.2) + np.maximum(0, y - 0.45) * 0.4) * (y > 0.36) * (z > 0.02), '#ff9dc0')]),
      *[hard(stroke([0.58, 0.46, 0.44], q, 0.03), '#7f60dc') for q in ([[0, 0.24], [0, 0.43]], [[0.13, 0.29], [0.12, 0.42]], [[-0.13, 0.29], [-0.12, 0.42]], [[0.44, 0.03], [0.53, 0.08]], [[-0.44, 0.03], [-0.53, 0.08]])],
      hard(at(ball([0.055, 0.038, 0.04], 14), 0, -0.07, 0.505), '#ff6f9f', 0.9),
      *[hard(tube([[s * 0.17, -0.13 + k * 0.045, 0.45], [s * 0.4, -0.1 + k * 0.09, 0.47], [s * 0.64, -0.1 + k * 0.15, 0.4]], [0.011, 0.01, 0.004], 5, 7), WHITE, 0.3) for s in (-1, 1) for k in (-1, 0, 1)], reach=0.45)
model('frogHead',
      melt([(at(ball([0.68, 0.38, 0.48]), 0, -0.04, 0), FROG), (at(ball([0.6, 0.24, 0.45]), 0, -0.2, 0.06), '#e2ffc8')] + [(at(ball([0.25, 0.25, 0.23]), s * 0.32, 0.38, 0.05), FROG) for s in (-1, 1)], 0.024, 2800, shine=0.75, soft=0.02,
           paint=[(lambda x, y, z: ss(0.13, 0.06, np.hypot(np.abs(x) - 0.52, (y + 0.08) * 1.3)) * (z > 0) * 0.75, '#ff8f9a')] + [(lambda x, y, z, a=a, b=b, r=r: ss(r, r * 0.8, np.sqrt((x - a) ** 2 + (z - b) ** 2)) * (y > 0.1), '#4db37d') for a, b, r in ((0, -0.15, 0.1), (0.2, -0.28, 0.07), (-0.2, -0.26, 0.08), (0.05, 0.12, 0.05))]),
      *[hard(at(ball([0.02, 0.016, 0.012], 8), s * 0.06, 0.06, 0.462), '#2f7a52') for s in (-1, 1)], reach=0.45)
model('bunHead',
      melt([(ball([0.52, 0.5, 0.44]), BUN), (at(ball([0.52, 0.3, 0.38]), 0, -0.17, 0.05), BUN)] + [(at(ball([0.14, 0.11, 0.12]), s * 0.1, -0.13, 0.41), WHITE) for s in (-1, 1)] + [(at(ball([0.13, 0.12, 0.12]), a, b, 0.12), BUN) for a, b in ((-0.08, 0.48), (0.07, 0.5), (0.0, 0.56))], 0.024, 2800,
           paint=[(lambda x, y, z: ss(0.14, 0.04, np.hypot(np.abs(x) - 0.42, (y + 0.17) * 1.3)) * (z > 0) * 0.6, '#ff9db8')]),
      hard(at(ball([0.05, 0.036, 0.04], 14), 0, -0.05, 0.52), '#ff6f9f', 0.9),
      *[hard(at(rbox(0.036, 0.055, 0.016, 0.014, 2, 3), s * 0.039, -0.275, 0.45), WHITE, 1.0) for s in (-1, 1)], reach=0.45)
# As wide as its face, following it round.
model('frogMouth', hard(tube([[x, 0.42 * x * x - 0.03, 0.505 * math.sqrt(1 - (x / 0.72) ** 2) + 0.012] for x in np.linspace(-0.4, 0.4, 9)], [0.012, 0.024, 0.026, 0.024, 0.012], 8, 22), INK, 0.2), lit=True)
# A shut eye: one lash line, curving down.
model('shut', hard(tube([[math.sin(a) * 0.98, -0.16 * math.cos(a * 1.3) - 0.1, math.cos(a) * 1.02] for a in np.linspace(-0.85, 0.85, 7)], [0.03, 0.075, 0.075, 0.03], 7, 14), INK, 0.2), lit=True)
model('bunEar', melt([(tube([[0, 0, 0], [0.02, 0.35, 0.0], [0.0, 0.72, 0.05]], [0.1, 0.155, 0.075], 14, flat=0.55), BUN)], 0.018, 800, paint=[(lambda x, y, z: ss(0.085, 0.06, np.abs(x - 0.01)) * ss(0.02, 0.05, z - y * 0.07 + 0.03) * ss(0.1, 0.2, y) * ss(0.74, 0.66, y), '#ffabc4')]), reach=0.3)
paw = [(ball([0.155, 0.13, 0.15]), WHITE)] + [(at(ball([0.062, 0.062, 0.07], 14), x, 0.01, 0.12), WHITE) for x in (-0.09, 0, 0.09)] + [(at(ball([0.06, 0.06, 0.07], 14), 0.13, 0.05, 0.02), WHITE)]
model('paw', melt(paw, 0.016, 700), reach=0.2)
# From 0 up to 1 along y: stretched between a shoulder and a paw.
model('arm', hard(at(tube([[0, 0, 0], [0, 0.5, 0], [0, 1, 0]], [0.15, 0.12, 0.105], 14, 8)), WHITE, 0.3), lit=True)
model('fork', melt([(tube([[0, -0.3, 0], [0, 0, 0], [0, 0.32, 0]], [0.034, 0.022, 0.026]), '#dfe6f5'), (at(rbox(0.095, 0.05, 0.02, 0.018), 0, 0.36, 0), '#dfe6f5')] + [(tube([[x, 0.38, 0], [x, 0.5, 0.01], [x, 0.58, 0.03]], [0.02, 0.018, 0.012]), '#dfe6f5') for x in (-0.078, 0, 0.078)], 0.011, 800, shine=1.0), lit=True)

# ---------- the table and the island ----------
stand = [at(rbox(0.82, 0.12, 0.56, 0.1, 3, 2), -1.95, 0.1, 0.35), at(rbox(0.7, 0.24, 0.52, 0.15, 3, 2), 0, 0.36, 0.1), at(rbox(0.8, 0.8, 0.58, 0.2, 3, 2), 1.95, 0.85, -0.1)]
sx = np.array([1.12, 1, 1.0])
def cloth():
    n, rs = 96, sorted([*np.linspace(0.04, 2.55, 24), 2.6, 2.605, 2.72, 2.725, 2.8, 2.85])
    top = [[r, 0] for r in rs] + [[2.9, -0.004], [3.0, -0.03], [3.07, -0.09], [3.1, -0.18], [3.12, -0.3], [3.14, -0.42], [3.15, -0.5], [3.12, -0.5]]
    folds = lambda a, k: 1 + max(0, k - 31) / 6 * 0.024 * math.cos(a * 24)
    v, f = lathe(top, n, folds)
    a = np.arctan2(v[:, 2], v[:, 0]); low = v[:, 1] < -0.4
    v[low, 1] += 0.05 * np.cos(a[low] * 24)
    return v * sx + [0, 0.012, 0.05], f
R = lambda x, z: np.hypot(x / 1.12, z - 0.05)
model('table',
      hard(cloth(), '#fff4e3', 0.1, [(lambda x, y, z: (R(x, z) > 2.603) * (R(x, z) < 2.722) * (y > -0.02), '#ffb3a6'), (lambda x, y, z: (y < -0.29) * 1.0, '#ff9c8f')]),
      hard(at(lathe([[2.95, -0.36], [3.0, -0.3], [2.9, -0.1], [0, -0.1]], 60), 0, 0, 0.05, s=sx), '#c98a4a', 0.4),
      near=stand, reach=1.1)
model('leg', hard(at(lathe([[0.95, -1.5], [0.9, -1.35], [0.45, -1.15], [0.4, -0.9], [0.55, -0.7], [0.9, -0.35]], 30)), '#c98a4a', 0.4), reach=0.6)

def hill():
    v, f = ball(1, 72); v = v * [6.6, 1.75, 6]
    low = np.minimum(v[:, 1], 0); a = np.arctan2(v[:, 2], v[:, 0])
    v[:, 1] += low * 1.6 * (1 + 0.16 * np.sin(a * 5) + 0.1 * np.sin(a * 11 + 1)); k = 1 + low * 0.05 * (1 + np.sin(a * 9)); v[:, 0] *= k; v[:, 2] *= k
    return v, f
def green(x, y, z): return ss(-0.25, -0.05, y + 0.13 * np.sin(np.arctan2(z, x) * 13) + 0.07 * np.sin(np.arctan2(z, x) * 29))
model('island', hard(hill(), '#c98d58', 0.0, [(lambda x, y, z: ss(-1.5, -1.62, y + 0.1 * np.sin(np.arctan2(z, x) * 8)), '#a06d48'), (green, '#83d56a'), (lambda x, y, z: green(x, y, z) * 0.45 * ss(0.3, 0.9, np.sin(x * 2.1 + np.sin(z * 1.7)) * np.sin(z * 2.3 + 1)), '#a5e67f')]),
      near=[at(lathe([[0, 0], [3.4, 0], [3.4, 0.4], [0, 0.4]], 30), 0, 2.75, 0.6)], reach=1.6)
leaf = lambda x, y, z: 0.55 * ss(0.2, 0.9, np.sin(x * 17 + y * 5) * np.sin(y * 19) * np.sin(z * 16 + 2))
model('tree',
      melt([(tube([[0, -0.2, 0], [0.03, 0.3, 0], [-0.02, 0.8, 0]], [0.2, 0.12, 0.1]), '#a5683a')], 0.04, 300),
      melt([(at(ball([a, a * 0.86, a]), x, y, z), '#5cc062') for a, x, y, z in ((0.5, 0, 0.95, 0), (0.36, -0.36, 0.86, 0.1), (0.36, 0.36, 0.9, 0.05), (0.33, 0.05, 0.84, 0.36), (0.38, 0.02, 1.36, 0), (0.26, -0.2, 1.26, 0.18), (0.24, 0.22, 1.3, 0.14), (0.24, 0.02, 1.68, 0))], 0.045, 1700, shine=0.05, smooth=2, paint=[(leaf, '#86dc78'), (lambda x, y, z: 0.35 * ss(1.0, 1.7, y), '#c6f09a')]),
      *[hard(at(ball(0.07, 10), x, y, z), '#ff5c5c', 0.9) for x, y, z in ((-0.4, 0.86, 0.44), (0.3, 1.0, 0.42), (0.02, 1.36, 0.4), (0.55, 0.78, 0.33), (-0.12, 0.72, 0.62))], reach=0.6)
petal = lambda c: [hard(at(ball([0.075, 0.03, 0.075], 8), math.cos(a) * 0.085, 0.3, math.sin(a) * 0.085), c) for a in np.arange(5) * 2 * math.pi / 5] + [hard(at(ball([0.05, 0.035, 0.05], 8), 0, 0.32, 0), '#ffc83d'), hard(tube([[0, 0, 0], [0.01, 0.15, 0], [0, 0.3, 0]], 0.018, 5, 4), '#3f9a4c')]
model('flower', *petal(WHITE), lit=True)
model('cloud', melt([(at(ball([r, r * 0.72, r * 0.7]), x, y, z), WHITE) for r, x, y, z in ((0.65, -0.9, 0, 0), (0.95, 0, 0.25, 0), (0.7, 0.95, 0, 0), (0.45, 0.5, 0.05, 0.4), (0.5, -0.4, 0.0, 0.4), (0.4, 1.5, -0.12, 0), (0.35, -1.45, -0.1, 0))], 0.09, 900, smooth=8, shine=0), lit=True)

# Eyes and small shiny things: far fewer triangles than the app's own ball, at a size where nobody can tell.
model('egg', hard(ball(1, 20), WHITE, 1.0), lit=True)
model('bead', hard(ball(1, 10), WHITE, 1.0), lit=True)
