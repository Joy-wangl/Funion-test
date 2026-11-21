import math

CX, CY = 496.0, 548.0
A = 372.0
YS = 1.45
S = 1.0
N = 240
pts = []
for i in range(N + 1):
    t = 2 * math.pi * i / N
    d = 1 + math.sin(t) ** 2
    x = A * math.cos(t) / d
    y = A * math.sin(t) * math.cos(t) / d * YS
    pts.append((x, y))

rot = math.radians(-7)
c, s = math.cos(rot), math.sin(rot)
pts = [(x * c - y * s, x * s + y * c) for x, y in pts]
pts = [(x * S + CX, y * S + CY) for x, y in pts]

d = "M " + " L ".join(f"{x:.1f} {y:.1f}" for x, y in pts) + " Z"

# arrow: emerges from the crossing along 45deg up-right
ang = math.radians(-45)
ux, uy = math.cos(ang), math.sin(ang)
px_, py_ = -uy, ux  # perpendicular
SW = 84.0
s0 = 120.0
s1 = 352.0
tipd = 570.0
shaft_a = (CX + ux * s0, CY + uy * s0)
base = (CX + ux * s1, CY + uy * s1)
tip = (CX + ux * tipd, CY + uy * tipd)
hw = 99
p1 = (base[0] + px_ * hw, base[1] + py_ * hw)
p2 = (base[0] - px_ * hw, base[1] - py_ * hw)

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" rx="232" ry="232" fill="#2B5CFF"/>
  <g fill="none" stroke="#FFFFFF" stroke-width="{SW}" stroke-linecap="round" stroke-linejoin="round">
    <path d="{d}"/>
    <path d="M {shaft_a[0]:.1f} {shaft_a[1]:.1f} L {base[0]:.1f} {base[1]:.1f}"/>
  </g>
  <polygon points="{tip[0]:.1f},{tip[1]:.1f} {p1[0]:.1f},{p1[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}"
           fill="#FFFFFF" stroke="#FFFFFF" stroke-width="10" stroke-linejoin="round"/>
</svg>'''
open(r"D:\PM.funion\design\logo\adflow-icon.svg", "w", encoding="utf-8").write(svg)
print("ok")
