# ほしなわ：アイコンと、リンクを貼ったときに出る絵を作る。
# 使い方： python tools/make_icons.py   （Pillow が要る）
import math, os, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')
NIGHT_TOP, NIGHT_MID, NIGHT_BOT = (8, 10, 36), (26, 22, 78), (74, 40, 116)
GOLD, MINT, ROSE, INK, COMET = (255, 227, 161), (143, 232, 208), (255, 143, 163), (42, 16, 53), (255, 248, 225)

def lerp(a, b, t): return a + (b - a) * t
def mix(c1, c2, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(lerp(a, b, t))) for a, b in zip(c1, c2))

def sky(w, h):
    im = Image.new('RGB', (w, h)); d = ImageDraw.Draw(im)
    for y in range(h):
        t = y / (h - 1)
        c = mix(NIGHT_TOP, NIGHT_MID, t / 0.6) if t < 0.6 else mix(NIGHT_MID, NIGHT_BOT, (t - 0.6) / 0.4)
        d.line([(0, y), (w, y)], fill=c)
    return im.convert('RGBA')

def stars(im, n, seed, unit):
    d = ImageDraw.Draw(im); rnd = random.Random(seed); w, h = im.size
    for _ in range(n):
        x, y, r = rnd.random() * w, rnd.random() * h, unit * (0.0016 + rnd.random() * 0.003)
        col = GOLD if rnd.random() < 0.25 else (214, 224, 255)
        d.ellipse([x - r, y - r, x + r, y + r], fill=col + (int(110 + rnd.random() * 120),))

def motif(im, cx, cy, S):
    """輪になった尾・中のやみのこ・輪を閉じるほうき星。全体の幅はおよそ 0.64*S。"""
    rx, ry, rot = 0.27 * S, 0.205 * S, math.radians(-14)
    a0, total, N = math.radians(-52), math.radians(360 + 30), 900
    pts = []
    for i in range(N + 1):
        t = i / N
        a = a0 - t * total
        k = 1 + 0.2 * max(0.0, 1 - t / 0.13)          # 尾の先は少し外から入ってくる
        x, y = math.cos(a) * rx * k, math.sin(a) * ry * k
        pts.append((cx + x * math.cos(rot) - y * math.sin(rot), cy + x * math.sin(rot) + y * math.cos(rot), t))
    glow = Image.new('RGBA', im.size, (0, 0, 0, 0)); gd = ImageDraw.Draw(glow)
    for x, y, t in pts[::3]:
        r = S * lerp(0.03, 0.075, t)
        gd.ellipse([x - r, y - r, x + r, y + r], fill=mix(MINT, GOLD, t) + (26,))
    hx, hy, _ = pts[-1]
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(S * 0.03)))
    halo = Image.new('RGBA', im.size, (0, 0, 0, 0))
    r = S * 0.12
    ImageDraw.Draw(halo).ellipse([hx - r, hy - r, hx + r, hy + r], fill=GOLD + (125,))
    im.alpha_composite(halo.filter(ImageFilter.GaussianBlur(S * 0.06)))
    d = ImageDraw.Draw(im)
    for x, y, t in pts:                                # 尾：古いほうは細くみどり、頭に近いほど太く金色
        r = S * lerp(0.008, 0.026, t ** 0.8)
        d.ellipse([x - r, y - r, x + r, y + r], fill=mix(MINT, GOLD, t ** 0.9) + (255,))
    # 中のやみのこ
    ex, ey, er = cx - 0.012 * S, cy + 0.012 * S, 0.092 * S
    d.ellipse([ex - er * 1.04, ey - er * 0.96, ex + er * 1.04, ey + er * 0.96], fill=ROSE + (255,))
    hl = Image.new('RGBA', im.size, (0, 0, 0, 0)); hd = ImageDraw.Draw(hl)
    hd.ellipse([ex - er * 0.66, ey - er * 0.62, ex - er * 0.02, ey - er * 0.22], fill=(255, 255, 255, 64))
    im.alpha_composite(hl)
    d = ImageDraw.Draw(im)
    dx, dy = hx - ex, hy - ey; dl = math.hypot(dx, dy) or 1; dx, dy = dx / dl, dy / dl
    for sgn in (-1, 1):
        px, py, pr = ex + dx * er * 0.2 + sgn * er * 0.36 * -dy, ey + dy * er * 0.2 + sgn * er * 0.36 * dx, er * 0.17
        d.ellipse([px - pr, py - pr, px + pr, py + pr], fill=INK + (255,))
    # ほうき星
    ro, ri, sr = 0.118 * S, 0.043 * S, math.radians(24)
    poly = []
    for i in range(8):
        a = sr + i * math.pi / 4; r = ri if i % 2 else ro
        poly.append((hx + math.cos(a) * r, hy + math.sin(a) * r))
    d.polygon(poly, fill=GOLD + (255,))
    r = 0.052 * S
    d.ellipse([hx - r, hy - r, hx + r, hy + r], fill=COMET + (255,))

def icon_base(size=2048):
    im = sky(size, size)
    stars(im, 46, 7, size)
    motif(im, size * 0.5, size * 0.53, size)
    return im

def font(size, names):
    for n in names:
        p = os.path.join('C:/Windows/Fonts', n)
        if os.path.exists(p):
            try: return ImageFont.truetype(p, size)
            except Exception: pass
    return ImageFont.load_default()

def og(w=2400, h=1260):
    im = sky(w, h)
    stars(im, 90, 11, h)
    motif(im, w * 0.79, h * 0.52, h * 1.0)
    title = font(330, ['yumindb.ttf', 'yuminb.ttf', 'BIZ-UDMinchoM.ttc', 'msmincho.ttc', 'meiryob.ttc'])
    body = font(70, ['YuGothB.ttc', 'meiryob.ttc', 'BIZ-UDGothicB.ttc', 'msgothic.ttc'])
    glow = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(glow).text((150, 330), 'ほしなわ', font=title, fill=GOLD + (120,))
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(26)))
    d = ImageDraw.Draw(im)
    d.text((150, 330), 'ほしなわ', font=title, fill=GOLD + (255,))
    d.text((160, 760), '尾で囲んで、夜明けまで空を守ろう', font=body, fill=COMET + (255,))
    d.text((160, 870), 'スマホでもパソコンでも、すぐ遊べる', font=body, fill=(214, 220, 255, 220))
    return im

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    base = icon_base()
    for name, s in (('icon-512.png', 512), ('icon-192.png', 192), ('apple-touch-icon.png', 180), ('favicon-48.png', 48)):
        base.resize((s, s), Image.LANCZOS).convert('RGB').save(os.path.join(OUT, name), optimize=True)
    og().resize((1200, 630), Image.LANCZOS).convert('RGB').save(os.path.join(OUT, 'og.png'), optimize=True)
    print('made:', ', '.join(sorted(os.listdir(OUT))))
