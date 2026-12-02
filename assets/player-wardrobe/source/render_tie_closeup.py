import bpy,math
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r'..\blends\player_wardrobe.blend'.replace('..',str(__import__('pathlib').Path(__file__).resolve().parent.parent)))
show=['Body','Face','Glasses','Outfit_tie','Details_tie','Tie_red','Hair_parted']
for o in bpy.data.objects:
    if o.type=='MESH':o.hide_render=o.name not in show
sc=bpy.context.scene;cam=sc.camera
for ang,name in [(0,'front'),(70,'side')]:
    t=Vector((0,0,1.40));cam.location=(math.sin(math.radians(ang))*4,-math.cos(math.radians(ang))*4,1.42);cam.rotation_euler=(t-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.ortho_scale=.32
    sc.render.filepath=str(__import__('pathlib').Path(__file__).resolve().parent.parent/'renders'/f'_close-{name}.png');bpy.ops.render.render(write_still=True)
