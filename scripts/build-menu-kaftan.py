"""Draws the caftan layers of the menu builder entrance, all see-through so the page colour stays the page colour:
  braid-v.webp / braid-h.webp   silk braid with knots, repeats along its length
  zellige.webp                  zellige embroidered in the colour of the cloth, one repeating tile
  weave.webp                    the cloth itself, one repeating tile
  sweets.webp                   bowl of sweets, a frame of the hero film with its table linen taken out
Needs numpy, scipy, pillow and ffmpeg. Run: python3 scripts/build-menu-kaftan.py"""
import io, subprocess
import numpy as np
from PIL import Image
from scipy import ndimage as nd

OUT = 'public/images/menu-builder/kaftan-'
CLOTH = np.array([241, 231, 219], np.float32)  # middle of the section's ground
S = 2  # pixels per CSS pixel
pi = np.pi


def noise(h, w, s, seed):
    a = nd.gaussian_filter(np.random.default_rng(seed).standard_normal((h, w)).astype(np.float32), s, mode='wrap')
    return a / a.std()


def save(name, factor, **kw):
    """factor = brightness per colour relative to the cloth, stored as the thinnest paint that gives the same result"""
    t = np.clip(CLOTH * factor, 0, 255)
    a = np.where(t < CLOTH, (CLOTH - t) / CLOTH, (t - CLOTH) / (255 - CLOTH)).max(-1, keepdims=True)
    c = np.clip((t - CLOTH * (1 - a)) / np.maximum(a, 1e-3), 0, 255)
    rgba = np.round(np.concatenate([c, a * 255], -1)).astype(np.uint8)
    Image.fromarray(rgba, 'RGBA').save(f'{OUT}{name}.webp', method=6, **kw)


def relief(hm, silk, emb):
    """light from the upper left over a height map; wraps round so the edges meet"""
    G = lambda a, s: nd.gaussian_filter(a, s, mode='wrap')
    sm = G(hm, .9)
    gx = (np.roll(sm, -1, 1) - np.roll(sm, 1, 1)) * S / 2
    gy = (np.roll(sm, -1, 0) - np.roll(sm, 1, 0)) * S / 2
    dif = np.clip((gx * .392 + gy * .35 + .66) / np.sqrt(1 + (gx * gx + gy * gy) * .5), 0, 1.6) / .66
    occ = np.clip(G(sm, 7) - sm, 0, 4) * .060 + np.clip(np.roll(G(sm, 5), (9, 9), (0, 1)) - sm, 0, 7) * .040
    sl, el = G(silk, .8)[..., None], G(emb, .6)[..., None]
    nap = np.array([238, 228, 214], np.float32)
    col = (nap * (1 - sl) + np.array([214, 193, 164]) * sl) * (1 - el) + np.array([226, 210, 187]) * el
    sh = (1 + (dif - 1) * (.34 + .20 * sl[..., 0])) * (1 - np.clip(occ, 0, .5))
    out = col * np.clip(sh, .05, 3)[..., None] ** np.array([.80, 1., 1.22])
    return (out + np.clip(dif - 1.16, 0, 1)[..., None] * sl * np.array([70, 62, 50])) / nap


def braid(horizontal):
    L, half, s = 208, 32, 208 / 217.6  # 217.6 = 16 knots = 17 turns of the plait
    along, across = np.arange(L * S) / S / s, (np.arange(half * 2 * S) + .5) / S - half
    x, y = np.meshgrid(across / s, along)
    if horizontal: x, y = x.T, y.T
    P = 13.6
    yy = (y + P / 2) % P - P / 2
    bx, pl = np.abs(x) - 15, np.zeros_like(x)
    for j in range(3):
        k = 2 * pi * (y / 12.8 + j / 3)
        d = np.abs(bx - 4.2 * np.sin(k)) / np.sqrt(1 + (4.2 * pi / 6.4 * np.cos(k)) ** 2)
        pl = np.maximum(pl, np.where(d < 2.1, np.sqrt(np.clip(1 - (d / 2.1) ** 2, 0, 1)) * 1.3 + .9 * np.sin(2 * k) + 1.6, 0))
    for o in (-6.4, 6.4):
        d = np.abs(bx - o) / 1.1
        pl = np.maximum(pl, np.where(d < 1, np.sqrt(np.clip(1 - d * d, 0, 1)) * 1.1 + .8 + .2 * np.sin((y + bx) * 2 * pi * 107 / 217.6), 0))
    al = (np.abs(bx) < 7.6) & (pl > .05)
    R = 6.1
    r = np.hypot(x, yy) / R
    z = np.sqrt(np.clip(1 - r * r, 0, 1))
    la = np.arcsin(np.clip(yy / R, -1, 1))
    lo = np.arcsin(np.clip(x / R / np.maximum(np.cos(la), .05), -1, 1))
    wv = np.sin((lo + la) * 6.5) * np.sign(np.sin((lo - la) * 3.25)) * .5 + np.sin((lo - la) * 6.5) * .5
    hm = np.where(al, .6 + pl, 0)
    hm = np.where(r < 1, np.maximum(hm, z * 6.2 + 4.4 + .42 * wv * z), hm) * s
    F = relief(hm, np.maximum(al, r < 1).astype(np.float64), np.zeros_like(hm))
    edge = np.clip((half - np.abs(x * s)) / 5, 0, 1)[..., None]
    save(f"braid-{'h' if horizontal else 'v'}", 1 + (F - 1) * edge, quality=90, alpha_quality=95)


def zellige():
    """eight-pointed stars and crosses, each star cut into kites around a smaller star"""
    p = 104
    Y, X = np.mgrid[0:p * S, 0:p * S] / S
    a, b = X / p - .5, Y / p - .5
    i, j = np.round(a), np.round(b)
    a, b, k = a - i, b - j, .3536
    sq = lambda x, y, q: np.minimum(np.maximum(abs(x), abs(y)) - q, (abs(x) + abs(y)) * .7071 - q)
    o = sq(a, b, k)
    c, s = np.cos(pi / 8), np.sin(pi / 8)
    a2, b2 = a * c + b * s, -a * s + b * c
    d = np.minimum(abs(o), abs(sq(a2, b2, k * .46)))
    th = np.arctan2(b2, a2)
    t, r = th - np.round(th / (pi / 4)) * pi / 4, np.hypot(a, b)
    d = np.minimum(d, np.hypot(r * np.sin(t), np.maximum(np.maximum(.23 - r * np.cos(t), r * np.cos(t) - .383), 0)))
    u, v = (X / p) % 1, (Y / p) % 1  # the cross sits on the corners of the tile
    u, v = np.minimum(u, 1 - u), np.minimum(v, 1 - v)
    d = np.minimum(d, np.where(o > 0, abs((u + v) * .7071 - .085), 9)) * p
    thread = np.where(d < 1.5, np.sqrt(np.clip(1 - (d / 1.5) ** 2, 0, 1)) * 1.5 + .28 * np.sin((X + Y) * 2 * pi * 41 / p), 0)
    save('zellige', relief(thread * .96, np.zeros_like(d), np.clip((1.5 - d) * 2 + .5, 0, 1)), quality=88, alpha_quality=90)


def weave():
    n = 120 * S
    hm = noise(n, n, .9, 5) * .045 + noise(n, n, 2.2, 7) * .05
    save('weave', relief(hm, np.zeros_like(hm), np.zeros_like(hm)), quality=40, alpha_quality=40)


def sweets():
    png = subprocess.run(['ffmpeg', '-v', 'error', '-ss', '16', '-i', 'public/hero-reel-v4.mp4', '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], capture_output=True, check=True).stdout
    im = Image.open(io.BytesIO(png)).convert('RGB')
    w, h = im.size
    p = np.asarray(im.crop((0, int(h * .10), w, h)), np.float32)
    p = np.clip(p / np.array([196, 166, 136]), 0, 1)
    g = (p @ np.array([.30, .59, .11]))[..., None]
    p = np.clip(1 - np.clip(1 - g - (p - g) * .85, 0, 1) * np.array([.80, .95, 1.13]), 0, 1)
    save('sweets', 1 - (1 - p) * .80, quality=88, alpha_quality=90)


braid(False); braid(True); zellige(); weave(); sweets()
