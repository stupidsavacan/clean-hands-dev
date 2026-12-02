# Player wardrobe for the CLEAN HANDS character creator.
# Reuses the shared 22-bone rig, agent head/face and the hair builders from character-revision,
# and adds: a grey suit with shirt and necktie (red / black tie), brow-angle shape keys, and a skinhead.
# Run: blender -b --python build_player_wardrobe.py
import bpy, sys, json, math, os
from pathlib import Path
HERE=Path(__file__).resolve().parent;OUT=HERE.parent
# The shared builders write palette/renders to CLEAN_HANDS_OUTPUT; point it here so character-revision stays untouched.
os.environ['CLEAN_HANDS_OUTPUT']=str(OUT)
REV=OUT.parent/'character-revision'/'source'
sys.path.insert(0,str(REV))
import build_characters as bc
import build_pool_characters as bp
for folder in ['models','blends','renders']:(OUT/folder).mkdir(parents=True,exist_ok=True)
Mesh,octring=bc.Mesh,bc.octring
BLACK,WHITE,RED,GREY,SKIN,BROWN=0,1,2,15,7,9

# The jacket's actual front surface, found by casting rays at the torso mesh, so shirt and tie sit just proud of it.
SURFACE=None
def front(z,off,x=0.0):
    hit=SURFACE.ray_cast((x,-1,z),(0,1,0))[0]
    return (hit.y if hit else -.1)-off
def tie_suit_details(m):
    # White shirt in a deeper jacket opening, a turned collar, lapels in the suit grey and three buttons.
    m.poly([(-.045,-.062,1.481),(.045,-.062,1.481),(.052,front(1.425,.004,.052),1.425),(0,front(1.30,.004),1.30),(-.052,front(1.425,.004,-.052),1.425)],WHITE,'chest')
    for s in [-1,1]:m.poly([(s*.046,-.064,1.483),(s*.010,front(1.47,.012,s*.010),1.47),(s*.034,front(1.44,.010,s*.034),1.44)],WHITE,'chest')
    for s in [-1,1]:m.poly([(s*.072,front(1.443,.010,s*.072),1.443),(s*.104,front(1.405,.008,s*.104),1.405),(s*.012,front(1.29,.012,s*.012),1.29),(s*.046,front(1.40,.012,s*.046),1.40)],GREY,'chest')
    for z in [1.26,1.20,1.14]:m.poly([(-.006,front(z,.012),z+.006),(.006,front(z,.012),z+.006),(.006,front(z,.012),z-.006),(-.006,front(z,.012),z-.006)],BLACK,'chest')
def tie(m,color):
    # Knot under the collar, then a blade in short bands so it can follow the folded shirt; every vertex sits 6 mm in front of the frontmost surface.
    y=lambda x,z:front(z,.006,x)
    m.poly([(-.012,y(-.012,1.470),1.470),(.012,y(.012,1.470),1.470),(.008,y(.008,1.446),1.446),(-.008,y(-.008,1.446),1.446)],color,'chest')
    rows=[(1.448,.008),(1.42,.011),(1.39,.014),(1.36,.017),(1.33,.020)]
    ids=[[m.vert((x,y(x,z),z),'chest') for x in (-hw,0,hw)] for z,hw in rows]
    for a,b in zip(ids,ids[1:]):
        for i in range(2):m.face((a[i],a[i+1],b[i+1],b[i]),color)
    tip=m.vert((0,y(0,1.305),1.305),'chest');last=ids[-1]
    m.face((last[0],last[1],tip),color);m.face((last[1],last[2],tip),color)
def skinhead(m):
    # A skin dome restores the crown height the hair used to give; a faint darker band marks the shaved hairline.
    m.rings([octring(.1012,.0812,1.744),octring(.094,.077,1.772),octring(.07,.058,1.795)],SKIN,['head']*3,cap=False)
    m.face([m.vert(p,'head') for p in octring(.07,.058,1.795)],SKIN)
def fitted(build,scale):
    # Hair made for the smaller pool heads, widened to the agent head around the head axis.
    m=Mesh('tmp');build(m)
    m.v=[(x*scale,y*scale,z) for x,y,z in m.v];return m
HAIRS={
 'swept':lambda m:bc.hair(m,BLACK,'swept'),
 'parted':lambda m:bc.hair(m,BLACK,'parted'),
 'short':lambda m:bc.hair(m,BLACK,'short'),
 'bob':lambda m:bc.hair(m,BLACK,'bob'),
 'crop':lambda m:bp.pool_hair(m,BLACK,'shorts'),
 'ponytail':None,'long':None,'skinhead':skinhead}
def brow_keys(ob,mesh):
    # Brow angle as two shape keys: sharp lowers the inner ends, soft raises them (about 20 degrees at 1).
    for name,sign in [('brow_sharp',1),('brow_soft',-1)]:
        sk=ob.shape_key_add(name=name,from_mix=False)
        for tag,ids in mesh.tags.items():
            if not tag.startswith('brow'):continue
            center=.045 if tag.endswith('L') else -.045
            for i in ids:sk.data[i].co.z+=sign*(abs(mesh.v[i][0])-abs(center))*.36
def astra_lighting():
    # Same studio as Astra's hair repertoire renders, so brightness compares across deliveries.
    from mathutils import Vector
    bc.setup_render();sc=bpy.context.scene;sc.cycles.samples=32
    for ob in [o for o in bpy.data.objects if o.type=='LIGHT']:bpy.data.objects.remove(ob,do_unlink=True)
    bg=sc.world.node_tree.nodes['Background'];bg.inputs[0].default_value=(.55,.60,.65,1);bg.inputs[1].default_value=.7
    for name,loc,power,size in [('Key',(-2,-3,4),350,4),('Fill',(2,-1,2),60,3),('Rim',(0,2,3),180,3)]:
        data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='DISK';data.size=size;ob=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(ob);ob.location=loc;ob.rotation_euler=(Vector((0,0,1.55))-ob.location).to_track_quat('-Z','Y').to_euler()
def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for ob in list(bpy.data.objects):bpy.data.objects.remove(ob,do_unlink=True)
    mat=bc.palette();rig=bc.rig_create()
    meshes={}
    def mk(name):meshes[name]=Mesh(name);return meshes[name]
    bc.head(mk('Body'),SKIN);bc.hands(meshes['Body'],RED)
    bc.face(mk('Face'),BLACK)
    bc.glasses(mk('Glasses'))
    bc.torso(mk('Outfit_suit'),BLACK);bc.legs(meshes['Outfit_suit'],BLACK,SKIN)
    bc.chest_details(mk('Details_suit'),0,'suit')
    bc.torso(mk('Outfit_tie'),GREY);bc.legs(meshes['Outfit_tie'],GREY,SKIN)
    global SURFACE
    from mathutils.bvhtree import BVHTree
    SURFACE=BVHTree.FromPolygons(meshes['Outfit_tie'].v,meshes['Outfit_tie'].f)
    tie_suit_details(mk('Details_tie'))
    t,d=meshes['Outfit_tie'],meshes['Details_tie'];n=len(t.v)
    SURFACE=BVHTree.FromPolygons(t.v+d.v,t.f+[tuple(i+n for i in f) for f in d.f])
    tie(mk('Tie_red'),RED);tie(mk('Tie_black'),BLACK)
    for kind,fn in HAIRS.items():
        name='Hair_'+kind
        if kind=='ponytail':meshes[name]=fitted(lambda m:bp.pool_hair(m,BLACK,'swimsuit'),1.085);meshes[name].name=name
        elif kind=='long':meshes[name]=fitted(lambda m:bp.pool_hair(m,BLACK,'resort'),1.0);meshes[name].name=name
        else:fn(mk(name))
    objects={}
    for name,m in meshes.items():
        ob=m.object(rig,mat);objects[name]=ob
        if name=='Face':bc.morphs(ob,m);brow_keys(ob,m)
    # Default look in the .blend: the original agent.
    for name,ob in objects.items():ob.hide_render=ob.hide_viewport=name not in ['Body','Face','Glasses','Outfit_suit','Details_suit','Hair_swept']
    for ob in bpy.context.selected_objects:ob.select_set(False)
    for ob in objects.values():ob.hide_viewport=False;ob.select_set(True)
    rig.select_set(True);bpy.context.view_layer.objects.active=rig
    bpy.ops.export_scene.gltf(filepath=str(OUT/'models'/'player_wardrobe.glb'),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_rest_position_armature=True,export_morph=True,export_skins=True,export_materials='EXPORT',export_extras=True)
    stats={n:{'vertices':len(o.data.vertices),'triangles':sum(len(p.vertices)-2 for p in o.data.polygons)} for n,o in objects.items()}
    (OUT/'models'/'structure.json').write_text(json.dumps({'meshes':stats,'faceMorphs':[k.name for k in objects['Face'].data.shape_keys.key_blocks[1:]],'hairs':list(HAIRS)},indent=1))
    # Check renders (Astra lighting): each hair, and the two suits.
    astra_lighting();bc.pose(rig,'arms_down')
    def show(names):
        for n,o in objects.items():o.hide_render=n not in names
    base=['Body','Face','Glasses']
    for kind in HAIRS:show(base+['Outfit_suit','Details_suit','Hair_'+kind]);bc.render(rig,f'hair-{kind}.png','face',30)
    show(base+['Outfit_tie','Details_tie','Tie_red','Hair_parted']);bc.render(rig,'tie-red-full.png');bc.render(rig,'tie-red-shoulder.png','shoulder',20)
    show(base+['Outfit_tie','Details_tie','Tie_black','Hair_short']);bc.render(rig,'tie-black-full.png');bc.render(rig,'tie-black-shoulder.png','shoulder',-20)
    show(base+['Outfit_suit','Details_suit','Hair_swept'])
    fo=objects['Face']
    for key in ['brow_sharp','brow_soft']:
        for sk in fo.data.shape_keys.key_blocks[1:]:sk.value=1 if sk.name in (key,'calm') else 0
        bc.render(rig,f'{key}.png','face')
    for sk in fo.data.shape_keys.key_blocks[1:]:sk.value=1 if sk.name=='calm' else 0
    bc.pose_clear(rig);bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'blends'/'player_wardrobe.blend'))
build()
