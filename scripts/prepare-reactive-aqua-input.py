"""Extract existing local genuine 6b55 fixture; no fetching or audio redistribution."""
import hashlib
import json
from pathlib import Path
import zipfile

root = Path(__file__).resolve().parents[1]
project = root.parent
source = project / 'aerobeat-bsgen-service/.tmp/typed-knee-priority-6b55-Hard'
archive = project / 'aerobeat-web-assembly/.tmp/6b55/m.zip'
out = root / '.tmp/reactive-aqua/input'
converted = json.loads((source / 'converted.json').read_text())
manifest = json.loads((source / 'audio-manifest.json').read_text())
# This retained fixture has no lead-in or gain change. Do not silently mix an
# edited timeline with original audio if a different retained fixture is supplied.
assert manifest['edits']['leadSeconds'] == 0
assert manifest['edits']['gainDb'] == 0
package = converted['packages'][0]
with zipfile.ZipFile(archive) as bundle:
    audio = bundle.read(converted['songFilename'])
assert 'sha256:' + hashlib.sha256(audio).hexdigest() == 'sha256:beb038528522b98dd48b8d8db456c5258093ac7047dec69590ed2010cf8835af'
out.mkdir(parents=True, exist_ok=True)
(out / 'song.ogg').write_bytes(audio)
(out / 'timing.json').write_text(json.dumps(package, indent=2) + '\n')
(out / 'analysis.json').write_text(json.dumps(converted['audioManifest']['musicalAnalysis'], indent=2) + '\n')
(out / 'fixture.json').write_text(json.dumps({'source': '6b55 Hard retained original audio + canonical converted chart', 'audioSha256': hashlib.sha256(audio).hexdigest(), 'localOnly': True, 'redistribution': False}, indent=2) + '\n')
print(out)
