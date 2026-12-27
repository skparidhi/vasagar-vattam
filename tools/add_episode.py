"""Window that adds a published episode to vasagar.in: fill in, preview, publish. Start it with "Add episode.bat".

It works in a temporary copy of the repository, so nothing changes until Publish.
"""
import functools, html, http.server, json, os, queue, re, shutil, subprocess, sys, tempfile, threading, time, urllib.parse, urllib.request, webbrowser
from pathlib import Path
import tkinter as tk
from tkinter import ttk, messagebox

HERE = Path(__file__).resolve().parent.parent
REPO = os.environ.get('VV_REPO', 'https://github.com/skparidhi/vasagar-vattam.git')
LIVE = os.environ.get('VV_LIVE', 'https://vasagar.in')
MEDIA = Path(os.environ.get('VV_MEDIA', 'D:/vasagar vattam'))
ACCOUNT, SHOW = 'vasagar_vattam', 'spotify:show:6FFE7qmIGPGmriHDIn0i1q'
MONTHS = ['ஜனவரி', 'பிப்ரவரி', 'மார்ச்', 'ஏப்ரல்', 'மே', 'ஜூன்', 'ஜூலை', 'ஆகஸ்ட்', 'செப்டம்பர்', 'அக்டோபர்', 'நவம்பர்', 'டிசம்பர்']
NO_WINDOW = getattr(subprocess, 'CREATE_NO_WINDOW', 0)


class Problem(Exception):
    """A message for the person at the window."""


def run(*cmd, cwd=None):
    env = dict(os.environ, GIT_TERMINAL_PROMPT='0', PYTHONUTF8='1')
    try:
        r = subprocess.run([str(c) for c in cmd], cwd=cwd, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                           stderr=subprocess.PIPE, encoding='utf-8', errors='replace', creationflags=NO_WINDOW)
    except FileNotFoundError:
        raise Problem(f'{cmd[0]} is not installed on this computer.')
    if r.returncode:
        raise Problem((r.stderr or r.stdout).strip()[-600:] or f'{cmd[0]} failed.')
    return r.stdout


def get(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30) as r:
            return r.read().decode('utf-8', 'replace')
    except OSError as e:
        raise Problem(f'Could not open {url.split("?")[0]} ({e}).')


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a): return None


def expand(url):
    """t.co short link -> the real address."""
    if urllib.parse.urlsplit(url).hostname != 't.co': return url
    try:
        urllib.request.build_opener(NoRedirect).open(urllib.request.Request(url, headers={'User-Agent': 'curl/8'}), timeout=30)
    except urllib.error.HTTPError as e:
        if e.headers.get('Location'): return e.headers['Location']
    except OSError: pass
    raise Problem('Could not open the t.co story link. Paste the full address of the story instead.')


def x_post(link):
    """Returns (post id, html of the post) for a post by the Vasagar Vattam account."""
    m = re.search(r'(?:x|twitter)\.com/\w+/status/(\d+)', link)
    if not m: raise Problem('The X link should look like https://x.com/vasagar_vattam/status/…')
    q = urllib.parse.urlencode({'omit_script': 1, 'url': f'https://x.com/{ACCOUNT}/status/{m[1]}'})
    d = json.loads(get('https://publish.x.com/oembed?' + q))
    if d.get('author_url', '').rstrip('/').rsplit('/', 1)[-1].lower() != ACCOUNT: raise Problem(f'That X post is not from @{ACCOUNT}.')
    return m[1], html.unescape(d['html'])


def lookup(n, spotify, post, story):
    """Checks the four entries and returns everything the updater needs."""
    poster, mp3 = MEDIA / 'Posters' / f'{n}.png', MEDIA / 'Spotify' / f'Space {n}.mp3'
    for f in (poster, mp3):
        if not f.exists(): raise Problem(f'This file is missing:\n{f}')

    m = re.search(r'episode[/:](\w{22})', spotify)
    if not m: raise Problem('The Spotify link should look like https://open.spotify.com/episode/…')
    page = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', get(f'https://open.spotify.com/embed/episode/{m[1]}'), re.S)
    try: ep = json.loads(page[1])['props']['pageProps']['state']['data']['entity']
    except (TypeError, KeyError, ValueError): raise Problem('Spotify does not show this episode yet. Check the link, or try again in a few minutes.')
    title = ep['name'].strip()
    if ep.get('relatedEntityUri') != SHOW: raise Problem(f'This episode is from another Spotify show:\n{title}')
    if not re.match(rf'கூட்டம்\s*{n}:', title): raise Problem(f'The Spotify link is not for meeting {n}. Its title is:\n{title}')

    post_id, text = x_post(post)
    if not re.search(rf'கூட்டம்\s*{n}:', text): raise Problem(f'The X link is not the announcement of meeting {n}.')
    d = re.search(rf'(\d{{1,2}})\s+({"|".join(MONTHS)})\s+(\d{{4}})', text)
    if not d: raise Problem('The X announcement has no date in it.')
    date = f'{d[3]}-{MONTHS.index(d[2]) + 1:02d}-{int(d[1]):02d}'

    story = story.strip()
    if re.search(r'(?:x|twitter)\.com/\w+/status/', story):  # the story-link post itself is fine too
        link = re.search(r'https://t\.co/\w+', x_post(story)[1])
        if not link: raise Problem('That X post has no story link in it.')
        story = link[0]
    if not re.match(r"https?://[^'\s\\]+$", story): raise Problem('The story link should start with https:// and have no spaces.')
    story = expand(story)

    sec = float(run('ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3))
    if abs(sec - ep['duration'] / 1000) > 5:
        raise Problem(f'{mp3.name} is {sec / 60:.1f} minutes long, but the Spotify episode is {ep["duration"] / 60000:.1f}. Is it the right file?')
    s = round(sec); length = f'{s // 3600}:{s % 3600 // 60:02d}:{s % 60:02d}' if s >= 3600 else f'{s // 60}:{s % 60:02d}'
    return dict(n=n, date=date, post=post_id, episode=m[1], length=length, title=title, story=story, poster=poster, mp3=mp3)


def changed_files(n):
    return ['assets/data.js', 'assets/voices.js', f'assets/posters/{n}.jpg', f'assets/posters/lg/{n}.webp',
            'data/build_data.py', 'data/spotify_episodes.json', 'data/x_posts.json', 'index.html']


def prepare(info, work):
    """Fresh copy of the site with the meeting added. Returns (folder, the meeting as the site shows it)."""
    site = Path(work) / 'site'; n = info['n']
    run('git', 'clone', '--quiet', '--depth', '1', '--branch', 'main', REPO, site)
    run(sys.executable, '-X', 'utf8', site / 'tools/add_meeting.py', '--n', n, '--date', info['date'], '--post', info['post'],
        '--episode', info['episode'], '--length', info['length'], '--title', info['title'], '--story-link=' + info['story'],
        '--poster', info['poster'], '--mp3', info['mp3'])
    got = {l[3:] for l in run('git', 'status', '--porcelain', '-uall', cwd=site).splitlines()}
    if got != set(changed_files(n)): raise Problem('The updater changed unexpected files: ' + ', '.join(sorted(got ^ set(changed_files(n)))))
    d = (site / 'assets/data.js').read_text('utf-8')
    return site, next(e for e in json.loads(d[d.index('['):d.rindex(']') + 1]) if e['n'] == n)


def publish(site, meeting):
    n = meeting['n']
    if not run('git', 'log', '-1', '--format=%s', cwd=site).strip() == f'Add meeting {n}: {meeting["story"]}':
        for k in ('user.name', 'user.email'):  # same author as this copy of the repository
            v = subprocess.run(['git', 'config', k], cwd=HERE, stdout=subprocess.PIPE, encoding='utf-8', creationflags=NO_WINDOW).stdout.strip()
            if v: run('git', 'config', k, v, cwd=site)
        run('git', 'add', '--', *changed_files(n), cwd=site)
        run('git', 'commit', '--quiet', '-m', f'Add meeting {n}: {meeting["story"]}', cwd=site)
    try: run('git', 'push', '--quiet', 'origin', 'HEAD:main', cwd=site)
    except Problem as e:
        if 'rejected' in str(e): raise Problem('The website changed in the meantime. Press Preview again, then Publish.')
        raise Problem(f'Could not send it to GitHub:\n{e}')


def wait_live(meeting, minutes=6):
    end = time.time() + minutes * 60
    while time.time() < end:
        try:
            if f'"episode": "{meeting["episode"]}"' in get(f'{LIVE}/assets/data.js?check={int(time.time())}'): return True
        except Problem: pass
        time.sleep(10)
    return False


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2'}
    def log_message(self, *a): pass


def serve(site):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(site)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, f'http://127.0.0.1:{s.server_port}/'


def next_number():
    try: return max(r[0] for r in json.loads((HERE / 'data/x_posts.json').read_text('utf-8'))) + 1
    except (OSError, ValueError): return ''


class App:
    FIELDS = [('n', 'Episode number', ''), ('spotify', 'Spotify episode link', 'open.spotify.com/episode/…'),
              ('post', 'X announcement link', 'The main post for the meeting'), ('story', 'Story link', 'The story page, or the கதை இணைப்பு post on X')]

    def __init__(self, root):
        self.root, self.q, self.work, self.server, self.ready, self.busy = root, queue.Queue(), None, None, None, False
        root.title('Add episode to vasagar.in'); root.configure(padx=22, pady=18); root.columnconfigure(0, weight=1)
        font, small = ('Nirmala UI', 11), ('Nirmala UI', 9)
        self.vars, self.entries = {}, []
        for i, (key, label, hint) in enumerate(self.FIELDS):
            v = self.vars[key] = tk.StringVar(value=str(next_number()) if key == 'n' else '')
            ttk.Label(root, text=label + (f'   ({hint})' if hint else ''), font=small).grid(row=2 * i, sticky='w')
            e = ttk.Entry(root, textvariable=v, font=font, width=64); e.grid(row=2 * i + 1, sticky='ew', pady=(2, 10)); self.entries.append(e)
            v.trace_add('write', lambda *_: self.forget())
        self.info = tk.Label(root, font=font, justify='left', anchor='nw', wraplength=620, height=9, bg='#f1f6e6', fg='#0d1613', padx=12, pady=10)
        self.info.grid(row=8, sticky='ew', pady=(4, 12))
        bar = ttk.Frame(root); bar.grid(row=9, sticky='ew'); bar.columnconfigure(0, weight=1)
        self.spin = ttk.Progressbar(bar, mode='indeterminate', length=160); self.spin.grid(row=0, column=0, sticky='w'); self.spin.grid_remove()
        self.b_prev = ttk.Button(bar, text='Preview', command=self.preview); self.b_prev.grid(row=0, column=1, padx=8)
        self.b_pub = ttk.Button(bar, text='Publish', command=self.publish, state='disabled'); self.b_pub.grid(row=0, column=2)
        self.say(f'Needs these two files first:\n{MEDIA / "Posters"}\\N.png\n{MEDIA / "Spotify"}\\Space N.mp3\n\nPreview changes nothing on the live site.')
        root.protocol('WM_DELETE_WINDOW', self.close); self.poll()

    def say(self, t): self.info.config(text=t)

    def forget(self):
        """An entry changed, so the old preview no longer counts."""
        if self.ready and not self.busy: self.ready = None; self.b_pub.config(state='disabled'); self.say('Changed. Press Preview again.')

    def clean(self):
        if self.server: self.server.shutdown(); self.server.server_close(); self.server = None
        if self.work:
            def writable(f, p, _): os.chmod(p, 0o700); f(p)
            try: shutil.rmtree(self.work, onexc=writable)
            except OSError: pass
            self.work = None

    def start(self, job, done):
        self.busy = True; self.spin.grid(); self.spin.start(12)
        for w in (*self.entries, self.b_prev, self.b_pub): w.config(state='disabled')
        def go():
            try: self.q.put((done, job()))
            except Problem as e: self.q.put((self.failed, str(e)))
            except Exception as e: self.q.put((self.failed, f'Something unexpected went wrong: {e!r}'))
        threading.Thread(target=go, daemon=True).start()

    def poll(self):
        while not self.q.empty():
            f, r = self.q.get()
            self.busy = False; self.spin.stop(); self.spin.grid_remove()
            for w in (*self.entries, self.b_prev): w.config(state='normal')
            f(r)
        self.root.after(100, self.poll)

    def failed(self, msg):
        self.say(msg); self.b_pub.config(state='normal' if self.ready else 'disabled')

    def preview(self):
        v = {k: x.get().strip() for k, x in self.vars.items()}
        if not re.fullmatch(r'[1-9]\d{0,3}', v['n']): return self.say('Enter the episode number, such as 46.')
        self.ready = None; self.clean(); self.work = tempfile.mkdtemp(prefix='vasagar-'); self.say('Checking the links and making the preview…')
        def job():
            info = lookup(int(v['n']), v['spotify'], v['post'], v['story'])
            return info, *prepare(info, self.work)
        self.start(job, self.previewed)

    def previewed(self, r):
        info, site, m = r; self.ready = (site, m); self.server, url = serve(site)
        self.say(f'கூட்டம் {m["n"]}: {m["story"]}\n{m.get("author", "")}\nReader: {m.get("reader", "")}\nDate: {m["date"]}     Length: {m["length"]}\n'
                 f'Story: {urllib.parse.unquote(info["story"])[:120]}\n\nThe preview is open in your browser. If it looks right, press Publish.')
        self.b_pub.config(state='normal'); webbrowser.open(url)

    def publish(self):
        site, m = self.ready
        if not messagebox.askyesno('Publish', f'Put meeting {m["n"]}, {m["story"]}, on vasagar.in now?', parent=self.root): return
        self.say('Publishing. The site usually needs a minute or two…')
        def job():
            publish(site, m)
            return m, wait_live(m)
        self.start(job, self.published)

    def published(self, r):
        m, live = r; self.ready = None; self.clean()
        try: run('git', 'pull', '--ff-only', '--quiet', cwd=HERE)  # keep this copy current; harmless if it cannot
        except Problem: pass
        self.say(f'Meeting {m["n"]} is live on vasagar.in.' if live else
                 f'Meeting {m["n"]} was sent to GitHub, but vasagar.in does not show it yet. Look again in a few minutes. Do not add it twice.')
        if live: webbrowser.open(LIVE)

    def close(self):
        if self.busy and not messagebox.askyesno('Still working', 'It is still working. Close anyway?', parent=self.root): return
        self.clean(); self.root.destroy()


if __name__ == '__main__':
    try:
        import ctypes; ctypes.windll.shcore.SetProcessDpiAwareness(1)
    except (AttributeError, OSError): pass
    root = tk.Tk(); App(root); root.mainloop()
