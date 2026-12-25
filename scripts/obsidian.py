"""Run blender -b --factory-startup -P scripts/obsidian.py -- apps/hub/public/brand
The XY plane faces the camera. Each moving part pivots about the same origin.
"""
import gzip
from pathlib import Path
from math import cos, sin, tau, pi
from sys import argv
import bpy
from mathutils import Vector

out = Path(argv[-1]).resolve()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
metals = {}
for name, color in {
    "Titanium": (0.09, 0.10, 0.12), "Edge": (0.44, 0.46, 0.49),
    "Recess": (0.013, 0.014, 0.018), "Gold": (0.84, 0.54, 0.24),
    "Crystal": (0.025, 0.03, 0.04), "Lacquer": (0.85, 0.008, 0.02),
    "Inlay": (0.89, 0.74, 0.49)
}.items():
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.metallic, mat.roughness = 0.88, 0.29
    metals[name] = mat

parts = {}


def sweep(name, metal, profile, n=128, start=0, arc=tau):
    verts, faces, indices = parts.setdefault(name, ([], [], []))
    m = list(metals).index(metal)
    base, k = len(verts), len(profile)
    closed = arc == tau
    for i in range(n if closed else n + 1):
        a = start + i * arc / n
        verts.extend((r*cos(a), r*sin(a), z) for r, z in profile)
    for i in range(n):
        a = base + i*k
        b = base if closed and i == n-1 else a+k
        for j in range(k):
            h = (j+1) % k
            faces.append((a+j, b+j, b+h, a+h))
            indices.append(m)
    if not closed:
        faces.extend((tuple(range(base, base+k)), tuple(reversed(range(b, b+k)))))
        indices.extend([m, m])


def band(part, metal, inner, outer, z, depth, bevel=0, **arc):
    i, o, t, b = inner, outer, z+depth, bevel
    section = [(i,z), (o,z), (o,t), (i,t)]
    if bevel:
        section = [(i+b,z), (o-b,z), (o,z+b), (o,t-b),
                   (o-b,t), (i+b,t), (i,t-b), (i,z+b)]
    sweep(part, metal, section, **arc)


# Two turned shoulders, a knurled crown and a continuous recessed gold seam.
band("Case", "Titanium", .844, .994, -.109, .215, .018)
band("Case", "Edge", .97, .999, .068, .029, .006)
band("Case", "Edge", .967, .998, -.104, .018, .005)
band("Case", "Recess", .99, .996, -.079, .136)
band("Case", "Gold", .993, .998, -.064, .009)
for i in range(180):
    band("Case", "Titanium", .993, 1.003, -.04, .085,
         n=1, start=i*tau/180, arc=.022)
band("Case", "Recess", .867, .965, .105, .004)
band("Case", "Gold", .855, .864, .105, .006)
for i in range(140):
    a = i*tau/140 + pi/2
    if i % 10 == 0:
        band("Case", "Gold", .879, .951, .108, .015, .003,
             n=2, start=a-.015, arc=.030)
    else:
        band("Case", "Edge", .902 if i%5==0 else .923, .95, .109, .002,
             n=1, start=a-.0035, arc=.007)

band("Gimbal", "Titanium", .681, .792, -.076, .152, .013)
band("Gimbal", "Gold", .777, .797, -.026, .044, .005)
band("Gimbal", "Edge", .691, .701, .076, .003)
for i in range(28):
    a = i*tau/28
    band("Gimbal", "Recess", .712, .77, .076, .004, n=6, start=a+.015, arc=.19)
    if i % 2 == 0:
        band("Gimbal", "Inlay", .731, .754, .08, .008, n=3, start=a+.06, arc=.098)

# Smoked lens, concentric grooves, raised emblem and ruby north point.
band("Dial", "Titanium", .001, .611, -.081, .153, .022)
band("Dial", "Gold", .594, .615, -.066, .02, .004)
band("Dial", "Edge", .558, .581, .071, .014, .005)
band("Dial", "Recess", .001, .557, .071, .005)
sweep("Dial", "Crystal", [(.001,.076),(.524,.076),(.524,.086),(.51,.099),
                          (.487,.105),(.33,.122),(.001,.137)])
for r in (.530, .541):
    band("Dial", "Gold", r, r+.003, .076, .005)
for i in range(60):
    a = tau*i/60
    band("Dial", "Edge", .439 if i%5==0 else .46, .477, .112, .003,
         n=1, start=a-.005, arc=.01)

v, f, idx = parts["Needle"] = ([], [], [])
for sign, metal in [(1, "Lacquer"), (-1, "Edge")]:
    b = len(v)
    v.extend([(sign*x, sign*y, z) for x,y,z in [
        (.395,0,.14),(.51,-.044,.145),(.68,0,.135),(.51,.044,.145),(.51,0,.178)]])
    for j in range(4):
        f.append((b+j, b+(j+1)%4, b+4))
        idx.append(list(metals).index(metal))
    f.append((b+3,b+2,b+1,b))
    idx.append(list(metals).index(metal))

for name, (verts, faces, ids) in parts.items():
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    for m in metals.values():
        mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index', ids)
    mesh.update()
    mesh.set_sharp_from_angle(angle=.31)
    for face in mesh.polygons:
        face.use_smooth = True

# The first two paths in the brand lockup form the emblem without the wordmark.
svg = (out / "Veil-Stacked-Ivory.svg").read_text()
mark = out / "obsidian-mark.tmp.svg"
mark.write_text(svg.split("</g>")[0] + "</g></g></g></svg>")
try:
    bpy.ops.import_curve.svg(filepath=str(mark))
finally:
    mark.unlink()
curves = [o for o in scene.objects if o.type == 'CURVE']
for o in curves:
    o.data.resolution_u = 4
    o.data.extrude = .003
    o.data.bevel_depth = .00048
    o.data.bevel_resolution = 1
    o.data.materials.clear()
    o.data.materials.append(metals["Inlay"])
    o.select_set(True)
bpy.context.view_layer.objects.active = curves[0]
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
obj = bpy.context.object
obj.name = 'Emblem'
bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY', center='BOUNDS')
obj.scale *= .635 / obj.dimensions.x
obj.location = Vector((0, .013, .167))
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.export_scene.gltf(filepath=str(out / "obsidian.glb"), export_format='GLB',
                          export_yup=False, export_extras=False, export_texcoords=False)

# Serve as opaque bytes, so CDNs don't guess at Content-Encoding.
glb = out / "obsidian.glb"
(out / "obsidian.bin").write_bytes(gzip.compress(glb.read_bytes(), mtime=0))
glb.unlink()
