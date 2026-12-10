"""ROUGH AUTO-FIT PREVIEW of a raw Meshy body on the standard-v1 layered path.

Smoke-test data only, NOT the asset-cleanup deliverable: no hand modelling,
no retopology, no art acceptance. It exists to push real texture formats and
sizes (JPEG base colour, PNG normal and metallic-roughness) through the
layered importer and renderer before cleaned assets exist.

Steps: import the raw GLB, turn it to face -Z, scale its height to the
contract skeleton (head top Y=3.34, feet Y=0), centre X/Z, collapse-decimate
below 4,000 triangles (UVs kept), bind to the fixed contract armature with
Blender automatic weights (nearest-segment fallback for unweighted vertices),
limit to 4 influences, downscale the three maps to 1024 px and post-process
with the layered-fixture helpers (exact contract rest TRS, inverse binds,
jointOrder, embedded maps, static Flow/Boxing clips, aerobeatRig standard-v1).
No garments and no coverage groups beyond the fixture's region rules.

Blender 4.0.2 (pinned aarch64) on spark-a, never on pico. The fixture helper
script build-ghost-layered-fixture.py must sit next to this file:

  ssh spark-a 'cd /home/derrick/aerobeat-ghost-layered-77urm && ./run-blender.sh \
      --python build-ghost-meshy-autofit-preview.py -- meshy-autofit/out rig-contract.json \
      meshy-autofit/Avatar-Male-Avatar.glb'

Output: <out>/meshy-male-autofit.glb, preview.png, report.json.
"""
import bpy
import json
import math
import shutil
import struct
import sys
from pathlib import Path
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
SOURCE = Path(ARGS[2]).resolve()
TARGET_TRIS = 3800
MAP_SIZE = 1024
HEAD_TOP = 3.34

# Reuse the layered-fixture helpers: execute everything above its main section
# (reads OUT/CONTRACT from the same argv positions).
_fixture = Path(__file__).with_name('build-ghost-layered-fixture.py')
F = {'__file__': str(_fixture), '__name__': 'ghost_layered_fixture'}
exec(compile(_fixture.read_text().split('# ---------------------------------------------------------------- main')[0],
             str(_fixture), 'exec'), F)
OUT, TMP, CONTRACT, JOINT_ORDER = F['OUT'], F['TMP'], F['CONTRACT'], F['JOINT_ORDER']
activate, tri_count, read_glb = F['activate'], F['tri_count'], F['read_glb']


def mime(blob):
    if blob[:8] == b'\x89PNG\r\n\x1a\n':
        return 'image/png'
    if blob[:3] == b'\xff\xd8\xff':
        return 'image/jpeg'
    raise ValueError('unknown image format')


def image_size(blob):
    """PNG IHDR or JPEG SOFn dimensions as [w, h]."""
    if mime(blob) == 'image/png':
        return list(struct.unpack('>II', blob[16:24]))
    i = 2
    while i < len(blob):
        marker, size = blob[i+1], struct.unpack('>H', blob[i+2:i+4])[0]
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            h, w = struct.unpack('>HH', blob[i+5:i+9])
            return [w, h]
        i += 2+size
    raise ValueError('no JPEG SOF')


def write_glb(path, doc, data, images):
    """Fixture write_glb with the image MIME type sniffed (JPEG or PNG)."""
    binary, views = bytearray(), []
    def add(blob):
        binary.extend(b'\0'*((-len(binary)) % 4))
        views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(blob)})
        binary.extend(blob)
        return len(views)-1
    for i, a in enumerate(doc['accessors']):
        a['bufferView'] = add(data[i])
        a.pop('byteOffset', None)
    doc['images'] = [{'name': n, 'mimeType': mime(b), 'bufferView': add(b)} for n, b in images]
    binary.extend(b'\0'*((-len(binary)) % 4))
    doc['bufferViews'] = views
    doc['buffers'] = [{'byteLength': len(binary)}]
    js = json.dumps(doc, separators=(',', ':'), sort_keys=True).encode()
    js += b' '*((-len(js)) % 4)
    body = struct.pack('<I4s', len(js), b'JSON')+js+struct.pack('<I4s', len(binary), b'BIN\x00')+bytes(binary)
    Path(path).write_bytes(struct.pack('<4sII', b'glTF', 2, 12+len(body))+body)


F['write_glb'] = write_glb
F['png_size'] = image_size


# ---------------------------------------------------------------- textures: source maps -> 1024 px
def source_maps():
    doc, binary = read_glb(SOURCE)
    m = doc['materials'][0]
    refs = {'baseColor': m['pbrMetallicRoughness']['baseColorTexture'], 'normal': m['normalTexture'],
            'metallicRoughness': m['pbrMetallicRoughness']['metallicRoughnessTexture']}
    maps, info = {}, {}
    for key, ref in refs.items():
        img = doc['images'][doc['textures'][ref['index']]['source']]
        v = doc['bufferViews'][img['bufferView']]
        blob = binary[v.get('byteOffset', 0):v.get('byteOffset', 0)+v['byteLength']]
        assert mime(blob) == img['mimeType'], key
        ext = '.jpg' if img['mimeType'] == 'image/jpeg' else '.png'
        src, dst = TMP / f'src-{key}{ext}', TMP / f'meshy-{key}{ext}'
        src.write_bytes(blob)
        im = bpy.data.images.load(str(src))
        if key != 'baseColor':
            im.colorspace_settings.name = 'Non-Color'
        im.scale(MAP_SIZE, MAP_SIZE)
        im.filepath_raw = str(dst)
        im.file_format = 'JPEG' if ext == '.jpg' else 'PNG'
        try:
            im.save(quality=90)
        except TypeError:
            im.save()
        bpy.data.images.remove(im)
        out = dst.read_bytes()
        assert mime(out) == img['mimeType'] and image_size(out) == [MAP_SIZE, MAP_SIZE], (key, image_size(out))
        maps[key] = out
        info[key] = {'mimeType': img['mimeType'], 'source': image_size(blob), 'sourceBytes': len(blob),
                     'output': image_size(out), 'outputBytes': len(out)}
    return maps, info


# ---------------------------------------------------------------- body
def import_body():
    bpy.ops.import_scene.gltf(filepath=str(SOURCE))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    assert len(meshes) == 1, meshes
    obj = meshes[0]
    for o in list(bpy.context.scene.objects):
        if o is not obj:
            bpy.data.objects.remove(o)
    obj.parent = None
    me = obj.data
    if me.has_custom_normals:
        activate(obj)
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    info = {'sourceTriangles': tri_count(obj), 'sourceVertices': len(me.vertices)}
    # Blender (x,y,z) holds glTF (x,-z,y): return to glTF axes (fixture convention
    # "glTF == Blender coords"), then turn 180 deg about +Y so the +Z face looks -Z.
    to_gltf = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    turn = Matrix.Rotation(math.pi, 4, 'Y')
    me.transform(turn @ to_gltf @ obj.matrix_world)
    obj.matrix_world = Matrix.Identity(4)
    toes = [v.co for v in me.vertices]
    lo = Vector([min(c[k] for c in toes) for k in range(3)])
    hi = Vector([max(c[k] for c in toes) for k in range(3)])
    h = hi.y-lo.y
    feet = [c for c in toes if c.y < lo.y+.04*h]
    ankle = [c for c in toes if lo.y+.08*h < c.y < lo.y+.12*h]
    info['toeMinusAnkleZAfterTurn'] = min(c.z for c in feet)-sum(c.z for c in ankle)/len(ankle)
    assert info['toeMinusAnkleZAfterTurn'] < -.05, 'toes must point -Z after the turn'
    s = HEAD_TOP/h
    me.transform(Matrix.Translation((0, 0, 0)) @ Matrix.Scale(s, 4))
    me.transform(Matrix.Translation((-(lo.x+hi.x)/2*s, -lo.y*s, -(lo.z+hi.z)/2*s)))
    info['scale'] = s
    info['sourceExtent'] = [round(x, 4) for x in (hi-lo)]
    activate(obj)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.object.mode_set(mode='OBJECT')
    info['weldedVertices'] = len(me.vertices)
    for target in (TARGET_TRIS, TARGET_TRIS*.9, TARGET_TRIS*.8):
        n = tri_count(obj)
        if n < 4000:
            break
        mod = obj.modifiers.new('budget', 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = target/n
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    for f in me.polygons:
        f.use_smooth = True
    info['triangles'] = tri_count(obj)
    info['vertices'] = len(me.vertices)
    info['uvLayers'] = [u.name for u in me.uv_layers]
    assert info['triangles'] < 4000 and len(me.uv_layers) == 1, info
    cos = [v.co for v in me.vertices]
    info['fittedBounds'] = [[round(min(c[k] for c in cos), 4) for k in range(3)], [round(max(c[k] for c in cos), 4) for k in range(3)]]
    arm = [c for c in cos if abs(c.x) > .9]
    info['armCentreY'] = round(sum(c.y for c in arm)/len(arm), 4) if arm else None
    return obj, info


def bind(obj, rig):
    """Automatic (heat) weights; nearest-contract-segment weights for any vertex heat left empty."""
    rig.data.bones['Root'].use_deform = False
    activate(obj)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    rig.data.bones['Root'].use_deform = True
    obj.matrix_parent_inverse.identity()
    for n in JOINT_ORDER:
        if n not in obj.vertex_groups:
            obj.vertex_groups.new(name=n)
    groups = {g.index: g.name for g in obj.vertex_groups}
    fallback = 0
    for v in obj.data.vertices:
        if sum(g.weight for g in v.groups if groups.get(g.group) in JOINT_ORDER) <= 1e-6:
            fallback += 1
            for n, wt in F['vertex_weights'](v.co):
                obj.vertex_groups[n].add([v.index], wt, 'REPLACE')
    activate(obj)
    bpy.ops.object.vertex_group_clean(group_select_mode='ALL', limit=1e-4)
    bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    used = sorted({groups[g.group] for v in obj.data.vertices for g in v.groups if g.weight > 0}, key=JOINT_ORDER.index)
    mods = [m for m in obj.modifiers if m.type == 'ARMATURE']
    assert len(mods) == 1 and mods[0].object == rig
    return {'heatFallbackVertices': fallback, 'weightedJoints': used}


# ---------------------------------------------------------------- main
bpy.ops.wm.read_factory_settings(use_empty=True)
maps, map_info = source_maps()
F['TEX']['base'] = maps
body, body_info = import_body()
rig = F['build_armature']()
bind_info = bind(body, rig)
activate(body)
rig.select_set(True)
raw = TMP / 'meshy-raw.glb'
opts = dict(filepath=str(raw), export_format='GLB', use_selection=True, export_yup=False, export_apply=False,
            export_animations=False, export_skins=True, export_materials='EXPORT', export_texcoords=True,
            export_normals=True, export_tangents=False, export_colors=False, export_attributes=False,
            export_all_influences=False, export_def_bones=False, export_morph=False, export_extras=False,
            export_cameras=False, export_lights=False, export_rest_position_armature=True,
            export_image_format='NONE')
props = bpy.ops.export_scene.gltf.get_rna_type().properties
bpy.ops.export_scene.gltf(**{k: v for k, v in opts.items() if k in props})
glb = OUT / 'meshy-male-autofit.glb'
report = {'label': 'ROUGH AUTO-FIT PREVIEW - not cleaned art', 'blender': bpy.app.version_string,
          'contract': CONTRACT['schema'], 'source': str(SOURCE), 'body': body_info, 'bind': bind_info, 'maps': map_info}
report['postprocess'] = F['postprocess'](raw, glb, 'base', lambda used: list(JOINT_ORDER))
report['validate'] = F['validate'](glb, 'base')
report['reimport'] = F['reimport'](glb)
F['preview']([glb], OUT / 'preview.png')
shutil.rmtree(TMP)
report['ok'] = not report['validate']['errors'] and report['reimport']['meshes'] == 1
(OUT / 'report.json').write_text(json.dumps(report, indent=1, sort_keys=True)+'\n')
print('AUTOFIT', json.dumps({k: v for k, v in report.items() if k != 'validate'}, sort_keys=True))
print('AUTOFIT validate', json.dumps({k: v for k, v in report['validate'].items() if k != 'jointNames'}, sort_keys=True), flush=True)
assert report['ok'], 'auto-fit preview validation failed'
