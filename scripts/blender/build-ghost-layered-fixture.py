"""Synthetic layered/textured standard-v1 ghost fixture (test data, not art).

Builds base.glb (low-poly textured body, 31-joint standard rig, coverage groups,
static Flow/Boxing clips) plus shirt.glb, shorts.glb and shoes.glb (inflated
shells with their own skins and textures), validates them, re-imports them in
Blender and renders one Cycles-CPU front preview.

Blender 4.0.2 (pinned aarch64 build) on DGX Spark spark-a, never on pico:

  ssh spark-a 'cd /home/derrick/aerobeat-ghost-layered-77urm && ./run-blender.sh \
      --python build-ghost-layered-fixture.py -- out rig-contract.json'

run-blender.sh wraps the pinned Blender as:
  systemd-run --user --pipe --wait -p AllowedCPUs=0-7 -p MemoryMax=16G \
      -p MemorySwapMax=0 env LD_LIBRARY_PATH=... PYTHONPATH=... \
      BLENDER_SYSTEM_SCRIPTS=... BLENDER_SYSTEM_DATAFILES=... CUDA_VISIBLE_DEVICES= \
      blender-pinned/usr/bin/blender -b -t 4 --python-exit-code 1 --python <script> -- <out> <contract>

rig-contract.json is
.ghosts-runtime-candidate/design/ghosts/evidence/round6-standard-001/contract-005/rig-contract.json.
Output: <out>/{base,shirt,shorts,shoes}.glb, preview.png, report.json.
Deterministic: procedural geometry, Blender ops with fixed inputs, pure-Python PNGs.
"""
import bpy
import json
import math
import shutil
import struct
import sys
import zlib
from pathlib import Path
from mathutils import Vector

OUT, CONTRACT = sys.argv[sys.argv.index('--') + 1:][:2]
OUT = Path(OUT).resolve()
OUT.mkdir(parents=True, exist_ok=True)
TMP = OUT / '_tmp'
TMP.mkdir(exist_ok=True)
CONTRACT = json.loads(Path(CONTRACT).read_text())
JOINT_ORDER = CONTRACT['jointOrder']
BUDGET = {'base': 4000, 'shirt': 800, 'shorts': 600, 'shoes': 500}


# ---------------------------------------------------------------- rig (exact R6 recipe)
def bone_spec():
    rows = [('Root', None, (0, 0, 0), (0, .15, 0)), ('Hips', 'Root', (0, 1.58, 0), (0, 1.90, 0)),
            ('Spine', 'Hips', (0, 1.90, 0), (0, 2.18, 0)), ('Spine1', 'Spine', (0, 2.18, 0), (0, 2.52, 0)),
            ('Spine2', 'Spine1', (0, 2.52, 0), (0, 2.78, 0)), ('Neck', 'Spine2', (0, 2.78, 0), (0, 2.92, 0)),
            ('Head', 'Neck', (0, 3.00, 0), (0, 3.34, 0))]
    for side, s in [('Left', 1), ('Right', -1)]:
        p = lambda x, y=2.62, z=0: (s*x, y, z)
        rows += [(side+'Shoulder', 'Spine2', p(.10, 2.52), p(.34)), (side+'Arm', side+'Shoulder', p(.34), p(.61)),
                 (side+'ArmTwist', side+'Arm', p(.61), p(.88)), (side+'ForeArm', side+'ArmTwist', p(.88), p(1.15)),
                 (side+'ForeArmTwist', side+'ForeArm', p(1.15), p(1.42)), (side+'Wrist', side+'ForeArmTwist', p(1.42), p(1.50)),
                 (side+'Hand', side+'Wrist', p(1.50), p(1.68))]
    for side, s in [('Left', 1), ('Right', -1)]:
        rows += [(side+'UpLeg', 'Hips', (s*.20, 1.58, 0), (s*.20, .94, 0)), (side+'Leg', side+'UpLeg', (s*.20, .94, 0), (s*.20, .22, 0)),
                 (side+'Foot', side+'Leg', (s*.20, .22, 0), (s*.20, .10, -.24)), (side+'ToeBase', side+'Foot', (s*.20, .10, -.24), (s*.20, .10, -.40))]
    for side, s in [('Left', 1), ('Right', -1)]:
        rows.append((side+'Elbow', side+'ArmTwist', (s*.88, 2.62, 0), (s*1.15, 2.62, 0)))
    return rows


def activate(obj):
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def build_armature():
    data = bpy.data.armatures.new('GhostRig')
    rig = bpy.data.objects.new('GhostRig', data)
    bpy.context.collection.objects.link(rig)
    activate(rig)
    bpy.ops.object.mode_set(mode='EDIT')
    for name, parent, head, tail in bone_spec():
        b = data.edit_bones.new(name)
        b.head, b.tail = head, tail
        b.align_roll(Vector((0, 0, 1)))
        if parent:
            b.parent = data.edit_bones[parent]
        b.use_connect = False
        b.use_deform = True
    bpy.ops.object.mode_set(mode='OBJECT')
    assert sorted(b.name for b in data.bones) == sorted(JOINT_ORDER)
    return rig


# ---------------------------------------------------------------- weights
SPEC = {n: (p, Vector(a), Vector(b)) for n, p, a, b in bone_spec()}


def smooth(t):
    t = max(0., min(1., t))
    return t*t*(3-2*t)


def seg_dist(p, a, b):
    d = b-a
    t = max(0., min(1., (p-a).dot(d)/d.length_squared))
    return (p-(a+t*d)).length


SEGMENTS = []
for n, (_, a, b) in SPEC.items():
    if n == 'Root' or n.endswith(('ArmTwist', 'ForeArmTwist', 'Elbow')):
        continue
    if n.endswith('Arm') and not n.endswith('ForeArm'):
        b = Vector((math.copysign(.88, a.x), 2.62, 0))
    elif n.endswith('ForeArm'):
        b = Vector((math.copysign(1.42, a.x), 2.62, 0))
    SEGMENTS.append((n, a, b))


def vertex_weights(co):
    """Side-masked inverse-distance segment weights + R6 hinge refinement; top4."""
    x, y, z = co
    segs = [(n, a, b) for n, a, b in SEGMENTS
            if not (x > .03 and n.startswith('Right')) and not (x < -.03 and n.startswith('Left'))]
    nearest = sorted((seg_dist(co, a, b), n) for n, a, b in segs)[:4]
    w = {n: 1/max(.02, d)**6 for d, n in nearest}
    side, ax = ('Left' if x > 0 else 'Right'), abs(x)
    if ax > .34 and abs(y-2.62) < .30:
        names = [side+n for n in ['Arm', 'ArmTwist', 'ForeArm', 'ForeArmTwist', 'Elbow']]
        total = sum(w.pop(n, 0) for n in names)
        if total:
            upper = smooth((ax-.34)/.54)
            if ax <= .88:
                helper = smooth((ax-.74)/.14); proximal = 1-helper; distal = 0
            else:
                distal = smooth((ax-.88)/.14); helper = 1-distal; proximal = 0
            roll = smooth((ax-1.02)/.32)
            for n, f in zip(names, [proximal*(1-upper), proximal*upper, distal*(1-roll), distal*roll, helper]):
                w[n] = total*f
    elif y < 1.70:
        names = [side+'UpLeg', side+'Leg']
        total = sum(w.pop(n, 0) for n in names)
        if total:
            upper = smooth((y-.70)/.48)
            w[names[0]], w[names[1]] = total*upper, total*(1-upper)
    kept = sorted(((v, n) for n, v in w.items() if v > 1e-6), reverse=True)[:4]
    s = sum(v for v, _ in kept)
    return [(n, v/s) for v, n in kept]


def skin(obj, rig):
    obj.vertex_groups.clear()
    for n in JOINT_ORDER:
        obj.vertex_groups.new(name=n)
    for v in obj.data.vertices:
        for n, wt in vertex_weights(v.co):
            obj.vertex_groups[n].add([v.index], wt, 'REPLACE')
    obj.parent = rig
    obj.matrix_parent_inverse.identity()
    m = obj.modifiers.new('GhostSkin', 'ARMATURE')
    m.object = rig


# ---------------------------------------------------------------- coverage regions (glTF == Blender coords here)
def region(slot, p, m):
    x, y, z = p
    ax = abs(x)
    if slot == 'shirt':
        trunk = ax <= .40 and 1.86-m <= y <= 2.76+m
        upper_arm = .30 <= ax <= .78+m and abs(y-2.62) < .30
        return trunk or upper_arm
    if slot == 'shorts':
        return ax < .50 and 1.20-m <= y <= 1.90+m
    if slot == 'shoes':
        return y <= .25+m
    raise ValueError(slot)


COVER = {'shirt': 'torso', 'shorts': 'hips', 'shoes': 'feet'}


# ---------------------------------------------------------------- PNG textures (pure Python, deterministic)
def png(w, h, fn):
    raw = bytearray()
    for j in range(h):
        raw.append(0)
        for i in range(w):
            raw += bytes(max(0, min(255, int(round(c)))) for c in fn(i, j))
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind+data) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b''))


def normal_map(size, height, k):
    def fn(i, j):
        dx = (height(i+1, j)-height(i-1, j))*.5*k
        dy = (height(i, j+1)-height(i, j-1))*.5*k
        l = math.sqrt(dx*dx+dy*dy+1)
        return ((-dx/l*.5+.5)*255, (-dy/l*.5+.5)*255, (1/l*.5+.5)*255)
    return png(size, size, fn)


def textures(slot):
    if slot == 'base':
        s = 256
        def base(i, j):
            c = (222, 172, 138) if ((i//32)+(j//32)) % 2 else (196, 142, 110)
            if i % 32 < 2 or j % 32 < 2:
                c = (90, 60, 50)
            if 112 <= i < 144 and 112 <= j < 144:  # UV-centre marker
                c = (200, 40, 40)
            return c
        bump = lambda i, j: math.sin(i*2*math.pi/16)*math.sin(j*2*math.pi/16)
        mr = lambda i, j: (255, 150+40*(((i//32)+(j//32)) % 2), 0)
    elif slot == 'shirt':
        s = 128
        def base(i, j):
            return (240, 240, 245) if 48 <= j < 72 else (40, 84, 200) if (i//8) % 2 else (34, 72, 180)
        bump = lambda i, j: .5*((i % 4) < 2) + .5*((j % 4) < 2)
        mr = lambda i, j: (255, 230, 0)
    elif slot == 'shorts':
        s = 128
        def base(i, j):
            return (110, 110, 118) if i % 16 < 2 or j % 16 < 2 else (58, 58, 64)
        bump = lambda i, j: math.sin(i*2*math.pi/8)
        mr = lambda i, j: (255, 215, 0)
    else:
        s = 128
        def base(i, j):
            return (210, 30, 40) if 40 <= j < 64 else (245, 245, 245) if (i+j) % 32 else (200, 200, 200)
        bump = lambda i, j: (j % 16) < 8
        mr = lambda i, j: (255, 128, 0)
    return {'baseColor': png(s, s, base), 'normal': normal_map(s, bump, 1.2), 'metallicRoughness': png(s, s, mr)}


TEX = {slot: textures(slot) for slot in ('base', 'shirt', 'shorts', 'shoes')}


def material(obj, slot):
    path = TMP / f'{slot}-baseColor.png'
    path.write_bytes(TEX[slot]['baseColor'])
    mat = bpy.data.materials.new(f'ghost-{slot}')
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    img = nodes.new('ShaderNodeTexImage')
    img.image = bpy.data.images.load(str(path))
    mat.node_tree.links.new(img.outputs['Color'], nodes['Principled BSDF'].inputs['Base Color'])
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for f in obj.data.polygons:
        f.use_smooth = True


def uv_unwrap(obj):
    activate(obj)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.02)
    bpy.ops.object.mode_set(mode='OBJECT')


def tri_count(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


def decimate(obj, target):
    n = tri_count(obj)
    if n > target:
        activate(obj)
        mod = obj.modifiers.new('budget', 'DECIMATE')
        mod.ratio = target/n
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)


# ---------------------------------------------------------------- body
def build_body():
    points, edges, radii = [], [], []
    def node(co, radius, parent=None):
        i = len(points); points.append(co); radii.append(radius)
        if parent is not None:
            edges.append((parent, i))
        return i
    hips = node((0, 1.58, 0), (.29, .21)); waist = node((0, 1.92, 0), (.225, .155), hips)
    chest = node((0, 2.25, 0), (.36, .21), waist); shoulders = node((0, 2.59, 0), (.27, .16), chest)
    neck = node((0, 2.84, 0), (.085, .095), shoulders); jaw = node((0, 2.98, -.015), (.15, .15), neck)
    head = node((0, 3.19, 0), (.215, .19), jaw); node((0, 3.40, .015), (.12, .12), head)
    for s in [-1, 1]:
        arm = node((s*.42, 2.62, 0), (.155, .155), shoulders); arm = node((s*.66, 2.62, 0), (.135, .14), arm)
        arm = node((s*.88, 2.62, 0), (.10, .105), arm); arm = node((s*1.10, 2.62, 0), (.115, .10), arm)
        arm = node((s*1.40, 2.62, 0), (.067, .067), arm); palm = node((s*1.53, 2.62, 0), (.11, .085), arm)
        node((s*1.70, 2.62, 0), (.105, .08), palm)
        leg = node((s*.20, 1.46, 0), (.17, .18), hips); leg = node((s*.20, 1.22, 0), (.17, .19), leg)
        leg = node((s*.20, .94, 0), (.105, .115), leg); leg = node((s*.20, .59, .025), (.125, .145), leg)
        leg = node((s*.20, .22, 0), (.07, .075), leg); leg = node((s*.20, .10, .025), (.08, .09), leg)
        leg = node((s*.20, .09, -.24), (.09, .07), leg); node((s*.20, .08, -.40), (.075, .055), leg)
    data = bpy.data.meshes.new('ghost-base')
    data.from_pydata(points, edges, [])
    obj = bpy.data.objects.new('ghost-base', data)
    bpy.context.collection.objects.link(obj)
    activate(obj)
    mod = obj.modifiers.new('cage', 'SKIN')
    mod.branch_smoothing = .6
    bpy.context.view_layer.update()
    for v, r in zip(obj.data.skin_vertices[0].data, radii):
        v.radius = r
    obj.data.skin_vertices[0].data[0].use_root = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mod = obj.modifiers.new('sub', 'SUBSURF')
    mod.levels = 1
    bpy.ops.object.modifier_apply(modifier=mod.name)
    floor = min(v.co.y for v in obj.data.vertices)
    for v in obj.data.vertices:
        v.co.y -= floor
    decimate(obj, 3200)
    return obj


def build_garment(base, slot, offset, target):
    obj = base.copy()
    obj.data = base.data.copy()
    obj.name = obj.data.name = f'ghost-{slot}'
    bpy.context.collection.objects.link(obj)
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    dead = [f for f in bm.faces if not region(slot, f.calc_center_median(), .06)]
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    bm.to_mesh(obj.data)
    bm.free()
    decimate(obj, target)
    obj.data.update()
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal*offset
    bm.to_mesh(obj.data)
    bm.free()
    return obj


# ---------------------------------------------------------------- GLB post-processing (pure Python)
COMP = {5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f'}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    blob = Path(path).read_bytes()
    magic, version, length = struct.unpack_from('<4sII', blob)
    assert magic == b'glTF' and version == 2 and length == len(blob)
    chunks, off = {}, 12
    while off < length:
        size, kind = struct.unpack_from('<I4s', blob, off)
        chunks[kind] = blob[off+8:off+8+size]
        off += 8+size
    return json.loads(chunks[b'JSON']), chunks.get(b'BIN\x00', b'')


def acc_values(doc, binary, i):
    a = doc['accessors'][i]
    v = doc['bufferViews'][a['bufferView']]
    fmt = COMP[a['componentType']]*NCOMP[a['type']]
    elem = struct.calcsize('<'+fmt)
    stride = v.get('byteStride', elem)
    start = v.get('byteOffset', 0)+a.get('byteOffset', 0)
    return [struct.unpack_from('<'+fmt, binary, start+k*stride) for k in range(a['count'])]


def acc_bytes(a, rows):
    fmt = '<'+COMP[a['componentType']]*NCOMP[a['type']]
    return b''.join(struct.pack(fmt, *r) for r in rows)


def write_glb(path, doc, data, images):
    """Repack every accessor tightly into its own view plus PNG image views."""
    binary, views = bytearray(), []
    def add(blob):
        binary.extend(b'\0'*((-len(binary)) % 4))
        views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(blob)})
        binary.extend(blob)
        return len(views)-1
    for i, a in enumerate(doc['accessors']):
        a['bufferView'] = add(data[i])
        a.pop('byteOffset', None)
    doc['images'] = [{'name': n, 'mimeType': 'image/jpeg' if b[:3] == b'\xff\xd8\xff' else 'image/png', 'bufferView': add(b)} for n, b in images]
    binary.extend(b'\0'*((-len(binary)) % 4))
    doc['bufferViews'] = views
    doc['buffers'] = [{'byteLength': len(binary)}]
    js = json.dumps(doc, separators=(',', ':'), sort_keys=True).encode()
    js += b' '*((-len(js)) % 4)
    body = struct.pack('<I4s', len(js), b'JSON')+js+struct.pack('<I4s', len(binary), b'BIN\x00')+bytes(binary)
    Path(path).write_bytes(struct.pack('<4sII', b'glTF', 2, 12+len(body))+body)


def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return (aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz)


def qinv(q):
    return (-q[0], -q[1], -q[2], q[3])


def qrot(q, v):
    return qmul(qmul(q, (*v, 0.)), qinv(q))[:3]


def qnorm(q):
    l = math.sqrt(sum(c*c for c in q))
    return tuple(c/l for c in q)


def q_between(u, v):
    u = [c/math.sqrt(sum(x*x for x in u)) for c in u]
    v = [c/math.sqrt(sum(x*x for x in v)) for c in v]
    c = (u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0])
    return qnorm((*c, 1+sum(a*b for a, b in zip(u, v))))


def q_axis(axis, deg):
    h = math.radians(deg)/2
    return (axis[0]*math.sin(h), axis[1]*math.sin(h), axis[2]*math.sin(h), math.cos(h))


def node_world(doc):
    """World (rotation quaternion, translation) per node, double precision."""
    parents = {c: i for i, n in enumerate(doc['nodes']) for c in n.get('children', [])}
    cache = {}
    def world(i):
        if i not in cache:
            n = doc['nodes'][i]
            q, t = tuple(n.get('rotation', (0, 0, 0, 1))), tuple(n.get('translation', (0, 0, 0)))
            if i in parents:
                pq, pt = world(parents[i])
                q, t = qmul(pq, q), tuple(a+b for a, b in zip(pt, qrot(pq, t)))
            cache[i] = (q, t)
        return cache[i]
    return world, parents


def mat_rt(q, t):
    x, y, z, w = q
    r = [[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]
    return r, t


def inverse_bind(q, t):
    """Column-major glTF inverse of a rigid [R|t]: [R^T | -R^T t]."""
    r, t = mat_rt(q, t)
    it = [-sum(r[k][row]*t[k] for k in range(3)) for row in range(3)]
    return (r[0][0], r[0][1], r[0][2], 0, r[1][0], r[1][1], r[1][2], 0,
            r[2][0], r[2][1], r[2][2], 0, it[0], it[1], it[2], 1)


def static_clips(doc):
    """Single-key rotation-only Flow/Boxing (art pose for importer tests)."""
    world, _ = node_world(doc)
    by_name = {n.get('name'): i for i, n in enumerate(doc['nodes'])}
    clips = {}
    for clip, (down, fwd, fore_dir) in {'Flow': (50, 25, (.55, -.25, -.80)), 'Boxing': (70, 35, (-.30, .75, -.60))}.items():
        rot = {}
        for side, s in [('Left', 1), ('Right', -1)]:
            arm, fore = by_name[side+'Arm'], by_name[side+'ForeArm']
            r = qmul(q_axis((0, 1, 0), s*fwd), q_axis((0, 0, 1), -s*down))
            parent_q = world(by_name[side+'Shoulder'])[0]
            rot[arm] = qnorm(qmul(qinv(parent_q), qmul(r, world(arm)[0])))
            upper_dir = qrot(r, (s, 0, 0))
            r2 = qmul(q_between(upper_dir, (s*fore_dir[0], fore_dir[1], fore_dir[2])), r)
            twist_q = qmul(r, world(by_name[side+'ArmTwist'])[0])
            rot[fore] = qnorm(qmul(qinv(twist_q), qmul(r2, world(fore)[0])))
        clips[clip] = rot
    return clips


def postprocess(src, dst, slot, joint_names_out):
    doc, binary = read_glb(src)
    data = []
    for i, a in enumerate(doc['accessors']):
        data.append(acc_bytes(a, acc_values(doc, binary, i)))
    for k in ('images', 'textures', 'samplers', 'extensionsUsed', 'extensionsRequired', 'animations'):
        doc.pop(k, None)
    # Joint rest TRS is the contract verbatim (unit quaternion, unit scale);
    # the exporter's float noise is measured and then replaced.
    contract = {b['name']: b for b in CONTRACT['bones']}
    trs_delta = 0.
    for n in doc['nodes']:
        b = contract.get(n.get('name'))
        if b is None:
            continue
        t0, q0, s0 = n.get('translation', [0, 0, 0]), n.get('rotation', [0, 0, 0, 1]), n.get('scale', [1, 1, 1])
        q1 = list(qnorm(b['restLocalRotation']))
        trs_delta = max(trs_delta, max(abs(x-y) for x, y in zip(t0, b['restLocalTranslation'])),
                        min(max(abs(x-y) for x, y in zip(q0, q1)), max(abs(x+y) for x, y in zip(q0, q1))),
                        max(abs(x-1) for x in s0))
        n.pop('scale', None)
        n['translation'] = [float(x) for x in b['restLocalTranslation']]
        n['rotation'] = q1
        if not any(n['translation']):
            del n['translation']
        if q1 == [0.0, 0.0, 0.0, 1.0]:
            del n['rotation']
    for n in doc['nodes']:
        if 'mesh' in n or n.get('name') == 'GhostRig':
            assert not any(k in n for k in ('translation', 'rotation', 'scale', 'matrix')) or n.get('scale', [1, 1, 1]) == [1, 1, 1], n
    world, parents = node_world(doc)
    skin = doc['skins'][0]
    prim = doc['meshes'][0]['primitives'][0]
    old_joints = skin['joints']
    old_names = [doc['nodes'][j]['name'] for j in old_joints]
    old_ibm = acc_values(doc, binary, skin['inverseBindMatrices'])
    j_acc, w_acc = prim['attributes']['JOINTS_0'], prim['attributes']['WEIGHTS_0']
    jrows, wrows = acc_values(doc, binary, j_acc), acc_values(doc, binary, w_acc)
    used = sorted({old_names[j] for jr, wr in zip(jrows, wrows) for j, w in zip(jr, wr) if w > 0},
                  key=JOINT_ORDER.index)
    names = joint_names_out(used)
    by_name = {n.get('name'): i for i, n in enumerate(doc['nodes'])}
    new_index = {n: k for k, n in enumerate(names)}
    remapped = [tuple(new_index[old_names[j]] if w > 0 else 0 for j, w in zip(jr, wr)) for jr, wr in zip(jrows, wrows)]
    doc['accessors'][j_acc]['componentType'] = 5121
    doc['accessors'][j_acc].pop('normalized', None)
    data[j_acc] = acc_bytes(doc['accessors'][j_acc], remapped)
    data[w_acc] = acc_bytes(doc['accessors'][w_acc], [tuple(x/sum(r) for x in r) for r in wrows])
    skin['joints'] = [by_name[n] for n in names]
    ibm = [inverse_bind(*world(j)) for j in skin['joints']]
    old_by_name = dict(zip(old_names, old_ibm))
    ibm_delta = max(abs(a-b) for n, m in zip(names, ibm) for a, b in zip(m, old_by_name[n]))
    ia = doc['accessors'][skin['inverseBindMatrices']]
    ia['count'] = len(ibm)
    data[skin['inverseBindMatrices']] = acc_bytes(ia, ibm)
    # Material with three embedded PNG maps.
    doc['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
    doc['textures'] = [{'sampler': 0, 'source': k} for k in range(3)]
    doc['materials'] = [{'name': f'ghost-{slot}', 'pbrMetallicRoughness': {
        'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 2},
        'metallicFactor': 1.0, 'roughnessFactor': 1.0}, 'normalTexture': {'index': 1, 'scale': 1.0}}]
    prim['material'] = 0
    images = [(f'{slot}-{k}', TEX[slot][k]) for k in ('baseColor', 'normal', 'metallicRoughness')]
    extras = {'aerobeatRig': 'standard-v1'}
    doc['meshes'][0].pop('extras', None)
    if slot == 'base':
        positions = acc_values(doc, binary, prim['attributes']['POSITION'])
        idx = [r[0] for r in acc_values(doc, binary, prim['indices'])]
        groups = {}
        for g_slot, group in COVER.items():
            tris = [t for t in range(len(idx)//3)
                    if region(g_slot, [sum(positions[idx[3*t+k]][c] for k in range(3))/3 for c in range(3)], 0)]
            a = {'componentType': 5123 if len(idx)//3 < 65536 else 5125, 'count': len(tris), 'type': 'SCALAR', 'name': f'coverage-{group}'}
            doc['accessors'].append(a); data.append(acc_bytes(a, [(t,) for t in tris]))
            groups[group] = len(doc['accessors'])-1
        doc['meshes'][0]['extras'] = {'aerobeatCoverage': groups}
        times = {'componentType': 5126, 'count': 1, 'type': 'SCALAR', 'min': [0.0], 'max': [0.0], 'name': 'clip-time'}
        doc['accessors'].append(times); data.append(acc_bytes(times, [(0.0,)]))
        t_acc = len(doc['accessors'])-1
        doc['animations'] = []
        for clip, rot in static_clips(doc).items():
            anim = {'name': clip, 'channels': [], 'samplers': []}
            for node, q in sorted(rot.items()):
                a = {'componentType': 5126, 'count': 1, 'type': 'VEC4'}
                doc['accessors'].append(a); data.append(acc_bytes(a, [q]))
                anim['samplers'].append({'input': t_acc, 'output': len(doc['accessors'])-1, 'interpolation': 'STEP'})
                anim['channels'].append({'sampler': len(anim['samplers'])-1, 'target': {'node': node, 'path': 'rotation'}})
            doc['animations'].append(anim)
    else:
        extras['aerobeatGarment'] = {'slot': slot, 'covers': [COVER[slot]]}
    doc['asset']['extras'] = extras
    write_glb(dst, doc, data, images)
    return {'exporterIbmMaxDelta': ibm_delta, 'exporterRestTrsMaxDelta': trs_delta}


# ---------------------------------------------------------------- validation (pure Python on final bytes)
def png_size(blob):
    assert blob[:8] == b'\x89PNG\r\n\x1a\n'
    return list(struct.unpack('>II', blob[16:24]))


def validate(path, slot):
    doc, binary = read_glb(path)
    errors = []
    nodes, skin = doc['nodes'], doc['skins'][0]
    prim = doc['meshes'][0]['primitives'][0]
    assert len(doc['meshes']) == 1 and len(doc['meshes'][0]['primitives']) == 1 and len(doc['skins']) == 1
    attrs = sorted(prim['attributes'])
    if attrs != ['JOINTS_0', 'NORMAL', 'POSITION', 'TEXCOORD_0', 'WEIGHTS_0']:
        errors.append(f'attributes {attrs}')
    tris = doc['accessors'][prim['indices']]['count']//3
    if tris >= BUDGET[slot]:
        errors.append(f'triangle budget {tris}')
    names = [nodes[j]['name'] for j in skin['joints']]
    by_name = {n.get('name'): n for n in nodes}
    trs_err = 0.
    for b in CONTRACT['bones']:
        n = by_name.get(b['name'])
        if n is None:
            errors.append('missing node '+b['name']); continue
        t, q = n.get('translation', [0, 0, 0]), n.get('rotation', [0, 0, 0, 1])
        s = n.get('scale', [1, 1, 1])
        e = max(max(abs(x-y) for x, y in zip(t, b['restLocalTranslation'])),
                min(max(abs(x-y) for x, y in zip(q, b['restLocalRotation'])), max(abs(x+y) for x, y in zip(q, b['restLocalRotation']))),
                max(abs(x-1) for x in s))
        trs_err = max(trs_err, e)
        if e > 1e-5:
            errors.append(f'rest TRS {b["name"]} {e}')
    parents = {c: i for i, n in enumerate(nodes) for c in n.get('children', [])}
    for b in CONTRACT['bones']:
        i = nodes.index(by_name[b['name']])
        actual = nodes[parents[i]].get('name') if i in parents else None
        if b['parent'] is not None and actual != b['parent']:
            errors.append('parent '+b['name'])
    world, _ = node_world(doc)
    ibm = acc_values(doc, binary, skin['inverseBindMatrices'])
    contract_ibm = {b['name']: b['inverseBind'] for b in CONTRACT['bones']}
    bind_err = max(max(abs(a-b) for a, b in zip(m, contract_ibm[n])) for n, m in zip(names, ibm))
    mesh_node = [i for i, n in enumerate(nodes) if 'mesh' in n]
    q, t = world(mesh_node[0])
    if max(abs(c) for c in (*q[:3], *t)) > 1e-6:
        errors.append('mesh world not identity')
    w = acc_values(doc, binary, prim['attributes']['WEIGHTS_0'])
    j = acc_values(doc, binary, prim['attributes']['JOINTS_0'])
    wsum = max(abs(sum(r)-1) for r in w)
    if wsum > 1e-5 or any(x >= len(names) for r in j for x in r):
        errors.append(f'weights {wsum}')
    nrm = max(abs(math.sqrt(sum(c*c for c in r))-1) for r in acc_values(doc, binary, prim['attributes']['NORMAL']))
    used = sorted({names[x] for r, rw in zip(j, w) for x, y in zip(r, rw) if y > 0}, key=JOINT_ORDER.index)
    tex = {}
    m = doc['materials'][prim['material']]
    for key, ref in [('baseColor', m['pbrMetallicRoughness']['baseColorTexture']), ('normal', m['normalTexture']),
                     ('metallicRoughness', m['pbrMetallicRoughness']['metallicRoughnessTexture'])]:
        v = doc['bufferViews'][doc['images'][doc['textures'][ref['index']]['source']]['bufferView']]
        tex[key] = png_size(binary[v['byteOffset']:v['byteOffset']+v['byteLength']])
    out = {'triangles': tris, 'vertices': doc['accessors'][prim['attributes']['POSITION']]['count'],
           'jointNames': names, 'jointCount': len(names), 'usedJoints': len(used),
           'jointOrderMatchesContract': names == JOINT_ORDER, 'maxWeightSumError': wsum,
           'maxNormalLengthError': nrm, 'maxRestTrsError': trs_err, 'maxInverseBindVsContract': bind_err,
           'textures': tex, 'assetExtras': doc['asset'].get('extras'), 'bytes': Path(path).stat().st_size}
    if slot == 'base':
        cov = doc['meshes'][0]['extras']['aerobeatCoverage']
        out['coverage'] = {g: doc['accessors'][a]['count'] for g, a in cov.items()}
        out['animations'] = {a['name']: len(a['channels']) for a in doc.get('animations', [])}
        if out['animations'] != {'Flow': 4, 'Boxing': 4}:
            errors.append('animations')
    out['errors'] = errors
    return out


def reimport(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    # The importer adds a bone-shape mesh (not linked to the scene) and drops unused bones.
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
    arms = [o for o in bpy.data.objects if o.type == 'ARMATURE']
    return {'meshes': len(meshes), 'armatures': len(arms), 'bones': len(arms[0].data.bones) if arms else 0,
            'polygons': sum(len(o.data.polygons) for o in meshes), 'images': len(bpy.data.images),
            'actions': sorted(a.name for a in bpy.data.actions)}


def preview(paths, png_path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for p in paths:
        bpy.ops.import_scene.gltf(filepath=str(p))
    for o in bpy.data.objects:
        if o.type == 'ARMATURE':
            if o.animation_data:
                o.animation_data.action = None
            for pb in o.pose.bones:
                pb.matrix_basis.identity()
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.threads_mode = 'FIXED'
    scene.render.threads = 4
    scene.render.resolution_x = scene.render.resolution_y = 640
    scene.render.image_settings.file_format = 'PNG'
    scene.view_settings.view_transform = 'Standard'
    scene.world = bpy.data.worlds.new('w')
    scene.world.color = (.55, .55, .58)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3
    scene.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(-60), 0, math.radians(20))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 3.9
    # glTF +Y up/-Z front imports as Blender +Z up/+Y front.
    cam.location = (0, 8, 1.72)
    cam.rotation_euler = (math.radians(90), 0, math.radians(180))
    scene.render.filepath = str(png_path)
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------- main
bpy.ops.wm.read_factory_settings(use_empty=True)
rig = build_armature()
base = build_body()
garments = {'shirt': build_garment(base, 'shirt', .03, 700), 'shorts': build_garment(base, 'shorts', .035, 520),
            'shoes': build_garment(base, 'shoes', .03, 440)}
objects = {'base': base, **garments}
for slot, obj in objects.items():
    uv_unwrap(obj)
    material(obj, slot)
    skin(obj, rig)

# Joint order per GLB: base = contract jointOrder; shirt = only used joints, reversed
# (name-remap test); shorts = all 31 sorted by name; shoes = used joints, contract order.
ORDER = {'base': lambda used: list(JOINT_ORDER), 'shirt': lambda used: list(reversed(used)),
         'shorts': lambda used: sorted(JOINT_ORDER), 'shoes': lambda used: list(used)}
report = {'blender': bpy.app.version_string, 'contract': CONTRACT['schema'], 'files': {}}
for slot, obj in objects.items():
    activate(obj)
    rig.select_set(True)
    raw = TMP / f'{slot}-raw.glb'
    opts = dict(filepath=str(raw), export_format='GLB', use_selection=True, export_yup=False, export_apply=False,
                export_animations=False, export_skins=True, export_materials='EXPORT', export_texcoords=True,
                export_normals=True, export_tangents=False, export_colors=False, export_attributes=False,
                export_all_influences=False, export_def_bones=False, export_morph=False, export_extras=False,
                export_cameras=False, export_lights=False, export_rest_position_armature=True)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    bpy.ops.export_scene.gltf(**{k: v for k, v in opts.items() if k in props})
    report['files'][slot] = postprocess(raw, OUT / f'{slot}.glb', slot, ORDER[slot])

for slot in objects:
    report['files'][slot].update(validate(OUT / f'{slot}.glb', slot))
for slot in objects:
    report['files'][slot]['reimport'] = reimport(OUT / f'{slot}.glb')
preview([OUT / f'{s}.glb' for s in objects], OUT / 'preview.png')
shutil.rmtree(TMP)
report['totalGlbBytes'] = sum(f['bytes'] for f in report['files'].values())
report['ok'] = all(not f['errors'] and f['reimport']['meshes'] == 1 and f['reimport']['bones'] >= f['usedJoints']
                   for f in report['files'].values()) and report['totalGlbBytes'] < 2*2**20
(OUT / 'report.json').write_text(json.dumps(report, indent=1, sort_keys=True)+'\n')
for slot, f in report['files'].items():
    print('FIXTURE', slot, json.dumps({k: v for k, v in f.items() if k not in ('jointNames',)}, sort_keys=True))
    print('FIXTURE', slot, 'joints', f['jointNames'])
print('FIXTURE ok', report['ok'], 'totalGlbBytes', report['totalGlbBytes'], flush=True)
assert report['ok'], 'fixture validation failed'
