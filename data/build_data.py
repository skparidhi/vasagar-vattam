"""Merge Google Sheet + X posts + Spotify episodes into assets/data.js."""
import csv, json, re, os

HERE = os.path.dirname(os.path.abspath(__file__))
TA_MONTHS = {'ஜனவரி':1,'பிப்ரவரி':2,'மார்ச்':3,'ஏப்ரல்':4,'மே':5,'ஜூன்':6,'ஜூலை':7,'ஆகஸ்ட்':8,
             'செப்டம்பர்':9,'செப்டெம்பர்':9,'அக்டோபர்':10,'நவம்பர்':11,'டிசம்பர்':12}

def iso(s):
    s = s.strip()
    m = re.match(r'(\d{1,2})-(\d{1,2})-(\d{4})', s)
    if m: return f'{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}'
    m = re.match(r'(\d{1,2})\s+(\S+)\s+(\d{4})', s)
    if m and m[2] in TA_MONTHS: return f'{m[3]}-{TA_MONTHS[m[2]]:02d}-{int(m[1]):02d}'
    return None

ev = {}
def put(n, **kw):
    e = ev.setdefault(n, {'n': n})
    for k, v in kw.items():
        if v and not e.get(k): e[k] = v

# 1) Google Sheet (authoritative for 2-24)
for r in csv.reader(open(os.path.join(HERE, 'events.csv'), encoding='utf-8')):
    if not r or not r[0].strip().isdigit() or len(r) < 7 or not r[4].strip(): continue
    put(int(r[0]), date=iso(r[1]), reader=r[2].strip(), type=r[3].strip(), story=r[4].strip(),
        author=r[5].strip(), space=r[6].strip().split('?')[0], storyLink=r[7].strip() if len(r) > 7 else '')

# 2) X announcement posts
for n, date, reader, sid in json.load(open(os.path.join(HERE, 'x_posts.json'), encoding='utf-8')):
    put(n, date=date, reader=reader, post=f'https://x.com/vasagar_vattam/status/{sid}')

# 3) Spotify episodes
for sid, title, length in json.load(open(os.path.join(HERE, 'spotify_episodes.json'), encoding='utf-8')):
    s = {'id': sid, 'cells': [title, '', '', '', length]}
    m = re.match(r'கூட்டம்\s*(\d+):\s*(\S+ வாசிப்பு)\s*\.\s*(.*)', title)
    if not m: continue
    n = int(m[1]); bits = [b.strip() for b in re.split(r'\s+\.\s+', m[3])]
    reader = next((re.search(r'@\w+', b)[0] for b in bits if 'வாசிப்பவர்' in b), None)
    bits = [b for b in bits if 'வாசிப்பவர்' not in b]
    story = bits[0] if bits else None
    author = bits[1].replace('ஆசிரியர்:', '').strip() if len(bits) > 1 else None
    if story and 'வாசிப்பவர்' in story: story = None
    put(n, type=m[2], story=story, author=author, reader=reader, episode=s['id'], length=s['cells'][4])

# 4) Known from posters / manual (these override)
def put(n, **kw):
    ev.setdefault(n, {'n': n}).update({k: v for k, v in kw.items() if v})
put(42, type='சிறுகதை வாசிப்பு', story='அம்மை', author='நர்சிம்', reader='@catonwallm', date='2026-11-28', storyLink='https://narsimp.com/ammaistory/')
put(26, type='சிறுகதை வாசிப்பு', story='மிட்டாய் கதைகள்', author='கலீல் ஜிப்ரான் (தமிழில்: என். சொக்கன்)', storyLink='https://drive.google.com/file/d/1dVnA02svRU2FRHLPSBbnh68kyh--Rtps/view?usp=drivesdk')
put(27, type='சிறுகதை வாசிப்பு', story='புத்தகங்களின் நிழலில் (நூலக மனிதர்கள்)', author='எஸ். ராமகிருஷ்ணன்', storyLink='https://www.sramakrishnan.com/%E0%AE%A8%E0%AF%82%E0%AE%B2%E0%AE%95-%E0%AE%AE%E0%AE%A9%E0%AE%BF%E0%AE%A4%E0%AE%B0%E0%AF%8D%E0%AE%95%E0%AE%B3%E0%AF%8D-23-%E0%AE%AA%E0%AF%81%E0%AE%A4%E0%AF%8D%E0%AE%A4%E0%AE%95%E0%AE%99%E0%AF%8D/')
put(25, story='இரண்டு பெண்கள்', author='கு. அழகிரிசாமி')
put(29, story='ஆந்தைகள் அலறலை நிறுத்திய இரவு', author='பெருமாள் முருகன்')
put(30, story='விகாசம்', author='சுந்தர ராமசாமி')
put(31, story='குளத்தங்கரை அரசமரம்', author='வ.வே.சு.ஐயர்')
put(35, story='இவள பிடிக்கல..', author='கலைச்செல்வி')
put(37, story='ரசனை', author='பா. திருச்செந்தாழை')
put(38, story='கத்தரிக்காய் பறித்த கைகள்', author='சௌ.சுந்தர்ராஜ்')
put(39, story='சாகித்ய அகாடமி · மீண்டு வர முடியும்', author='தாமோதரன். எஸ்')
put(40, story='அழியாச்சுடர்', author='மௌனி', storyLink='https://www.sirukathaigal.com/%E0%AE%85%E0%AE%B4%E0%AE%BF%E0%AE%AF%E0%AE%BE%E0%AE%9A%E0%AF%8D%E0%AE%9A%E0%AF%81%E0%AE%9F%E0%AE%B0%E0%AF%8D/')
put(41, storyLink='https://www.projectmadurai.org/pm_etexts/utf8/pmuni0565.html')
put(43, storyLink='https://www.valaitamil.com/ku-alagirisamy-raja-vanthirukirar_1677.html')
put(44, storyLink='https://ta.wikisource.org/wiki/%E0%AE%95%E0%AE%A3%E0%AF%88%E0%AE%AF%E0%AE%BE%E0%AE%B4%E0%AE%BF%E0%AE%AF%E0%AE%BF%E0%AE%A9%E0%AF%8D_%E0%AE%95%E0%AE%A9%E0%AE%B5%E0%AF%81')
put(45, storyLink='https://www.sirukathaigal.com/%E0%AE%A8%E0%AF%81%E0%AE%95%E0%AE%AE%E0%AF%8D/')

POSTERS = os.path.join(HERE, '..', 'assets', 'posters')
for n in ev:
    if os.path.exists(os.path.join(POSTERS, f'{n}.jpg')): ev[n]['poster'] = f'assets/posters/{n}.jpg'
    if os.path.exists(os.path.join(POSTERS, 'lg', f'{n}.webp')): ev[n]['posterLg'] = f'assets/posters/lg/{n}.webp'  # 1200 px, optional

out = []
for n in sorted(ev):
    e = ev[n]; e.pop('raw', None); e.pop('space', None)
    if e.get('reader'): e['reader'] = e['reader'].strip()
    if not e.get('story'): continue
    out.append(e)

with open(os.path.join(HERE, '..', 'assets', 'data.js'), 'w', encoding='utf-8') as f:
    f.write('window.VV_EVENTS = ' + json.dumps(out, ensure_ascii=False, indent=1) + ';\n')
print(len(out), 'events;', sum(1 for e in out if e.get('episode')), 'with episodes')
for e in out: print(e['n'], e.get('date'), e.get('story'), '|', e.get('author'), '|', e.get('reader'), '|', 'ep' if e.get('episode') else '')
