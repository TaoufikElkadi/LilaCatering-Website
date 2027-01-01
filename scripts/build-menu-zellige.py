"""Glazed zellige: a 16-fold rosette tiling, rendered piece by piece as hand-cut tile. Seamless over NX x NY rosettes.
Needs shapely, numpy, scipy and pillow. Run: python3 scripts/build-menu-zellige.py"""
import math, os, random
from shapely.ops import linemerge
from zellige_geometry import *
import numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as nd
def ring(n,R,r1,k_in,k_out,core=True):
    """segments of an n-fold rosette: inner star, n petals, outer {n/k_out} star with tips at radius R (tips at odd multiples of pi/n)"""
    q=math.pi/n;rat=lambda k:math.cos(k*q)/math.cos((k-1)*q);R3=R*rat(k_out);r0=r1*rat(k_in);w=r1*math.sin(q)
    m=R*math.sin(q)/(R*math.cos(q)-R3);x1=r1*math.cos(q);x2=R3-w/m;out=[]
    for j in range(n):
        A=2*q*j;rot=lambda p:(p[0]*math.cos(A)-p[1]*math.sin(A),p[0]*math.sin(A)+p[1]*math.cos(A))
        L=[((r0,0),(x1,w)),((r0,0),(x1,-w)),((x1,w),(x2,w)),((x1,-w),(x2,-w)),((x2,w),(R3,0)),((x2,-w),(R3,0)),((R3,0),(R*math.cos(q),R*math.sin(q))),((R3,0),(R*math.cos(q),-R*math.sin(q)))]
        out+=[(rot(a),rot(b)) for a,b in L]
    return out
def ros16(D,ox,oy,W,H):
    a=D*math.tan(math.pi/16);ap=D/2;R=ap/math.cos(math.pi/16);seg=[];th=math.radians(56.25)
    cell=[( (x*math.cos(math.pi/16)-y*math.sin(math.pi/16),x*math.sin(math.pi/16)+y*math.cos(math.pi/16)),(u*math.cos(math.pi/16)-v*math.sin(math.pi/16),u*math.sin(math.pi/16)+v*math.cos(math.pi/16))) for (x,y),(u,v) in ring(16,ap,ap*.47,6,5)]
    cell+=star_lines(16,6,0,0,ap*.27,0)
    # gap: 12 edges, traversed counter-clockwise around the cell corner
    V=[]
    for (sx,sy,st) in((-1,-1,90),(1,-1,180),(1,1,270),(-1,1,0)):
        c=(sx*D/2,sy*D/2);base={(-1,-1):45,(1,-1):135,(1,1):225,(-1,1):315}[(sx,sy)]
        for t in(33.75,11.25,-11.25,-33.75): V.append((c[0]+R*math.cos(math.radians(base+t)),c[1]+R*math.sin(math.radians(base+t))))
    G=[]
    for p in V:
        if not G or math.dist(p,G[-1])>1e-3: G.append(p)
    if math.dist(G[0],G[-1])<1e-3: G.pop()
    gap=hankin(G,th)
    for i in range(-1,int(W/D)+2):
        for j in range(-1,int(H/D)+2):
            X,Y=ox%D+i*D,oy%D+j*D
            seg+=[((p[0]+X,p[1]+Y),(u[0]+X,u[1]+Y)) for p,u in cell]+[((p[0]+X+D/2,p[1]+Y+D/2),(u[0]+X+D/2,u[1]+Y+D/2)) for p,u in gap]
    return seg

D,NX,NY,OUT,SS=300,4,3,1.5,2
W,H,M=D*NX,D*NY,80; K=OUT*SS
PAL={'star':(203,172,121),'petal':(226,210,180),'field':(243,235,220),'kite':(214,190,148),'mid':(236,225,204)}
def kind(r,a):
    if r<.2:return 'star'
    if r<.3:return 'petal'
    if r<.42:return 'field'
    if a>18 and .47<r<.5:return 'field' if a<22 else 'kite'
    if a>22 and r<.53:return 'kite'
    if r>.68:return 'petal'
    if a>8:return 'mid'
    return 'star'
seg=ros16(D,W/2+2*D,H/2+2*D,W+4*D,H+4*D);seg=[((a-2*D,b-2*D),(c-2*D,e-2*D)) for (a,b),(c,e) in seg]
fs=faces(seg,box(-1.5*D,-1.5*D,W+1.5*D,H+1.5*D))
w,h=int((W+2*M)*K),int((H+2*M)*K)
lab=Image.new('I',(w,h),0);dr=ImageDraw.Draw(lab);P=[(0,)*7]
for f in fs:
    c=f.centroid
    if not box(-M-60,-M-60,W+M+60,H+M+60).contains(c):continue
    dx=(c.x-W/2+D/2)%D-D/2;dy=(c.y-H/2+D/2)%D-D/2;r=math.hypot(dx,dy)/D;a=f.area/D/D*1000
    kx,ky=round((c.x%W)*2)%(2*W),round((c.y%H)*2)%(2*H)
    R=random.Random(kx*99991+ky)
    g=f.buffer(-1.05,join_style=2)
    if g.is_empty:continue
    col=PAL[kind(r,a)];t=R.gauss(0,1)*4.5;th=R.uniform(0,math.tau);sl=R.uniform(.02,.075);wm=R.gauss(0,1.6)
    n=len(P);P.append((col[0]+t+wm,col[1]+t,col[2]+t-wm*1.6,sl*math.cos(th),sl*math.sin(th),c.x,c.y))
    for q in polys(g):
        # hand-cut: corners wander a fraction of a pixel
        pts=[((x+M)*K,(y+M)*K) for x,y in q.exterior.coords];dr.polygon(pts,fill=n)
L=np.array(lab);P=np.array(P,dtype=np.float32);Y,X=np.mgrid[0:h,0:w].astype(np.float32);X=X/K-M;Y=Y/K-M
p=P[L];img=p[...,:3].copy();tilt=p[...,3]*(X-p[...,5])+p[...,4]*(Y-p[...,6]);img+=tilt[...,None]*4.2
dist=nd.distance_transform_edt(L>0)/K
# glaze: rounded lip lit from the top left
hgt=np.minimum(dist,2.6);gy,gx=np.gradient(nd.gaussian_filter(hgt,1.2*K/3));lip=-(gx+gy)*K
img+=lip[...,None]*-9
# slow pooling of the glaze, periodic noise
rng=np.random.default_rng(3)
def noise(sig):
    z=rng.standard_normal((int(H*K/6),int(W*K/6)));z=nd.gaussian_filter(z,sig*K/6,mode='wrap');z/=z.std();z=np.asarray(Image.fromarray(z.astype(np.float32)).resize((int(W*K),int(H*K)),Image.BICUBIC));m=int(M*K);return np.pad(z,m,mode='wrap')
img+=(noise(34)*2.2+noise(7)*1.3)[...,None]
gr=np.array([222,207,180],np.float32);mask=(L>0)[...,None];shade=np.clip(1-nd.gaussian_filter((L>0).astype(np.float32),1.1*K)*.10,0,1)[...,None]
img=np.where(mask,img,gr*shade)
m=int(M*K);img=np.clip(img[m:-m,m:-m],0,255).astype(np.uint8)
im=Image.fromarray(img).resize((int(W*OUT),int(H*OUT)),Image.LANCZOS);F='public/images/menu-builder/zellige.webp';im.save(F,quality=80,method=6)
print(im.size,os.path.getsize(F)//1024,'kB')
