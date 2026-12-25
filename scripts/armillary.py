"""blender -b --factory-startup -P scripts/armillary.py -- apps/hub/public/brand"""
import bpy
from math import cos, sin, tau, radians, pi
from mathutils import Euler, Vector
from pathlib import Path
from sys import argv

out = Path(argv[-1]).resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 800
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 93
scene.world = bpy.data.worlds.new('Studio')
scene.world.color = (.25, .26, .3)
bpy.ops.object.camera_add(location=(0, 0, 9))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 3.8


def light(position, power, width, height, color):
    bpy.ops.object.light_add(type='AREA', location=position)
    obj = bpy.context.object
    obj.rotation_euler = Vector(position).to_track_quat('Z', 'Y').to_euler()
    obj.data.shape = 'RECTANGLE'
    obj.data.size, obj.data.size_y = width, height
    obj.data.energy, obj.data.color = power, color


light((-3, 4, 4), 450, 3.8, 1, (1, .93, .81))
light((3, 2, -2), 520, 3, 3, (.82, .9, 1))
light((4, -1, 3), 150, .45, 3, (1, .8, .62))
light((-2, -3, -.5), 230, 4, .6, (.72, .81, 1))
light((0, -4, 3), 60, 2, .2, (1, .57, .35))


def finish(name, color, metallic, roughness):
    m = bpy.data.materials.new(name)
    # Blender 5 creates the node tree automatically. Earlier releases opt in.
    if m.node_tree is None:
        m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    return m


gold = finish('Champagne', (.85, .52, .23), .95, .26)
steel = finish('Nickel', (.56, .57, .6), .96, .23)
slate = finish('Titanium', (.055, .059, .078), .86, .28)
ink = finish('Obsidian', (.012, .021, .036), .64, .33)
ruby = finish('Lacquer', (.62, .004, .009), .38, .22)
wire = finish('Meridian', (.63, .43, .22), .82, .32)
ivory = finish('Porcelain', (.79, .716, .6), .19, .32)


def ball(center, radius, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=64, radius=radius, location=center)
    obj = bpy.context.object
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def axis(x, y, z):
    return Euler(tuple(map(radians, (x, y, z)))).to_matrix()


def ring(rot, radius, width, mat, height=0, depth=None, ticks=0):
    verts, faces = [], []
    steps = 256 if not ticks else ticks
    for i in range(steps):
        a = tau * i / steps
        size = width * (1 if not ticks or i % 5 == 0 else .44)
        if ticks:
            # Radial graduations, with a longer cut at every fifth division.
            for b in (a - .004, a + .004):
                for r in (radius, radius + size):
                    verts.append(rot @ Vector((r*cos(b), r*sin(b), height)))
            j = 4*i
            faces.append((j, j+1, j+3, j+2))
        else:
            for k in range(12):
                b = tau*k/12
                r = radius + size*cos(b)
                verts.append(rot @ Vector((r*cos(a), r*sin(a), height+(depth or size)*sin(b))))
                j = i*12+k
                h = i*12+(k+1) % 12
                faces.append((j, (j+12) % (steps*12), (h+12) % (steps*12), h))
    mesh = bpy.data.meshes.new('Turned band')
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(mat.name, mesh)
    scene.collection.objects.link(obj)
    for poly in mesh.polygons:
        poly.use_smooth = True


globe = ball((0, 0, 0), .87, ink)
pole = axis(71, 0, -21)
for i in range(-7, 8):
    a = i*pi/16
    ring(pole, .87*cos(a), .004, wire, .87*sin(a))
for i in range(16):
    ring(pole @ axis(0, 90, i*180/16), .87, .004, wire)

for frame, r, w, metal in [
    (axis(20, -26, 8), 1.18, .067, slate),
    (axis(-62, 0, 61), 1.035, .044, gold),
    (axis(-68, 0, 24), 1.40, .055, slate),
    (axis(50, 0, -26), 1.58, .018, steel),
]:
    ring(frame, r, w, metal, depth=.029)
    for side in [-1, 1]:
        ring(frame, r+side*w, .008, gold)
    if w > .02:
        ring(frame, r-w*.76, w*1.5, gold if metal == slate else slate, .031, ticks=180)
        ring(frame, r, .009, steel, -.031)
for r in [1.72, 1.77]:
    ring(axis(76, 0, 23), r, .005, gold)
for sign in [-1, 1]:
    for z, size, material in [(.913, .09, gold), (.99, .064, slate), (1.04, .06, gold)]:
        ball(pole @ Vector((0, 0, z*sign)), size, material)
    ring(pole, .16, .019, gold, sign*.86)
    ring(pole, .23, .006, steel, sign*.84)
for angle, size, material, rot, r in [
    (-119, .105, ruby, axis(-68, 0, 24), 1.4),
    (27, .065, ruby, axis(-68, 0, 24), 1.4),
    (-30, .08, gold, axis(50, 0, -26), 1.58),
    (162, .068, gold, axis(50, 0, -26), 1.58),
    (54, .079, steel, axis(20, -26, 8), 1.18),
]:
    a = radians(angle)
    ball(rot @ Vector((r*cos(a), r*sin(a), 0)), size, material)

for mode in ['night', 'day']:
    if mode == 'day':
        globe.data.materials[0] = ivory
        wire.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (.11, .07, .035, 1)
    for size, suffix in [(800, ''), (400, '-small')]:
        scene.render.resolution_x = scene.render.resolution_y = size
        scene.render.filepath = str(out / ('armillary-' + mode + suffix + '.webp'))
        bpy.ops.render.render(write_still=True)
