# Erzeugt die Tasten-Symbole für das Stream-Deck-Plugin
from PIL import Image, ImageDraw, ImageFont
import os
OUT = os.path.join(os.path.dirname(__file__), 'com.presenterpro.remote.sdPlugin', 'imgs')
ICONS = {
  'next': ('▶', '#2a6fd6'), 'prev': ('◀', '#2a6fd6'), 'nextItem': ('⏭', '#3a4a66'), 'prevItem': ('⏮', '#3a4a66'),
  'black': ('■', '#7a1f22'), 'clear': ('T', '#7a5410'), 'clearAll': ('✕', '#444a55'), 'scene': ('▦', '#5a3f8a'), 'countdown': ('⏱', '#8a5a10'), 'listNext': ('♫▶', '#1f7a5a'), 'listPrev': ('◀♫', '#1f7a5a'), 'listNextSong': ('♫⏭', '#16503c'), 'listPrevSong': ('⏮♫', '#16503c'), 'listClear': ('♫T', '#7a5410'), 'photo': ('◉', '#8a1d22'), 'cameraPreset': ('⌖', '#1d5f8a'), 'cameraLive': ('👁', '#3a4a66'), 'photoToggle': ('◉/', '#3a4a66'),
  'plugin': ('P', '#2a6fd6'), 'category': ('P', '#2a6fd6'),
}
FONTS = ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/System/Library/Fonts/Supplemental/Arial Unicode.ttf']
font_path = next((f for f in FONTS if os.path.exists(f)), None)
def draw(sym, color, size, bg=True):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    if bg: d.rounded_rectangle([0, 0, size - 1, size - 1], radius=size // 6, fill=color)
    f = ImageFont.truetype(font_path, int(size * 0.5)) if font_path else ImageFont.load_default()
    d.text((size / 2, size / 2 - size * 0.08 if bg else size / 2), sym, font=f, fill='white', anchor='mm')
    return im
for name, (sym, color) in ICONS.items():
    if name in ('plugin', 'category'):
        for s, suffix in ((28, ''), (56, '@2x')): draw(sym, color, s).save(f'{OUT}/{name}{suffix}.png')
        continue
    for s, suffix in ((72, ''), (144, '@2x')): draw(sym, color, s).save(f'{OUT}/{name}_key{suffix}.png')
    for s, suffix in ((20, ''), (40, '@2x')): draw(sym, color, s, bg=False).save(f'{OUT}/{name}{suffix}.png')
