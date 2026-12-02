#!/usr/bin/env python3
"""Draws the link preview image (1200 x 630) for every pass page.

Reads scripts/og-passes.json, written by generate-passes.js, and writes
img/og/<state>/<slug>.png. The images name the pass but never show a status:
they are made ahead of time, and a stale "OPEN" in a text preview would be
worse than none.

Run after generate-passes.js:  python3 scripts/gen-og.py
"""
import json, os, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
W, H = 1200, 630
BG = (10, 10, 10)
FG = (241, 243, 247)
DIM = (161, 166, 176)
FAINT = (107, 114, 128)
GREEN = (34, 197, 94)

USER_FONTS = os.path.expanduser('~/Library/Fonts')
HEAVY = os.path.join(USER_FONTS, 'OverusedGrotesk-ExtraBold.ttf')   # SIL Open Font License
BOOK = os.path.join(USER_FONTS, 'OverusedGrotesk-Book.ttf')
MONO = '/System/Library/Fonts/Supplemental/Courier New Bold.ttf'


def font(path, size):
    return ImageFont.truetype(path, size)


def spaced(draw, xy, text, f, fill, tracking):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=f, fill=fill)
        x += draw.textlength(ch, font=f) + tracking
    return x


def wrap(draw, words, f, width):
    lines, cur = [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if draw.textlength(t, font=f) <= width or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def background(seed):
    img = Image.new('RGB', (W, H), BG)
    # soft green glow in the top left, like the site's hero
    glow = Image.new('L', (W, H), 0)
    ImageDraw.Draw(glow).ellipse((-380, -420, 760, 360), fill=60)
    glow = glow.filter(ImageFilter.GaussianBlur(140))
    img.paste(Image.new('RGB', (W, H), (22, 120, 60)), (0, 0), glow)
    # a ridge line along the bottom, different for every pass
    rnd = random.Random(seed)
    d = ImageDraw.Draw(img)
    for layer, (base, amp, col) in enumerate([(520, 70, (17, 19, 22)), (565, 45, (13, 15, 17))]):
        pts, x = [(0, H)], 0
        y = base
        while x <= W:
            pts.append((x, y))
            x += rnd.randint(40, 110)
            y = max(base - amp, min(base + amp // 2, y + rnd.randint(-amp, amp)))
        pts += [(W, base), (W, H)]
        d.polygon(pts, fill=col)
    return img


def draw_card(p, icon):
    img = background(p['file'])
    d = ImageDraw.Draw(img)
    X = 72

    # brand row
    img.paste(icon, (X, 58), icon)
    spaced(d, (X + 78, 78), 'Pass Checker//', font(MONO, 26), GREEN, 0.5)

    # eyebrow: STATE · ROUTE
    eyebrow = p['region'].upper() + ((' · ' + p['route'].upper()) if p['route'] else '')
    spaced(d, (X, 186), eyebrow, font(MONO, 24), GREEN, 3)

    # headline, as big as fits in three lines
    words = ('Is %s open right now?' % p['short']).split()
    for size in range(96, 47, -4):
        f = font(HEAVY, size)
        lines = wrap(d, words, f, W - 2 * X)
        lh = int(size * 1.04)
        if len(lines) <= 3 and len(lines) * lh <= 250:
            break
    y = 232
    for ln in lines:
        d.text((X, y), ln, font=f, fill=FG)
        y += lh

    # what the page has
    if p['seasonal']:
        sub = 'Winter closure dates, live status and summit temperature'
    elif p['cams']:
        sub = 'Live status, restrictions, summit temperature and webcams'
    else:
        sub = 'Live status, restrictions and summit temperature'
    d.text((X, y + 30), sub, font=font(BOOK, 30), fill=DIM)

    # footer
    spaced(d, (X, H - 60), 'passchecker.app', font(MONO, 22), FAINT, 1)
    out = os.path.join(ROOT, p['file'])
    os.makedirs(os.path.dirname(out), exist_ok=True)
    img.quantize(colors=96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(out, optimize=True)


def main():
    passes = json.load(open(os.path.join(HERE, 'og-passes.json')))
    icon = Image.open(os.path.join(ROOT, 'icon.png')).convert('RGBA').resize((60, 60), Image.LANCZOS)
    mask = Image.new('L', icon.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, 59, 59), radius=14, fill=255)
    icon.putalpha(mask)
    for p in passes:
        draw_card(p, icon)
    print('Drew %d link preview images in img/og/' % len(passes))


if __name__ == '__main__':
    main()
