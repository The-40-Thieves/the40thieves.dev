"""Run with bpy 4.5.18, Pillow 13 and Python 3.11 in a HeyGen Computer media sandbox."""
import math
from pathlib import Path
import bpy
from mathutils import Vector
from PIL import Image

def surface(name, rgb, metal=.67, rough=.29):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    for k,v in [('Base Color',(*rgb,1)),('Metallic',metal),('Roughness',rough)]:
        p.inputs[k].default_value=v
    return m

def piece(pos, size, m, radius=.025, angle=0, round_part=False):
    if round_part:
        bpy.ops.mesh.primitive_cylinder_add(vertices=96,location=pos)
    else:
        bpy.ops.mesh.primitive_cube_add(location=pos)
    obj=bpy.context.object
    obj.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.rotation_euler.z=angle
    obj.data.materials.append(m)
    edge=obj.modifiers.new('Edge','BEVEL')
    edge.width=radius
    edge.segments=3
    obj.modifiers.new('Weighted','WEIGHTED_NORMAL')

def disk(r,z,h,m,x=0,y=0):
    piece((x,y,z),(r*2,r*2,h),m,min(.028,h*.23),round_part=True)

def aim(o):
    o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()

def render(slug,light):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=6
    scene.cycles.max_bounces=3
    scene.cycles.use_denoising=True
    scene.render.resolution_x=scene.render.resolution_y=720
    scene.render.film_transparent=True
    scene.world=bpy.data.worlds.new('Studio')
    scene.world.color=(.31,.32,.34)
    for pos,power,size,color in [((-4,3,6),710,4,(1,.94,.87)),((4,3,2),450,3,(.75,.87,1)),((1,-5,2),230,2,(1,.74,.5))]:
        bpy.ops.object.light_add(type='AREA', location=pos)
        lamp=bpy.context.object
        lamp.data.energy=power
        lamp.data.size=size
        lamp.data.color=color
        aim(lamp)
    bpy.ops.object.camera_add(location=(2,-3.5,9))
    scene.camera=bpy.context.object
    aim(scene.camera)
    scene.camera.data.type='ORTHO'
    scene.camera.data.ortho_scale=4.36
    gold=surface('Champagne',(.82,.46,.14))
    red=surface('Enamel',(.66,.012,.018),.23)
    steel=surface('Satin',(.42,.47,.52))
    ink=surface('Ink',(.014,.02,.037),.43)
    base=surface('Porcelain' if light else 'Slate',(.8,.73,.6) if light else (.055,.075,.11),.45)
    contrast=ink if light else gold
    for a in range(3):
        disk(1.91-a*.04,-.29+a*.16,.15,[ink,gold,steel][a])
    disk(1.81,.12,.22,base)
    disk(1.49,.245,.034,contrast)
    disk(1.46,.27,.036,base)
    for j in range(72):
        a=math.tau*j/72
        c,s=math.cos(a),math.sin(a)
        piece((1.65*c,1.65*s,.241),(.16 if j%6==0 else .075,.024,.027),red if j==18 else contrast,.006,a)
    if slug=='agent-graph':
        pts=[(-1,0),(-.43,0),(.18,.66),(.82,.66),(.26,-.47),(.94,-.47)]
        for i,j in [(0,1),(1,2),(2,3),(1,4),(4,5)]:
            x,y=pts[i]
            u,v=pts[j]
            piece(((x+u)/2,(y+v)/2,.36),(math.hypot(u-x,v-y),.065,.075),contrast,.018,math.atan2(v-y,u-x))
        for i,(x,y) in enumerate(pts):
            disk(.19,.4,.21,gold,x,y)
            disk(.137,.52,.05,red if i==3 else ink,x,y)
            disk(.054,.56,.03,steel,x,y)
    elif slug=='codecalc':
        for j in range(16):
            x,y=(j%4-1.5)*.46,(1.5-j//4)*.46
            bit=(0xC0DE>>(15-j))&1
            piece((x,y,.37),(.42,.42,.14),ink,.06)
            piece((x,y,.45+bit*.07),(.34,.34,.13+bit*.12),gold if bit else steel,.044)
            piece((x,y,.53+bit*.13),(.047,.15,.02),red if bit else ink,.007)
    else:
        for j,n in enumerate([2,4,6,4,8,12,7,3,6,9,7,4,2]):
            x=(j-6)*.183
            piece((x,0,.4),(.12,n*.18,.19),ink,.047)
            piece((x,0,.51),(.082,n*.18-.04,.08),red if j==5 else contrast,.035)
    stem=slug+('-day' if light else '-night')
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(stem+'.blend').absolute()))
    scene.render.filepath=str(Path(stem+'.png').absolute())
    bpy.ops.render.render(write_still=True)
    im=Image.open(stem+'.png')
    for w in (320,640):
        im.resize((w,w),Image.Resampling.LANCZOS).save(stem+'-'+str(w)+'.webp',quality=85)

for slug in ('agent-graph','codecalc','audio-forge'):
    for light in (False,True):
        render(slug,light)
