"""Exact zellige geometry. Hankin 'polygons in contact' for 10/12-fold, direct construction for 8/16-fold."""
import math, random
from shapely.geometry import LineString, Polygon, box, MultiPolygon, Point
from shapely.ops import unary_union, polygonize
from shapely import affinity, set_precision
T=math.tau
def reg(n,cx,cy,R,rot): return [(cx+R*math.cos(rot+T*i/n),cy+R*math.sin(rot+T*i/n)) for i in range(n)]
def isect(p,a,q,b):
    d=math.cos(a)*math.sin(b)-math.sin(a)*math.cos(b)
    if abs(d)<1e-9: return ((p[0]+q[0])/2,(p[1]+q[1])/2)
    t=((q[0]-p[0])*math.sin(b)-(q[1]-p[1])*math.cos(b))/d
    return (p[0]+t*math.cos(a),p[1]+t*math.sin(a))
def hankin(P,th,pairs=None):
    """P counter-clockwise (positive area). From each edge midpoint two rays at angle th."""
    n=len(P);out=[]
    E=[]
    for i in range(n):
        a,b=P[i],P[(i+1)%n];m=((a[0]+b[0])/2,(a[1]+b[1])/2);d=math.atan2(b[1]-a[1],b[0]-a[0])
        E.append((m,d+th,d+math.pi-th)) # forward ray (to b), backward ray (to a)
    for i,j in (pairs or [(i,(i+1)%n) for i in range(n)]):
        x=isect(E[i][0],E[i][1],E[j][0],E[j][2]); out+=[(E[i][0],x),(x,E[j][0])]
    return out
def girih10(W,H,a,ox,oy,th=math.radians(54)):
    R=a/(2*math.sin(math.pi/10));ap=R*math.cos(math.pi/10);D=2*ap
    u=(D*math.cos(T/5/2),D*math.sin(T/5/2));v=(D*math.cos(T/5/2),-D*math.sin(T/5/2)) # 72 deg apart
    seg=[]
    for i in range(-14,15):
        for j in range(-14,15):
            cx,cy=ox+i*u[0]+j*v[0],oy+i*u[1]+j*v[1]
            if not(-3*R<cx<W+3*R and -3*R<cy<H+3*R): continue
            dec=reg(10,cx,cy,R,math.pi/10);seg+=hankin(dec,th)
            # bow-tie between four decagons, centred on the rhombus
            bx,by=cx+(u[0]+v[0])/2,cy+(u[1]+v[1])/2
            c=lambda x,y:(bx-y*a,by+x*a)
            s=math.sin(math.radians(72));k=.5-math.cos(math.radians(72))
            B=[c(.5,s),c(-.5,s),c(-k,0),c(-.5,-s),c(.5,-s),c(k,0)]
            # edges 0:AB 1:A-F 2:F-E 3:E-D 4:D-C 5:C-B
            seg+=hankin(B,th,[(0,1),(5,0),(2,3),(3,4),(1,5),(4,2)])
    return seg
def girih12(W,H,a,ox,oy,th=math.radians(60),inner=0):
    R=a/(2*math.sin(math.pi/12));ap=R*math.cos(math.pi/12);D=2*ap;seg=[]
    for i in range(-12,13):
        for j in range(-12,13):
            cx,cy=ox+D*i+D/2*(j%2),oy+D*math.sqrt(3)/2*j
            if not(-2*R<cx<W+2*R and -2*R<cy<H+2*R): continue
            P=reg(12,cx,cy,R,math.pi/12);h=hankin(P,th);seg+=h
            if inner:
                seg+=star_lines(12,inner,cx,cy,ap*.56,0)
            for sgn in(1,-1):
                tx,ty=cx,cy+sgn*D/math.sqrt(3)
                rt=a/math.sqrt(3);seg+=hankin(reg(3,tx,ty,rt,-sgn*math.pi/2),th)
    return seg
def star_poly(n,k,cx,cy,R,rot):
    ri=R*math.cos(math.pi*k/n)/math.cos(math.pi*(k-1)/n)
    return [(cx+r*math.cos(rot+math.pi*i/n),cy+r*math.sin(rot+math.pi*i/n)) for i in range(2*n) for r in [R if i%2==0 else ri]]
def star_lines(n,k,cx,cy,R,rot):
    P=star_poly(n,k,cx,cy,R,rot);return [(P[i],P[(i+1)%len(P)]) for i in range(len(P))]
def faces(seg,clip):
    L=unary_union([set_precision(LineString(s),1e-4) for s in seg if math.dist(*s)>1e-3]+[clip.exterior])
    return [f for f in polygonize(L) if clip.buffer(.01).contains(f)]
def polys(g):
    if g.is_empty:return []
    return [x for x in getattr(g,'geoms',[g]) if x.geom_type=='Polygon' and x.area>.2]
def d(g,p=1):
    o=''
    for f in polys(g) if not isinstance(g,list) else [q for h in g for q in polys(h)]:
        for r in [f.exterior,*f.interiors]:
            c=list(r.coords)[:-1];o+='M'+'L'.join(f'{round(x,p):g} {round(y,p):g}' for x,y in c)+'Z'
    return o
def dl(seg,p=1): return ''.join(f'M{round(a[0],p):g} {round(a[1],p):g}L{round(b[0],p):g} {round(b[1],p):g}' for a,b in seg)
