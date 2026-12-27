"""Adds one published meeting to this copy of the site. Does not commit or push.

py -X utf8 tools/add_meeting.py --n 45 --date 2026-12-26 --post <announcement post id> --episode <spotify episode id>
   --length 1:28:40 --title "<exact Spotify title>" --story-link "<url>"
"""
import argparse, json, re, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
for a in ('date', 'post', 'episode', 'length', 'title', 'story-link'): ap.add_argument('--' + a, required=True)
ap.add_argument('--n', type=int, required=True)
ap.add_argument('--poster'); ap.add_argument('--mp3')
a = ap.parse_args(); n = a.n
SITE = Path(__file__).resolve().parent.parent
poster = Path(a.poster or f'D:/vasagar vattam/Posters/{n}.png'); mp3 = Path(a.mp3 or f'D:/vasagar vattam/Spotify/Space {n}.mp3')

def read(p): return p.read_bytes().decode('utf-8')
def write(p, s): p.write_bytes(s.encode('utf-8'))

# Check everything first, so a bad value changes nothing
m = re.match(r'கூட்டம்\s*(\d+):\s*\S+ வாசிப்பு\s*\.\s+.+\s+\.\s+.+\s+\.\s+வாசிப்பவர்:\s*(@\w+)$', a.title)
if not m or int(m[1]) != n: sys.exit('title does not match the pattern or the number')
if not re.fullmatch(r'\d{4}-\d\d-\d\d', a.date) or not a.post.isdigit() or not re.fullmatch(r'\w{22}', a.episode): sys.exit('bad date, post id or episode id')
if not re.fullmatch(r'(\d+:)?\d?\d:\d\d', a.length) or not re.match(r"https?://[^'\s\\]+$", a.story_link): sys.exit('bad length or story link')
for f in (poster, mp3):
    if not f.exists(): sys.exit(f'missing: {f}')
xp, sp, bd = SITE/'data/x_posts.json', SITE/'data/spotify_episodes.json', SITE/'data/build_data.py'
posts, eps, build = json.loads(read(xp)), json.loads(read(sp)), read(bd)
if any(r[0] == n for r in posts) or any(r[0] == a.episode or r[1].startswith(f'கூட்டம் {n}:') for r in eps) or f'\nput({n},' in build:
    sys.exit(f'{n} is already in the data')

# Loudness ring: same method for every meeting
raw = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-i', str(mp3), '-map', '0:a:0', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], stdout=subprocess.PIPE, check=True).stdout
x = np.frombuffer(raw[:len(raw) // 1600 * 1600], '<i2').reshape(-1, 800).astype(np.float32) / 32768
e = np.maximum(np.sqrt((x * x).mean(1)), 1e-6)
lin = np.clip((20 * np.log10(e / np.percentile(e, 99.5)) + 42) / 42, 0, 1)
ix = np.linspace(0, len(lin), 241).astype(int)
v = np.array([.5 * np.percentile(lin[p:max(q, p + 1)], 85) + .5 * lin[p:max(q, p + 1)].mean() for p, q in zip(ix[:-1], ix[1:])])
lo, hi = np.percentile(v, 3), np.percentile(v, 99)
q = np.round(np.clip((v - lo) / (hi - lo), 0, 1) ** 1.25 * 63).astype(int)
AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
vp = SITE/'assets/voices.js'; vs = read(vp)
head, body = re.match(r'(.*window\.VV_VOICES = )(\{.*\});\s*$', vs, re.S).groups()
vo = json.loads(body); vo[str(n)] = ''.join(AL[i] for i in q)
write(vp, head + json.dumps(vo, separators=(',', ':')) + ';\n')

im = Image.open(poster).convert('RGB')
im.resize((720, 720), Image.LANCZOS).save(SITE/f'assets/posters/{n}.jpg', quality=88, optimize=True, progressive=True)
im.resize((1200, 1200), Image.LANCZOS).save(SITE/f'assets/posters/lg/{n}.webp', quality=82, method=6)

nl = lambda s, old: s.replace('\n', '\r\n') if '\r\n' in old else s
posts.insert(0, [n, a.date, m[2], a.post]); eps.insert(0, [a.episode, a.title, a.length])
for p, d in ((xp, posts), (sp, eps)):
    old = read(p); write(p, nl(json.dumps(d, ensure_ascii=False, indent=1), old) + ('\n' if old.endswith('\n') else ''))
eol = '\r\n' if '\r\n' in build else '\n'
write(bd, build.replace(f'{eol}{eol}POSTERS = ', f"{eol}put({n}, storyLink='{a.story_link}'){eol}{eol}POSTERS = ", 1))
subprocess.run([sys.executable, '-X', 'utf8', str(bd)], check=True, stdout=subprocess.DEVNULL)

ip = SITE/'index.html'; h = read(ip)
h = re.sub(r'(assets/[\w.-]+\?v=)(\d+)', lambda k: k[1] + str(int(k[2]) + 1), h)
h = re.sub(r'(data-stat="meetings">)(\d+)', lambda k: k[1] + str(max(int(k[2]), n)), h)
write(ip, h)
d = read(SITE/'assets/data.js'); ev = json.loads(d[d.index('['):d.rindex(']') + 1])
print(json.dumps([r for r in ev if r['n'] == n], ensure_ascii=False, indent=1)); print('ring', round(len(e) / 600, 1), 'min; events', len(ev))
