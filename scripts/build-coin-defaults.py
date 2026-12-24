"""Crop the bundled, credited two-sided series scans into shared reference images.

Requires Pillow. Existing hand-curated files outside the list are left alone.
The original images and their credits are in public/specimens/series.
"""
import re
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
source = root / 'src/seriesPhotos.ts'
credits = (root / 'public/specimens/series/credits.txt').read_text(encoding='utf-8')
keys = set('''indian-cent lincoln-cent-wheat barber-dime mercury-dime draped-bust-dollar
trade-dollar morgan-dollar peace-dollar eisenhower-dollar draped-bust-5 draped-bust-10
capped-bust-5 classic-head-2-5 classic-head-5 gold-dollar 4-stella st-gaudens-20
liberty-cap-half-cent half-dime-1792 draped-bust-half-dime capped-bust-half-dime
shield-nickel liberty-nickel jefferson-nickel three-cent-silver'''.split())
credit_blocks = []
for key, filename, crop in re.findall(r"'([^']+)':\s*\{year:\s*\d+,\s*src: '/specimens/series/([^']+)',\s*crop: \[([^\]]+)\]", source.read_text(encoding='utf-8')):
    if key not in keys:
        continue
    values = [float(v.strip()) for v in crop.split(',')]
    width, height = values[:2]
    x = values[2] if len(values) > 2 else 50
    y = values[3] if len(values) > 3 else 50
    image = Image.open(root / 'public/specimens/series' / filename).convert('RGB')
    w, h = image.size
    diameter = min(w * 100 / width, h * 100 / height)
    destination = root / 'public/assets/coin-defaults' / ('lincoln-wheat' if key == 'lincoln-cent-wheat' else key)
    destination.mkdir(parents=True, exist_ok=True)
    for side, center in [('obverse', x), ('reverse', 100 - x)]:
        cx, cy = w * center / 100, h * y / 100
        box = tuple(round(v) for v in (cx-diameter/2, cy-diameter/2, cx+diameter/2, cy+diameter/2))
        face = image.crop(box)
        face.thumbnail((768, 768), Image.Resampling.LANCZOS)
        face.save(destination / (side + '.jpg'), quality=92, optimize=True)
    block = next((b for b in re.split(r'\n\s*\n', credits) if b.startswith(filename + ' |')), '')
    if not block:
        raise ValueError('Missing attribution for ' + filename)
    credit_blocks.append(key + ' — cropped and resized from ' + filename + '\n' + block)

(root / 'public/assets/coin-defaults/SERIES-CREDITS.txt').write_text(
    'Shared reference photographs, cropped and resized from the bundled series scans.\n'
    'Each photograph retains its original license.\n\n' + '\n\n'.join(credit_blocks), encoding='utf-8')
print('Prepared', len(credit_blocks), 'series pairs')
