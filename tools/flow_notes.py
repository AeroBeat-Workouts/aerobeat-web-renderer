"""Static Flow note studies. Blender in the fitted assembly workspace."""
from math import sqrt

# Gameplay 097c69a, flow-collider-collision.js: targetCenterForPlacement,
# authoredDirectionCone and matchesAuthoredDirection. A dot has no direction.
D = 1/sqrt(2)
CUT = {'up':(0,1),'down':(0,-1),'left':(-1,0),'right':(1,0),
       'up-left':(-D,D),'up-right':(D,D),'down-left':(-D,-D),'down-right':(D,-D)}


def pairs():
    for first,second in [('up','down'),('right','left'),('up-right','down-left'),('up-left','down-right')]:
        for side in (1,-1):
            col = 2 if side == 1 else 1
            for row in (0,1,2):
                yield (side,row*4+col,first),(side,(2-row)*4+col,second)
    for row in (0,1,2):
        yield (1,row*4+2,None),(-1,row*4+1,None)


def pose(note,offset):
    side,cell,direction = note
    # Athlete-right is +X, up is +Z. Map the grid onto the fitted reach.
    # Dots use a short outward stroke, not a required direction.
    dx,dz = CUT[direction] if direction else (side*.72,-.42)
    x = (cell%4-1.5)*.86 + .42*offset*dx
    z = 2.39 + (1-cell//4)*.56 + .42*offset*dz
    height = (z-2.39)/.98
    low = max(0,-height)
    across = side*dx*offset
    turn = -.66*across-.36*height
    shift = -.185*turn
    dip = .25+.28*low-.095*max(0,height)
    body = (shift,.055-.15*low,dip,.37*turn,.64*turn,-.13-.55*low,-.15*turn,.25*max(0,turn))
    target = (x-side*shift,1.14-.10*abs(offset)-.12*abs(height),z+dip)
    support = (-side*(.73+.16*max(0,turn)),.45,2.28-.17*low)
    vertical_roll = 18*max(0,height-.2) if dx == 0 else 0
    angles = (39+29*across-17*low+vertical_roll,-22-6*low)
    off = (53,-16)
    return body, (target,support,angles,off) if side>0 else (support,target,off,angles)


# Two consecutive beats, each with a left and right note at the same start.
DOUBLES = (((1,2,'up'),(-1,1,'up')), ((1,10,'down'),(-1,9,'down')))


def double_pose(notes,offset):
    body,(right,_,roll_r,_) = pose(notes[0],offset)
    _,(_,left,_,roll_l) = pose(notes[1],offset)
    # Symmetric stroke: use the common leg drive and pitch, not one arm's yaw.
    shift,y,dip,_,_,pitch,_,_ = body
    return (0,y,dip,0,0,pitch,0,0), ((right[0]+shift,*right[1:]),
                                      (left[0]-shift,*left[1:]),roll_r,roll_l)


if __name__ == '__main__':
    from pathlib import Path
    from importlib import import_module
    import sys
    sys.path.insert(0,str(Path.cwd()))
    poses = import_module('avatar-studies')
    bp = poses.bp
    doubles = '--doubles' in sys.argv
    out = Path('doubles' if doubles else 'notes')
    out.mkdir(exist_ok=True)
    from mathutils import Matrix
    from mathutils.bvhtree import BVHTree
    bp.stance = poses.study
    with open(out/'checks.log','w') as bp.log:
        for style in ('male','female'):
            # Fit once in ready, then move the same fitted hand and rigid prop.
            layers,_ = bp.load(style,'flow','ready')
            rig = layers['meshy-001'].find_armature()
            ready,_ = poses.study(rig,False,'ready')
            gear = {}
            roots = {}
            for name,obj in layers.items():
                if 'saber' in name:
                    joint = name.split('-')[0].title()+'Hand'
                    gear[joint] = obj,ready[joint].inverted() @ obj.matrix_world
                else:
                    while obj.parent:
                        obj = obj.parent
                    roots[obj] = obj.location.copy()
            scale = rig.data.bones['Neck'].head_local.z/2.88
            for pair_no,pair in enumerate((DOUBLES,) if doubles else pairs()):
                for n,beat in enumerate(pair):
                    side = 1 if doubles else beat[0]
                    for offset in (-1,0,1):
                        key = f'{style}-{pair_no:02}-{n}-{offset+1}'
                        sample = double_pose(beat,offset) if doubles else pose(beat,offset)
                        transforms,delta = poses.study(rig,False,key,side,sample)
                        for obj in layers.values():
                            arm = obj.find_armature()
                            if arm:
                                for bone in arm.pose.bones:
                                    bone.rotation_quaternion = delta[bone.name]
                        for root,origin in roots.items():
                            root.location = origin + poses.shift
                        for joint,(obj,bind) in gear.items():
                            obj.matrix_world = Matrix.Translation(poses.shift) @ transforms[joint] @ bind
                        bp.bpy.context.view_layer.update()
                        trees = []
                        for joint,(obj,_) in gear.items():
                            points = bp.vertices(obj)
                            trees.append(BVHTree.FromPolygons(points,[p.vertices[:] for p in obj.data.polygons]))
                            if doubles or joint == ('RightHand' if side>0 else 'LeftHand'):
                                label = f'{key}-{joint}' if doubles else key
                                grip = transforms[joint] @ rig.data.bones[joint].head_local + poses.shift
                                tip = max(points,key=lambda p:(p-grip).length_squared)
                                print(label,'hand',*(round(v/scale,4) for v in grip),file=bp.log)
                                print(label,'tip',*tip,file=bp.log)
                        assert not trees[0].overlap(trees[1]),key
                        if '--check-only' not in sys.argv:
                            views = ('back','quarter') if doubles else ('back',)
                            bp.render(str(out/key),layers,delta,512,views,False,6.1)
                            for obj in list(bp.bpy.context.scene.objects):
                                if obj.type in ('LIGHT','CAMERA'):
                                    bp.bpy.data.objects.remove(obj,do_unlink=True)
