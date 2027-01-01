"""Makes public/images/iftar/plaster.svg: one seamless tile of a 10-fold girih,
drawn as carved plaster. Needs shapely. Run: python3 scripts/build-iftar-pattern.py"""
import math
from shapely import affinity, set_precision
from shapely.geometry import LineString, box
from shapely.ops import linemerge, unary_union
from zellige_geometry import T, d, girih10, star_lines

a = 42  # edge of the underlying decagon
D = a / math.tan(math.pi / 10)
W, H = 2 * D * math.cos(T / 10), 2 * D * math.sin(T / 10)  # the pattern repeats exactly here
M = 2 * D  # build well past the tile, so its edges match

seg = [((p[0] - M, p[1] - M), (q[0] - M, q[1] - M)) for p, q in girih10(W + 2 * M, H + 2 * M, a, W / 2 + M, H / 2 + M)]
star = star_lines(10, 3, 0, 0, D / 4, 0)
for i in range(-4, 5):
    for j in range(-4, 5):
        x, y = W / 2 + (i + j) * W / 2, H / 2 + (i - j) * H / 2
        seg += [((p[0] + x, p[1] + y), (q[0] + x, q[1] + y)) for p, q in star]

view = box(-4, -4, W + 4, H + 4)
lines = linemerge(unary_union([set_precision(LineString(s), .01) for s in seg if math.dist(*s) > .05]))
strap = lines.buffer(a * .085, cap_style=3, join_style=2, mitre_limit=3).simplify(.05)
shade = affinity.translate(strap, 1.5, 1.5).difference(strap).intersection(view)
light = strap.difference(affinity.translate(strap, 1.2, 1.2)).intersection(view)
strap = strap.intersection(view)
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="209" height="152" viewBox="0 0 {W:.3f} {H:.3f}" preserveAspectRatio="none">'
       f'<path fill="#e0d5c2" d="M-4-4h{W + 8:.0f}v{H + 8:.0f}H-4z"/>'
       f'<path fill="#cbbda5" d="{d(shade)}"/><path fill="#ebe2d2" d="{d(strap)}"/><path fill="#f9f4ea" d="{d(light)}"/></svg>')
open('public/images/iftar/plaster.svg', 'w').write(svg)
print(f'{W:.2f} x {H:.2f}, {len(svg)} bytes')
