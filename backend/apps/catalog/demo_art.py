"""Procedural product illustrations for demo data.

These are neutral, logo-free drawings so the demo catalog looks finished
without using anyone's product photography. Replace them with real photos
from the dashboard before launch.
"""

import io
import random

from PIL import Image, ImageDraw, ImageFilter

SS = 3  # supersampling factor
SIZE = 1200


def _hex(color: str, alpha: int = 255):
    color = color.lstrip("#")
    return tuple(int(color[i : i + 2], 16) for i in (0, 2, 4)) + (alpha,)


def _shade(color: str, factor: float):
    r, g, b, _ = _hex(color)
    if factor >= 1:
        f = factor - 1
        return (int(r + (255 - r) * f), int(g + (255 - g) * f), int(b + (255 - b) * f), 255)
    return (int(r * factor), int(g * factor), int(b * factor), 255)


def _canvas(w=SIZE, h=SIZE):
    return Image.new("RGBA", (w * SS, h * SS), (0, 0, 0, 0))


def _s(*values):
    return [v * SS for v in values]


def _gradient(size, start, end, angle=135):
    w, h = size
    # Rotate an oversized square and crop the centre so no empty corners remain.
    d = int((w * w + h * h) ** 0.5) + 2
    square = Image.linear_gradient("L").resize((d, d)).rotate(angle - 90, resample=Image.Resampling.BICUBIC)
    left, top = (d - w) // 2, (d - h) // 2
    base = square.crop((left, top, left + w, top + h))
    a = Image.new("RGBA", size, start)
    b = Image.new("RGBA", size, end)
    return Image.composite(b, a, base)


def _wallpaper(size, palette, seed=7):
    """Soft, blurred colour-field wallpaper for screens."""
    w, h = size
    img = _gradient(size, _hex(palette[0]), _hex(palette[1]), 120)
    rnd = random.Random(seed)
    blobs = Image.new("RGBA", size, (0, 0, 0, 0))
    d = ImageDraw.Draw(blobs)
    for i in range(5):
        color = _hex(palette[(i + 2) % len(palette)], 170)
        cx, cy = rnd.uniform(0.1, 0.9) * w, rnd.uniform(0.2, 1.0) * h
        r = rnd.uniform(0.25, 0.5) * max(w, h)
        d.ellipse([cx - r, cy - r * 0.6, cx + r, cy + r * 0.6], fill=color)
    blobs = blobs.filter(ImageFilter.GaussianBlur(max(w, h) * 0.08))
    img.alpha_composite(blobs)
    return img


def _rounded_mask(size, radius):
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=255)
    return mask


def _paste_rounded(canvas, img, xy, radius):
    canvas.paste(img, xy, _rounded_mask(img.size, radius))


def _shadow(canvas, box, blur=40, opacity=70):
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(layer).ellipse(_s(*box), fill=(20, 16, 12, opacity))
    layer = layer.filter(ImageFilter.GaussianBlur(blur * SS))
    canvas.alpha_composite(layer)


def _finish(canvas, w=SIZE, h=SIZE) -> bytes:
    out = canvas.resize((w, h), Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    out.save(buffer, format="PNG", optimize=True)
    return buffer.getvalue()


def laptop(body: str, palette, seed=1, wide=False) -> bytes:
    canvas = _canvas()
    x0, x1 = (150, 1050) if wide else (190, 1010)
    top, hinge = (240, 790) if wide else (270, 770)
    _shadow(canvas, (x0 - 40, hinge + 30, x1 + 40, hinge + 90), blur=28, opacity=90)
    d = ImageDraw.Draw(canvas)
    # lid
    d.rounded_rectangle(_s(x0, top, x1, hinge), radius=34 * SS, fill=_shade(body, 0.92))
    d.rounded_rectangle(_s(x0 + 8, top + 8, x1 - 8, hinge - 2), radius=28 * SS, fill=(14, 14, 16, 255))
    screen_box = _s(x0 + 26, top + 26, x1 - 26, hinge - 22)
    wall = _wallpaper((screen_box[2] - screen_box[0], screen_box[3] - screen_box[1]), palette, seed)
    _paste_rounded(canvas, wall, (screen_box[0], screen_box[1]), 10 * SS)
    # glass highlight
    glare = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(glare).polygon(
        _s(x0 + 26, top + 26, x0 + 360, top + 26, x0 + 120, hinge - 22, x0 + 26, hinge - 22), fill=(255, 255, 255, 18)
    )
    canvas.alpha_composite(glare)
    # camera notch
    cx = (x0 + x1) / 2
    d.rounded_rectangle(_s(cx - 52, top + 24, cx + 52, top + 46), radius=10 * SS, fill=(14, 14, 16, 255))
    d.ellipse(_s(cx - 5, top + 30, cx + 5, top + 40), fill=(40, 44, 54, 255))
    # base
    d.polygon(_s(x0 - 70, hinge, x1 + 70, hinge, x1 + 40, hinge + 34, x0 - 40, hinge + 34), fill=_shade(body, 0.86))
    d.rectangle(_s(x0 - 70, hinge, x1 + 70, hinge + 6), fill=_shade(body, 1.08))
    d.rounded_rectangle(_s(cx - 90, hinge, cx + 90, hinge + 12), radius=8 * SS, fill=_shade(body, 0.72))
    return _finish(canvas)


def phone(body: str, palette, seed=2) -> bytes:
    canvas = _canvas()
    _shadow(canvas, (300, 1010, 900, 1080), blur=26, opacity=80)
    # back device
    back = _canvas()
    bd = ImageDraw.Draw(back)
    bx0, by0, bx1, by1 = 250, 150, 610, 1000
    bd.rounded_rectangle(_s(bx0, by0, bx1, by1), radius=78 * SS, fill=_shade(body, 0.8))
    bd.rounded_rectangle(_s(bx0 + 6, by0 + 6, bx1 - 6, by1 - 6), radius=72 * SS, fill=_hex(body))
    plate = _s(bx0 + 26, by0 + 26, bx0 + 196, by0 + 196)
    bd.rounded_rectangle(plate, radius=48 * SS, fill=_shade(body, 0.9))
    for lx, ly in ((bx0 + 70, by0 + 70), (bx0 + 70, by0 + 152), (bx0 + 152, by0 + 111)):
        bd.ellipse(_s(lx - 34, ly - 34, lx + 34, ly + 34), fill=(36, 36, 40, 255))
        bd.ellipse(_s(lx - 24, ly - 24, lx + 24, ly + 24), fill=(12, 14, 20, 255))
        bd.ellipse(_s(lx - 9, ly - 12, lx + 3, ly), fill=(70, 80, 110, 255))
    back = back.rotate(6, resample=Image.Resampling.BICUBIC, center=(430 * SS, 575 * SS))
    canvas.alpha_composite(back)
    # front device
    d = ImageDraw.Draw(canvas)
    fx0, fy0, fx1, fy1 = 560, 190, 920, 1040
    d.rounded_rectangle(_s(fx0, fy0, fx1, fy1), radius=78 * SS, fill=_shade(body, 0.78))
    d.rounded_rectangle(_s(fx0 + 7, fy0 + 7, fx1 - 7, fy1 - 7), radius=71 * SS, fill=(10, 10, 12, 255))
    sb = _s(fx0 + 20, fy0 + 20, fx1 - 20, fy1 - 20)
    wall = _wallpaper((sb[2] - sb[0], sb[3] - sb[1]), palette, seed)
    _paste_rounded(canvas, wall, (sb[0], sb[1]), 58 * SS)
    cx = (fx0 + fx1) / 2
    d.rounded_rectangle(_s(cx - 58, fy0 + 40, cx + 58, fy0 + 76), radius=18 * SS, fill=(6, 6, 8, 255))
    return _finish(canvas)


def tablet(body: str, palette, seed=3) -> bytes:
    canvas = _canvas()
    _shadow(canvas, (230, 1000, 970, 1070), blur=26, opacity=80)
    d = ImageDraw.Draw(canvas)
    x0, y0, x1, y1 = 240, 170, 960, 1010
    d.rounded_rectangle(_s(x0, y0, x1, y1), radius=54 * SS, fill=_shade(body, 0.85))
    d.rounded_rectangle(_s(x0 + 6, y0 + 6, x1 - 6, y1 - 6), radius=48 * SS, fill=(12, 12, 14, 255))
    sb = _s(x0 + 30, y0 + 30, x1 - 30, y1 - 30)
    wall = _wallpaper((sb[2] - sb[0], sb[3] - sb[1]), palette, seed)
    _paste_rounded(canvas, wall, (sb[0], sb[1]), 26 * SS)
    d.ellipse(_s((x0 + x1) / 2 - 6, y0 + 12, (x0 + x1) / 2 + 6, y0 + 24), fill=(40, 44, 54, 255))
    return _finish(canvas)


def earbuds_case(body: str, seed=4) -> bytes:
    canvas = _canvas()
    _shadow(canvas, (330, 820, 870, 880), blur=24, opacity=70)
    d = ImageDraw.Draw(canvas)
    x0, y0, x1, y1 = 360, 380, 840, 840
    d.rounded_rectangle(_s(x0, y0, x1, y1), radius=150 * SS, fill=_shade(body, 0.9))
    d.rounded_rectangle(_s(x0 + 4, y0 + 4, x1 - 4, y1 - 8), radius=146 * SS, fill=_hex(body))
    d.line(_s(x0 + 8, y0 + 150, x1 - 8, y0 + 150), fill=_shade(body, 0.82), width=3 * SS)
    d.ellipse(_s(590, 500, 610, 520), fill=(120, 200, 140, 255))
    highlight = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(highlight).rounded_rectangle(_s(x0 + 40, y0 + 30, x0 + 160, y1 - 60), radius=60 * SS,
                                                fill=(255, 255, 255, 40))
    canvas.alpha_composite(highlight.filter(ImageFilter.GaussianBlur(14 * SS)))
    return _finish(canvas)


def mouse(body: str, seed=5) -> bytes:
    canvas = _canvas()
    _shadow(canvas, (420, 930, 780, 990), blur=24, opacity=80)
    d = ImageDraw.Draw(canvas)
    d.rounded_rectangle(_s(440, 200, 760, 960), radius=160 * SS, fill=_shade(body, 0.86))
    d.rounded_rectangle(_s(448, 208, 752, 950), radius=152 * SS, fill=_hex(body))
    d.line(_s(600, 240, 600, 520), fill=_shade(body, 0.85), width=3 * SS)
    shine = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(shine).ellipse(_s(480, 240, 640, 700), fill=(255, 255, 255, 50))
    canvas.alpha_composite(shine.filter(ImageFilter.GaussianBlur(30 * SS)))
    return _finish(canvas)


def pencil(body: str, seed=6) -> bytes:
    layer = _canvas()
    d = ImageDraw.Draw(layer)
    d.rounded_rectangle(_s(560, 120, 640, 1000), radius=40 * SS, fill=_hex(body))
    d.rounded_rectangle(_s(566, 126, 634, 994), radius=34 * SS, fill=_shade(body, 1.05))
    d.polygon(_s(560, 1000, 640, 1000, 606, 1090, 594, 1090), fill=_shade(body, 0.92))
    d.polygon(_s(594, 1090, 606, 1090, 601, 1110, 599, 1110), fill=(60, 60, 64, 255))
    d.rectangle(_s(560, 300, 640, 306), fill=_shade(body, 0.9))
    layer = layer.rotate(-38, resample=Image.Resampling.BICUBIC, center=(600 * SS, 600 * SS))
    canvas = _canvas()
    _shadow(canvas, (330, 900, 900, 960), blur=24, opacity=60)
    canvas.alpha_composite(layer)
    return _finish(canvas)


def charger(body: str, seed=7) -> bytes:
    canvas = _canvas()
    _shadow(canvas, (380, 860, 820, 920), blur=24, opacity=80)
    d = ImageDraw.Draw(canvas)
    d.rounded_rectangle(_s(400, 380, 800, 880), radius=70 * SS, fill=_shade(body, 0.88))
    d.rounded_rectangle(_s(406, 386, 794, 870), radius=64 * SS, fill=_hex(body))
    d.rounded_rectangle(_s(560, 600, 640, 630), radius=14 * SS, fill=(40, 40, 44, 255))
    d.rounded_rectangle(_s(570, 608, 630, 622), radius=6 * SS, fill=(90, 90, 96, 255))
    for x in (540, 660):
        d.rounded_rectangle(_s(x - 14, 300, x + 14, 390), radius=6 * SS, fill=(196, 196, 200, 255))
    return _finish(canvas)


DRAWERS = {
    "laptop": laptop,
    "laptop_wide": lambda body, palette, seed=1: laptop(body, palette, seed, wide=True),
    "phone": phone,
    "tablet": tablet,
    "earbuds": lambda body, palette=None, seed=4: earbuds_case(body, seed),
    "mouse": lambda body, palette=None, seed=5: mouse(body, seed),
    "pencil": lambda body, palette=None, seed=6: pencil(body, seed),
    "charger": lambda body, palette=None, seed=7: charger(body, seed),
}


def render(kind: str, body: str, palette, seed: int = 1) -> bytes:
    return DRAWERS[kind](body, palette, seed=seed)

