"""Matières Poly Haven -> paquets compacts, lointain détouré, héraldique, tapisserie. usage : python3 matieres.py dossier_textures_2k"""
from avif import avif,Q
import cv2, numpy as np, os, subprocess, sys, warnings; warnings.filterwarnings('ignore')
cv2.setNumThreads(4); T=sys.argv[1]; ICI=os.path.dirname(os.path.abspath(__file__)); PUB=os.path.join(ICI,'../../public/decor')
def webp(a,n,q,*o):
    t=f'/tmp/bl-{n}.png'; cv2.imwrite(t,a)
    if n in Q: avif(t,n,PUB); os.remove(t); return
    subprocess.run(['cwebp','-quiet','-m','5','-q',str(q),*o,t,'-o',f'{PUB}/{n}.webp'],check=True); os.remove(t); print(n,os.path.getsize(f'{PUB}/{n}.webp')//1024,'Ko',flush=True)
def lit(n,m,g=False):
    f=f'{T}/{n}_{m}.jpg'; f=f if os.path.exists(f) else f[:-3]+'png'
    return cv2.imread(f,0 if g else 1)
def paquet(sortie,n,cote,qc,sat=1,gain=1,teinte=(1,1,1),qn=80):
    c=lit(n,'Diffuse').astype(np.float32)/255
    if sat!=1 or gain!=1 or teinte!=(1,1,1):
        l=c**2.2; g=(l@np.array([.0722,.7152,.2126],np.float32))[...,None]; l=(g+(l-g)*sat)*gain*np.array(teinte[::-1],np.float32); c=np.clip(l,0,1)**(1/2.2)
    r=lambda a:cv2.resize(a,(cote,cote),interpolation=cv2.INTER_AREA)
    webp(r((c*255).astype(np.uint8)),sortie+'-c',qc)
    d=lit(n,'Displacement',True).astype(np.float32); lo,hi=np.percentile(d,[.2,99.8]); webp(r((np.clip((d-lo)/(hi-lo),0,1)*255).astype(np.uint8)),sortie+'-h',72)
    nn=lit(n,'nor_gl'); arm=lit(n,'arm')                       # BGR : nn=(z,y,x) arm=(metal,rough,ao)
    webp(r(np.dstack([arm[...,1],nn[...,1],nn[...,2]])),sortie+'-n',qn,'-sharp_yuv')       # R=nx G=ny B=rugosité
quoi=sys.argv[2:] or ['sol','bois','toile','loin','herald']
if 'sol' in quoi:
    paquet('sol-sable','playground_sand',2048,66,.8,1.12,(1.0,.98,.96),70)
    paquet('sol-boue','brown_mud_03',2048,66,1.05,1.1,(1.03,1,.95),70)
    paquet('sol-terre','brown_mud_dry',2048,62,.8,.95,(1,1,1),64)
    paquet('sol-herbe','leafy_grass',2048,62,.62,.62,(.86,1,.72),62)
    paquet('sol-neige','snow_02',2048,72,.4,1.5,(1,1,1),76)
if 'bois' in quoi: paquet('bois','rough_wood',2048,76,1.0,1.0,(1,1,1),78); paquet('chaume','thatch_roof_angled',1024,74,1,1.35,(1.25,1.05,.8),76)
if 'toile' in quoi: paquet('toile','rough_linen',512,70)
def magenta(a):
    b,g,r=a[...,0],a[...,1],a[...,2]; k=np.minimum(r,b)-g; al=1-np.clip((k-24)/(150-24),0,1)
    s=np.maximum(0,b-.72*g); c=a.copy(); c[...,0]-=s; c[...,2]=np.maximum(np.minimum(r-s*.9,g*1.5),0); return al,c
def bords(al,c):
    dur=(al>.9).astype(np.uint8); _,lab=cv2.distanceTransformWithLabels(1-dur,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    ys,xs=np.nonzero(dur); idx=np.zeros((lab.max()+1,2),np.int32); idx[lab[ys,xs]]=np.stack([ys,xs],1); p=idx[lab]; pl=cv2.GaussianBlur(c[p[...,0],p[...,1]],(0,0),1.2)
    m=np.where(dur>0,1,0)[...,None]; return c*m+pl*(1-m)
if 'loin' in quoi:
    a=cv2.imread(ICI+'/lointain/brut/arbres-1.png').astype(np.float32); al,c=magenta(a); c=bords(al,c)
    webp(cv2.resize(np.clip(c,0,255).astype(np.uint8),(3072,2048),interpolation=cv2.INTER_AREA),'arbres-c',78); webp(cv2.resize((al*255).astype(np.uint8),(3072,2048),interpolation=cv2.INTER_AREA),'arbres-a',80)
    a=cv2.imread(ICI+'/lointain/brut/foret-1.png').astype(np.float32); al,c=magenta(a); H,W=al.shape
    y1=np.nonzero(al.mean(1)>.5)[0]; print('foret lignes',y1.min(),y1.max())
    yb=int(y1.max())-6; y0=40; al=al[y0:yb]; c=bords(al,c[y0:yb]); al[int(len(al)*.75):]=1
    webp(cv2.resize(np.clip(c,0,255).astype(np.uint8),(3072,int(3072*len(al)/W)),interpolation=cv2.INTER_AREA),'foret-c',74); webp(cv2.resize((al*255).astype(np.uint8),(3072,int(3072*len(al)/W)),interpolation=cv2.INTER_AREA),'foret-a',80); print('foret',W,yb-y0)
    a=cv2.imread(ICI+'/lointain/brut/collines-1.png').astype(np.float32); al,c=magenta(a); t=max(0,np.nonzero(al.max(1)>.5)[0].min()-8); 
    al=al[t:]; c=bords(al,c[t:]); al[int(len(al)*.35):]=1; print('collines',W,len(al)); webp(np.clip(c,0,255).astype(np.uint8)[:, :],'collines-c',76); webp((al*255).astype(np.uint8),'collines-a',80)
    a=cv2.imread(ICI+'/lointain/brut/chateau-1.png',cv2.IMREAD_UNCHANGED).astype(np.float32); print('chateau canaux',a.shape); 
    if a.shape[2]==4: al=a[...,3]/255; c=a[...,:3]
    else: al,c=magenta(a)
    nb,lab,st,_=cv2.connectedComponentsWithStats((al>.4).astype(np.uint8)); g=1+np.argmax(st[1:,4]); al=al*cv2.dilate((lab==g).astype(np.uint8),np.ones((3,3)))
    al=np.clip((al-.35)/.5,0,1); c=bords(al,c); x,y,w,h=st[g,:4]; print('chateau boite',x,y,w,h)
    webp(cv2.resize(np.clip(c,0,255).astype(np.uint8),(3072,1536),interpolation=cv2.INTER_AREA),'chateau-c',80); webp(cv2.resize((al*255).astype(np.uint8),(3072,1536),interpolation=cv2.INTER_AREA),'chateau-a',84)
if 'herald' in quoi:
    a=255-cv2.imread(ICI+'/tissus/brut/heraldique-1.png',0); H,W=a.shape; o=np.zeros((768*2,1024*2),np.uint8); cw,ch=W//4,H//3
    for i in range(12):
        s=a[(i//4)*ch:(i//4+1)*ch,(i%4)*cw:(i%4+1)*cw]; ys,xs=np.nonzero(s>60); s=s[ys.min():ys.max()+1,xs.min():xs.max()+1]; k=460/max(s.shape); s=cv2.resize(s,None,fx=k,fy=k,interpolation=cv2.INTER_AREA)
        y=(i//4)*512+256-s.shape[0]//2; x=(i%4)*512+256-s.shape[1]//2; o[y:y+s.shape[0],x:x+s.shape[1]]=s
    webp(cv2.resize(o,(2048,1536)),'heraldique',80); webp(cv2.imread(ICI+'/tissus/brut/tapisserie-1.png'),'tapisserie',78)
