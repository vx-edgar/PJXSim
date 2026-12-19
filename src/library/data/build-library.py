# Regenerates panasonic.json / other.json from manufacturers' public spec sheets (sources inline).
# Run: python3 src/library/data/build-library.py
import json, re, os
HERE=os.path.dirname(os.path.abspath(__file__))
def slug(s): return re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-')
def lens(name, tmin, tmax, v, h, note=None):
    d={'id':slug(name),'name':name,'throwMin':tmin,'throwMax':tmax,'shiftVMin':v[0],'shiftVMax':v[1],'shiftHMin':h[0],'shiftHMax':h[1]}
    if tmin==tmax: d['fixed']=True
    return d
def model(brand, name, lm, rx, ry, lenses, src):
    return {'id':slug(brand+'-'+name),'brand':brand,'model':name,'lumens':lm,'resX':rx,'resY':ry,'lenses':lenses,'source':src}
P=[]
# --- 3-chip DLP PT-RQ50K (native 4K) ---
F1=[('ET-D3QW200',.548,.650),('ET-D3QW300',1.11,1.70),('ET-D3QS400',1.43,2.09),('ET-D3QT500',2.00,3.41),('ET-D3QT600',2.69,3.88),('ET-D3QT700',3.89,5.47),('ET-D3QT800',4.97,7.76)]
def rq50shift(n):
    # ET-D3QW200: one-sided, with the RQ50K's handle fitted (V -50..+50 with it removed). docs.connect.panasonic.com/projector/products/d3qw200/
    if n=='ET-D3QW200': return (-8,50),(0,17)
    if n=='ET-D3QT600': return (-25,25),(-8,8)
    if n in('ET-D3QT700','ET-D3QT800'): return (-30,30),(-10,10)
    if n=='ET-D3QW300': return (-40,40),(-14,14)
    return (-45,45),(-16,16)
P.append(model('Panasonic','PT-RQ50K',50000,4096,2160,[lens(n,a,b,*rq50shift(n)) for n,a,b in F1],'https://docs.connect.panasonic.com/projector/products/rq50k/spec/'))
# --- 3-chip DLP ET-D3LE / ET-D75LE lenses. A = WUXGA-panel (RQ35K2/RZ34K2), B = PT-RQ25K series ---
F2={ # name: (A, B)
 'ET-D75LE95':((.364,.364),(.436,.436)),'ET-D3LEU100':((.370,.370),(.447,.447)),'ET-D3LEW200':((.645,.850),(.779,1.02)),
 'ET-D3LEW50':((.694,.694),(.838,.838)),'ET-D75LE50':((.694,.694),(.838,.838)),'ET-D3LEW300':((.770,.933),(.924,1.12)),
 'ET-D3LEW60':((.924,1.10),(1.12,1.32)),'ET-D75LE6':((.924,1.10),(1.12,1.32)),'ET-D3LEW600':((.924,1.28),(1.12,1.55)),
 'ET-D3LEW10':((1.26,1.72),(1.52,2.07)),'ET-D75LE10':((1.30,1.67),(1.56,2.01)),'ET-D3LES20':((1.67,2.41),(2.00,2.90)),
 'ET-D75LE20':((1.67,2.41),(2.00,2.90)),'ET-D3LET30':((2.40,4.66),(2.88,5.61)),'ET-D75LE30':((2.40,4.66),(2.89,5.61)),
 'ET-D3LET40':((4.61,7.41),(5.54,8.90)),'ET-D75LE40':((4.62,7.38),(5.55,8.86)),'ET-D3LET80':((7.34,13.8),(8.83,16.6)),'ET-D75LE8':((7.34,13.8),(8.83,16.6))}
W6=('ET-D75LE6','ET-D3LEW60','ET-D3LEW300','ET-D3LEW600')
def rq35shift(n):
    if n=='ET-D75LE95': return (0,68),(-12,12)   # printed "+78 %, +68 %": conservative +68
    if n=='ET-D3LEW200': return (-48,48),(-15,15)
    if n in W6: return (-44,44),(-15,15)
    if n=='ET-D3LEU100': return (-55,55),(0,25)
    if n=='ET-D3LEW50': return (0,0),(0,0)      # lens shift not supported
    return (-55,55),(-20,20)
def rq25shift(n):
    if n in W6: return (-52,52),(-18,18)
    if n=='ET-D75LE95': return (0,71),(-14,14)  # printed "+71 % / +93 %": conservative +71
    if n=='ET-D3LEU100': return (-66,66),(-25,30)
    if n=='ET-D3LEW200': return (-57,57),(-18,18)
    return (-66,66),(-24,24)
S35='https://docs.connect.panasonic.com/projector/products/rq35k/spec/'; S25='https://docs.connect.panasonic.com/projector/products/rq25k/spec/'
for name,lm,rx,ry in [('PT-RQ35K2',30500,3840,2400),('PT-RZ34K2',30500,1920,1200)]:
    P.append(model('Panasonic',name,lm,rx,ry,[lens(n,*a,*rq35shift(n)) for n,(a,b) in F2.items()],S35))
for name,lm,rx,ry in [('PT-RQ25K',20000,3840,2400),('PT-RZ24K',20000,1920,1200),('PT-RQ18K',16000,3840,2400),('PT-RZ17K',16000,1920,1200)]:
    P.append(model('Panasonic',name,lm,rx,ry,[lens(n,*b,*rq25shift(n)) for n,(a,b) in F2.items()],S25))
# --- 1-chip DLP ET-C1 lenses ---
F3=[('ET-C1U090',.308,.308),('ET-C1U100',.308,.330),('ET-C1U200',.380,.380),('ET-C1W300',.550,.690),('ET-C1W400',.680,.950),('ET-C1W500',.940,1.39),('ET-C1S600',1.36,2.10),('ET-C1T700',2.07,3.38),('ET-C1T800',3.30,6.60),('ET-C1T900',6.50,11.1)]
def c1shift(n):
    if n in('ET-C1W300','ET-C1U090','ET-C1U100'): return (-50,50),(-23,23)
    if n=='ET-C1U200': return (78,88),(-9,9)
    return (-60,60),(-29,29)
SQ='https://docs.connect.panasonic.com/projector/products/req15/spec/'
for name,lm,rx,ry in [('PT-REQ15',15000,3840,2400),('PT-REQ12',12000,3840,2400),('PT-REQ10',10000,3840,2400),('PT-REQ80',8000,3840,2400),('PT-REZ15',15000,1920,1200),('PT-REZ12',12000,1920,1200),('PT-REZ10',10000,1920,1200),('PT-REZ80',8000,1920,1200)]:
    P.append(model('Panasonic',name,lm,rx,ry,[lens(n,a,b,*c1shift(n)) for n,a,b in F3],SQ if 'REQ' in name else 'https://docs.connect.panasonic.com/projector/products/lineup/'))
# --- LCD ET-EM lenses ---
F5=[('ET-EMU100',.330,.353),('ET-EMW200',.480,.550),('ET-EMW300',.550,.690),('ET-EMW400',.690,.950),('ET-EMW500',.950,1.36),('ET-EMS650',1.35,2.10),('ET-EMT750',2.10,4.14),('ET-EMT850',4.14,7.40)]
def emshift(n):
    if n=='ET-EMU100': return (-20,50),(-20,20)
    if n=='ET-EMW200': return (-40,40),(-19,19)
    if n=='ET-EMW300': return (-50,50),(-20,20)
    return (-60,60),(-20,20)
for name,lm in [('PT-MZ20KL',20000),('PT-MZ17KL',16500),('PT-MZ14KL',14000),('PT-MZ11KL',11000)]:
    P.append(model('Panasonic',name,lm,1920,1200,[lens(n,a,b,*emshift(n)) for n,a,b in F5],'https://docs.connect.panasonic.com/projector/products/mz20k/spec/'))
# --- 1-chip DLP ET-DLE lenses ---
F4=[('ET-DLE020',.280,.299),('ET-DLE035',.380,.380),('ET-DLE055',.785,.785),('ET-DLE060',.600,.801),('ET-DLE085',.782,.977),('ET-DLE105',.978,1.32),('ET-DLE150',1.30,1.89),('ET-DLE170',1.71,2.41),('ET-DLE250',2.27,3.62),('ET-DLE350',3.58,5.45),('ET-DLE450',5.36,8.58)]
def rz990shift(n):
    if n in('ET-DLE055','ET-DLE035'): return (0,0),(0,0)
    if n=='ET-DLE060': return (-16,40),(-10,19)
    if n=='ET-DLE020': return (-16,50),(-20,10)
    if n in('ET-DLE105','ET-DLE085'): return (-16,50),(-10,28)
    return (-16,50),(-10,30)
def rq7shift(n, rz):
    if n=='ET-DLE035': return ((88,88) if rz else (97,97)),(0,0)
    if n=='ET-DLE055': return (0,0),(0,0)
    if n in('ET-DLE085','ET-DLE105'): return ((-16,55) if rz else (-18,60)),(-10,28)
    if n=='ET-DLE060': return ((-16,40) if rz else (-18,50)),(-10,19)
    if n=='ET-DLE020': return ((-20,50) if rz else (-22,55)),(-20,10)
    return ((-16,60) if rz else (-18,66)),(-10,30)
for name,lm in [('PT-RZ990',9400),('PT-RZ890',8500),('PT-RZ790',7000),('PT-RZ690',6000)]:
    P.append(model('Panasonic',name,lm,1920,1200,[lens(n,a,b,*rz990shift(n)) for n,a,b in F4],'https://docs.connect.panasonic.com/projector/products/rz990/spec/'))
for name,lm,rx,ry,rz in [('PT-RQ7L',7500,3840,2160,False),('PT-RQ6L',6500,3840,2160,False),('PT-RZ7L',7500,1920,1200,True),('PT-RZ6L',6500,1920,1200,True)]:
    P.append(model('Panasonic',name,lm,rx,ry,[lens(n,a,b,*rq7shift(n,rz)) for n,a,b in F4],'https://docs.connect.panasonic.com/projector/products/rq7/spec/'))
for name,lm,rx,ry,src,tmax,v in [('PT-FRQ60',6000,3840,2160,'frq60',2.93,(-48,71)),('PT-FRQ50',5200,3840,2160,'frq60',2.93,(-48,71)),('PT-FRZ60',6000,1920,1200,'frz60',2.94,(-44,64)),('PT-FRZ50',5200,1920,1200,'frz60',2.94,(-44,64))]:
    P.append(model('Panasonic',name,lm,rx,ry,[lens('Built-in 2.0x zoom',1.46,tmax,v,(-27,34))],f'https://docs.connect.panasonic.com/projector/products/{src}/spec/'))
# ---------- other brands ----------
O=[]
EPU='https://files.support.epson.com/pdf/specs/specifications_ebpu2220series_en_r103.pdf'
EPQ='https://download3.ebz.epson.net/dsc/f/03/00/15/88/32/3fe37a314a2f5816b0569acfb2d9262dc5eddfab/Specifications_EBPQ2220B_EBPQ2216BW_EBPQ2213B_EN_Rev02.pdf'
PU=[('ELPLX02',.35,.35,None),('ELPLU03',.48,.57,24),('ELPLU03S',.48,.57,24),('ELPLU04',.64,.77,60),('ELPLW05',.77,1.07,24),('ELPLW08',.86,1.21,60),('ELPLW06',1.19,1.62,60),('ELPLM08',1.06,1.69,24),('ELPLM09',1.57,2.56,60),('ELPLM15',1.57,2.56,60),('ELPLM10',2.42,3.71,60),('ELPLM11',3.54,5.41,60),('ELPLL08',5.27,7.41,60)]
PQ=[('ELPLX02',.37,.37,None),('ELPLU03',.51,.62,18),('ELPLU03S',.51,.62,18),('ELPLU04',.68,.83,58),('ELPLW05',.82,1.15,18),('ELPLW08',.93,1.30,58),('ELPLW06',1.27,1.74,58),('ELPLM08',1.14,1.82,18),('ELPLM09',1.69,2.75,58),('ELPLM15',1.69,2.75,58),('ELPLM10',2.61,3.99,58),('ELPLM11',3.80,5.81,58),('ELPLL08',5.66,7.96,58)]
def ep(lst,hmax): return [lens(n,a,b,((-v,v) if v else (0,0)),((-hmax,hmax) if v else (0,0))) for n,a,b,v in lst]
for name,lm in [('EB-PU2220B',20000),('EB-PU2216B',16000),('EB-PU2213B',13000)]: O.append(model('Epson',name,lm,1920,1200,ep(PU,18),EPU))
for name,lm in [('EB-PQ2220B',20000),('EB-PQ2216B',16000),('EB-PQ2213B',13000)]: O.append(model('Epson',name,lm,1920,1080,ep(PQ,16),EPQ))
BX=[(0.37,0.37),(0.65,0.85),(0.8,1.16),(1.25,1.6),(1.5,2.0),(2.0,2.8),(2.8,4.5),(4.5,7.5),(7.5,11.5)]
O.append(model('Barco','UDX-4K40 FLEX',36500,2560,1600,[lens(f'TLD+ {a}' if a==b else f'TLD+ {a}-{b}',a,b,(-100,130),(-40,40)) for a,b in BX],'https://assets.barco.com/m/668cf02f3a6c9d9b/original/UDX-4K40-FLEX-en-Spec-sheet.pdf'))
O.append(model('Sony','VPL-GTZ380',10000,4096,2160,[lens('VPLL-Z8014',1.49,2.91,(-80,80),(-33,33)),lens('VPLL-Z8008',.85,1.09,(-50,50),(-19,19))],'https://pro.sony/en_GB/pdf/vpl-gtz380-home'))
SH=[('NP11FL',.79,.79),('NP12ZL',1.16,1.52),('NP13ZL',1.46,2.95),('NP14ZL',2.90,4.64),('NP15ZL',4.59,7.02),('NP44ML-01LK',.32,.32),('NP50ZL',.6,.76),('NP40ZL',.79,1.11),('NP41ZL',1.30,3.02),('NP43ZL',2.99,5.93)]
O.append(model('Sharp NEC','NP-PV800UL',8000,1920,1200,[lens(n,a,b,(-10,50),(-30,30)) for n,a,b in SH],'https://productadmin.sharp.ca//./uploads/product_downloads/NPPV710UL_NPPV800UL_SpecSheet_EN.pdf'))
# Panasonic now comes from tools/library/build-panasonic-library.py (spec sheets + 3D data)
json.dump(O,open(os.path.join(HERE,'other.json'),'w'),indent=1)
print(len(P),len(O))
