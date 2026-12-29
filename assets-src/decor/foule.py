"""Planches de spectateurs (fond vert) -> atlas : couleur (webp), silhouette (webp gris), relief (webp), rectangles (json).
usage : python3 foule.py"""
from avif import avif
import cv2, numpy as np, json, os, subprocess, sys
cv2.setNumThreads(4)
ICI=os.path.dirname(os.path.abspath(__file__)); PUB=os.path.join(ICI,'../../public/decor')
COMMUN=['paysans-1','femmes-1','bourgeois-1','femmes-2','soldats-1','hommes-2','melange-3']; COUR=['cour-1','cour-2']

def detoure(a):
    """alpha + couleur débarrassée du vert ; a = BGR float 0..255"""
    b,g,r=a[...,0],a[...,1],a[...,2]
    k=g-np.maximum(r,b)
    al=1-np.clip((k-14)/(62-14),0,1)
    al=al*al*(3-2*al)
    c=a.copy(); lim=np.maximum(r,b)*.96+np.minimum(r,b)*.04
    c[...,1]=np.minimum(g,lim)
    # la bordure a pris un peu de fond : on la recompose d'après la couleur intérieure la plus proche
    dur=(al>.97).astype(np.uint8); dur=cv2.erode(dur,np.ones((3,3),np.uint8))
    _,lab=cv2.distanceTransformWithLabels(1-dur,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    ys,xs=np.nonzero(dur); idx=np.zeros((lab.max()+1,2),np.int32); idx[lab[ys,xs]]=np.stack([ys,xs],1)
    p=idx[lab]; plein=c[p[...,0],p[...,1]]
    m=np.where(dur[...,None]>0,1,np.clip(al*1.0,0,1)[...,None]*.35)
    return al, c*m+plein*(1-m)

PPM=505.
CAS=None
def flou(x,m,s):
    """moyenne locale limitée à la silhouette"""
    p=cv2.GaussianBlur(m,(0,0),s)+1e-4; return cv2.GaussianBlur(x*m,(0,0),s)/p

def bouche(x,m):
    """prolonge l'intérieur au-delà de la silhouette"""
    _,lab=cv2.distanceTransformWithLabels(1-m,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); ys,xs=np.nonzero(m); v=np.zeros(lab.max()+1,np.float32); v[lab[ys,xs]]=x[ys,xs]; return np.where(m>0,x,v[lab])

def visage(s):
    """centre et largeur du visage, en pixels ; repli sur l'axe du corps si le détecteur ne voit rien"""
    global CAS
    if CAS is None: CAS=[cv2.CascadeClassifier(cv2.data.haarcascades+f) for f in ('haarcascade_frontalface_alt2.xml','haarcascade_frontalface_default.xml','haarcascade_profileface.xml')]
    al,ax=s['al'],s['ax']; g=cv2.cvtColor(np.clip(s['c']*al[...,None]+128*(1-al[...,None]),0,255).astype(np.uint8),cv2.COLOR_BGR2GRAY); best=None
    for k,c in enumerate(CAS):
        for img,mir in ((g,0),(g[:,::-1].copy(),1)):
            for (x,y,w,h) in c.detectMultiScale(img,1.05,3,minSize=(48,48),maxSize=(180,180)):
                if mir: x=g.shape[1]-x-w
                cx,cy=x+w/2,y+h/2
                if al[int(cy),int(min(cx,al.shape[1]-1))]<.5 or cy>g.shape[0]*.62: continue
                n=-abs(cx-ax)/90-abs(w-105)/60-k*.4
                if best is None or n>best[0]: best=(n,cx,cy,w)
    return best

def relief(s,face):
    """hauteur en mètres (0 = plan de la carte, positif vers l'observateur), normales, creux"""
    al,c=s['al'],s['c']; h,w=al.shape; m=(al>.5).astype(np.uint8); mi=cv2.erode(m,np.ones((7,7),np.uint8)); d=np.load(f"{ICI}/foule/relief/{s['nom']}.npz")['d'].astype(np.float32)/65535
    d=bouche(d,mi)
    # la pente générale (le bas paraît plus proche) vient de la prise de vue
    y,x=np.mgrid[0:h,0:w]; q=(mi>0)&(np.abs(x-s['ax'])<90); pe=np.polyfit(y[q],d[q],1)[0]; d=d-pe*.85*(y-h*.5)
    lo,hi=np.percentile(d[mi>0],[2,98]); d=np.clip((d-np.median(d[mi>0]))/(hi-lo+1e-5),-1,1.1); H=d*(.26 if s['pose']==0 else .38)
    # rondeur des bords, que le modèle rend trop plats
    mb=cv2.copyMakeBorder(m,1,60,1,1,cv2.BORDER_REPLICATE); D=cv2.distanceTransform(mb,cv2.DIST_L2,5)[1:h+1,1:w+1]; R=np.clip(cv2.GaussianBlur(cv2.dilate(D,np.ones((61,61))),(0,0),18),14,75); t=np.clip(D/R,0,1)
    H=H+np.sqrt(np.clip(t*(2-t),0,1))*R/PPM*.62
    H=bouche(H.astype(np.float32),mi); H=cv2.GaussianBlur(H,(0,0),1.8)
    L=cv2.cvtColor((c/255).astype(np.float32),cv2.COLOR_BGR2GRAY); M=al.astype(np.float32); f=flou(L,M,1.3)-flou(L,M,9); f=f*np.minimum(1.,.30/(flou(L,M,12)+.08))
    Hn=H*PPM+f*(9. if face is None else 9.*(1-.45*np.exp(-(((x-face[1])/face[3]*1.6)**2+((y-face[2])/face[3]*1.3)**2))))
    gx=cv2.Sobel(Hn.astype(np.float32),cv2.CV_32F,1,0,ksize=3)/8; gy=cv2.Sobel(Hn.astype(np.float32),cv2.CV_32F,0,1,ksize=3)/8
    n=np.stack([-gx,gy,np.ones_like(gx)*.92],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True)
    cr=np.clip(1-6.5*(flou(H,M,16)-H)-3*(flou(H,M,6)-H)*2,.45,1.08)
    return H,n,cr

def etoffe(s,f,lab):
    """couleur Lab du vêtement principal, la plus présente sur le torse de la pose calme"""
    cx,cy,w=int(f[1]),f[2],f[3]; z=np.s_[int(cy+w*1.0):int(cy+w*2.5),max(0,int(cx-w*.6)):int(cx+w*.6)]; p=lab[z][s['al'][z]>.9]
    if len(p)<400: return None
    p=p[::max(1,len(p)//6000)].astype(np.float32)*np.array([.45,1,1],np.float32); _,g,c=cv2.kmeans(p,3,None,(3,30,.5),3,cv2.KMEANS_PP_CENTERS); return c[np.bincount(g.ravel(),minlength=3).argmax()]/np.array([.45,1,1],np.float32)

SANS_TEINTE={'femmes-1-3'}   # robe rose que rien ne distingue de la peau
ECART=np.array([34.,9.5,9.5],np.float32)
def prepare(s,calme=None):
    f=visage(s); al,c=s['al'],s['c']; M=al.astype(np.float32); H,n,cr=relief(s,f); s['trouve']=f is not None and f[0]>-1.7
    if not s['trouve']: f=(0,s['ax'],95. if s['pose']<2 else 210.,105.)
    s['face']=f
    # éclairage peint : on aplanit les grandes ombres de la photo, c'est le soleil du jeu qui les refait
    L=cv2.cvtColor((c/255).astype(np.float32),cv2.COLOR_BGR2GRAY); bas=flou(L,M,38); ref=float((L*M).sum()/M.sum()); g=np.clip(((ref*.35+bas*.65)/(bas+.02))**.75,.75,1.7)
    lab=cv2.cvtColor((np.clip(c,0,255)/255).astype(np.float32),cv2.COLOR_BGR2Lab)
    # masque des vêtements : tout ce qui n'a ni la teinte de la peau de cette personne, ni celle de ses cheveux
    cx,cy,w=int(f[1]),int(f[2]),f[3]; r=int(w*.20); z=lab[max(0,cy-r//2):cy+r,max(0,cx-r):cx+r].reshape(-1,3); pe=np.median(z,0) if len(z) else np.array([60,15,18.])
    tein=np.arctan2(lab[...,2],lab[...,1]); chro=np.hypot(lab[...,1],lab[...,2]); tp=np.arctan2(pe[2],pe[1]); cp=np.hypot(pe[1],pe[2])
    dt=np.abs((tein-tp+np.pi)%(2*np.pi)-np.pi); peau=np.clip(1.6-dt/.30,0,1)*np.clip((chro/cp-.35)/.2,0,1)*np.clip((2.1-chro/cp)/.4,0,1)*np.clip((lab[...,0]/max(pe[0],8)-.35)/.2,0,1)*np.clip((1.75-lab[...,0]/max(pe[0],8))/.2,0,1)
    peau=cv2.GaussianBlur(cv2.dilate(peau.astype(np.float32),np.ones((5,5))),(0,0),2)*1.4
    # on ne teint que le vêtement principal : chemise, tablier, coiffe et mains gardent leur couleur ; étoffe trop proche de la peau = laissée telle quelle
    y,x=np.mgrid[0:al.shape[0],0:al.shape[1]]; s['etoffe']=et=etoffe(s,f,lab) if calme is None else calme['etoffe']
    if et is None or s['nom'][:-2] in SANS_TEINTE or np.linalg.norm((et-pe)/ECART)<1.25: v=np.zeros(al.shape,np.float32); s['etoffe']=None
    else:
        ec=np.linalg.norm((lab-et)/ECART,axis=-1); v=np.clip((1.75-ec)/.65,0,1); hors=np.clip(np.maximum(np.abs(x-cx)/w-.75,(cy+w*.4-y)/w)/.25,0,1); tete=np.exp(-(((x-cx)/(w*.74))**4+((y-cy+w*.28)/(w*1.12))**4)); v=v*np.clip(1-peau*hors-tete*1.3,0,1)
        v=cv2.GaussianBlur(cv2.morphologyEx(cv2.morphologyEx(v.astype(np.float32),cv2.MORPH_CLOSE,np.ones((7,7))),cv2.MORPH_OPEN,np.ones((7,7))),(0,0),2.2)
    s['c']=c*(g*cr**.8)[...,None]; s['n']=np.dstack([n[...,0],n[...,1],np.clip((H+.35)/.9,0,1)*2-1]); s['v']=v
    return s

def decoupe(nom):
    a=cv2.imread(f'{ICI}/foule/brut/{nom}-1.png').astype(np.float32); H,W=a.shape[:2]
    al,c=detoure(a)
    # bornes des lignes : creux de la projection horizontale près des tiers
    pr=(al>.3).sum(1); lig=[0]
    for i in (1,2):
        z=slice(int(H*i/3-90),int(H*i/3+110)); lig.append(z.start+int(np.argmin(pr[z]+np.abs(np.arange(z.stop-z.start)-90)*.01)))
    lig.append(H); out=[]
    m=(al>.35).astype(np.uint8)
    for col in range(6):
        poses=[]
        for l in range(3):
            y0,y1=lig[l],lig[l+1]; cx=int(W*(col+.5)/6)
            nb,lab,st,ct=cv2.connectedComponentsWithStats(m[y0:y1],connectivity=8)
            # composantes dont le centre est dans la colonne
            g=[k for k in range(1,nb) if st[k,4]>260 and abs(ct[k][0]-cx)<W/12+(0 if st[k,4]>20000 else 12)]
            M=np.isin(lab,g); gros=max(g,key=lambda k:st[k,4])
            M=cv2.dilate(M.astype(np.uint8),np.ones((9,9),np.uint8))
            ys,xs=np.nonzero(M*(al[y0:y1]>.02)); x0,x1,t,b=xs.min(),xs.max()+1,ys.min(),ys.max()+1-9
            A=(al[y0:y1]*M)[t:b,x0:x1]
            bas=np.nonzero(lab[int(st[gros,1]+st[gros,3]*.55):,:]==gros)[1]; ax=float(np.median(bas))-x0   # axe du corps
            # échelle commune : la coupe basse est au genou (0), y vers le haut en px
            poses.append(dict(al=A,c=c[y0:y1][t:b,x0:x1],ax=ax,w=x1-x0,h=b-t,nom=f'{nom}-{col}-{l}',pose=l))
        out.append(poses)
    return out

def range_(sp,W,H,ech,marge=3):
    """rangement par étagères ; renvoie None si ça déborde"""
    o=sorted(range(len(sp)),key=lambda i:-sp[i]['h']); x=y=0; hl=0; pos=[None]*len(sp)
    for i in o:
        w=int(np.ceil(sp[i]['w']*ech))+2*marge; h=int(np.ceil(sp[i]['h']*ech))+2*marge
        if x+w>W: x=0; y+=hl; hl=0
        if y+h>H: return None
        pos[i]=(x+marge,y+marge,w-2*marge,h-2*marge); x+=w; hl=max(hl,h)
    return pos

def atlas(noms,sortie,W,H,q):
    pers=[]
    for n in noms:
        for p in decoupe(n): prepare(p[0]); prepare(p[1],p[0]); prepare(p[2],p[0]); pers.append(p)
    print('teints',sum(p[0]['etoffe'] is not None for p in pers),'/',len(pers))
    sp=[s for p in pers for s in p]; print('visages trouvés',sum(s['trouve'] for s in sp),'/',len(sp))
    e=1.2; pos=None
    while pos is None: e-=.005; pos=range_(sp,W,H,min(e,1))
    e=min(e,1); print(sortie,len(pers),'personnes, échelle',round(e,3))
    C=np.full((H,W,3),40,np.float32); A=np.zeros((H,W),np.float32); N=np.zeros((H,W,3),np.float32); V=np.zeros((H,W),np.float32)
    occ=np.zeros((H,W),np.uint8)
    for s,(x,y,w,h) in zip(sp,pos):
        s['al']=cv2.copyMakeBorder(s['al'],0,0,0,0,cv2.BORDER_CONSTANT)
        c=cv2.resize(s['c'],(w,h),interpolation=cv2.INTER_AREA); al=cv2.resize(s['al'],(w,h),interpolation=cv2.INTER_AREA); n=cv2.resize(s['n'].astype(np.float32),(w,h),interpolation=cv2.INTER_AREA); V[y:y+h,x:x+w]=cv2.resize(s['v'],(w,h),interpolation=cv2.INTER_AREA)
        C[y:y+h,x:x+w]=c; A[y:y+h,x:x+w]=al; N[y:y+h,x:x+w]=n; occ[y:y+h,x:x+w]=1
        for k in range(1,4):   # bord répété : pas de liseré aux petites tailles
            C[y-k if y-k>=0 else 0,x:x+w]=c[0]; C[min(y+h+k-1,H-1),x:x+w]=c[-1]; A[min(y+h+k-1,H-1),x:x+w]=al[-1]
    im=lambda n:os.path.join('/tmp',f'bl-{sortie}-{n}.png')
    cv2.imwrite(im('c'),np.clip(C,0,255).astype(np.uint8)); cv2.imwrite(im('a'),(A*255).astype(np.uint8))
    n2=cv2.resize(N,(W//2,H//2),interpolation=cv2.INTER_AREA); cv2.imwrite(im('v'),(np.clip(cv2.resize(V,(W//2,H//2),interpolation=cv2.INTER_AREA),0,1)*255).astype(np.uint8))
    cv2.imwrite(im('n'),(np.clip(n2[...,::-1]*.5+.5,0,1)*255).astype(np.uint8))
    for k,o in (('c',['-q',str(q),'-sharp_yuv']),('a',['-q','80']),('v',['-q','70'])):
        subprocess.run(['cwebp','-quiet','-m','6',*o,im(k),'-o',f'{PUB}/{sortie}-{k}.webp'],check=True); os.remove(im(k))
    avif(im('n'),f'{sortie}-n',PUB); os.remove(im('n'))
    J=[]
    for i,p in enumerate(pers):
        # taille réelle : la première attitude (debout calme, coupe au genou) sert d'étalon ; les trois lignes partagent la même échelle
        J.append([[round(v,5) for v in (pos[i*3+l][0]/W,pos[i*3+l][1]/H,pos[i*3+l][2]/W,pos[i*3+l][3]/H)]+[int(p[l]['w']),int(p[l]['h']),round(p[l]['ax'],1),round(float(p[l]['face'][1]),1),round(float(p[l]['h']-p[l]['face'][2]),1),round(float(p[l]['face'][3]),1)] for l in range(3)])
    json.dump(J,open(f'{PUB}/{sortie}.json','w'),separators=(',',':'))

if __name__=='__main__':
    atlas(COMMUN,'foule',4096,4096,82); atlas(COUR,'cour',2048,4096,86)
    subprocess.run(['ls','-la',PUB])
