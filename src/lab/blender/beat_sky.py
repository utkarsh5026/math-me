"""
The sky over Beat Tables' pier, as one square picture (src/components/beatSky.webp). Its lower
half is the evening and its upper half the night, so the page needs one picture
to fade from one to the other. The clouds are soft shapes lit by Blender (Cycles)
from where the sun or the moon stands; the colours behind them are painted here.

    python src/lab/blender/beat_sky.py

The painter lays a picture on with x and y swapped and makes bright things a
little brighter (buddies/painter.ts), so both are undone here before saving.
"""
import math, os, sys, tempfile
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); W, H = 1024, 512
WIDE, TALL = 48.0, 24.0     # what the picture covers, in the scene's own units at its far end
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 110; sc.cycles.use_denoising = False
sc.render.film_transparent = True; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.view_settings.view_transform = 'Standard'
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = WIDE; cam.location = (0, -40, TALL / 2); cam.rotation_euler = (math.pi / 2, 0, 0); cam.data.clip_end = 200
sc.collection.objects.link(cam); sc.camera = cam
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
rnd = np.random.default_rng(4)


def cloud(x, y, w, h, depth=0.0, lumps=26):
    """One flat-bottomed heap of puffs: big ones in the middle, small ones on top of them and out to the sides."""
    puffs = [(t * w * 0.5, h * (0.16 + 0.44 * (1 - abs(t) ** 1.6)) * rnd.uniform(0.85, 1.1)) for t in np.linspace(-1, 1, max(5, int(w / h * 2.6)))]
    for px, r in puffs:
        balls = [(px, 0, r * 0.55, r)] + [(px + math.cos(a) * r * 0.72, -rnd.uniform(0.15, 0.6) * r, r * 0.55 + math.sin(a) * r * 0.72, r * rnd.uniform(0.38, 0.58)) for a in rnd.uniform(0.1, math.pi - 0.1, 5)]
        for bx, by, bz, br in balls:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=br, location=(x + bx, depth + by, y + bz)); o = bpy.context.object; o.scale = (1.06, 1, 0.86); bpy.ops.object.shade_smooth()


# Across the sky, but not where the sun goes down (x 9.5) or where the numbers' eye rests.
for q in [(-15.5, 7.6, 10, 3.6, 2), (-5.0, 4.4, 6.5, 1.7, 0), (-19.5, 3.0, 8, 1.7, -1), (0.5, 12.4, 8, 2.3, 3), (19, 9.6, 8, 2.8, 2), (21, 3.2, 7, 1.5, 0), (-10.5, 16.8, 9, 2.4, 4), (12.5, 18.6, 9, 2.3, 4), (-22, 20, 8, 2.2, 4)]: cloud(*q)

mat = bpy.data.materials.new('cloud'); mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear()
out, add, dif, tr = (nt.nodes.new(k) for k in ('ShaderNodeOutputMaterial', 'ShaderNodeMixShader', 'ShaderNodeBsdfDiffuse', 'ShaderNodeBsdfTranslucent'))
dif.inputs[0].default_value = tr.inputs[0].default_value = (0.95, 0.95, 0.95, 1); add.inputs[0].default_value = 0.2
nt.links.new(dif.outputs[0], add.inputs[1]); nt.links.new(tr.outputs[0], add.inputs[2]); nt.links.new(add.outputs[0], out.inputs[0])
for o in sc.objects:
    if o.type == 'MESH': o.data.materials.append(mat)
lamps = []


def lamp(at, colour, power, size=4.0):
    d = bpy.data.lights.new('l', 'AREA'); d.energy = power; d.color = colour; d.size = size; o = bpy.data.objects.new('l', d); o.location = at
    from mathutils import Vector
    o.rotation_euler = (Vector((0, 0, 9)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o); lamps.append(o)


def shoot(world, strength):
    b = sc.world.node_tree.nodes.get('Background') or sc.world.node_tree.nodes.new('ShaderNodeBackground'); b.inputs[0].default_value = (*world, 1); b.inputs[1].default_value = strength
    f = os.path.join(tempfile.mkdtemp(), 'c.png'); sc.render.filepath = f; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(f); im.colorspace_settings.name = 'Non-Color'; a = np.array(im.pixels[:], np.float32).reshape(H, W, 4); bpy.data.images.remove(im)
    for o in lamps: bpy.data.objects.remove(o)
    lamps.clear(); return a    # row 0 is the bottom


def hexs(*q): return [np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]) for h in q]


yy, xx = np.mgrid[0:H, 0:W]; Y = (yy + 0.5) / H * TALL; X = (xx + 0.5) / W * WIDE - WIDE / 2


def wash(stops, colours):
    c = hexs(*colours); return np.stack([np.interp(Y, stops, [q[k] for q in c]) for k in range(3)], -1)


def over(sky, a, blur=0.0):
    al = np.clip(a[..., 3:], 0, 1); rgb = np.where(al > 1e-3, a[..., :3], 0)
    # Low clouds melt into the haze over the sea.
    al = al * np.clip((Y[..., None] - 1.2) / 4, 0.45, 1); return sky * (1 - al) + rgb * al


def streaks(sky, colour, much):
    """Long thin clouds, lying flat over the sea."""
    a = np.zeros((H, W))
    for i in range(26):
        x, y, w, t = rnd.uniform(-24, 24), rnd.uniform(0.7, 6.5), rnd.uniform(3, 8), rnd.uniform(0.05, 0.17); mid = y + 0.12 * np.sin(X * 0.9 + i); a = np.maximum(a, np.exp(-((X - x) / w) ** 4) * np.exp(-((Y - mid) / t) ** 2) * rnd.uniform(0.35, 1))
    a = a[..., None] * much; return sky * (1 - a) + hexs(colour)[0] * a


# ---------- the evening ----------
lamp((16, -9, -3), (1.0, 0.66, 0.36), 9500, 5); lamp((9.5, 20, 3), (1.0, 0.7, 0.4), 6000, 6)
sky = wash([0, 2.2, 6, 11, 17, 24], ['#ffd9a0', '#ffc78c', '#ffa27c', '#f27c7c', '#c4668f', '#7d5a97'])
near = np.exp(-((X - 9.5) ** 2 + ((Y - 3) * 1.25) ** 2) / 95)[..., None]; sky = sky * (1 - near * 0.75) + np.array([1.0, 0.9, 0.66]) * near * 0.75
sky = streaks(sky, '#fff0c4', 0.55)
day = over(sky, shoot((0.92, 0.44, 0.58), 0.66))

# ---------- the night ----------
lamp((17, -8, 20), (0.66, 0.8, 1.0), 2700, 4); lamp((0, -6, -12), (1.0, 0.4, 0.5), 1300, 16)
sky = wash([0, 1.8, 5, 10, 16, 24], ['#d07c8c', '#a4648e', '#5a4f8c', '#2c4478', '#173358', '#0f2644'])
for i in range(230):
    x, y, r = rnd.uniform(0, W), rnd.uniform(H * 0.24, H), rnd.uniform(0.5, 1.25) * (1.7 if i % 17 == 0 else 1); x0, y0 = int(x), int(y)
    for j in range(max(0, y0 - 4), min(H, y0 + 5)):
        for k in range(max(0, x0 - 4), min(W, x0 + 5)): g = math.exp(-((k - x) ** 2 + (j - y) ** 2) / (r * r)) * min(1, (y / H - 0.2) * 3); sky[j, k] = sky[j, k] * (1 - g) + np.array([1, 0.95, 0.82]) * g
sky = streaks(sky, '#e893a0', 0.4)
night = over(sky, shoot((0.17, 0.2, 0.42), 0.5))

both = np.clip(np.concatenate([day, night]), 0, 1)
# What the painter makes of each brightness, turned round.
c = np.linspace(0, 1, 2001); r = c * c * (c * 0.3 + 0.7) * 1.3; r = np.where(r > 0.84, 0.84 + 0.16 * (1 - np.exp(-(r - 0.84) / 0.16)), r); both = np.interp(both, np.sqrt(r), c)
from PIL import Image
a = (both * 255 + rnd.uniform(0, 1, both.shape)).clip(0, 255).astype(np.uint8)    # row 0 is the bottom, as in GL
if len(sys.argv) > 1: Image.fromarray((np.concatenate([day, night]).clip(0, 1) * 255).astype(np.uint8)[::-1]).save(sys.argv[1])
Image.fromarray(np.transpose(a, (1, 0, 2))).save(os.path.join(HERE, '../../components/beatSky.webp'), quality=80, method=6)
print('beatSky.webp', os.path.getsize(os.path.join(HERE, '../../components/beatSky.webp')) // 1024, 'KB')
