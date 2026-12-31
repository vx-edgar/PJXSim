# PT-RQ50K body as our own solid, from the drawings in Panasonic's spec file (page 4 front / top / side / bottom, page 3 terminals:
# https://bizpartner.panasonic.net/public/ppr/file_view/191515). Depths and the undrawn back and terminal side are measured
# on Panasonic's STEP file. No logo. mm; x as seen from the front, y from the case centre, z from the case front backwards.
#
#   python3 rq50k.py out.json  (needs manifold3d numpy opencv-python-headless) -> {meshes: {'pana-rq50k-drawn': ...}} in the app's format
import base64, json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../epson'))
from solid import *; from look import tri
W, H, D, C = 360, 222.5, 1070, 31
LX, LY = -10, 1.5  # lens axis

def oct_(x0, y0, x1, y1, c): return [(x0 + c, y0), (x1 - c, y0), (x1, y0 + c), (x1, y1 - c), (x1 - c, y1), (x0 + c, y1), (x0, y1 - c), (x0, y0 + c)]
def r_(*a): return cs(rect(*a))
def ci(x, y, r, n=24): return cs(circle(x, y, r, n))
def arc(x, y, r0, r1, a0, a1, n=12):
    a = np.radians(np.linspace(a0, a1, n)); return cs([(x + r1 * math.cos(t), y + r1 * math.sin(t)) for t in a] + [(x + r0 * math.cos(t), y + r0 * math.sin(t)) for t in a[::-1]])
c = Case(oct_(-W, -H, W, H, C), oct_(0, -H, D, H, C), oct_(-W, 0, W, D, C), (2 * W, D))
SIDES = {'front': (-326, -188, 326, 188), 'back': (-326, -188, 326, 188), 'left': (33, -188, D - 33, 188), 'right': (33, -188, D - 33, 188), 'top': (-326, 33, 326, D - 33)}

# the thin gap round each panel of the case, and the joints in the bevelled frame
for f, b in SIDES.items():
    o = cs(oct_(*b, 13)); c.cut(f, o - o.offset(-1.6, M.JoinType.Miter), 2)
for x in (-302, 302):
    for y in (-206, 206): c.groove(box(x - .5, y - 17, -5, x + .5, y + 17, D + 5), 1.2)
for y in (-165, 165):
    for x in (-343, 343): c.groove(box(x - 17.5, y - .5, -5, x + 17.5, y + .5, D + 5), 1.2)
for z in (58, D - 58):
    for y in (-206, 206): c.groove(box(-W - 5, y - 17, z - .5, W + 5, y + 17, z + .5), 1.2)
c.cut('top', r_(-326, 540, 326, 541.8), 2.5)

def on(face, sec, a, b):
    """section standing on a face from height a to b above it (below 0 = inside)"""
    return {'front': lambda: along_z(sec, -b, -a), 'back': lambda: along_z(sec, D + a, D + b), 'left': lambda: side(sec, -W - b, -W - a), 'right': lambda: side(sec, W + a, W + b),
            'top': lambda: plan(sec, H + a, H + b)}[face]()
def screw(face, u, v):
    c.sub(on(face, ci(u, v, 9), -2.6, 5)); c.add(on(face, ci(u, v, 6.2, 18) - r_(u - 3.6, v - .8, u + 3.6, v + .8) - r_(u - .8, v - 3.6, u + .8, v + 3.6), -3, -.6))
def eyebolt(face, u, v): c.add(on(face, ci(u, v, 9.6) - ci(u, v, 5.2, 16), -4, 3)); c.sub(on(face, ci(u, v, 5.2, 16), -14, 5))
for x in (-290, 290):
    for y in (-164, 164): screw('front', x, y)
for x in (-302, 302):
    for y in (-1, 1): eyebolt('back', x, y * 164.5); screw('back', x, y * 142)
    for z in (58, 1012): eyebolt('top', x, z)
    for z in (96, 514, 568, 974): screw('top', x, z)
for f, zs in (('left', (640,)), ('right', (426, 697))):
    for y in (-1, 1):
        for z in (58, 1012): eyebolt(f, z, y * 164.5); screw(f, z, y * 141.5)
        for z in zs: screw(f, z, y * 164)

# air vents
def slots(face, u, v, w, h, pu, pv, nu, nv, d): c.cut(face, multi([rect(u + i * pu, v - j * pv - h, u + i * pu + w, v - j * pv) for i in range(nu) for j in range(nv)]), d)
for v in (135, -15): slots('left', 627, v, 34, 7.4, 40, 10, 9, 12, 6); slots('right', 737, v, 34, 7.4, 40, 10, 6, 12, 6)
slots('right', 159, 135, 34, 7.4, 40, 10, 6, 12, 6); slots('right', 477, 135, 34, 7.4, 40, 10, 2, 27, 6)
for u in (-233, -73, 87):
    for v in (169, -23.5): slots('back', u, v, 34, 5.2, 37, 7.4, 4, 20, 12)
for z in (151, 567, 716, 994): c.cut('right', r_(z - 1.4, -146, z + 1.4, -136), 5)
for z in (76, 354, 503): c.cut('left', r_(z - 1.4, -146, z + 1.4, -136), 5)
c.cut('back', r_(-276, 145, -252, 166), 1)
# honeycomb of the front, both sides of the lens: places and size from the drawing
hexes = [[(sx * (181 + 12.7 * k) + 6.93 * u, y0 - 14.95 * j + 6 * v) for u, v in ((1, 0), (.5, 1), (-.5, 1), (-1, 0), (-.5, -1), (.5, -1))]
         for sx in (-1, 1) for k in range(10) for y0, n in [((134.6, 19), (142, 20))[k % 2]] for j in range(n)]
c.cut('front', multi(hexes), 6)
c.cut('front', r_(-266, 153, -244, 174, 1), 1.2)  # sensor window
for y in (-80, 80):
    for x in (-309, 309): c.cut('front', ci(x, y, 2, 10), 3)
# the four lamps on the front bevel
for x in (-269.5, -243.5, -217.5, -191.5): c.add((along_z(r_(-7, -8, 7, 8, 2), -1.6, 2)).rotate((45, 0, 0)).translate((x, 207, 15.5)))

# lens surround: bezel, corner plate, eight-sided well, lens mount
bez = cs([(-173, -185.5), (173, -185.5), (173, 185.5), (-173, 185.5)])
c.add(along_z(bez, -19.5, 4) ^ side(cs([(4, -185.5), (0, -185.5), (-18, -174.5), (-19.5, -171), (-19.5, 171), (-18, 174.5), (0, 185.5), (4, 185.5)]), -200, 200) ^ plan(cs([(-173, 4), (-172, -17.5), (-170, -19.5), (170, -19.5), (172, -17.5), (173, 4)]), -200, 200))
c.sub(along_z(r_(-139.5, -145.5, 139.5, 163.5, 11), -30, .5))
ow = r_(-138, -144, 138, 162, 9)
c.sub(along_z(ci(-4, 9, 165, 72) ^ ow, -1, 12.5))
well = cs([(-96, 155), (75, 155), (134, 94), (134, -76), (66, -144), (-76, -144), (-138, -82), (-138, 113)])
c.sub(along_z(well, 0, 86))
in1 = cs([(-91, 143), (72, 143), (124.5, 90), (124.5, -72), (53, -144), (-64, -144), (-138, -70), (-138, 96)])
c.add(along_z(in1, 40.2, 90) + along_z(well, 45.2, 90))
c.add(along_z(well - well.offset(-3, M.JoinType.Miter), 14, 50))
plate = cs([(-97, 100), (77, 100), (114, 62), (114, -62), (36, -138.5), (-58, -138.5), (-134, -62), (-134, 62)])
c.add(along_z(plate, 39, 60) + along_z(plate.offset(-6, M.JoinType.Miter) - multi([rect(x - 5.5, y0, x + 5.5, y1) for x, y0, y1 in ((-43, 86, 99), (23, 86, 99), (-48, -137, -124.5), (28, -137, -124.5))] + [rect(-133, y - 5.3, -120, y + 5.3) for y in (46.5, -53.5)] + [rect(100, y - 5.3, 113, y + 5.3) for y in (46.5, -53.5)]), 36.4, 60))
c.sub(along_z(ci(LX, LY, 78, 72), 30, 40.9))
bay = ci(LX, LY, 65.5, 72)
for k in range(4): bay = bay + arc(LX, LY, 40, 73.5, 28 + 90 * k, 62 + 90 * k)
c.sub(along_z(bay, 30, 61.8) + along_z(ci(LX, LY, 56, 72), 30, 80))
for k in (48, 138, 228, 318): c.add(along_z(arc(LX, LY, 60, 68, k - 22, k + 6), 52, 62))
def zscrew(x, y, z, r=3.2): c.add(along_z(ci(x, y, r, 14) - r_(x - 2, y - .5, x + 2, y + .5) - r_(x - .5, y - 2, x + .5, y + 2), z, z + 8))
for x, y in ((-129, 141.5), (118, 141.5), (-129, -127.5), (118, -127.5)): zscrew(x, y, -.6, 4.2)
for x, y in ((-43, 91), (23, 91), (-48, -130), (28, -130), (-125, 46.5), (105, 46.5), (-125, -53.5), (105, -53.5)): zscrew(x, y, 37)
for x, y in ((-93, 86.5), (73, 86.5), (-40, -119), (20, -119)): c.sub(along_z(ci(x, y, 4.4, 18), 30, 40)); zscrew(x, y, 37.6)
for x, y, r in ((-104, 56, 6), (84, 56, 6), (-10, -108, 6), (-116, 62.5, 3.4), (96, 62.5, 3.4), (-10, -121.5, 3.4), (-10, 86.5, 2), (-95, 1.5, 2), (75, 1.5, 2)): c.sub(along_z(ci(x, y, r, 18), 30, 43 if r < 3 else 48))
for x, y, r in ((-70, 80.5, 5), (50, 80.5, 5), (-38, -107, 5), (18, -107, 5), (-85, 54.5, 4), (-85, -64, 4)): c.add(along_z(ci(x, y, r, 18) - ci(x, y, 1.8, 10), 35.2, 38))
c.add(along_z(arc(LX, LY, 77, 88, -112, -60), 11.4, 45))                       # lens lock grip
sl = cs([(73, -48), (84, -25), (86, -16), (90, -12), (97, -12), (101, -18), (100, -28), (92, -47), (84, -62), (70, -60)])
c.sub(along_z(sl, 30, 46.9))
c.add(along_z(ci(75, -60.5, 12), 4, 45) + along_z(ci(75, -60.5, 8) - cs(circle(75, -60.5, 4.6, 6)), -10, 10) + along_z(cs([(80, -50), (88, -32), (91, -20), (96, -18), (96, -28), (88, -50)]), 33, 47))
c.sub(along_z(r_(-121, -66.5, -99, -.5, 6), 30, 52))                            # lens connector
c.add(along_z(r_(-117, -62.5, -103, -4.5, 1) - r_(-114.5, -51, -105.5, -16), 38, 54) + along_z(r_(-112, -48, -108, -19), 40, 54))
for y in (-9.5, -58): zscrew(-110, y, 36, 3.6)
c.add(box(-117, 28.5, 33, -101, 34, 38))
c.add(box(58, 60.5, 21, 66, 94, 40) + M.Manifold.cylinder(23, 5.5, 5.5, 20).rotate((0, 90, 0)).translate((65.5, 69, 27)) + M.Manifold.cylinder(9, 2.6, 2.6, 12).rotate((0, 90, 0)).translate((50, 69, 27)) + along_z(ci(96, 69, 13) - ci(96, 69, 11), 30, 33) + box(84, 66, 26, 88, 72, 33))

# terminal side (left seen from the front): frames, recess, boards, control panel, mains
L = lambda sec, a, b: on('left', sec, a, b)
c.add(L(r_(205.5, -129, 621, 159, 7), -4, 2.4) + L(r_(69.5, -154, 197, -31, 6), -4, 2.4))
door = cs([(222, -115), (610, -115), (610, 146), (304, 146), (304, 48), (222, 48)]); c.sub(L(door, -11, 5))
io = cs([(263, -1), (519, -1), (519, 146), (304, 146), (304, 47), (263, 47)]); c.sub(L(io, -20.5, 0))
c.add(L(r_(521, -113.5, 608.5, 79), -14, -9.8))                                # control panel
c.add(L(door - door.offset(-1, M.JoinType.Miter), -11, -9.6)); c.sub(L(r_(519, 78.7, 610, 79.9), -14, 0))
for y0, y1 in ((74, 113), (33, 72)): c.sub(L(r_(361, y0, 515, y1, 5), -22.5, -19))
for y0, y1 in ((74.8, 112.2), (33.8, 71.2)): c.add(L(r_(362, y0, 514, y1, 5), -24, -20.6))
def lscrew(z, y, h, r=2.6): c.add(L(ci(z, y, r, 12) - r_(z - 1.7, y - .4, z + 1.7, y + .4) - r_(z - .4, y - 1.7, z + .4, y + 1.7), h - 6, h + 1.4))
for z, y in ((312, 140), (510, 140), (270, 6), (510, 6)): lscrew(z, y, -20.5, 3.8)
for z in (366, 509):
    for y in (109, 78.5, 68.5, 38): lscrew(z, y, -20.6)
for z in (373.5, 501.5): c.add(L(r_(z - 2, 82, z + 2, 106, 1.9), -24, -3)); c.sub(L(r_(z - 5, 86, z + 5, 102), -20.6, -7))
def ring(z, y, r, ri, h0, up, d): c.add(L(ci(z, y, r) - ci(z, y, ri, 18), h0 - 4, h0 + up)); c.sub(L(ci(z, y, ri, 18), h0 - d, h0 + 5))
for z in (331, 351): ring(z, 126.5, 7.6, 4.4, -20.5, 5, 6); c.add(L(ci(z, 126.5, 1.3, 10), -28, -18))
for z in (481, 496.5): ring(z, 127.5, 5.6, 3, -20.5, 3, 6)
for z in (401, 416.5, 458.5, 474.5): ring(z, 98, 5.6, 3.6, -20.6, 7, 4); c.add(L(ci(z, 98, 1.2, 8), -26, -15))
for z in (383, 389, 487, 493): c.sub(L(ci(z, 93.5, 1.8, 10), -23, -19))
for z in (380, 418, 456):  # D-sub
    c.add(L(r_(z - 16, 121, z + 16, 135, 2), -24, -19.7)); d = cs([(z - 8, 123.5), (z + 8, 123.5), (z + 10, 133), (z - 10, 133)])
    c.add(L(d - d.offset(-1, M.JoinType.Miter), -24, -15)); c.sub(L(d.offset(-1, M.JoinType.Miter), -23, -19))
    for k in range(5): c.add(L(ci(z - 5.4 + 2.7 * k, 130, .7, 6), -24, -20))
    for k in range(4): c.add(L(ci(z - 4 + 2.7 * k, 126.5, .7, 6), -24, -20))
    for s in (-13, 13): c.add(L(ci(z + s, 128, 2, 6), -24, -17.5))
for z in (290, 417, 440): c.sub(L(r_(z - 7.5, 24 if z < 300 else 14, z + 7.5, 31.5 if z < 300 else 21.5, .8), -28, -19)); c.add(L(r_(z - 5.5, 28.5 if z < 300 else 18.5, z + 5.5, 30 if z < 300 else 20), -30, -21))
for z in (465, 490): c.add(L(r_(z - 9.5, 12, z + 9.5, 28, 1), -24, -19)); c.sub(L(r_(z - 6.5, 14, z + 6.5, 22) + r_(z - 3.5, 20, z + 3.5, 26), -30, -18))
def key(sec, up=1.6): c.sub(L(sec.offset(.7, M.JoinType.Miter), -12, -8)); c.add(L(sec, -14, -9.8 + up))
key(ci(563, 5, 11.5)); key(ci(538, 66, 6)); key(ci(589, 66, 7.8)); key(ci(538, 36, 7.8)); key(ci(538, -26, 7.8)); c.sub(L(r_(557, 62, 569, 70), -12, -8) + L(r_(560, 70, 566, 80), -11, -8))
for x in (r_(581, 28, 597, 43), r_(581, -34, 597, -19), r_(555, 18, 571, 37) - ci(563, 5, 14.5), r_(555, -27, 571, -8) - ci(563, 5, 14.5), r_(531, -3, 549.5, 13) - ci(563, 5, 14.5), r_(576.5, -3, 595, 13) - ci(563, 5, 14.5)): key(x)
for y in (-51.5, -67.5, -83.5, -99.5): key(r_(562.5, y - 5, 595, y + 5, 1)); c.sub(L(ci(590, y, 3, 14), -9, -7))
c.sub(L(r_(529, -94, 547, -73, 2), -12, -8)); c.add(L(r_(530, -86, 546, -82, 1), -14, -6))
c.sub(L(r_(77, -141, 189.5, -46, 1), -9.7, 5))                                  # mains
c.sub(L(ci(104, -99, 16) - ci(104, -99, 14), -11, -8)); c.sub(L(ci(104, -99, 10.8) - ci(104, -99, 7.6), -22, -8)); c.sub(L(r_(101, -114, 107, -109) + r_(101, -89, 107, -86), -22, -8)); c.sub(L(ci(104, -99, 4.6, 16) - ci(104, -99, 2, 10), -22, -8))
c.sub(L(r_(139, -127, 189.5, -70), -27, -8)); c.add(L(r_(144.5, -119, 184.5, -78, 1) - r_(163.8, -119, 165, -78), -30, -16) + L(r_(145, -105, 184, -93, 1) - r_(163.8, -106, 165, -92), -20, -7) + L(r_(151, -116, 177, -109, 1), -18, -10))
c.sub(L(r_(148.5, -68, 180.5, -57.5, 1) - r_(149.7, -66.8, 179.3, -58.7), -10.6, -9)); c.sub(L(r_(154, -136, 175, -130, 1) - r_(155, -135, 174, -131), -10.6, -9)); c.sub(L(r_(87, -81, 122, -58, 1), -10.4, -9))

# underside: centre plate, cover, holes; carrying frame on four straps; feet
B = lambda sec, a, b: plan(sec, -H - b, -H - a)
for x in (-146, 146): c.sub(B(r_(x - .8, 34, x + .8, 1036), -2, 5))
c.add(B(r_(-131, 162, 8.5, 490, 4), -2, 1.2))
for x, z in ((-220, 222), (20, 222), (210, 222), (-220, 909), (20, 687), (245, 909)): c.sub(B(ci(x, z, 10) - ci(x, z, 8.6), -1.5, 5) + B(ci(x, z, 5, 14), -14, 5))
for x in (-133, 133):
    for z in (50, 210, 370, 530, 690, 850, 1010): c.sub(B(ci(x, z, 4.6, 14) - ci(x, z, 3.6, 12), -1.2, 5))
Y, R, RC = -206.7, 16, 58
tube = Manifold()
for a, b, zz in ((-440 + 16, 440 - 16, (-63, 1133)),):
    for z in zz: tube += M.Manifold.cylinder(b - a - 2 * RC, R, R, 32).rotate((0, 90, 0)).translate((a + RC, Y, z))
    for x in (a, b): tube += M.Manifold.cylinder(1196 - 2 * RC, R, R, 32).translate((x, Y, -63 + RC))
q = cs(circle(RC, 0, R, 32)).revolve(48, 90)   # about z
for x, z, t in ((424 - RC, 1133 - RC, 0), (-424 + RC, 1133 - RC, 90), (-424 + RC, -63 + RC, 180), (424 - RC, -63 + RC, 270)):
    tube += q.rotate((0, 0, t)).transform(T([[1, 0, 0, x], [0, 0, -1, Y], [0, 1, 0, z]]))
c.add(tube)
strap = cs(rect(-190, -84, -154, 207)) + cs(rect(-446, 243, -219, 279)) + (ci(-219, 207, 65, 64) ^ r_(-219, 207, -154, 272)) + cs([(-190, 207), (-219, 243), (-219, 279), (-206, 279), (-175, 262), (-160, 240), (-154, 207)])
strap = strap - (ci(-213, 220, 23, 40) ^ r_(-219, 220, -190, 243))
S1 = plan(strap, -226, -222) + box(-197, -238, -66, -194, -222, 207) + box(-151, -238, -66, -148, -222, 207) + box(-196, -226, -66, -149, -222, 207) + box(-427, -238, 237, -219, -222, 240) + box(-427, -238, 283, -219, -222, 286) + box(-427, -226, 238, -219, -222, 285)
S1 += box(-190, -226, -84, -154, -204, -80.5) + box(-446, -226, 243, -442.5, -204, 279)
for x, z in ((-172, -64), (-172, 50), (-172, 160), (-424, 262), (-310, 262), (-240, 262)): S1 += plan(ci(x, z, 5, 14) - r_(x - 3, z - .6, x + 3, z + .6) - r_(x - .6, z - 3, x + .6, z + 3), -230, -224)
S2 = S1.mirror((1, 0, 0)); S12 = S1 + S2
c.add(S12 + S12.mirror((0, 0, 1)).translate((0, 0, D)))
def lathe_y(prof, x, z, n=36): return CrossSection.non_zero([np.array([(0, prof[0][1])] + prof + [(0, prof[-1][1])], float)[::-1]]).revolve(n).transform(T([[1, 0, 0, x], [0, 0, 1, 0], [0, -1, 0, z]]))
knob = [(x_ * (25 if k % 6 < 4 else 22.5), z_ * (25 if k % 6 < 4 else 22.5)) for k in range(48) for x_, z_ in ((math.cos(k * math.pi / 24), math.sin(k * math.pi / 24)),)]
for x in (-302, 302):
    for z in (58, 1012):
        k = plan(cs(knob).translate((x, z)), -258.5, -233.5)
        c.add(k + plan(cs(circle(x, z, 10.5, 6)), -234, -225) + plan(ci(x, z, 10.3, 20), -226, -220) + plan(cs(circle(x, z, 8.5, 6)), -263, -257) + plan(ci(x, z, 5.5, 16), -268, -262) + lathe_y([(12, -266), (12.5, -272), (25, -281.5), (25, -288.5)], x, z))

if __name__ == '__main__':
    m = c.body; assert m.status().name == 'NoError'; m = m.simplify(.05)
    print(len(hexes), 'honeycomb holes;', m.num_tri(), 'triangles;', [round(q, 1) for q in m.bounding_box()], len(m.decompose()), 'pieces')
    Q = .25; v, f = tri(m); p = np.round((v + [0, 0, -D / 2]) * [-1, 1, 1] / Q).astype(np.int32); f = f[:, ::-1]  # -> app frame, as epson/build_meshes.py
    p, inv = np.unique(p, axis=0, return_inverse=True); f = inv.reshape(-1)[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    big = len(p) > 65535; b = lambda a: base64.b64encode(a.tobytes()).decode()
    json.dump({'meshes': {'pana-rq50k-drawn': {'q': Q / 1000, 'p': b(p.astype('<i2')), 'i': b(f.astype('<u4' if big else '<u2')), **({'i32': True} if big else {})}}}, open(sys.argv[1], 'w'))
