"""
The light that falls on Dominoes' two worlds, as grey pictures the painter lays
along the sun's rays (`gobo` in a mood): a window with a plant on its sill
(domino-window.webp) and a fig tree's leaves (domino-leaves.webp).

    python src/lab/blender/domino_light.py

Blender hangs the real thing over a white sheet, shines a sun of a real size
through it and photographs the sheet, so what hangs low has a sharp shadow and
what hangs high a soft one. The leaves lie round an edge that fits onto itself.
"""
import math, os, tempfile
import bpy, bmesh
import numpy as np
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__)); rnd = np.random.default_rng(8)


def start(size_deg):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 200; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 0
    sc.render.resolution_x = sc.render.resolution_y = 512; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'BW'
    sc.world = bpy.data.worlds.new('w'); cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2; cam.location = (0, 0, 9); sc.collection.objects.link(cam); sc.camera = cam
    d = bpy.data.lights.new('s', 'SUN'); d.energy = math.pi; d.angle = math.radians(size_deg); o = bpy.data.objects.new('s', d); sc.collection.objects.link(o)
    bpy.ops.mesh.primitive_plane_add(size=8); m = bpy.data.materials.new('w'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (1, 1, 1, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0; bpy.context.object.data.materials.append(m)
    return sc


LEAN = Matrix()


def thing(v, f, m=Matrix()):
    m = LEAN @ m
    me = bpy.data.meshes.new('t'); me.from_pydata([tuple(p) for p in v], [], f); ob = bpy.data.objects.new('t', me); ob.matrix_world = m; bpy.context.collection.objects.link(ob); ob.visible_camera = False; return ob


def box(x0, x1, y0, y1, z): thing([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)])


def shoot(name, low, quality=78):
    sc = bpy.context.scene; f = os.path.join(tempfile.mkdtemp(), 'a.png'); sc.render.filepath = f; bpy.ops.render.render(write_still=True)
    from PIL import Image
    a = np.asarray(Image.open(f).convert('L'), float) / 255; a = np.clip(a / np.percentile(a, 99), 0, 1); a = low + (1 - low) * a
    Image.fromarray((a * 255).astype(np.uint8)).convert('RGB').save(os.path.join(HERE, name + '.webp'), quality=quality, method=6); print(name, os.path.getsize(os.path.join(HERE, name + '.webp')) // 1024, 'KB', 'mean', a.mean().round(2))


LEAF = [(-0.02, -0.34), (-0.02, -0.12)] + [(math.sin(a) * r, math.cos(a) * r) for a in np.linspace(-2.5, 2.5, 71) for r in [(0.17 + 0.36 * (0.5 + 0.5 * math.cos(2 * math.pi * a)) ** 0.75) * (1 - 0.13 * abs(a))]] + [(0.02, -0.12), (0.02, -0.34)]


def leaf(x, y, z, size, turn, tip):
    for dx in (-2, 0, 2):
        for dy in (-2, 0, 2):
            if abs(x + dx) < 1.6 and abs(y + dy) < 1.6: thing([(a, b, 0) for a, b in LEAF], [tuple(range(len(LEAF)))], Matrix.Translation((x + dx, y + dy, z)) @ Euler((tip[0], tip[1], turn)).to_matrix().to_4x4() @ Matrix.Scale(size, 4))


# A window of six panes. The walls either side stop most of the light.
# It leans, as a low sun throws it, so it can't be taken for the squares it falls on.
start(2.4); z = 0.55; LEAN = Matrix.Rotation(math.radians(24), 4, 'Z') @ Matrix(((1, 0.16, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1))) @ Matrix.Scale(0.8, 4)
for x0, x1 in ((-4, -0.74), (0.74, 4)): box(x0, x1, -4, 4, z)
box(-0.74, 0.74, 0.88, 4, z); box(-0.74, 0.74, -4, -0.88, z)
box(-0.045, 0.045, -0.9, 0.9, z)
for y in (-0.3, 0.3): box(-0.74, 0.74, y - 0.035, y + 0.035, z)
# A plant on the sill, and a curtain's wavy edge.
for i in range(7):
    a = math.pi / 2 + (i - 3) * 0.36; u = np.linspace(0, 1, 12); w = 0.045 * np.sin(u * math.pi) ** 0.8; l = (0.34, 0.42, 0.46, 0.5, 0.44, 0.4, 0.3)[i]; cx_, cy_ = -0.4 + np.cos(a) * l * u, -0.9 + np.sin(a) * l * u - 0.12 * u * u * abs(i - 3) / 3
    thing([(x - math.sin(a) * q, y + math.cos(a) * q, 0.62) for x, y, q in zip(cx_, cy_, w)] + [(x + math.sin(a) * q, y - math.cos(a) * q, 0.62) for x, y, q in zip(cx_[::-1], cy_[::-1], w[::-1])], [tuple(range(24))])
ys = np.linspace(-1, 1, 50); cx = 0.6 + 0.045 * np.sin(ys * 7) + 0.05 * ys
thing([(x, y, 0.6) for x, y in zip(cx, ys)] + [(0.9, y, 0.6) for y in ys], [(i, 50 + i, 51 + i, i + 1) for i in range(49)])
shoot('domino-window', 0.0)

# A fig tree: twigs of leaves at three heights.
LEAN = Matrix()
start(3.0)
for k in range(30):
    x, y, h = rnd.uniform(-1, 1), rnd.uniform(-1, 1), (0.35, 0.8, 1.7)[k % 3]; a0 = rnd.uniform(0, 6.3)
    for j in range(2): a = a0 + j * 2.3; leaf(x + math.cos(a) * 0.16, y + math.sin(a) * 0.16, h, rnd.uniform(0.36, 0.5), a - math.pi / 2, rnd.uniform(-0.5, 0.5, 2))
shoot('domino-leaves', 0.0)
