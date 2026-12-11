"""Genera img/crystal.png (cuadros apilados en una columna). Requiere: pip install pillow numpy
Uso:  python tools/arte/crystal.py
"""
import math
from PIL import Image, ImageDraw, ImageFilter

F = 160            # tamaño de cada cuadro (px)
S = 4              # supermuestreo
SPIN_FRAMES = 32   # cuadros por vuelta completa
SETTLE_FRAMES = 12 # cuadros de "elección" por lado

def rot_y(p,a): x,y,z=p; c,s=math.cos(a),math.sin(a); return (c*x+s*z, y, -s*x+c*z)
def rot_x(p,a): x,y,z=p; c,s=math.cos(a),math.sin(a); return (x, c*y-s*z, s*y+c*z)
def rot_z(p,a): x,y,z=p; c,s=math.cos(a),math.sin(a); return (c*x-s*y, s*x+c*y, z)
def sub(a,b): return (a[0]-b[0],a[1]-b[1],a[2]-b[2])
def cross(a,b): return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])
def dot(a,b): return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
def norm(a): l=math.sqrt(dot(a,a)) or 1; return (a[0]/l,a[1]/l,a[2]/l)
def mix(c1,c2,t): return tuple(int(c1[i]+(c2[i]-c1[i])*t) for i in range(3))

# geometría: cristal hexagonal (punta - prisma - punta)
RING=6; R=0.55; YU=0.38; YT=1.0
def geometry():
    top=(0,YT,0); bot=(0,-YT,0)
    up=[(R*math.sin(math.radians(30+60*k)), YU, R*math.cos(math.radians(30+60*k))) for k in range(RING)]
    dn=[(R*math.sin(math.radians(30+60*k)),-YU, R*math.cos(math.radians(30+60*k))) for k in range(RING)]
    faces=[]
    for k in range(RING):
        k2=(k+1)%RING
        faces.append([top,up[k2],up[k]])            # punta superior
        faces.append([up[k],up[k2],dn[k2],dn[k]])   # lado
        faces.append([bot,dn[k],dn[k2]])            # punta inferior
    return faces
FACES=geometry()
LIGHT=norm((-0.5,0.65,0.6)); VIEW=(0,0,1)
HALF=norm((LIGHT[0]+VIEW[0],LIGHT[1]+VIEW[1],LIGHT[2]+VIEW[2]))

def glow(size, center, radius, color, alpha, blur):
    layer=Image.new('RGBA',(size,size),(0,0,0,0)); d=ImageDraw.Draw(layer)
    cx,cy=center; d.ellipse([cx-radius,cy-radius*1.25,cx+radius,cy+radius*1.25],fill=color+(int(alpha),))
    return layer.filter(ImageFilter.GaussianBlur(blur))

def star(d, c, r, color):
    x,y=c; pts=[]
    for i in range(8):
        ang=math.pi/4*i; rr=r if i%2==0 else r*0.18
        pts.append((x+rr*math.cos(ang), y+rr*math.sin(ang)))
    d.polygon(pts, fill=color)

def render(angle_deg=0.0, roll_deg=0.0, base=(150,150,255), glow_mul=1.0, beam=0.0, beam_dir=0, ring=0.0, ring_color=(255,255,255), sparkle=1.0):
    C=F*S; cx=C//2; cy=int(C*0.5)
    img=Image.new('RGBA',(C,C),(0,0,0,0))
    # aura exterior
    img.alpha_composite(glow(C,(cx,cy),int(0.30*C),base,110*glow_mul,0.07*C))
    img.alpha_composite(glow(C,(cx,cy),int(0.16*C),mix(base,(255,255,255),0.5),120*glow_mul,0.04*C))
    # anillo de choque (al elegir)
    if ring>0:
        rl=Image.new('RGBA',(C,C),(0,0,0,0)); d=ImageDraw.Draw(rl)
        r=int((0.12+0.36*ring)*C); a=int(210*(1-ring)**1.2)
        d.ellipse([cx-r,cy-r,cx+r,cy+r],outline=ring_color+(a,),width=max(2,int(0.012*C*(1.5-ring))))
        img.alpha_composite(rl.filter(ImageFilter.GaussianBlur(0.004*C)))
    # rayo hacia el jugador elegido (más grueso y brillante, con núcleo blanco)
    if beam>0 and beam_dir!=0:
        bl=Image.new('RGBA',(C,C),(0,0,0,0)); d=ImageDraw.Draw(bl)
        length=int(0.49*C*beam); steps=32
        for i in range(steps):
            t0=i/steps; t1=(i+1)/steps
            x0=cx+beam_dir*int(length*t0); x1=cx+beam_dir*int(length*t1)
            w0=0.085*C*(1-t0*0.8); w1=0.085*C*(1-t1*0.8)
            a=int(235*(1-t0)**1.05*min(1,beam*1.15))
            d.polygon([(x0,cy-w0),(x1,cy-w1),(x1,cy+w1),(x0,cy+w0)],fill=mix(base,(255,255,255),0.3)+(a,))
            c0=w0*0.38; c1=w1*0.38
            d.polygon([(x0,cy-c0),(x1,cy-c1),(x1,cy+c1),(x0,cy+c0)],fill=(255,255,255,int(a*0.95)))
        # punta de flecha al final del rayo
        tipx=cx+beam_dir*length; back=cx+beam_dir*int(length*0.78)
        d.polygon([(tipx,cy),(back,cy-0.07*C*beam),(back,cy+0.07*C*beam)],fill=mix(base,(255,255,255),0.45)+(int(220*beam),))
        img.alpha_composite(bl.filter(ImageFilter.GaussianBlur(0.0045*C)))
    # transformación
    a=math.radians(angle_deg); roll=math.radians(roll_deg); pitch=math.radians(14)
    scale=0.31*C
    polys=[]
    for face in FACES:
        pts=[rot_z(rot_x(rot_y(p,a),pitch),roll) for p in face]
        n=norm(cross(sub(pts[1],pts[0]),sub(pts[2],pts[0])))
        # normal hacia afuera: comparar con el centro del cristal (origen)
        cen=(sum(p[0] for p in pts)/len(pts),sum(p[1] for p in pts)/len(pts),sum(p[2] for p in pts)/len(pts))
        if dot(n,cen)<0: n=(-n[0],-n[1],-n[2])
        depth=cen[2]
        polys.append((depth,pts,n,cen))
    polys.sort(key=lambda t:t[0])   # de atrás hacia adelante
    glints=[]
    for depth,pts,n,cen in polys:
        front = n[2]>0
        diff=max(0.0,dot(n,LIGHT)); spec=max(0.0,dot(n,HALF))**28 if front else 0.0
        dark=mix((10,10,40),base,0.35+0.65*diff) if front else mix((5,5,30),base,0.18+0.2*diff)
        col=mix(dark,(255,255,255),min(1.0,spec*0.95))
        alpha=int((205 if front else 105)+ (40*diff if front else 0))
        sp=[(cx+p[0]*scale, cy-p[1]*scale) for p in pts]
        layer=Image.new('RGBA',(C,C),(0,0,0,0)); d=ImageDraw.Draw(layer)
        d.polygon(sp,fill=col+(alpha,))
        # brillo interno de la cara (refracción)
        mid=(sum(p[0] for p in sp)/len(sp), sum(p[1] for p in sp)/len(sp))
        inner=[(mid[0]+(p[0]-mid[0])*0.55, mid[1]+(p[1]-mid[1])*0.55) for p in sp]
        if front: d.polygon(inner,fill=mix(col,(255,255,255),0.28)+(int(70+80*diff),))
        edge=mix(base,(255,255,255),0.75)
        d.line(sp+[sp[0]],fill=edge+(int(190 if front else 70),),width=max(1,int(S*0.9)))
        img.alpha_composite(layer)
        if front and spec>0.55: glints.append((mid,spec))
    # núcleo luminoso
    img.alpha_composite(glow(C,(cx,cy),int(0.07*C),mix(base,(255,255,255),0.7),150*glow_mul,0.035*C))
    # destellos
    sl=Image.new('RGBA',(C,C),(0,0,0,0)); d=ImageDraw.Draw(sl)
    for mid,spec in glints[:3]:
        star(d,mid,int((0.05+0.05*spec)*C*sparkle),(255,255,255,int(230*min(1,spec*1.2))))
    img.alpha_composite(sl.filter(ImageFilter.GaussianBlur(0.0015*C)))
    return img.resize((F,F),Image.LANCZOS)

NEUTRAL=(140,150,255); BLUE=(60,130,255); RED=(255,70,60)
def ease_out_back(p):
    c1=1.70158; c3=c1+1; return 1+c3*(p-1)**3+c1*(p-1)**2
def smooth(p): return p*p*(3-2*p)

def frames():
    out=[]
    for i in range(SPIN_FRAMES):
        out.append(render(angle_deg=i*360.0/SPIN_FRAMES, base=NEUTRAL, glow_mul=0.9+0.1*math.sin(2*math.pi*i/SPIN_FRAMES*3)))
    for side,target,direction in (('left',RED,-1),('right',BLUE,1)):
        for k in range(SETTLE_FRAMES):
            p=k/(SETTLE_FRAMES-1)
            s=ease_out_back(p)
            out.append(render(angle_deg=0.0, roll_deg=direction*16*s, base=mix(NEUTRAL,target,smooth(min(1,p*1.25))),
                              glow_mul=1.0+0.55*math.sin(math.pi*min(1,p*1.2)) , beam=smooth(p), beam_dir=direction,
                              ring=min(1.0,p*1.15) if p<0.87 else 0.0, ring_color=mix((255,255,255),target,0.4), sparkle=1.0+0.5*(1-p)))
    return out

if __name__=='__main__':
    fr=frames()
    sheet=Image.new('RGBA',(F,F*len(fr)),(0,0,0,0))
    for i,f in enumerate(fr): sheet.paste(f,(0,i*F))
    import os
    sheet.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'img', 'crystal.png'))
    print(len(fr),'cuadros',sheet.size)
