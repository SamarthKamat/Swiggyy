#!/usr/bin/env python3
"""Bake the guided-demo narration into the site.

Input : the walkthrough video's voice-over (../video/walkthrough/vo/*.wav + manifest.json, Kokoro TTS, voice af_heart)
        and its beat timing (../video/walkthrough/script.json: lead/tail silence per beat).
Output: src/assets/tour/narration.webm  one Opus file holding every line, back to back
        src/tour/narration.json         per beat: lead, tail and per line: caption, offset in the file, duration, pause

The site decodes the file once with Web Audio and plays each line from its offset, so pausing the demo is exact.
Run: python3 scripts/bake_tour_audio.py   (needs ffmpeg with libopus)
"""
import json, os, subprocess, tempfile, wave

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
WT = os.path.join(SITE, '..', 'video', 'walkthrough')
GAP = 0.12          # silence between lines inside the file (keeps codec bleed out of the next line)
RATE = 24000

man = json.load(open(os.path.join(WT, 'vo', 'manifest.json')))
script = json.load(open(os.path.join(WT, 'script.json')))
timing = {s['id']: (s.get('lead', 0.4), s.get('tail', 0.3)) for s in script['segments']}

pcm = bytearray(); t = 0.0; out = []
silence = b'\x00\x00' * int(GAP * RATE)
for seg in man['segments']:
    lead, tail = timing.get(seg['id'], (0.4, 0.3))
    lines = []
    for c in seg['chunks']:
        w = wave.open(os.path.join(WT, 'vo', c['file']))
        assert w.getframerate() == RATE and w.getnchannels() == 1 and w.getsampwidth() == 2, c['file']
        frames = w.readframes(w.getnframes()); dur = w.getnframes() / RATE
        lines.append({'cap': c['cap'], 'at': round(t, 3), 'dur': round(dur, 3), 'pause': c.get('pause', 0.3)})
        pcm += frames + silence; t += dur + GAP
    out.append({'id': seg['id'], 'lead': lead, 'tail': tail, 'lines': lines})

with tempfile.TemporaryDirectory() as td:
    wav = os.path.join(td, 'all.wav')
    with wave.open(wav, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(bytes(pcm))
    dst = os.path.join(SITE, 'src', 'assets', 'tour', 'narration.webm')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libopus', '-b:a', '24k', '-vbr', 'on',
                    '-application', 'audio', '-ac', '1', dst], check=True)

json.dump({'voice': man.get('voice'), 'total': round(t, 3), 'beats': out},
          open(os.path.join(SITE, 'src', 'tour', 'narration.json'), 'w'), indent=1, ensure_ascii=False)
print(f'{len(out)} beats, {sum(len(b["lines"]) for b in out)} lines, {t:.1f} s ->',
      os.path.getsize(dst), 'bytes')
