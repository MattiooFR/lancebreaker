"""Relief de la piste : empreintes de fers, ornières, mottes. 9,6 m de large (x) sur 19,2 m (z, se répète). 2048x4096.
sorties : lice-h.avif (hauteur, 128 = 0, 1 pas = 0,75 mm), lice-n.avif (normales + mottes)"""
import numpy as np, cv2, os, subprocess
cv2.setNumThreads(4); rng=np.random.default_rng(1415)
W,H=2048,4096; LX,LZ=9.6,19.2; px=LX/W   # 4,69 mm par point
PUB=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../public/decor')
def bruit(cx,cz,graine):
    """bruit lissé, répété en z ; cx, cz = nombre de mailles"""
    r=np.random.default_rng(graine); g=r.standard_normal((cz,cx+3)).astype(np.float32); g=np.vstack([g,g,g])
    b=cv2.resize(g,(int(W*(cx+3)/cx),H*3),interpolation=cv2.INTER_CUBIC); return b[H:2*H,:W]
def fbm(c,o,gr,g=.5):
    s=0;a=1
    for i in range(o): s=s+a*bruit(int(c*2**i),int(2*c*2**i),gr+i); a*=g
    return s
x=(np.arange(W)+.5)*px-LX/2; X=np.broadcast_to(x,(H,W)).astype(np.float32)
Z=np.broadcast_to(((np.arange(H)+.5)*px)[:,None],(H,W)).astype(np.float32)
h=fbm(2.5,3,10,.6)*.0135+fbm(16,4,20,.6)*.0035
ax=np.abs(X); on=bruit(2,5,50)*.14
# deux couloirs creusés, bourrelets au pied de la barrière et vers l'extérieur
h-=.026*np.exp(-((ax-1.10-on)/.62)**2); h+=.030*np.exp(-((ax-.18)/.22)**2); h+=.016*np.exp(-((ax-2.4-on)/.55)**2)
lab_=np.clip(np.exp(-((ax-1.10)/1.05)**4)*.95+.18+.22*bruit(5,10,70),.08,1).astype(np.float32)
def repete(a,k=64): return np.vstack([a[-k:],a,a[:k]])
def flou(a,s): k=int(s*4)+4; return cv2.GaussianBlur(repete(a,k),(0,0),s)[k:-k]
def pose(cx,cz,patch,mask,nivele=.6):
    n,m=patch.shape; i0=int(round(cz/px-n/2)); j0=int(round((cx+LX/2)/px-m/2))
    if j0<0 or j0+m>=W: return
    ix=np.ix_(np.arange(i0,i0+n)%H,np.arange(j0,j0+m)); s=h[ix]; loc=cv2.GaussianBlur(s,(0,0),12); h[ix]=s*(1-mask*nivele)+loc*mask*nivele+patch
def repere(n,ang,tord):
    g=(np.arange(n)-n/2+.5)*px; u,v=np.meshgrid(g,g); w=[cv2.resize(rng.normal(0,1,(k,k)).astype(np.float32),(n,n),interpolation=cv2.INTER_CUBIC) for k in (4,4,7,13)]
    u=u+w[0]*tord; v=v+w[1]*tord; c,s_=np.cos(ang),np.sin(ang); return u*c+v*s_,-u*s_+v*c,w[2],w[3]
def foulee(sens,prof,ang,ech):
    """galop dans la boue : le sabot entre en glissant, bute au fond, arrache et rejette la terre derrière lui"""
    u,v,w2,w3=repere(150,ang,.011); v=v*sens; u=u/ech; v=v/ech; lon=rng.uniform(1.15,2.1)
    va=np.where(v<0,v/(.070*lon),v/.058); r=np.sqrt((u/(.062+.012*w2*.5))**2+va**2)*(1+.16*w2+.07*w3)   # v>0 : pince
    dedans=1/(1+np.exp((r-1)*rng.uniform(8,16))); fond=np.clip(.35+.75*(v+.07*lon)/(.07*lon+.05),.15,1.2)
    p=-prof*dedans*fond+prof*.22*dedans*w3
    cote=np.clip(.25+rng.normal(0,.35)*(u/.06)-.55*(v/.08),0,1.6); p+=prof*.75*np.exp(-((r-1.32)/.26)**2)*cote*np.clip(.8+.7*w2+.4*w3,0,2.2)
    p+=prof*.35*np.exp(-((r-1.12)/.10)**2)*(v>0)*np.clip(.6+.6*w3,0,1.6)
    return p.astype(np.float32),dedans.astype(np.float32)
def fer(sens,prof,ang,ech):
    """pas ou trot en terre ferme : le fer se lit, en U, sole bombée au milieu"""
    u,v,w2,w3=repere(72,ang,.0025); v=v*sens; u=u/ech; v=v/ech; r=np.sqrt((u/.062)**2+(np.where(v<0,v*.92,v)/.068)**2); d=1/(1+np.exp((r-1)*26))
    fer_=np.exp(-((r-.80)/.17)**4)*(1/(1+np.exp((-v-.045)*160))); p=-prof*d*(.45+.18*w2)-prof*.75*fer_*d+prof*.35*np.exp(-((r-1.16)/.10)**2)*np.clip(.6+.6*w2,0,1.5)
    return p.astype(np.float32),d.astype(np.float32)
def soulier(prof,ang,cote):
    u,v,w2,w3=repere(84,ang,.0018); u=u*cote; c=.012*np.sin(v/.13*1.9); l=np.interp(v,[-.135,-.10,-.02,.05,.10,.135],[.022,.034,.028,.043,.038,.012]); d=1/(1+np.exp((np.abs(u-c)-l)*420))*(np.abs(v)<.135)
    return (-prof*d*(1+.25*w2+.35*(np.abs(v)>.07))).astype(np.float32),cv2.GaussianBlur(d.astype(np.float32),(0,0),1.5)
def vieillit(warp,seuil,passes,gr):
    """glissement de la boue, puis éboulement des parois trop raides"""
    global h
    dx=(bruit(30,60,gr)+.6*bruit(90,180,gr+1))*warp/px*lab_; dz=(bruit(30,60,gr+2)+.6*bruit(90,180,gr+3))*warp*1.5/px*lab_
    j,i=np.meshgrid(np.arange(W,dtype=np.float32),np.arange(H,dtype=np.float32)); h=cv2.remap(repete(h),j+dx.astype(np.float32),np.clip(i+64+dz.astype(np.float32),0,H+127),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    for _ in range(passes):
        b=flou(h,1.6); hv=repete(h,4); g=np.hypot(cv2.Sobel(hv,cv2.CV_32F,1,0,ksize=3),cv2.Sobel(hv,cv2.CV_32F,0,1,ksize=3))[4:-4]/8/px; k=np.clip((g-seuil)/seuil,0,1); h=h*(1-k)+b*k
TX='polyhaven/'  # matières téléchargées sur polyhaven.com, voir SOURCES.md
def photo(n,cote,am,dx=0,rot=False,large=.12):
    d=cv2.imread(TX+n+'_Displacement.jpg',0).astype(np.float32)/255; d=np.rot90(d).copy() if rot else d
    k=int(round(cote/px)); d=cv2.resize(d,(k,k),interpolation=cv2.INTER_AREA); d=d-cv2.GaussianBlur(np.tile(d,(3,3)),(0,0),k*large)[k:2*k,k:2*k]
    d=np.tile(d,(H//k+1,W//k+2)); return d[:H,dx:dx+W]*am/ (d.std()+1e-6)
m1=np.clip(.5+bruit(4,8,71)*.6,0,1); terre=photo('brown_mud_03',LZ/8,.0085)*m1+photo('brown_mud_02',LZ/6,.0085,300,True)*(1-m1); sec=photo('brown_mud_dry',LZ/9,.0032,120)
h=h+terre*lab_*1.1+sec*(1-lab_)
def mottes(n,rmax,etal):
    global h
    for _ in range(n):
        c=rng.choice([1,-1]); r=min(rng.gamma(1.6,.0085)+.004,rmax); cx=c*(1.1+rng.normal(0,etal)); cz=rng.uniform(0,LZ); k=int(r/px*3)+5
        u,v,w2,w3=repere(k,rng.uniform(0,3.14),r*.16); v=v*rng.uniform(1,1.8); q=1-np.sqrt(u*u+v*v)/r*(1+.20*w2)-.10*np.maximum(np.abs(u)+np.abs(v)*.6,0)/r
        b=np.clip(q,0,1)**.42*r*rng.uniform(.5,1.0)*(1+.12*w3); i0=int(cz/px); j0=int((cx+LX/2)/px)
        if j0<0 or j0+k>=W: continue
        ix=np.ix_(np.arange(i0,i0+k)%H,np.arange(j0,j0+k)); s=h[ix]; h[ix]=np.where(q>0,np.maximum(s,s.mean()*.45+s*.55+b),s)
# ornières de charrette, à l'écart des chevaux
for x0,am in ((3.05,.018),(-3.35,.013)):
    der=bruit(1,3,81)[:,W//2]*.10
    for e in (-.68,.68): h-=am*np.exp(-((X-x0-e-der[:,None])/.036)**4)*np.clip(.75+.5*bruit(6,24,83),0,1.3); h+=am*.45*np.exp(-((np.abs(X-x0-e-der[:,None])-.062)/.018)**2)*np.clip(.6+.7*bruit(9,40,85),0,1.6)
for e,(n,warp,pas) in enumerate(((420,.040,6),(300,.026,5),(190,.014,3))):
    for c in (1,-1):
        for _ in range(n): p,m=foulee(1 if (c>0)==(rng.random()<.9) else -1,rng.uniform(.012,.034),rng.normal(0,.28),rng.uniform(.85,1.25)); pose(c*(1.10+rng.normal(0,.46)),rng.uniform(0,LZ),p,m)
    mottes(800,.045,.7); h=h+terre*lab_*.30; vieillit(warp,.55,pas,300+e*10)
# passages récents : foulées de galop régulières, quatre battues
for c in (1,-1):
    for k in range(5):
        d=rng.uniform(0,6.4); y=c*(1.05+rng.normal(0,.14))
        for j in range(3):
            for dz,dx in ((0,-.13),(.42,.12),(1.05,-.10),(1.62,.13)): p,m=foulee(1 if c>0 else -1,rng.uniform(.028,.046),rng.normal(0,.10),rng.uniform(.98,1.1)); pose(y+dx+rng.normal(0,.03),(d+j*6.4+dz+rng.normal(0,.08))%LZ,p,m)
vieillit(.004,.95,3,400)
# chevaux tenus en main et valets, sur les bords
for c in (1,-1):
    for k in range(2):
        x0=c*rng.uniform(2.3,4.3); d=rng.uniform(0,1); a=rng.normal(0,.03); sens=rng.choice([1,-1])
        for j in range(20):
            for q,(dx,dz) in enumerate(((-.11,0),(.11,.48),(-.10,.22),(.12,.70))): p,m=fer(sens,rng.uniform(.002,.015),rng.normal(0,.09),rng.uniform(.95,1.05)); pose(x0+dx+a*j+rng.normal(0,.02),(d+j*.96+dz+rng.normal(0,.03))%LZ,p,m,.5)
    for k in range(3):
        x0=c*rng.uniform(1.9,4.4); d=rng.uniform(0,1); sens=rng.choice([0,np.pi]); a=rng.normal(0,.05)
        for j in range(27): co=1 if j%2 else -1; p,m=soulier(rng.uniform(.001,.008),sens+rng.normal(0,.10)+co*.12,co); pose(x0+co*.09+a*j,(d+j*.71+rng.normal(0,.03))%LZ,p,m,.3)
mottes(5200,.055,.95); mottes(1500,.018,1.9)
h+=lab_*fbm(90,3,90,.7)*.0009+(1-lab_)*fbm(140,2,95,.7)*.0006
h-=h.mean(); h=.085*np.tanh(h/.085)
hv=np.vstack([h[-8:],h,h[:8]])
gx=(cv2.Sobel(hv,cv2.CV_32F,1,0,ksize=3)/8/px)[8:-8]; gz=(cv2.Sobel(hv,cv2.CV_32F,0,1,ksize=3)/8/px)[8:-8]
n=np.stack([-gx,-gz,np.ones_like(gx)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
# creux voisins (occlusion grossière) dans le bleu à la place de z
occ=np.clip(.5+(h-flou(h,18))*13+(h-flou(h,5))*20,0,1)
print('hauteur',h.min(),h.max(),h.std())
cv2.imwrite('/tmp/bl-h.png',np.clip(np.round(h/.00075+128),0,255).astype(np.uint8))
cv2.imwrite('/tmp/bl-n.png',(np.stack([occ,n[...,1]*.5+.5,n[...,0]*.5+.5],-1)*255).round().astype(np.uint8))   # BGR : B=occ, G=nz, R=nx
from avif import avif; avif('/tmp/bl-h.png','lice-h',PUB); avif('/tmp/bl-n.png','lice-n',PUB)
