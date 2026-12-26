"""Render the search dial with Blender 4.5 LTS. See docs/hub-design-system.md."""
import math
import os
from pathlib import Path
import bpy
from mathutils import Vector

out = Path(os.environ.get('DIAL_DIR', '.'))
size = int(os.environ.get('DIAL_SIZE', '864'))
pi = math.pi
sin, cos = math.sin, math.cos


def material(name, rgb, metal, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs['Base Color'].default_value = (*rgb, 1)
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Roughness'].default_value = roughness
    return mat


def mesh(name, verts, faces, mat, bevel=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.materials.append(mat)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    if bevel:
        mod = obj.modifiers.new('Rolled edge', 'BEVEL')
        mod.width = bevel
        mod.segments = 4
        obj.modifiers.new('Normals', 'WEIGHTED_NORMAL')
    return obj


def lathe(name, radius, hole, top, thick, bevel, mat):
    profile = [(radius, top-thick), (radius, top), (hole, top), (hole, top-thick)]
    v, f = [], []
    for i in range(384):
        a = i*pi/192
        v.extend((r*cos(a), r*sin(a), z) for r, z in profile)
        for j in range(4):
            a0, b0 = 4*i, 4*((i+1) % 384)
            k = (j+1) % 4
            f.append((a0+j, b0+j, b0+k, a0+k))
    mesh(name, v, f, mat, bevel)


def line(name, coords, width, mat, closed=False):
    data = bpy.data.curves.new(name, 'CURVE')
    data.dimensions = '3D'
    data.bevel_depth = width
    data.bevel_resolution = 2
    data.materials.append(mat)
    path = data.splines.new('POLY')
    path.points.add(len(coords)-1)
    for p, xyz in zip(path.points, coords):
        p.co = (*xyz, 1)
    path.use_cyclic_u = closed
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)


def softbox(location, energy, width, height, tint):
    lamp = bpy.data.lights.new('Strip', 'AREA')
    lamp.energy, lamp.shape = energy, 'RECTANGLE'
    lamp.size, lamp.size_y, lamp.color = width, height, tint
    obj = bpy.data.objects.new('Strip', lamp)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (-Vector(location)).to_track_quat('-Z', 'Y').to_euler()


for day in (False, True):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = int(os.environ.get('DIAL_SAMPLES', '28'))
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.world = bpy.data.worlds.new('Studio')
    scene.world.color = (.40, .41, .44) if day else (.21, .24, .28)
    bpy.ops.object.camera_add(location=(0, 0, 8))
    scene.camera = bpy.context.object
    scene.camera.data.type = 'ORTHO'
    scene.camera.data.ortho_scale = 4.8
    softbox((-2.8, 3.5, 4), 470, 4, 2, (1, .92, .80))
    softbox((4, -1, 3), 195, 1, 4, (.81, .9, 1))
    softbox((-.6, -4, 1.2), 100, 3, .45, (1, .8, .56))
    softbox((1.1, 1.3, 6), 100, .55, 3, (1, .95, .86))
    metal = material('Champagne', (.85, .54, .22), .84, .265)
    rim = material('Silver' if day else 'Gunmetal', (.69,.64,.54) if day else (.088,.111,.145), .83, .22)
    ink = material('Inlay', (.14,.052,.012) if day else (1,.69,.32), .35, .36)
    face = material('Porcelain' if day else 'Obsidian', (.84,.78,.66) if day else (.011,.019,.034), .13, .32)
    groove = material('Recess', (.35,.27,.17) if day else (.004,.006,.01), .36, .45)
    ruby = material('Ruby', (.65,.018,.012), .23, .19)
    lathe('Case', 2.28, .001, .10, .15, .055, rim)
    lathe('Seat', 2.235, .001, .12, .065, .02, groove)
    lathe('Lunette', 2.21, 2.153, .163, .073, .02, metal)
    lathe('Stepped rim', 2.147, 2.072, .166, .068, .027, rim)
    lathe('Dial', 2.077, .001, .14, .04, .006, face)
    lathe('Rail', 2.067, 2.048, .157, .03, .008, metal)
    lathe('Chapter', 1.736, 1.706, .166, .04, .012, metal)
    lathe('Channel', 1.70, 1.538, .158, .039, .012, groove)
    lathe('Inner rim', 1.68, 1.586, .193, .068, .031, rim)
    lathe('Gold lip', 1.593, 1.515, .212, .085, .031, metal)
    lathe('Cut', 1.523, 1.467, .166, .044, .014, rim)
    lathe('Hairline', 1.45, 1.44, .15, .02, .003, ink)
    lathe('Hub', 1.023, .001, .19, .08, .038, rim)
    lathe('Seal', .977, .911, .24, .08, .022, metal)
    lathe('Medallion', .916, .001, .23, .07, .028, face)
    lathe('Hairline', .862, .851, .235, .008, .003, ink)
    ticks, faces = [], []
    for i in range(200):
        a = i*pi/100
        x, y = sin(a), cos(a)
        major = i % 10 == 0
        w = .015 if major else .006
        inner = 1.858 if major else 1.916 if i % 5 == 0 else 1.958
        faces.append(tuple(range(len(ticks), len(ticks)+4)))
        for r, b in [(inner, -w), (inner, w), (2.016, w), (2.016, -w)]:
            ticks.append((r*x+b*y, r*y-b*x, .144))
    mesh('Two hundred divisions', ticks, faces, ink)
    for i in range(9):
        coords = []
        for n in range(960):
            a = n*pi/480
            r = 1.24 + .151*sin(18*a + i*.55)
            coords.append((r*cos(a), r*sin(a), .143))
        line('Guilloche', coords, .004, metal, True)
    for i in range(3):
        x, y = -.43 + .085*i, -.098 + .085*i
        bpy.ops.mesh.primitive_cube_add(location=(x+.295, y-.075, .25+i*.047))
        page = bpy.context.object
        page.name = 'Note'
        page.dimensions = (.59, .73, .034)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        page.data.materials.append(face)
        page.modifiers.new('Rounded', 'BEVEL').width = .014
        z = .27 + i*.047
        line('Binding', [(x,y-.43,z),(x+.59,y-.43,z),(x+.59,y+.29,z),(x,y+.29,z)], .021, ink, True)
    for i in range(3):
        y = .056 + i*.094
        line('Text', [(-.16,y,.38), (.10+.055*i,y,.38)], .014, ink)
    glass = material('Lens', (.87,.82,.73) if day else (.018,.026,.042), .17, .2)
    bpy.ops.mesh.primitive_cylinder_add(vertices=120, radius=.191, depth=.044, location=(.23,-.19,.40))
    bpy.context.object.data.materials.append(glass)
    line('Lens rim', [(.23+.19*cos(a*pi/60),-.19+.19*sin(a*pi/60),.423) for a in range(120)], .031, ink, True)
    line('Handle', [(.365,-.325,.423),(.536,-.496,.423)], .039, ink)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.055, location=(.23,-.19,.425))
    bpy.context.object.data.materials.append(ruby)
    name = 'dial-light' if day else 'dial-dark'
    scene.render.filepath = str((out / (name + '.png')).resolve())
    if os.environ.get('SAVE_BLEND'):
        bpy.ops.wm.save_as_mainfile(filepath=str((out / (name + '.blend')).resolve()), compress=False)
    bpy.ops.render.render(write_still=True)
