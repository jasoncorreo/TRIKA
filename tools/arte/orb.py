"""Genera img/orb.png (cuadros apilados en una columna). Requiere: pip install pillow numpy
Uso:  python tools/arte/orb.py
"""
import math
import numpy as np
from PIL import Image

F = 96          # tamaño de cada cuadro
S = 3           # supermuestreo
N = 32          # cuadros por ciclo (bucle perfecto)
R = 25.0        # radio del orbe (px finales)

PALETTES = {
    'blue': dict(core=(55,120,255), rim=(190,230,255), halo=(70,140,255), spark=(210,240,255)),
    'red':  dict(core=(235,55,45),  rim=(255,205,175), halo=(255,85,60),  spark=(255,225,200)),
}

def smoothstep(e0,e1,x):
    t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)

def spark_layer(X,Y,pos,size,intensity,color):
    """mancha luminosa gaussiana (suma aditiva, devuelve RGB float y alfa)"""
    px,py=pos
    d2=(X-px)**2+(Y-py)**2
    core=np.exp(-d2/(2*(size*0.55)**2)); glow=np.exp(-d2/(2*(size*1.9)**2))*0.45
    v=(core+glow)*intensity
    return v

def render(frame, pal):
    W=F*S
    ys,xs=np.mgrid[0:W,0:W].astype(np.float32)
    X=(xs+0.5)/S-F/2; Y=(ys+0.5)/S-F/2          # coordenadas en px finales, centro en (0,0)
    r=np.sqrt(X*X+Y*Y)
    phi=2*math.pi*frame/N
    core=np.array(pal['core'],np.float32)/255; rim=np.array(pal['rim'],np.float32)/255
    halo_c=np.array(pal['halo'],np.float32)/255; spark_c=np.array(pal['spark'],np.float32)/255

    pulse=0.78+0.22*math.sin(phi)               # latido
    # --- halo exterior (premultiplicado)
    halo_a=(0.62*pulse)*np.exp(-(np.maximum(r-R*0.8,0)/(R*0.62))**2)*(1-smoothstep(F/2-8,F/2,r))
    out_rgb=halo_c[None,None,:]*halo_a[...,None]
    out_a=halo_a.copy()

    # --- chispas orbitando (elipse inclinada): detrás del orbe y delante
    tilt=math.radians(-24); A=R*1.62; B=R*0.5
    def spark_positions(j):
        th=phi+j*2*math.pi/3
        ex,ey=A*math.cos(th),B*math.sin(th)
        return (ex*math.cos(tilt)-ey*math.sin(tilt), ex*math.sin(tilt)+ey*math.cos(tilt)), math.sin(th)
    def sparks(front):
        add=np.zeros_like(r)
        for j in range(3):
            for trail in range(0,22):
                th=phi+j*2*math.pi/3-trail*0.045
                ex,ey=A*math.cos(th),B*math.sin(th)
                pos=(ex*math.cos(tilt)-ey*math.sin(tilt), ex*math.sin(tilt)+ey*math.cos(tilt))
                if (math.sin(th)>0)!=front: continue
                fade=(1-trail/22.0)**1.8
                tw=0.75+0.25*math.sin(phi*2+j*2.1)
                add+=spark_layer(X,Y,pos,1.7*(1-0.5*trail/22.0)+0.3,fade*tw*0.5 if trail>0 else fade*tw,spark_c)
        return add
    back=sparks(False)
    out_rgb+=spark_c[None,None,:]*np.clip(back,0,1.2)[...,None]*0.9
    out_a=np.clip(out_a+np.clip(back,0,1)*0.9,0,1)

    # --- esfera
    q=np.clip(r/R,0,1.0)
    nz=np.sqrt(np.clip(1-q*q,0,1))
    nx=X/R; ny=Y/R
    l=np.array([-0.45,-0.55,0.70],np.float32); l/=np.linalg.norm(l)
    diff=np.clip(nx*l[0]+ny*l[1]+nz*l[2],0,1)
    fres=(1-nz)**2.2
    ang=np.arctan2(Y,X)
    swirl=0.5+0.5*np.sin(2*ang+6.0*q-phi*1.0)            # brazos en espiral que giran
    swirl2=0.5+0.5*np.sin(3*ang-4.5*q+phi*2.0)
    inner=np.clip(1-q,0,1)**0.6
    shade=core[None,None,:]*(0.40+0.60*diff)[...,None]
    shade=shade+rim[None,None,:]*(0.75*fres)[...,None]
    shade=shade+ (0.22*swirl*inner)[...,None]*np.array([1,1,1],np.float32)[None,None,:]*rim[None,None,:]
    shade=shade+ (0.12*swirl2*inner)[...,None]*core[None,None,:]*1.6
    # núcleo luminoso que late
    cg=np.exp(-((X-0.5)**2+(Y-1.0)**2)/(2*(R*0.30)**2))*(0.55+0.35*math.sin(phi+1.2))
    shade=shade+cg[...,None]*rim[None,None,:]*0.9
    # brillos especulares
    h1=np.exp(-(((X+0.40*R)/(0.20*R))**2+((Y+0.44*R)/(0.12*R))**2))
    h2=np.exp(-(((X-0.36*R)/(0.12*R))**2+((Y-0.42*R)/(0.07*R))**2))*0.45
    shade=shade+(h1+h2)[...,None]*np.array([1,1,1],np.float32)[None,None,:]
    shade=np.clip(shade,0,1)
    edge=1-smoothstep(R-0.8,R+0.8,r)                      # borde suave
    sph_a=edge*(0.97)
    out_rgb=out_rgb*(1-sph_a[...,None])+shade*sph_a[...,None]
    out_a=out_a*(1-sph_a)+sph_a

    # --- chispas delante del orbe
    fr=sparks(True)
    out_rgb+=spark_c[None,None,:]*np.clip(fr,0,1.2)[...,None]*0.95
    out_a=np.clip(out_a+np.clip(fr,0,1)*0.95,0,1)

    out_rgb=np.clip(out_rgb,0,1)
    # reducir (promedio S×S en premultiplicado) y desmultiplicar
    pm=np.concatenate([out_rgb, out_a[...,None]],axis=2)
    pm=pm.reshape(F,S,F,S,4).mean(axis=(1,3))
    a=pm[...,3:4]
    rgb=np.where(a>1e-4, pm[...,:3]/np.maximum(a,1e-4), 0)
    rgba=np.concatenate([np.clip(rgb,0,1),np.clip(a,0,1)],axis=2)
    return Image.fromarray((rgba*255+0.5).astype(np.uint8),'RGBA')

def frames():
    out=[]
    for name in ('blue','red'):
        for f in range(N): out.append(render(f,PALETTES[name]))
    return out

if __name__=='__main__':
    fr=frames()
    sheet=Image.new('RGBA',(F,F*len(fr)),(0,0,0,0))
    for i,f in enumerate(fr): sheet.paste(f,(0,i*F))
    import os
    sheet.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'img', 'orb.png'))
    print(len(fr),'cuadros',sheet.size)
