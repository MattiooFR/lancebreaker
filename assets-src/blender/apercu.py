"""Planche d'un modèle : blender -b --python apercu.py -- modele.glb sortie.png [vues] ; vues = az:el séparées par des virgules, 'argile' retire la texture"""
import bpy,sys,math,mathutils as M
a=sys.argv[sys.argv.index('--')+1:]
src,out=a[0],a[1]; views=[tuple(map(float,v.split(':'))) for v in (a[2] if len(a)>2 else '90:5,0:5,45:20,180:5').split(',')]
clay='argile' in a; bones='os' in a
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
obs=[o for o in bpy.data.objects if o.type=='MESH']
pts=[o.matrix_world@M.Vector(c) for o in obs for c in o.bound_box]
lo=M.Vector([min(p[i] for p in pts) for i in range(3)]); hi=M.Vector([max(p[i] for p in pts) for i in range(3)])
print('BORNES',[round(x,3) for x in lo],[round(x,3) for x in hi],'faces',sum(len(o.data.polygons) for o in obs),'objets',[o.name for o in obs],'images',[(i.name,tuple(i.size)) for i in bpy.data.images])
c=(lo+hi)/2; r=(hi-lo).length/2
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=24; sc.cycles.use_denoising=True
try:
    p=bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type='METAL'; p.get_devices(); [setattr(d,'use',True) for d in p.devices]; sc.cycles.device='GPU'
except Exception as e: print(e)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.55,.58,.62,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
l=bpy.data.objects.new('s',bpy.data.lights.new('s','SUN')); l.data.energy=3.2; l.data.angle=.15; l.rotation_euler=(.7,.2,.6); sc.collection.objects.link(l)
if clay:
    m=bpy.data.materials.new('argile'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(.5,.47,.43,1); b.inputs['Roughness'].default_value=.55
    for o in obs: o.data.materials.clear(); o.data.materials.append(m)
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam; cam.data.lens=85
sc.render.resolution_x=700; sc.render.resolution_y=620; sc.view_settings.view_transform='AgX'
fs=[]
for i,v in enumerate(views):
    az,el=map(math.radians,v[:2]); z=v[2] if len(v)>2 else 1
    d=M.Vector((math.cos(el)*math.sin(az),-math.cos(el)*math.cos(az),math.sin(el))); t=c.copy()
    if len(v)>3: t.z=lo.z+(hi.z-lo.z)*v[3]
    if len(v)>4: t.y=lo.y+(hi.y-lo.y)*v[4]
    cam.location=t+d*r*4.6/z; cam.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=f'{out}.{i}.png'; bpy.ops.render.render(write_still=True); fs.append(sc.render.filepath)
import subprocess,os
n=len(fs); cols=min(n,4)
subprocess.run(['ffmpeg','-v','error','-y']+sum([['-i',f] for f in fs],[])+(['-filter_complex',f'concat=n={n}:v=1,tile={cols}x{math.ceil(n/cols)}','-frames:v','1'] if n>1 else [])+['-q:v','3',out])
[os.remove(f) for f in fs]
