#!/usr/bin/env python3
"""Build danielyoung.work from the plain text files in _content/.

    python3 _build.py                 build the home page and every case study
    python3 _build.py new "Client"    start a new case study from a template

Edit text in _content/, then run the build, then publish. _HOW-TO-EDIT.md has
the details. Only the standard library is needed.
"""
import html as htmllib, json, os, re, shutil, struct, subprocess, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
CONTENT = os.path.join(ROOT, '_content')
VARIANTS = 'abcde'
LAYOUTS = ('full', 'free', 'solo', 'pp', 'row3', 'scroll', 'v-a', 'v-b', 'v-c', 'v-d', 'v-e')


class Problem(Exception):
    pass


PAGER_IMG = {}  # page address -> landscape picture, filled in by build() for the Previous / Next cards


# ---------------------------------------------------------------- helpers
def esc(s, attr=False):
    """Escape & (unless it is already an entity). Tags such as <em> are left alone."""
    s = re.sub(r'&(?!(?:[a-zA-Z][a-zA-Z0-9]*|#[0-9]+|#x[0-9a-fA-F]+);)', '&amp;', s)
    if attr:
        s = s.replace('"', '&quot;')
    return s


def plain(s):
    """Text with tags and entities stripped (for <title> and meta tags)."""
    return re.sub(r'<[^>]+>', '', s)


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def is_hidden(name):
    """True when _content/hidden.txt has a line that says just this name (notes, work-list, lab-list, reading-view)"""
    p = os.path.join(CONTENT, 'hidden.txt')
    if not os.path.exists(p):
        return False
    return any(l.strip().lower() == name for l in read(p).split('\n'))


def notes_hidden():
    return is_hidden('notes')


def read_tpl(name):
    """Read a page frame. While the notes are hidden, the Notes links and the home page notes band are dropped."""
    t = read(os.path.join(CONTENT, 'templates', name))
    if notes_hidden():
        t = re.sub(r'[ \t]*<a href="/notes/"[^>]*>Notes</a>\n', '', t)
        t = re.sub(r'  <section class="band" aria-label="From the notes">.*?</section>\n\n', '', t, flags=re.S)
    if is_hidden('lab-list'):
        t = re.sub(r'[ \t]*<a href="/lab/"[^>]*>Lab</a>\n', '', t)
        t = re.sub(r'<a href="/lab/">Everything in the Lab &rarr;</a>', '', t)
    if is_hidden('work-list'):
        t = re.sub(r'  <div class="all rv"><a href="/work/">.*?</div>\n\n', '', t, flags=re.S)
    return t


def write_if_changed(path, text):
    if os.path.exists(path) and read(path) == text:
        return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)
    return True


def image_size(path):
    with open(path, 'rb') as f:
        d = f.read(65536)
    if d[:8] == b'\x89PNG\r\n\x1a\n':
        return struct.unpack('>II', d[16:24])
    if d[:2] == b'\xff\xd8':
        i = 2
        while i < len(d) - 9:
            if d[i] != 0xFF:
                i += 1
                continue
            m = d[i + 1]
            if m in (0xD8, 0x01) or 0xD0 <= m <= 0xD7:
                i += 2
                continue
            n = struct.unpack('>H', d[i + 2:i + 4])[0]
            if m in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                h, w = struct.unpack('>HH', d[i + 5:i + 9])
                return w, h
            i += 2 + n
    if d[:4] == b'RIFF' and d[8:12] == b'WEBP':
        kind = d[12:16]
        if kind == b'VP8 ':
            w, h = struct.unpack('<HH', d[26:30])
            return w & 0x3FFF, h & 0x3FFF
        if kind == b'VP8L':
            n = struct.unpack('<I', d[21:25])[0]
            return (n & 0x3FFF) + 1, ((n >> 14) & 0x3FFF) + 1
        if kind == b'VP8X':
            return int.from_bytes(d[24:27], 'little') + 1, int.from_bytes(d[27:30], 'little') + 1
    raise Problem('Cannot read the size of %s. Use a .jpg, .png or .webp.' % os.path.relpath(path, ROOT))


# ---------------------------------------------------------------- reading a study
def parse_study(slug, folder='studies'):
    path = os.path.join(CONTENT, folder, slug + '.txt')
    if not os.path.exists(path):
        raise Problem('%s is in order.txt but _content/%s/%s.txt does not exist.' % (slug, folder, slug))
    text = read(path).replace('\r\n', '\n')
    parts = re.split(r'(?m)^---[ \t]*$', text, maxsplit=1)
    if len(parts) != 2:
        raise Problem('%s.txt needs a line with just --- between the details and the page.' % slug)
    head, body = parts
    s = {'slug': slug, 'facts': [], 'blocks': [], 'prev': None, 'next': None}
    for n, line in enumerate(head.split('\n'), 1):
        line = line.rstrip()
        if not line.strip() or line.lstrip().startswith('//'):
            continue
        if ':' not in line:
            raise Problem('%s.txt, details, line %d: expected "name: value".' % (slug, n))
        k, v = line.split(':', 1)
        k, v = k.strip().lower(), v.strip()
        if k == 'fact':
            if '|' not in v:
                raise Problem('%s.txt: a fact needs the form "fact: Label | Value".' % slug)
            a, b = v.split('|', 1)
            s['facts'].append((a.strip(), b.strip()))
        elif k in ('prev', 'next'):
            bits = [x.strip() for x in v.split('|')]
            if len(bits) != 3:
                raise Problem('%s.txt: %s needs "link | small label | name".' % (slug, k))
            s[k] = bits
        elif k in ('name', 'title', 'description', 'card', 'home', 'home-layout', 'image-folder', 'page-title', 'ai', 'navline', 'tint', 'tint-ink', 'tint-top', 'hero'):
            s[k] = v
        else:
            raise Problem('%s.txt: unknown detail "%s".' % (slug, k))
    if s.get('tint') and not re.match(r'^#[0-9a-fA-F]{6}$', s['tint']):
        raise Problem('%s.txt: "tint:" needs a colour like #49603D.' % slug)
    for k in ('name', 'title', 'description', 'card', 'home'):
        if not s.get(k):
            raise Problem('%s.txt: "%s:" is missing or empty.' % (slug, k))
    folder = s.get('image-folder', 'assets/img/case-studies/%s/' % slug).strip('/') + '/'
    s['folder'] = folder

    cur_text = None
    cur_gal = None
    para = []

    def flush_para():
        if para and cur_text is not None:
            cur_text['paras'].append(' '.join(para))
        del para[:]

    for n, raw in enumerate(body.split('\n'), 1):
        line = raw.rstrip()
        if cur_gal is not None:
            if line.startswith((' ', '\t')) and line.strip():
                if not line.strip().startswith('//'):
                    cur_gal['items'].append(line.strip())
                continue
            if not line.strip():
                cur_gal = None
                continue
            cur_gal = None
        if not line.strip():
            flush_para()
            continue
        if line.lstrip().startswith('//'):
            continue
        m = re.match(r'^images(?:\s+([a-z0-9-]+))?:\s*$', line)
        if m:
            flush_para()
            cur_text = None
            layout = m.group(1)
            if layout and layout not in LAYOUTS:
                raise Problem('%s.txt: unknown layout "%s". Choose from: %s.' % (slug, layout, ', '.join(LAYOUTS)))
            cur_gal = {'type': 'images', 'layout': layout, 'items': []}
            s['blocks'].append(cur_gal)
            continue
        if line.startswith('# '):
            flush_para()
            cur_text = {'type': 'text', 'heading': line[2:].strip(), 'paras': []}
            s['blocks'].append(cur_text)
            continue
        if line.startswith('> '):
            flush_para()
            cur_text = None
            s['blocks'].append({'type': 'quote', 'text': line[2:].strip()})
            continue
        if cur_text is None:
            raise Problem('%s.txt, line %d of the page: text must sit under a "# Heading".' % (slug, n))
        para.append(line.strip())
    flush_para()
    return s


# ---------------------------------------------------------------- images
def resolve(s, name):
    name = name.strip()
    src = name if name.startswith('/') else '/' + s['folder'] + name
    full = os.path.join(ROOT, src.lstrip('/'))
    if not os.path.exists(full):
        raise Problem('Missing image: %s (needed by %s.txt). Put the file in %s' % (name, s['slug'], os.path.dirname(src).lstrip('/') + '/'))
    w, h = image_size(full)
    return {'src': src, 'w': w, 'h': h}


def parse_item(s, line):
    bits = [x.strip() for x in line.split(' | ')]
    i = resolve(s, bits[0])
    i['alt'] = bits[1] if len(bits) > 1 else ''
    i['cap'] = bits[2] if len(bits) > 2 else ''
    return i


def is_land(i):
    return i['w'] > i['h']


def img_tag(i, eager=False):
    lazy = '' if eager else ' loading="lazy"'
    return '<img src="%s" width="%d" height="%d"%s alt="%s">' % (i['src'], i['w'], i['h'], lazy, esc(i['alt'], True))


def low_power_copy(stem):
    """Safari in Low Power Mode shows the .mp4 as a moving picture (see motion.js), and stalls unless the file is easy to step
    through: half size, 15 frames a second, frequent keyframes, no B-frames (tested with a dozen playing at once). Makes that copy beside the .mp4 when it is missing or
    out of date (needs ffmpeg). Returns its address, or '' if there isn't one."""
    mp4 = os.path.join(ROOT, (stem + '.mp4').lstrip('/'))
    low = os.path.join(ROOT, (stem + ' - Low Power.mp4').lstrip('/'))
    if not os.path.exists(mp4):
        return ''
    if not os.path.exists(low) or os.path.getmtime(mp4) > os.path.getmtime(low) + 60:
        tool = shutil.which('ffmpeg')
        if tool:
            tmp = low + '.part'
            done = subprocess.run([tool, '-v', 'error', '-y', '-i', mp4, '-an',
                                   '-vf', "fps=15,scale='if(gt(iw,ih),1080,720)':-2", '-c:v', 'libx264', '-crf', '26',
                                   '-tune', 'fastdecode', '-bf', '0', '-refs', '1', '-g', '5', '-pix_fmt', 'yuv420p',
                                   '-movflags', '+faststart', '-f', 'mp4', tmp])
            if done.returncode == 0:
                os.replace(tmp, low)
            elif os.path.exists(tmp):
                os.remove(tmp)
        else:
            print('Note: no up-to-date Low Power Mode copy of %s (install ffmpeg to make one).' % os.path.basename(mp4))
    return stem + ' - Low Power.mp4' if os.path.exists(low) else ''


def media_tag(i, eager=False):
    """The picture, or, if a video with the same name sits beside it, the video with the picture as its still (see motion.js).
    A .webm (small, modern) is offered first and an .mp4 after it for browsers that cannot play WebM."""
    stem = os.path.splitext(i['src'])[0]
    srcs = [(stem + ext, mime) for ext, mime in (('.webm', 'video/webm'), ('.mp4', 'video/mp4'))
            if os.path.exists(os.path.join(ROOT, (stem + ext).lstrip('/')))]
    if not srcs:
        return img_tag(i, eager)
    low = low_power_copy(stem)
    return '<video poster="%s" width="%d" height="%d" muted loop playsinline preload="none"%s aria-label="%s">%s</video>' % (
        i['src'], i['w'], i['h'], ' data-low-power="%s"' % low if low else '', esc(i['alt'], True),
        ''.join('<source src="%s" type="%s">' % s for s in srcs))


def ph(i, cls, eager=False):
    return '<div class="ph %s">%s</div>' % (cls, media_tag(i, eager))


def render_images(s, block, state, first):
    items = [parse_item(s, x) for x in block['items']]
    if not items:
        raise Problem('%s.txt: an "images:" block has no images under it.' % s['slug'])
    layout = block['layout']
    if not layout:
        if len(items) == 1:
            layout = 'full' if is_land(items[0]) else 'solo'
        elif len(items) == 2 and is_land(items[0]) != is_land(items[1]):
            layout = 'v-' + VARIANTS[state['n'] % 5]
            state['n'] += 1
        elif len(items) == 2:
            layout = 'pp'
        elif len(items) == 3:
            layout = 'row3'
        else:
            raise Problem('%s.txt: an images block holds 1 to 3 images.' % s['slug'])
    if layout == 'full':
        i = items[0]
        cap = '<p class="fcap">%s</p>' % esc(i['cap']) if i['cap'] else ''
        return '<figure class="gal rv full%s">%s%s</figure>' % (' bleed' if first else '', ph(i, 'l', eager=first), cap)
    if layout == 'free':
        i = items[0]
        cap = '<p class="fcap">%s</p>' % esc(i['cap']) if i['cap'] else ''
        return '<figure class="gal rv free"><div class="ph">%s</div>%s</figure>' % (img_tag(i), cap)
    if layout == 'scroll':
        i = items[0]
        label = 'Scrollable preview: ' + i['alt']
        return ('<figure class="gal rv scroll"><div class="sf" tabindex="0" role="region" aria-label="%s">%s</div>'
                '<p class="fcap">%s</p></figure>') % (esc(label, True), img_tag(i), esc(i['cap'] or 'Scroll to see the whole page.'))
    if layout.startswith('v-'):
        if len(items) != 2:
            raise Problem('%s.txt: layout %s needs exactly one landscape and one portrait image.' % (s['slug'], layout))
        return '<div class="gal rv %s">%s</div>' % (layout, ''.join(ph(i, 'l' if is_land(i) else 'p') for i in items))
    # solo, pp, row3
    return '<div class="gal rv %s">%s</div>' % (layout, ''.join(ph(i, 'p') for i in items))


# ---------------------------------------------------------------- pages
AI_DEFAULT = {
    'work': 'I use AI tools for research summaries, first-draft options and routine production work such as resizing artwork and naming files. The strategy, the design decisions, the type, colour and spacing, and the words on the page are made and checked by people.',
    'lab': 'I used AI tools while making this. Where it helped, and where I stopped, is below. The design and the decisions are mine.',
}


def render_ai(s, section):
    text = s.get('ai') or AI_DEFAULT[section]
    link = ' <a href="/notes/where-i-use-ai/">Where I use AI, and where I stop</a>.' if not s.get('ai') else ''
    icon = ('<svg class="ai-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" '
            'd="M10 2l1.9 5.6a3 3 0 0 0 1.9 1.9L19.4 11.4 13.8 13.3a3 3 0 0 0-1.9 1.9L10 20.8 8.1 15.2a3 3 0 0 0-1.9-1.9L.6 11.4 6.2 9.5a3 3 0 0 0 1.9-1.9z"/>'
            '<path fill="currentColor" d="M19 1l.8 2.2a1.5 1.5 0 0 0 1 1L23 5l-2.2.8a1.5 1.5 0 0 0-1 1L19 9l-.8-2.2a1.5 1.5 0 0 0-1-1L15 5l2.2-.8a1.5 1.5 0 0 0 1-1z"/></svg>')
    return '<section class="txt ai rv"><h2>%sAI transparency</h2><div><p>%s%s</p></div></section>' % (icon, esc(text), link)


def render_full(i, first):
    cap = '<p class="fcap">%s</p>' % esc(i['cap']) if i['cap'] else ''
    return '<figure class="gal rv full%s">%s%s</figure>' % (' bleed' if first else '', ph(i, 'l', eager=first), cap)


def render_pair(a, b):
    return '<div class="gal rv pp">%s</div>' % ''.join(ph(i, 'p') for i in (a, b) if i)


def flow_images(s, block, state, parts, first):
    """Images only ever sit as one landscape on its own row, or two portraits side by side.
    Landscapes get a row each. Portraits are paired in the order they appear, across blocks."""
    layout = block['layout']
    if layout in ('free', 'scroll'):
        parts.append(render_images(s, block, state, first))
        return
    items = [parse_item(s, x) for x in block['items']]
    if not items:
        raise Problem('%s.txt: an "images:" block has no images under it.' % s['slug'])
    for n, i in enumerate(items):
        if is_land(i):
            parts.append(render_full(i, first and n == 0))
        elif state.get('pending'):
            parts.append(render_pair(state.pop('pending'), i))
        else:
            state['pending'] = i
            state['pending_at'] = len(parts)


def render_case(s, tpl, prev, nxt, section='work'):
    state = {'n': sum(map(ord, s['slug'])) % 5}
    parts = []
    first = True
    for b in s['blocks']:
        if b['type'] == 'text':
            body = ''.join('<p>%s</p>' % esc(p) for p in b['paras'])
            parts.append('<section class="txt rv"><h2>%s</h2><div>%s</div></section>' % (esc(b['heading']), body))
        elif b['type'] == 'quote':
            q, _, by = b['text'].partition(' | ')
            by, _, face = by.partition(' | ')
            if face:  # "| photo.jpg": a small headshot from the study's image folder
                rel = 'assets/img/case-studies/%s/%s' % (s['slug'], face.strip())
                if not os.path.exists(os.path.join(ROOT, rel)):
                    raise Problem('%s.txt: cannot find the headshot %s' % (s['slug'], rel))
                face = '<img class="face" src="/%s" width="112" height="112" loading="lazy" alt="">' % esc(rel, True)
            name, _, title = by.partition(', ')
            who = '<span class="who"><span>%s</span><span>%s</span></span>' % (esc(name), esc(title)) if title else esc(by)
            by = '<span class="by">%s%s</span>' % (face, who) if by else ''
            parts.append('<p class="quote rv">%s%s</p>' % (esc(q), by))
        else:
            if section == 'work':
                flow_images(s, b, state, parts, first)
            else:
                parts.append(render_images(s, b, state, first))
        first = False
    if state.get('pending'):
        print('Note: %s.txt ends with one portrait image left on its own. Images go in rows of two portraits or one landscape, so add or remove a portrait.' % s['slug'])
        # keep a lone portrait where it was listed, so it never trails after the closing text or quote
        parts.insert(state['pending_at'], '<div class="gal rv solo">%s</div>' % ph(state.pop('pending'), 'p'))
    client = ''
    madeat = ''
    rows = []
    for a, b in s['facts']:
        key = a.strip().lower()
        if key == 'client':
            client = '      <p class="client">%s</p>\n' % esc(b)
        elif key == 'through':
            madeat = '    <p class="madeat">Made at %s</p>\n' % link_dhd(a, esc(b)) if b.strip() == 'DHD' else '    <p class="madeat">Through %s</p>\n' % esc(b)
        else:
            rows.append('<section class="txt fact rv"><h2>%s</h2><div><p>%s</p></div></section>' % (esc(a), esc(b)))
    if rows:
        rows[-1] = rows[-1].replace('class="txt fact rv"', 'class="txt fact last rv"')
        at = next((i for i, x in enumerate(parts) if x.startswith('<figure class="gal') or x.startswith('<div class="gal')), -1)
        parts[at + 1:at + 1] = rows
    # Reading view needs the pictures as one unbroken column, so they are repeated in a rail (hidden in Visual)
    # the opening image stays full width in both views; the two columns start after it
    lead = [parts.pop(0)] if parts and ' bleed"' in parts[0] else []
    rail = [x.replace('class="gal rv', 'class="gal', 1) for x in parts
            if x.startswith('<figure class="gal') or x.startswith('<div class="gal')]
    if rail and not is_hidden('reading-view'):
        parts = ['<div class="cols">\n<div class="rail">\n%s\n</div>\n<div class="story">\n%s\n</div>\n</div>'
                 % ('\n'.join(rail), '\n'.join(parts))]
    parts = lead + parts
    facts = ''
    pager = []
    for k, (cls, link) in enumerate((('prev', prev), ('next', nxt))):
        href, label, name = link[:3]
        img = PAGER_IMG.get(href)
        if img:
            media = '<span class="pimg"><img src="%s" width="2160" height="1440" loading="lazy" alt=""></span>' % img
            title = '<b>%s</b>' % esc(name)
        else:  # no picture yet: the name set large on a tinted block
            media = '<span class="pimg tile"><span>%s</span></span>' % esc(name)
            title = ''
        pager.append('    <a class="pc %s" href="%s">%s<span class="plabel">%s</span>%s</a>' % (cls, href, media, esc(label), title))
    page_title = s.get('page-title') or (plain(s['name']) + ' case study · Daniel Young' if section != 'lab' else plain(s['name']) + ' · Daniel Young')
    desc = esc(plain(s['description']), True)
    pagernav = '  <nav class="pager" aria-label="More work">\n%s\n  </nav>\n\n' % '\n'.join(pager)
    if section == 'lab':
        return fill_page(tpl, page_title, desc, '/lab/%s/' % s['slug'], s['title'], facts, '\n'.join(parts),
                         pagernav.replace('aria-label="More work"', 'aria-label="More from the Lab"'), '', *(('/', 'Home') if is_hidden('lab-list') else ('/lab/', 'Lab')), ogimage=land_src(s) or '/assets/img/og.jpg', client=client, madeat=madeat)
    out = add_hero(s, add_tint(s, fill_page(tpl, page_title, desc, '/work/%s/' % s['slug'], s['title'], facts, '\n'.join(parts),
                     pagernav, ' aria-current="page"', '/#work', 'Work', navline=s.get('navline', ''), navname=plain(s['name']), ogimage=land_src(s) or '/assets/img/og.jpg', client=client, madeat=madeat)))
    if 'class="face"' in out or 'class="who"' in out:
        out = out.replace('</head>', '<link rel="stylesheet" href="/assets/quote.css?v=2">\n</head>', 1)
    return out


# Arriving from another page with the clicked picture (Explore grid or the About link): the head script remembers where the
# picture is, and a script just inside <body> draws it synchronously in the very first frame, so there is never an empty
# page between the two. hero-intro.js takes it from there.
GO_HEAD = ("<script>(function(){try{var g=JSON.parse(sessionStorage.getItem('dy-go'));sessionStorage.removeItem('dy-go');var h=document.documentElement;"
           "if(!g||g.path!==location.pathname||Date.now()-g.t>15000||!h.classList.contains('intro'))return;window.dyGo=g}catch(e){}})()</script>")
GO_SEED = ("<script>(function(g){if(!g)return;var i=new Image();i.id='go-seed';i.alt='';i.decoding='sync';i.src=g.src;"
           "i.style.cssText='position:fixed;z-index:40;object-fit:cover;pointer-events:none;left:'+g.x+'px;top:'+g.y+'px;width:'+g.w+'px;height:'+g.h+'px';"
           "document.body.appendChild(i)})(window.dyGo)</script>")


def add_hero(s, out):
    """A study with "hero: glyphic" has a large uppercase Faculty Glyphic headline."""
    if s.get('hero') != 'glyphic':
        return out
    links = ('<link rel="preload" href="/fonts/FacultyGlyphic.woff2" as="font" type="font/woff2" crossorigin>\n'
             '<link rel="stylesheet" href="/assets/hero-glyphic.css?v=12">\n'
             # hide the opening until the entrance starts; the timeout shows it anyway if the script never loads
             "<script>if(!matchMedia('(prefers-reduced-motion:reduce)').matches&&!location.hash){var h=document.documentElement;"
             "h.classList.add('intro');setTimeout(function(){h.classList.remove('intro');var s=document.getElementById('go-seed');if(s)s.remove()},4000)}</script>\n"
             + GO_HEAD + '\n')
    out = out.replace('</head>', links + '</head>', 1)
    out = re.sub(r'(<body[^>]*>)', lambda m: m.group(1) + '\n' + GO_SEED, out, count=1)
    return out.replace('</body>', '<script src="/assets/hero-intro.js?v=12"></script>\n</body>', 1)


def add_tint(s, out):
    """A study with "tint:" opens on that colour, fading to the usual background after the Overview."""
    if not s.get('tint'):
        return out
    out = out.replace('</head>', '<link rel="stylesheet" href="/assets/tint.css?v=12">\n</head>', 1)
    start = 'data-tint-top="off"' if s.get('tint-top') == 'off' else 'class="tint-on"'
    out = out.replace('<body>', '<body %s style="--tint:%s;--tint-ink:%s">' % (start, s['tint'], s.get('tint-ink', '#f3efe3')), 1)
    return out.replace('</body>', '<script src="/assets/tint.js?v=9"></script>\n</body>', 1)


def fill_page(tpl, page_title, desc, url, h1, facts, body, pagernav, current, backhref, backlabel, navline='', navname='', ogimage='/assets/img/og.jpg', client='', madeat=''):
    out = tpl.replace('{{OGIMAGE}}', ogimage).replace('{{CLIENT}}', client).replace('{{MADEAT}}', madeat)
    # Optional header line that swaps in for YOUNG while scrolling down (study files: navline:)
    line = '<span class="mk-line" aria-hidden="true"><b>%s</b><span class="mk-sub"> %s</span></span>' % (esc(navname), esc(navline)) if navline else ''
    out = out.replace('{{NAVLINE}}', line)
    for key, val in (('{{PAGETITLE}}', esc(page_title)), ('{{DESC}}', desc), ('{{URL}}', url),
                     ('{{H1}}', esc(h1)), ('{{FACTS}}', facts), ('{{BODY}}', body), ('{{PAGERNAV}}', pagernav),
                     ('{{CURRENT}}', current), ('{{BACKHREF}}', backhref), ('{{BACKLABEL}}', esc(backlabel))):
        out = out.replace(key, val)
    # no pictures on the page (privacy pages), or "reading-view" in hidden.txt: no Visual / Reading switch
    if 'class="gal' not in body or is_hidden('reading-view'):
        out = re.sub(r'<!--vs-->.*?<!--/vs-->\n?', '', out, flags=re.S)
    out = out.replace('<!--vs-->', '').replace('<!--/vs-->', '')
    return out


def land_src(s):
    """The landscape picture a study uses on the home page (used for the Previous / Next cards)."""
    for part in s['home'].split(' + '):
        i = resolve(s, part.split(' | ')[0].strip())
        if is_land(i):
            return i['src']
    return None


def load_lab_studies():
    ldir = os.path.join(CONTENT, 'lab')
    out = []
    if os.path.isdir(ldir):
        for f in sorted(os.listdir(ldir)):
            if f.endswith('.txt'):
                s = parse_study(f[:-4], 'lab')
                if not (s['prev'] and s['next']):
                    raise Problem('lab/%s: give both "prev:" and "next:".' % f)
                out.append(s)
    return out


def render_card(s, index):
    v = s.get('home-layout') or 'v-' + VARIANTS[index % 5]
    pair = []
    for part in s['home'].split(' + '):
        bits = [x.strip() for x in part.split(' | ')]
        i = resolve(s, bits[0])
        if len(bits) > 1:
            alt = bits[1]
        else:
            alt = '%s, identity in use, %s.' % (plain(s['name']), 'landscape' if is_land(i) else 'portrait')
        pair.append((i, alt, is_land(i)))
    if len(pair) != 2 or pair[0][2] == pair[1][2]:
        raise Problem('%s.txt: "home:" needs one landscape and one portrait image, joined with " + ".' % s['slug'])
    order = 'lp' if pair[0][2] else 'pl'
    inner = ''
    for i, alt, land in pair:
        w, h = (2160, 1440) if land else (1080, 1440)
        inner += '<div class="ph %s"><img src="%s" width="%d" height="%d" loading="lazy" alt="%s"></div>' % (
            'l' if land else 'p', i['src'], w, h, esc(alt, True))
    return ('    <a class="work-item %s rv" href="/work/%s/">\n'
            '      <div class="pair %s">%s</div>\n'
            '      <div class="cap"><div class="eyebrow">%s</div><p class="line">%s</p></div>\n'
            '    </a>') % (v, s['slug'], order, inner, esc(s['name']), esc(s['card']))


def render_mosaic(studies):
    """Every image from every case study shown on the home page, as tiles that link to their case study.
    The page shuffles them in the browser, so the order changes on each visit."""
    out, seen = [], set()
    for s in studies:
        for block in s['blocks']:
            if block['type'] != 'images':
                continue
            for line in block['items']:
                i = parse_item(s, line)
                if i['src'] in seen:
                    continue
                seen.add(i['src'])
                alt = i['alt'] or plain(s['name'])
                out.append('    <a class="tile rv" href="/work/%s/" data-name="%s" data-line="%s">%s</a>' % (
                    s['slug'], esc(plain(s['name']), True), esc(s['card'], True), media_tag(dict(i, alt=alt))))
    return '\n'.join(out)


def render_row(s, k):
    facts = dict((a.lower(), c) for a, c in s['facts'])
    what = facts.get('services') or facts.get('work') or facts.get('for') or ''
    first = s['home'].split(' + ')
    land = None
    for part in first:
        i = resolve(s, part.split(' | ')[0].strip())
        if is_land(i):
            land = i
    img = ('<div class="thumb"><img src="%s" width="2160" height="1440" loading="lazy" alt=""></div>' % land['src']) if land else '<div class="thumb"></div>'
    return ('    <li><a class="row" href="/work/%s/">\n'
            '      <span class="num">%02d</span><span class="name">%s</span><span class="what">%s</span>%s\n'
            '    </a></li>') % (s['slug'], k + 1, esc(s['name']), esc(what), img)


# ---------------------------------------------------------------- notes (the blog)
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']


def long_date(iso):
    y, m, d = iso.split('-')
    return '%d %s %s' % (int(d), MONTHS[int(m) - 1], y)


def short_date(iso):
    y, m, d = iso.split('-')
    return '%d %s %s' % (int(d), MONTHS[int(m) - 1][:3], y)


def inline(s):
    """Escape, then turn [text](url) into links. Outside links open in a new tab."""
    s = esc(s)

    def link(m):
        url = m.group(2)
        ext = url.startswith('http')
        return '<a href="%s"%s>%s</a>' % (esc(url, True), ' target="_blank" rel="noopener"' if ext else '', m.group(1))
    return re.sub(r'\[([^\]]+)\]\(([^)\s]+)\)', link, s)


def parse_note(slug):
    path = os.path.join(CONTENT, 'notes', slug + '.txt')
    parts = re.split(r'(?m)^---[ \t]*$', read(path).replace('\r\n', '\n'), maxsplit=1)
    if len(parts) != 2:
        raise Problem('notes/%s.txt needs a line with just --- between the details and the note.' % slug)
    n = {'slug': slug}
    for line in parts[0].split('\n'):
        if not line.strip() or line.lstrip().startswith('//'):
            continue
        if ':' not in line:
            raise Problem('notes/%s.txt, details: expected "name: value" but found "%s".' % (slug, line))
        k, v = line.split(':', 1)
        k = k.strip().lower()
        if k not in ('title', 'name', 'date', 'category', 'summary', 'read', 'margin', 'how-label', 'how', 'kind'):
            raise Problem('notes/%s.txt: unknown detail "%s".' % (slug, k))
        n[k] = v.strip()
    for k in ('title', 'name', 'date', 'category', 'summary', 'read'):
        if not n.get(k):
            raise Problem('notes/%s.txt: "%s:" is missing.' % (slug, k))
    if not re.match(r'^\d{4}-\d{2}-\d{2}$', n['date']):
        raise Problem('notes/%s.txt: date must look like 2026-11-01.' % slug)
    n['kind'] = n.get('kind', 'article')
    n['body'] = parts[1]
    return n


def render_note_body(n):
    body, first, para = [], True, []
    lines = n['body'].split('\n')
    section = None  # None, 'slides' or 'transcript'
    slides, transcript = [], []

    def flush():
        nonlocal first
        if para:
            body.append('      <p%s>%s</p>' % (' class="first"' if first else '', inline(' '.join(para))))
            first = False
            del para[:]
    for line in lines:
        s = line.strip()
        if s.startswith('//'):
            continue
        if s in ('slides:', 'transcript:'):
            flush()
            section = s[:-1]
            continue
        if section and line.startswith((' ', '\t')) and s:
            if '|' not in s:
                raise Problem('notes/%s.txt: "%s" needs the form "first part | second part".' % (n['slug'], s))
            a, c = [x.strip() for x in s.split('|', 1)]
            (slides if section == 'slides' else transcript).append((a, c))
            continue
        if not s:
            flush()
            continue
        section = None
        if s.startswith('# '):
            flush()
            body.append('      <h2>%s</h2>' % inline(s[2:]))
        elif s.startswith('> '):
            flush()
            body.append('      <blockquote>%s</blockquote>' % inline(s[2:]))
        else:
            para.append(s)
    flush()
    if slides:
        lis = []
        for f, alt in slides:
            p = os.path.join(ROOT, 'assets', 'img', 'notes', n['slug'], f)
            if not os.path.exists(p):
                raise Problem('notes/%s.txt: the image assets/img/notes/%s/%s does not exist.' % (n['slug'], n['slug'], f))
            w, h = image_size(p)
            lis.append('<li><img src="/assets/img/notes/%s/%s" width="%d" height="%d" loading="lazy" alt="%s"></li>' % (n['slug'], f, w, h, esc(alt, True)))
        body.append('      <div class="carousel" data-carousel>\n        <ol class="track">%s</ol>\n'
                    '        <div class="cbar"><span data-count aria-live="polite">1 / %d</span><span><button type="button" data-prev aria-label="Previous slide">&larr;</button>'
                    '<button type="button" data-next aria-label="Next slide">&rarr;</button></span></div>\n      </div>' % (''.join(lis), len(slides)))
    if transcript:
        items = ''.join('<li><h3>%s</h3><p>%s</p></li>' % (inline(a), inline(c)) for a, c in transcript)
        body.append('      <details class="transcript"><summary>Read it as text</summary><ol>%s</ol></details>' % items)
    return '\n'.join(body)


def render_note(n, tpl, prev, nxt):
    margin = '<p class="pull">%s</p>' % inline(n['margin']) if n.get('margin') else ''
    how = ''
    if n.get('how'):
        how = '      <aside class="how"><div class="l">%s</div><p>%s</p></aside>' % (inline(n.get('how-label', 'How this was written')), inline(n['how']))
    pager = ''
    for item, label, align in ((prev, 'Earlier', ''), (nxt, 'Next', '')):
        if item:
            pager += '    <a href="/notes/%s/"><span class="l">%s</span><span class="t">%s</span></a>\n' % (item['slug'], label, esc(plain(item['name'])))
        else:
            pager += '    <a href="/notes/"><span class="l">Back to</span><span class="t">All notes</span></a>\n'
    out = tpl
    for k, v in (('{{PAGETITLE}}', esc(plain(n['name'])) + ' \u00b7 Daniel Young'), ('{{DESC}}', esc(plain(n['summary']), True)),
                 ('{{URL}}', '/notes/%s/' % n['slug']), ('{{TITLE}}', esc(n['title'])), ('{{CAT}}', esc(n['category'])),
                 ('{{DATE_ISO}}', n['date']), ('{{DATE}}', long_date(n['date'])), ('{{READ}}', esc(n['read'])),
                 ('{{MARGIN}}', margin), ('{{BODY}}', render_note_body(n)), ('{{HOW}}', how), ('{{PAGER}}', pager.rstrip('\n'))):
        out = out.replace(k, v)
    return out


def render_note_row(n):
    return ('    <li><a class="post" href="/notes/%s/">\n'
            '      <div class="meta"><b>%s</b>%s</div>\n'
            '      <div class="txt"><h2>%s</h2><p>%s</p><span class="len">%s</span></div>\n'
            '    </a></li>') % (n['slug'], esc(n['category']), short_date(n['date']), esc(plain(n['name'])), inline(n['summary']), esc(n['read']))


def load_notes():
    ndir = os.path.join(CONTENT, 'notes')
    if not os.path.isdir(ndir):
        return []
    notes = [parse_note(f[:-4]) for f in sorted(os.listdir(ndir)) if f.endswith('.txt')]
    notes.sort(key=lambda n: n['date'], reverse=True)  # newest first
    return notes


def render_home_note(n):
    return ('    <a class="card ncard rv" href="/notes/%s/">\n'
            '      <span class="meta"><b>%s</b><span>%s</span></span>\n'
            '      <h3>%s</h3><p>%s</p><span class="len">%s</span>\n'
            '    </a>') % (n['slug'], esc(n['category']), short_date(n['date']), esc(plain(n['name'])), esc(plain(n['summary'])), esc(n['read']))


def render_home_lab(d):
    href = d.get('link') or '/lab/'
    ext = href.startswith('http')
    pic = d.get('card') or d.get('image')
    if pic:
        src, _, alt = pic.partition('|')
        src = src.strip()
        p = os.path.join(ROOT, 'assets', 'img', src)
        if not os.path.exists(p):
            raise Problem('_content/lab.txt: the image assets/img/%s does not exist.' % src)
        w, h = image_size(p)
        media = '<span class="cimg"><img src="/assets/img/%s" width="%d" height="%d" loading="lazy" alt="%s"></span>' % (src, w, h, esc(alt.strip(), True))
    else:  # no picture yet: the first letter, large, on a tinted block
        media = '<span class="cimg"><span class="ctile" aria-hidden="true">%s</span></span>' % esc(d['name'][:1])
    if not d.get('link') and is_hidden('lab-list'):  # nowhere to go yet, so not a link
        return ('    <div class="card lcard rv">\n'
                '      %s\n'
                '      <span class="kind">%s</span>\n'
                '      <h3>%s</h3><p>%s</p>\n'
                '    </div>') % (media, esc(d['kind']), esc(d['name']), esc(plain(d['summary'])))
    return ('    <a class="card lcard rv" href="%s"%s>\n'
            '      %s\n'
            '      <span class="kind">%s</span>\n'
            '      <h3>%s</h3><p>%s</p>\n'
            '    </a>') % (esc(href, True), ' target="_blank" rel="noopener"' if ext else '', media, esc(d['kind']), esc(d['name']), esc(plain(d['summary'])))


def build_notes(changed):
    if notes_hidden():  # keep the files, but send every notes address to the home page
        ndir = os.path.join(CONTENT, 'notes')
        for f in sorted(os.listdir(ndir)):
            if f.endswith('.txt'):
                if write_if_changed(os.path.join(ROOT, 'notes', f[:-4], 'index.html'), REDIRECT.format(name='Daniel Young', url='/')):
                    changed.append('notes/%s/index.html' % f[:-4])
        if write_if_changed(os.path.join(ROOT, 'notes', 'index.html'), REDIRECT.format(name='Daniel Young', url='/')):
            changed.append('notes/index.html')
        return 0
    ndir = os.path.join(CONTENT, 'notes')
    if not os.path.isdir(ndir):
        return 0
    notes = load_notes()
    tpl = read_tpl('note.html')
    for k, n in enumerate(notes):
        nxt = notes[k - 1] if k > 0 else None            # newer
        prev = notes[k + 1] if k + 1 < len(notes) else None  # older
        if write_if_changed(os.path.join(ROOT, 'notes', n['slug'], 'index.html'), render_note(n, tpl, prev, nxt)):
            changed.append('notes/%s/index.html' % n['slug'])
    rows = '\n'.join(render_note_row(n) for n in notes)
    if write_if_changed(os.path.join(ROOT, 'notes', 'index.html'), read_tpl('notes.html').replace('{{ROWS}}', rows)):
        changed.append('notes/index.html')
    return len(notes)


# ---------------------------------------------------------------- the Lab (own apps, sites and tools)
def parse_projects():
    path = os.path.join(CONTENT, 'lab.txt')
    out = []
    for n, block in enumerate(re.split(r'\n\s*\n', read(path).replace('\r\n', '\n')), 1):
        d = {}
        for line in block.split('\n'):
            if not line.strip() or line.lstrip().startswith('//'):
                continue
            if ':' not in line:
                raise Problem('_content/lab.txt: expected "name: value" but found "%s".' % line)
            k, v = line.split(':', 1)
            k = k.strip().lower()
            if k not in ('name', 'kind', 'year', 'summary', 'built', 'link', 'action', 'image', 'card'):
                raise Problem('_content/lab.txt: unknown detail "%s".' % k)
            d[k] = v.strip()
        if not d:
            continue
        for k in ('name', 'kind', 'summary'):
            if not d.get(k):
                raise Problem('_content/lab.txt: a project is missing "%s:" (%s).' % (k, d.get('name', 'block %d' % n)))
        out.append(d)
    return out


def render_project(d):
    meta = '<div class="meta"><b>%s</b>%s</div>' % (esc(d['kind']), esc(d.get('year', '')))
    inner = '<h2>%s</h2><p>%s</p>' % (esc(d['name']), inline(d['summary']))
    if d.get('built'):
        inner += '<span class="built">Built with %s</span>' % esc(d['built'])
    link = d.get('link')
    if link:
        inner += '<span class="go">%s &rarr;</span>' % esc(d.get('action', 'View'))
    shot = ''
    if d.get('image'):
        src, _, alt = d['image'].partition('|')
        src = src.strip()
        p = os.path.join(ROOT, 'assets', 'img', src)
        if not os.path.exists(p):
            raise Problem('_content/lab.txt: the image assets/img/%s does not exist.' % src)
        w, h = image_size(p)
        shot = '<figure class="shot"><span><img src="/assets/img/%s" width="%d" height="%d" loading="lazy" alt="%s"></span></figure>' % (src, w, h, esc(alt.strip(), True))
    cls = 'proj' if shot else 'proj empty'
    body = '%s<div class="txt">%s</div>%s' % (meta, inner, shot)
    if link:
        ext = link.startswith('http')
        return '    <li><a class="%s" href="%s"%s>%s</a></li>' % (cls, esc(link, True), ' target="_blank" rel="noopener"' if ext else '', body)
    return '    <li><div class="%s">%s</div></li>' % (cls, body)


# ---------------------------------------------------------------- simple text pages (e.g. privacy policies)
def parse_page(name):
    path = os.path.join(CONTENT, 'pages', name)
    text = read(path).replace('\r\n', '\n')
    parts = re.split(r'(?m)^---[ \t]*$', text, maxsplit=1)
    if len(parts) != 2:
        raise Problem('%s needs a line with just --- between the details and the page.' % name)
    d = {'facts': [], 'redirect': [], 'blocks': []}
    for line in parts[0].split('\n'):
        if not line.strip() or line.lstrip().startswith('//'):
            continue
        k, v = line.split(':', 1)
        k, v = k.strip().lower(), v.strip()
        if k == 'fact':
            a, c = v.split('|', 1)
            d['facts'].append((a.strip(), c.strip()))
        elif k == 'redirect-from':
            d['redirect'].append(v.strip('/'))
        elif k in ('path', 'title', 'name', 'description', 'back'):
            d[k] = v
        else:
            raise Problem('%s: unknown detail "%s".' % (name, k))
    for k in ('path', 'title', 'name', 'description', 'back'):
        if not d.get(k):
            raise Problem('%s: "%s:" is missing.' % (name, k))
    cur, para = None, []

    def flush():
        if para and cur is not None:
            cur['items'].append(('p', ' '.join(para)))
        del para[:]
    for raw in parts[1].split('\n'):
        line = raw.rstrip()
        if line.lstrip().startswith('//'):
            continue
        if not line.strip():
            flush()
        elif line.startswith('# '):
            flush()
            cur = {'heading': line[2:].strip(), 'items': []}
            d['blocks'].append(cur)
        elif line.startswith('- '):
            flush()
            if cur is None:
                raise Problem('%s: put a "# Heading" before the text.' % name)
            cur['items'].append(('li', line[2:].strip()))
        elif cur is None:
            raise Problem('%s: put a "# Heading" before the text.' % name)
        else:
            para.append(line.strip())
    flush()
    return d


def render_page(d, tpl):
    body = []
    for blk in d['blocks']:
        inner, items = '', blk['items']
        k = 0
        while k < len(items):
            if items[k][0] == 'li':
                lis = ''
                while k < len(items) and items[k][0] == 'li':
                    lis += '<li>%s</li>' % esc(items[k][1])
                    k += 1
                inner += '<ul>%s</ul>' % lis
            else:
                inner += '<p>%s</p>' % esc(items[k][1])
                k += 1
        body.append('<section class="txt rv"><h2>%s</h2><div>%s</div></section>' % (esc(blk['heading']), inner))
    facts = '\n'.join('        <div><dt>%s</dt><dd>%s</dd></div>' % (esc(a), esc(b)) for a, b in d['facts'])
    bits = [x.strip() for x in d['back'].split('|')]
    if len(bits) != 2:
        raise Problem('"back:" needs "link | label".')
    url = '/' + d['path'].strip('/') + '/'
    return fill_page(tpl, plain(d['name']) + ' \u00b7 Daniel Young', esc(plain(d['description']), True), url,
                     d['title'], facts, '\n'.join(body), '', '', bits[0], bits[1])


MOVED = [('projects', '/lab/', 'Lab'), ('work/chapter-and-verse', '/lab/glean/', 'Glean'), ('lab/chapter-and-verse', '/lab/glean/', 'Glean')]

REDIRECT = '''<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<title>{name} | Daniel Young</title>
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url={url}">
<link rel="canonical" href="https://danielyoung.work{url}">
</head>
<body>
<p>This page has moved to <a href="{url}">{name}</a>.</p>
</body>
</html>
'''


def read_order():
    out = []
    for line in read(os.path.join(CONTENT, 'order.txt')).split('\n'):
        line = line.strip()
        if line and not line.startswith('//'):
            out.append(line)
    return out


def read_keys(name, keys):
    d = {}
    for line in read(os.path.join(CONTENT, name)).split('\n'):
        if ':' in line and not line.strip().startswith('//'):
            k, v = line.split(':', 1)
            d[k.strip()] = v.strip()
    for k in keys:
        if not d.get(k):
            raise Problem('_content/%s: "%s:" is missing.' % (name, k))
    return d


def slugify(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')


def add_thumbs(html):
    """Give each internal link to /work/<slug>/ or /lab/<slug>/ a hover preview, when assets/img/thumbs/<slug>.jpg exists."""
    def f(m):
        slug = m.group(2)
        if os.path.exists(os.path.join(ROOT, 'assets', 'img', 'thumbs', slug + '.jpg')):
            return '<a href="%s" data-thumb="/assets/img/thumbs/%s.jpg"' % (m.group(1), slug)
        return m.group(0)
    return re.sub(r'<a href="(/(?:work|lab)/([a-z0-9-]+)/)"(?![^>]*data-thumb)', f, html)


def render_faqs():
    """Read _content/faqs.txt (section: / q: / a: lines). Returns (jump links, FAQ sections, schema.org JSON) for the FAQ page."""
    path = os.path.join(CONTENT, 'faqs.txt')
    if not os.path.exists(path):
        raise Problem('_content/faqs.txt is missing.')
    sections, q = [], None
    for line in read(path).split('\n'):
        t = line.strip()
        if not t or t.startswith('//'):
            continue
        if t.startswith('section:'):
            if q is not None:
                raise Problem('_content/faqs.txt: the question "%s" has no a: line.' % q)
            sections.append((t[8:].strip(), []))
        elif t.startswith('q:'):
            if not sections:
                raise Problem('_content/faqs.txt: a q: line comes before any section: line.')
            if q is not None:
                raise Problem('_content/faqs.txt: the question "%s" has no a: line.' % q)
            q = t[2:].strip()
        elif t.startswith('a:'):
            if q is None:
                raise Problem('_content/faqs.txt: an a: line has no q: line above it.')
            sections[-1][1].append((q, t[2:].strip()))
            q = None
        else:
            raise Problem('_content/faqs.txt: every line must start with section:, q: or a: (or //). Found: %s' % t[:60])
    if q is not None:
        raise Problem('_content/faqs.txt: the question "%s" has no a: line.' % q)
    sections = [(n, items) for n, items in sections if items]
    if not sections:
        raise Problem('_content/faqs.txt has no questions.')
    jump = '\n'.join('      <a href="#%s">%s</a>' % (slugify(n), esc(n)) for n, _ in sections)
    parts, entities = [], []
    for n, items in sections:
        rows = '\n'.join('        <details class="faq rv"><summary>%s</summary><p>%s</p></details>' % (esc(qq), add_thumbs(esc(aa))) for qq, aa in items)
        parts.append('      <h2 class="label rv" id="%s">%s</h2>\n      <div class="faqs">\n%s\n      </div>\n' % (slugify(n), esc(n), rows))
        for qq, aa in items:
            entities.append({'@type': 'Question', 'name': htmllib.unescape(plain(qq)),
                             'acceptedAnswer': {'@type': 'Answer', 'text': htmllib.unescape(plain(aa))}})
    data = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': entities}
    ld = '<script type="application/ld+json">%s</script>' % json.dumps(data, ensure_ascii=False).replace('</', '<\\/')
    return jump, '\n'.join(parts), ld


SITE = 'https://danielyoung.work'


def link_dhd(label, value_html):
    """In a case study's facts, "Through: DHD" links to DHD's own site."""
    if label.strip().lower() == 'through' and value_html.strip() == 'DHD':
        return '<a href="https://wearedhd.com" target="_blank" rel="noopener">DHD</a>'
    return value_html


def person_ld():
    return {'@type': 'Person', '@id': SITE + '/#person', 'name': 'Daniel Young', 'url': SITE + '/',
            'jobTitle': 'Head of Design',
            'description': 'Brand strategist and designer in Northern Ireland, creating brand strategy, identities and guidelines for charities, schools and organisations.',
            'worksFor': {'@type': 'Organization', 'name': 'DHD', 'url': 'https://wearedhd.com'},
            'address': {'@type': 'PostalAddress', 'addressRegion': 'Northern Ireland', 'addressCountry': 'GB'},
            'alumniOf': {'@type': 'CollegeOrUniversity', 'name': 'Ulster University'},
            'knowsAbout': ['Brand strategy', 'Brand identity', 'Visual identity design', 'Brand guidelines', 'Tone of voice', 'Website design'],
            'award': 'Yellow Pencil, D&AD New Blood Awards, 2022',
            'sameAs': ['https://www.linkedin.com/in/daniel-young/', 'https://www.instagram.com/danielyoung.work/', 'https://x.com/danielyoungwork']}


def ld_script(data):
    return '<script type="application/ld+json">%s</script>' % json.dumps(data, ensure_ascii=False).replace('</', '<\\/')


def home_ld():
    return ld_script({'@context': 'https://schema.org', '@graph': [
        {'@type': 'WebSite', '@id': SITE + '/#website', 'url': SITE + '/', 'name': 'Daniel Young', 'inLanguage': 'en-GB', 'publisher': {'@id': SITE + '/#person'}},
        person_ld()]})


def about_ld():
    return ld_script({'@context': 'https://schema.org', '@type': 'ProfilePage', 'url': SITE + '/about/', 'name': 'About Daniel Young', 'mainEntity': person_ld()})


def write_seo_files(paths, changed):
    """sitemap.xml and robots.txt. paths: the live, indexable pages."""
    urls = '\n'.join('  <url><loc>%s%s</loc></url>' % (SITE, p) for p in paths)
    sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n%s\n</urlset>\n' % urls
    if write_if_changed(os.path.join(ROOT, 'sitemap.xml'), sitemap):
        changed.append('sitemap.xml')
    robots = 'User-agent: *\nAllow: /\n\nSitemap: %s/sitemap.xml\n' % SITE
    if write_if_changed(os.path.join(ROOT, 'robots.txt'), robots):
        changed.append('robots.txt')


def build():
    order = read_order()
    studies = [parse_study(x) for x in order]
    lab_studies = load_lab_studies()
    for s in studies:
        PAGER_IMG['/work/%s/' % s['slug']] = land_src(s)
    for s in lab_studies:
        PAGER_IMG['/lab/%s/' % s['slug']] = land_src(s)
    ring = [s for s in studies if not (s['prev'] or s['next'])]
    case_tpl = read_tpl('case.html')
    changed = []
    for s in studies:
        if s['prev'] or s['next']:
            if not (s['prev'] and s['next']):
                raise Problem('%s.txt: give both "prev:" and "next:" or neither.' % s['slug'])
            prev, nxt = s['prev'], s['next']
        else:
            k = ring.index(s)
            p, n = ring[k - 1], ring[(k + 1) % len(ring)]
            prev = ['/work/%s/' % p['slug'], 'Previous', plain(p['name'])]
            nxt = ['/work/%s/' % n['slug'], 'Next', plain(n['name'])]
        if write_if_changed(os.path.join(ROOT, 'work', s['slug'], 'index.html'), render_case(s, case_tpl, prev, nxt)):
            changed.append('work/%s/index.html' % s['slug'])
    home = read_keys('home.txt', ('hero',))
    tpl = read_tpl('home.html')
    cards = '\n'.join(render_card(s, k) for k, s in enumerate(studies[:5]))
    mosaic = render_mosaic(studies[:5])
    head = ''
    for ext in ('jpg', 'jpeg', 'png', 'webp'):
        hp = os.path.join(ROOT, 'assets', 'img', 'headshot.' + ext)
        if os.path.exists(hp):
            w, h = image_size(hp) if ext in ('jpg', 'jpeg', 'png') else (1080, 1350)
            head = '<figure class="headshot rv"><img src="/assets/img/headshot.%s" width="%d" height="%d" alt="Daniel Young"></figure>' % (ext, w, h)
            break
    if not head:  # a space for the photo until the file is added
        head = '<div class="headshot rv" role="img" aria-label="Photo of Daniel to come"></div>'
    note_cards = '\n'.join(render_home_note(n) for n in load_notes()[:3])
    lab_cards = '\n'.join(render_home_lab(d) for d in parse_projects()[:4])
    out = tpl.replace('{{TAGLINE}}', esc(home.get('tagline', ''))).replace('{{HERO}}', esc(home['hero'])).replace('{{WORK}}', cards).replace('{{MOSAIC}}', mosaic).replace('{{HEADSHOT}}', head).replace('{{WORKCOUNT}}', str(len(studies))).replace('{{NOTES}}', note_cards).replace('{{LABCARDS}}', lab_cards).replace('{{LD}}', home_ld())
    if write_if_changed(os.path.join(ROOT, 'index.html'), out):
        changed.append('index.html')
    about = read_keys('about.txt', ('lede',))
    tpl = read_tpl('about.html')
    if write_if_changed(os.path.join(ROOT, 'about', 'index.html'), tpl.replace('{{LEDE}}', esc(about['lede'])).replace('{{GO_HEAD}}', GO_HEAD).replace('{{GO_SEED}}', GO_SEED).replace('{{LD}}', about_ld())):
        changed.append('about/index.html')
    if write_if_changed(os.path.join(ROOT, '404.html'), read_tpl('404.html')):
        changed.append('404.html')
    if write_if_changed(os.path.join(ROOT, 'contact', 'index.html'), read_tpl('contact.html')):
        changed.append('contact/index.html')
    jump, faq_html, faq_json = render_faqs()
    faq_page = read_tpl('faq.html').replace('{{JUMP}}', jump).replace('{{FAQS}}', faq_html).replace('{{FAQJSON}}', faq_json)
    if write_if_changed(os.path.join(ROOT, 'faq', 'index.html'), faq_page):
        changed.append('faq/index.html')
    seo_paths = ['/', '/about/', '/contact/', '/faq/'] + ['/work/%s/' % x['slug'] for x in studies] + ['/lab/%s/' % x['slug'] for x in lab_studies]
    write_seo_files(seo_paths, changed)
    rows = '\n'.join(render_row(s, k) for k, s in enumerate(studies))
    work_page = REDIRECT.format(name='Work', url='/#work') if is_hidden('work-list') else read_tpl('work.html').replace('{{ROWS}}', rows)
    if write_if_changed(os.path.join(ROOT, 'work', 'index.html'), work_page):
        changed.append('work/index.html')
    nnotes = build_notes(changed)
    # the old CV page is gone: /cv/ now sends people to About
    if write_if_changed(os.path.join(ROOT, 'cv', 'index.html'), REDIRECT.format(name='About', url='/about/')):
        changed.append('cv/index.html')
    rows = '\n'.join(render_project(d) for d in parse_projects())
    lab_page = REDIRECT.format(name='Daniel Young', url='/') if is_hidden('lab-list') else read_tpl('lab.html').replace('{{ROWS}}', rows)
    if write_if_changed(os.path.join(ROOT, 'lab', 'index.html'), lab_page):
        changed.append('lab/index.html')
    # pages that sit in the Lab (written up like a case study, but they are my own builds)
    for s in lab_studies:
        if write_if_changed(os.path.join(ROOT, 'lab', s['slug'], 'index.html'), render_case(s, case_tpl, s['prev'], s['next'], 'lab')):
            changed.append('lab/%s/index.html' % s['slug'])
    # old addresses that now redirect
    for old_dir, new_url, label in MOVED:
        if write_if_changed(os.path.join(ROOT, old_dir, 'index.html'), REDIRECT.format(name=label, url=new_url)):
            changed.append(old_dir + '/index.html')
    pdir = os.path.join(CONTENT, 'pages')
    npages = 0
    if os.path.isdir(pdir):
        for f in sorted(os.listdir(pdir)):
            if not f.endswith('.txt'):
                continue
            d = parse_page(f)
            npages += 1
            url = '/' + d['path'].strip('/') + '/'
            if write_if_changed(os.path.join(ROOT, d['path'].strip('/'), 'index.html'), render_page(d, case_tpl)):
                changed.append(d['path'].strip('/') + '/index.html')
            for old in d['redirect']:
                if write_if_changed(os.path.join(ROOT, old, 'index.html'), REDIRECT.format(name=plain(d['name']), url=url)):
                    changed.append(old + '/index.html')
    # warn about leftovers
    listed = set(order)
    for f in sorted(os.listdir(os.path.join(CONTENT, 'studies'))):
        if f.endswith('.txt') and f[:-4] not in listed:
            print('Note: _content/studies/%s is not in order.txt, so it is not on the site.' % f)
    for d in sorted(os.listdir(os.path.join(ROOT, 'work'))):
        if os.path.isfile(os.path.join(ROOT, 'work', d, 'index.html')) and d not in listed and ('work/' + d) not in [m[0] for m in MOVED]:
            if os.path.exists(os.path.join(CONTENT, 'studies', d + '.txt')):  # hidden: the text stays, the page sends people to Work
                if write_if_changed(os.path.join(ROOT, 'work', d, 'index.html'), REDIRECT.format(name='Work', url='/#work')):
                    changed.append('work/%s/index.html' % d)
            else:
                print('Note: work/%s/ still exists but is no longer in order.txt (the old page stays live until you delete that folder).' % d)
    print('Built %d case studies, %d notes, %d text pages, the home page, the About, Contact, Work, Lab and 404 pages.' % (len(studies), nnotes, npages))
    print('Changed: ' + (', '.join(changed) if changed else 'nothing (already up to date)'))


STARTER = '''name: {name}
title: One line about the project, shown big at the top of the page
description: One or two sentences for search results and link previews.
fact: Client | {name}
fact: Through | DHD
fact: Services | Brand Strategy, Visual Identity
card: One sentence for the home page: who they are and what you did.
home: 04-landscape.jpg + 05-portrait.jpg

---

// Everything below the --- line is the page, top to bottom.
// Put the images in assets/img/case-studies/{slug}/ then list them here.

images full:
  01-logo.jpg | Describe the image for screen readers.

# Overview

Write the first paragraph here.

Write the second paragraph here.

# Challenge

What the client needed.

images pp:
  02-first-portrait.jpg | Describe the image.
  03-second-portrait.jpg | Describe the image.

# Solution

What you did.

images:
  04-landscape.jpg | Describe the image.
  05-portrait.jpg | Describe the image.

# Results

How it went.
'''


def new_study(name):
    slug = re.sub(r'[^a-z0-9]+', '-', name.lower()).strip('-')
    if not slug:
        raise Problem('Give the case study a name, e.g. python3 _build.py new "Acme Ltd"')
    path = os.path.join(CONTENT, 'studies', slug + '.txt')
    if os.path.exists(path):
        raise Problem('%s already exists.' % os.path.relpath(path, ROOT))
    write_if_changed(path, STARTER.format(name=name, slug=slug))
    os.makedirs(os.path.join(ROOT, 'assets', 'img', 'case-studies', slug), exist_ok=True)
    op = os.path.join(CONTENT, 'order.txt')
    order = read_order()
    order.insert(0, slug)
    write_if_changed(op, '\n'.join(order) + '\n')
    print('Created _content/studies/%s.txt' % slug)
    print('Created assets/img/case-studies/%s/  (put the images here)' % slug)
    print('Added it to the top of _content/order.txt')
    print('Next: replace the placeholder text and image names in the .txt file, add the images, then run: python3 _build.py')


if __name__ == '__main__':
    try:
        if len(sys.argv) >= 2 and sys.argv[1] == 'new':
            new_study(' '.join(sys.argv[2:]).strip())
        elif len(sys.argv) == 1:
            build()
        else:
            print(__doc__)
    except Problem as e:
        print('\nProblem: %s\n' % e)
        sys.exit(1)
