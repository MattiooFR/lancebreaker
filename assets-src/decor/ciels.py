"""HDRI Poly Haven -> dôme visible (4096 x 1080, de +90° à -5°, BC6H) + environnement d'éclairage (512x256, sol compris, soleil retiré).
usage : python3 ciels.py dossier_hdr_4k"""
import os; os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import cv2, numpy as np, json, sys, subprocess, glob, warnings; warnings.filterwarnings('ignore')
cv2.setNumThreads(4); SRC=sys.argv[1]; ICI=os.path.dirname(os.path.abspath(__file__)); PUB=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../public/decor')
# nom, HDRI, azimut du soleil vu de la lice (x,z vers l'astre), élévation donnée à la lumière, radiance moyenne visée, soleil (intensité, couleur), sol (couleur moyenne)
C=[('aube','hilly_terrain_01_puresky',(-.50,-.87),15,.62,(8.5,(1,.745,.47)),(.17,.13,.085)),
   ('plomb','overcast_soil_puresky',(-.62,-.78),38,.72,(1.1,(1,.95,.88)),(.13,.105,.075)),
   ('pluie','mud_road_puresky',(-.55,.83),50,.42,(.35,(.9,.95,1)),(.07,.058,.045)),
   ('neige','snow_field_puresky',(-.70,-.71),20,.70,(2.2,(1,.9,.78)),(.62,.64,.68)),
   ('nuit','kloppenheim_07_puresky',(.58,-.81),36,.030,(.16,(.62,.76,1)),(.12,.095,.07))]
J={}
for nom,f,(sx,sz),el,moy,(si,sc),sol in C:
    a=cv2.imread(f'{SRC}/{f}.hdr',cv2.IMREAD_UNCHANGED).astype(np.float32); H,W=a.shape[:2]
    p=cv2.resize(a,(1024,512),interpolation=cv2.INTER_AREA); L=p@np.array([.0722,.7152,.2126],np.float32); L[256:]=0
    b=cv2.GaussianBlur(L,(0,0),2); i=np.unravel_index(b.argmax(),b.shape); az0=(i[1]+.5)/1024; el0=90-180*(i[0]+.5)/512
    u=np.arctan2(sz,sx)/(2*np.pi)+.5; a=np.roll(a,int(round((u-az0)*W)),1)
    if nom=='aube':   # le disque est redessiné dans le jeu, à la bonne hauteur : on l'efface ici
        cx=int(u*W)%W; cy=int((90-el0)/180*H); a=np.roll(a,W//2-cx,1); R=int(W*7/360); y,x=np.mgrid[0:H,0:W]; d=np.hypot(x-W//2,y-cy)
        m_=np.clip((R-d)/(R*.55),0,1)[...,None]; bord=a[(d>R*.95)&(d<R*1.15)].mean(0); flou=cv2.GaussianBlur(np.minimum(a,bord*1.6),(0,0),R*.5); a=a*(1-m_)+flou*m_; a=np.roll(a,cx-W//2,1)
    up=a[:H//2]; dom=(np.sin(np.pi*(np.arange(H//2)+.5)/H))[:,None]
    med=np.percentile(up@np.array([.0722,.7152,.2126],np.float32),70)
    lim=med*(9 if nom in('aube',) else 14); m=up.max(-1,keepdims=True); 
    def ecrete(z,l): m=z.max(-1,keepdims=True); return z*np.minimum(1,(l+(np.maximum(m,l)-l)/(1+(np.maximum(m,l)-l)/(l*1.6)))/np.maximum(m,1e-6))
    v=ecrete(a,lim); mo=((v[:H//2]@np.array([.0722,.7152,.2126],np.float32))*dom).sum()/(dom.sum()*W); k=moy/mo; v=v*k
    n5=int(H*95/180); vis=v[:n5].copy()
    # près de l'horizon le HDRI « puresky » est un fondu : on prolonge la dernière ligne nette
    cv2.imwrite(f'/tmp/bl-ciel-{nom}.exr',vis.astype(np.float32),[cv2.IMWRITE_EXR_TYPE,cv2.IMWRITE_EXR_TYPE_HALF,cv2.IMWRITE_EXR_COMPRESSION,cv2.IMWRITE_EXR_COMPRESSION_ZIP])
    e=cv2.resize(ecrete(a,med*5)*k,(512,256),interpolation=cv2.INTER_AREA)
    irr=(e[:128]*(np.sin(np.pi*(np.arange(128)+.5)/256)*np.cos(np.pi/2-np.pi*(np.arange(128)+.5)/256*1)[...]*0+np.cos(np.pi*(np.arange(128)+.5)/256)*np.sin(np.pi*(np.arange(128)+.5)/256))[:,None,None]).sum((0,1))*(np.pi/256)*(2*np.pi/512)
    es=si*np.array(sc[::-1])*np.sin(np.radians(el)); g=np.array(sol[::-1])*(irr+es)/np.pi
    y=(np.arange(256)+.5)/256*180-90   # >0 sous l'horizon
    t=np.clip((y+1.5)/9,0,1)[:,None,None]; t=t*t*(3-2*t); e=e*(1-t)+g*t
    cv2.imwrite(f'/tmp/bl-env-{nom}.exr',e.astype(np.float32),[cv2.IMWRITE_EXR_TYPE,cv2.IMWRITE_EXR_TYPE_HALF,cv2.IMWRITE_EXR_COMPRESSION,cv2.IMWRITE_EXR_COMPRESSION_ZIP])
    hz=v[int(H*.478):int(H*.495)].mean(0)[None]; hz=cv2.GaussianBlur(np.tile(hz,(1,3,1)),(0,0),W/14)[0,W:2*W]; anti=int((u+.5)%1*W); 
    J[nom]=dict(soleil=[round(float(q),4) for q in (sx*np.cos(np.radians(el)),np.sin(np.radians(el)),sz*np.cos(np.radians(el)))],intensite=si,couleur=sc,elevationHdri=round(float(el0),1),
      horizonSoleil=[round(float(q),4) for q in hz[int(u*W)][::-1]],horizonOppose=[round(float(q),4) for q in hz[anti][::-1]],zenith=[round(float(q),4) for q in v[:H//6].mean((0,1))[::-1]])
    print(nom,'el',round(el0,1),'k',round(float(k),3),J[nom],os.path.getsize(f'/tmp/bl-ciel-{nom}.exr')//1024,'Ko',os.path.getsize(f'/tmp/bl-env-{nom}.exr')//1024,'Ko',flush=True)
json.dump(J,open(f'{PUB}/ciels.json','w'),indent=1)

# l'éclairage va dans le jeu tel quel ; le ciel visible reste ici en EXR et part dans le jeu en BC6H. Lancer ensuite ciel_pluie.py (l'averse a son propre ciel) et env_nuit.py.
import shutil; os.makedirs(ICI+'/ciels',exist_ok=True)
for f in glob.glob('/tmp/bl-*.exr'): b=os.path.basename(f)[3:]; shutil.move(f,(ICI+'/ciels/' if b.startswith('ciel') else PUB+'/')+b)
subprocess.run([sys.executable,ICI+'/bc6h.py',*sorted(glob.glob(ICI+'/ciels/ciel-*.exr')),PUB],check=True)
