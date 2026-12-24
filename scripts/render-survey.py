"""Atlas instrument. Run with Blender's Python (bpy 4.5 LTS) in an empty directory."""
import math
import bpy
from mathutils import Vector
from math import sin, cos, tau
from pathlib import Path

out = Path.cwd()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
materials = {}


def metal(name, rgb, metallic, rough):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (*rgb, 1)
    p.inputs['Metallic'].default_value = metallic
    p.inputs['Roughness'].default_value = rough
    materials[name] = m


metal('Brass', (.76, .39, .128), .89, .27)
metal('Chamfer', (.96, .72, .37), .92, .20)
metal('Gunmetal', (.064, .086, .117), .82, .31)
metal('Enamel', (.012, .019, .030), .39, .31)
metal('Ruby', (.73, .012, .018), .36, .22)
metal('Pearl', (.88, .81, .64), .27, .26)
parts = {}


def shell(name, material, profile, count=96, offset=0, arc=tau):
    """Turn a counterclockwise section around Z, welding closed sweeps."""
    vertices, faces, indices = parts.setdefault(name, ([], [], []))
    k = list(materials).index(material)
    base = len(vertices)
    n = len(profile)
    closed = arc == tau
    for i in range(count if closed else count + 1):
        angle = offset + arc * i / count
        vertices.extend((r * cos(angle), r * sin(angle), z) for r, z in profile)
    for i in range(count):
        a = base + i * n
        b = base if closed and i == count - 1 else a + n
        for j in range(n):
            t = (j + 1) % n
            faces.append((a + j, b + j, b + t, a + t))
            indices.append(k)
    if not closed:
        faces.extend([tuple(range(base, base + n)), tuple(reversed(range(b, b + n)))])
        indices.extend([k, k])


def band(name, material, lo, hi, z, h, bevel=.003, **options):
    d = min(bevel, (hi-lo)*.4, h*.45)
    profile = [(lo, z), (hi, z), (hi, z+h-d), (hi-d, z+h),
               (lo+d, z+h), (lo, z+h-d)]
    shell(name, material, profile, **options)


# Deep stepped case, fluted edge and a recessed chapter ring.
shell('Case', 'Gunmetal', [(.772,-.122), (.953,-.122), (.98,-.095),
    (.98,.022), (.966,.048), (.784,.048), (.768,.032), (.768,-.11)])
band('Case','Brass',.944,.988,-.095,.025,.009)
band('Case','Chamfer',.952,.991,.003,.028,.008)
band('Case','Enamel',.77,.948,.048,.012)
band('Case','Brass',.764,.798,.046,.041,.011)
band('Case','Chamfer',.764,.771,.085,.005)
band('Case','Brass',.93,.96,.046,.024,.007)
for i in range(112):
    band('Case','Gunmetal',.975,.992,-.071,.074,.005,
         count=1, offset=i*tau/112, arc=.033)
for i in range(60):
    major = i % 5 == 0
    width = .018 if major else .006
    band('Case','Pearl' if major else 'Brass',.823 if major else .863,
         .909,.06,.007,count=1,offset=i*tau/60-width/2,arc=width)

# An independent, four-window sighting ring and enamel north index.
band('Limb','Gunmetal',.931,.977,.069,.039,.009)
band('Limb','Chamfer',.962,.969,.107,.004)
band('Limb','Brass',.919,.94,.066,.028,.006)
for i in range(4):
    a = i * tau / 4
    band('Limb','Brass',.898,.98,.102,.033,.009,count=8,offset=a-.072,arc=.144)
    band('Limb','Enamel',.917,.967,.135,.004,count=5,offset=a-.046,arc=.092)
    band('Limb','Ruby' if i == 1 else 'Pearl',.927,.958,.139,.005,
         count=4,offset=a-.031,arc=.062)
band('Bearing','Brass',.783,.811,.092,.034,.006)
band('Bearing','Ruby',.768,.825,.125,.027,.007,count=8,offset=-.136,arc=.272)
band('Bearing','Pearl',.779,.819,.152,.004,count=1,offset=-.012,arc=.024)
for i in range(1, 4):
    a = i * tau / 4
    band('Bearing','Chamfer',.78,.815,.125,.013,count=2,offset=a-.02,arc=.04)

for name, (verts, faces, indices) in parts.items():
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    for m in materials.values():
        mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index', indices)
    mesh.update()
    # Smooth circular facets only, preserving the stepped machined edges.
    mesh.set_sharp_from_angle(angle=math.radians(18))
    for face in mesh.polygons:
        face.use_smooth = True
    obj.select_set(True)

bpy.ops.export_scene.gltf(filepath=str(out / 'survey.glb'), export_format='GLB',
    export_yup=False, use_selection=True, export_extras=False)

def aim(obj, location):
    scene.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (-Vector(location)).to_track_quat('-Z', 'Y').to_euler()


camera = bpy.data.objects.new('Front', bpy.data.cameras.new('Orthographic'))
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 2.04
aim(camera, (0, 0, 5))
camera.rotation_euler = (0, 0, 0)
scene.camera = camera
bpy.data.objects['Bearing'].rotation_euler.z = tau/4
for name, location, rgb, power, size in [
    ('Silk', (-2.1, 2.4, 3.6), (1,.91,.75), 430, 2.5),
    ('Ice', (2.4, .4, 1.7), (.54,.73,1), 220, 1.1),
    ('Bounce', (.2,-2,1), (1,.58,.27), 116, .85)]:
    source = bpy.data.lights.new(name, 'AREA')
    source.energy, source.color, source.size = power, rgb, size
    aim(bpy.data.objects.new(name, source), location)
scene.world = bpy.data.worlds.new('Studio')
scene.world.color = (.38,.4,.46)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 768
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = str(out / 'survey.png')
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'Atlas.blend'), compress=False)
bpy.ops.render.render(write_still=True)
