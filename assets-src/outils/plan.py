"""Vue de côté ou de face graduée, en points : plan.py modele.glb sortie.jpg x|z"""
import sys,numpy as np; from glb import *; from PIL import ImageDraw
f,out,ax=sys.argv[1:4]; m=lire(f); P,F=m['P'],m['F']; N=normales(P,F)
t=np.asarray(m['img'][0]).astype(float); h,w=t.shape[:2]; uv=m['UV']%1; C=t[(uv[:,1]*(h-1)).astype(int),(uv[:,0]*(w-1)).astype(int)]
i0=F[np.random.default_rng(1).integers(0,len(F),2500000)]; r=np.random.default_rng(2).random((len(i0),2)); s=np.sqrt(r[:,0]); b=np.stack([1-s,s*(1-r[:,1]),s*r[:,1]],1)[:,:,None]
Q=(P[i0]*b).sum(1); n=(N[i0]*b).sum(1); c=(C[i0]*b).sum(1)
# glTF : x droite, y haut, z avant
H,D=(Q[:,2],Q[:,0]) if ax=='x' else (Q[:,0],Q[:,2]); dn=n[:,0] if ax=='x' else n[:,2]
if ax=='x': H=-H
W=1200; X=(600+H*1000).astype(int); Y=(1150-Q[:,1]*1000).astype(int); k=(X>=0)&(X<W)&(Y>=0)&(Y<W); o=np.argsort(D[k]); im=np.full((W,W,3),205.); sh=(.35+.65*np.clip(dn,0,1)+.15*n[:,1])[:,None]
V=np.clip((c*.8+50)*sh,0,255)[k][o]; YY,XX=Y[k][o],X[k][o]; z=np.full((W,W),-9.); DD=D[k][o]
for dy,dx in ((0,1),(1,0),(1,1),(0,0)):
    a,bb=np.minimum(YY+dy,W-1),np.minimum(XX+dx,W-1); im[a,bb]=np.where((DD>z[a,bb]-.01)[:,None],V,im[a,bb]); np.maximum.at(z,(a,bb),DD)
im=Image.fromarray(im.astype(np.uint8)); d=ImageDraw.Draw(im)
for i in range(-12,13):
    x=600+i*50; d.line([(x,0),(x,W)],fill=(255,40,40) if i%2==0 else (255,170,170)); d.text((x+2,2),f'{(-i if ax=="x" else i)*.05:.2f}',fill=(180,0,0))
for j in range(0,24): y=1150-j*50; d.line([(0,y),(W,y)],fill=(40,40,255) if j%2==0 else (170,170,255)); d.text((2,y+1),f'{j*.05:.2f}',fill=(0,0,180))
im.save(out,quality=88)
