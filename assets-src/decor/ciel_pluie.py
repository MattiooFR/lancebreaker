"""Ciel de l'averse : plafond d'orage (HDRI overcast_soil_puresky, Poly Haven CC0, retourné et assombri), trouée claire au ras de l'horizon vers -Z,
rideaux de pluie lointains, puis environnement d'éclairage avec la silhouette sombre des tribunes (reflets des flaques, du bois mouillé et de l'acier).
Calcul local. À lancer après ciels.py : python3 ciel_pluie.py dossier_hdr_4k [apercu.jpg]   puis   python3 bc6h.py ciels/ciel-pluie.exr ../../public/decor"""
import os; os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import cv2, numpy as np, json, sys, warnings; warnings.filterwarnings('ignore')
cv2.setNumThreads(4); ICI=os.path.dirname(os.path.abspath(__file__)); PUB=ICI+'/../../public/decor'; rg=np.random.default_rng(7)
LUM=np.array([.0722,.7152,.2126],np.float32)
a=cv2.imread(sys.argv[1]+'/overcast_soil_puresky.hdr',cv2.IMREAD_UNCHANGED).astype(np.float32)[:,::-1].copy(); H,W=a.shape[:2]
a=np.roll(a,int(-.015*W),1); n5=int(H*95/180); a=a[:n5]
el=90-(np.arange(n5)+.5)/n5*95; el=el[:,None]; az=((np.arange(W)+.5)/W*360-90+180)%360-180; az=az[None]   # azimut 0 = vers -Z, positif à droite du joueur
def bruit(cx,cy,oct=5,g=1):   # bruit doux, périodique en largeur
    s=np.zeros((n5,W),np.float32); amp=1; tot=0
    for o in range(oct):
        nx,ny=max(2,int(cx*2**o)),max(2,int(cy*2**o)); r=np.random.default_rng(g*100+o).random((ny+3,nx),np.float32); r=np.concatenate([r[:,-2:],r,r[:,:2]],1)
        x=(np.arange(W)+.5)/W*nx+1.5; y=(np.arange(n5)+.5)/n5*ny+.5; s+=amp*cv2.remap(r,np.tile(x[None].astype(np.float32),(n5,1)),np.tile(y[:,None].astype(np.float32),(1,W)),cv2.INTER_CUBIC); tot+=amp; amp*=.52
    return s/tot
# plafond : la structure des nuages est accentuée, l'éclat du soleil derrière eux disparaît, le haut pèse
L=a@LUM; base=cv2.GaussianBlur(np.concatenate([L[:,-600:],L,L[:,:600]],1),(0,0),W/22)[:,600:-600]; det=(L/np.maximum(base,1e-4)); gris=a/np.maximum(L[...,None],1e-5)
teinte=(gris*.35+.65)*np.array([1.07,1.0,.945],np.float32)     # bleu-gris froid (ordre BVR)
lourd=.30+.20*np.exp(-((el-34)/26)**2)-.10*np.exp(-((el-14)/9)**2)*np.exp(-(az/75)**2)
C=(lourd*np.clip(det,.35,2.4)**1.55)[...,None]*teinte
# trouée : bord inférieur des nuages déchiqueté, plus haute droit devant
n1=bruit(9,14,5,1); n2=bruit(30,22,4,2); large=np.exp(-((az-6)/62)**2)
n3=bruit(70,60,4,6); bord=1.4+6.6*large+6.5*np.exp(-((az-7)/19)**2)+(n1-.5)*15*(.35+.65*large)+(n3-.5)*7.5+(det-1)*6.5; m=1/(1+np.exp((el-bord)/(.35+1.1*n2)))
m*=.25+.75*large
strates=1-.42*np.clip((bruit(5,95,4,3)-.50)*4.2,0,1)*np.exp(-((el-5)/5)**2)   # bancs de nuages couchés dans la lumière
haut=np.exp(-((el-1)/10.5)**2); clair=(1.05+1.55*haut*np.exp(-((az-6)/46)**2))*strates
Lc=clair[...,None]*np.array([.80,.95,1.0],np.float32)*(1+.0*haut[...,None]); Lc=Lc*(1-.10*np.clip(el/12,0,1)[...,None])+np.array([.06,.03,0],np.float32)*np.clip(el/12,0,1)[...,None]
# liseré : la base des nuages s'éclaire juste au-dessus de la trouée
lis=np.exp(-np.maximum(el-bord,0)/3.2)*(1-m)*large; C=C+(lis*.34*np.clip(det,.5,1.6))[...,None]*np.array([.84,.96,1],np.float32)
v=C*(1-m[...,None])+Lc*m[...,None]
# rideaux de pluie sous les nuages : pans verticaux légèrement penchés, plus sombres que la trouée
pen=(el*.33); x=(az-pen)/360*W; col=np.zeros((1,W),np.float32); r=cv2.GaussianBlur(np.concatenate([bruit(17,2,3,4)[n5//2]]*3)[None],(0,0),W/260)[:,W:2*W]; r2=cv2.GaussianBlur(np.concatenate([bruit(90,2,3,5)[n5//2]]*3)[None],(0,0),W/900)[:,W:2*W]
gl=np.tile(np.mod(np.arange(W)[None]+(0),W).astype(np.float32),(n5,1)); gx=np.mod(gl-(el/360*W*.33),W).astype(np.float32); pan=cv2.remap(np.tile(r,(3,1)),gx,np.ones_like(gx),cv2.INTER_LINEAR); fin=cv2.remap(np.tile(r2,(3,1)),gx,np.ones_like(gx),cv2.INTER_LINEAR)
voile=np.clip((pan-.44)*3.6,0,1)**1.3*(.86+.34*(fin-.5)*2)*np.exp(-np.maximum(el-9,0)/4.5)*(.55+.45*np.clip((14-el)/14,0,1)); voile=np.clip(voile,0,.80)*(1-.55*np.exp(-((az-8)/13)**2))
v=v*(1-voile[...,None])+np.array([.40,.385,.37],np.float32)*voile[...,None]*(.75+.5*large[...,None])
v=np.maximum(v,.01).astype(np.float32); cv2.imwrite(ICI+'/ciels/ciel-pluie.exr',v,[cv2.IMWRITE_EXR_TYPE,cv2.IMWRITE_EXR_TYPE_HALF,cv2.IMWRITE_EXR_COMPRESSION,cv2.IMWRITE_EXR_COMPRESSION_ZIP])
# environnement : ciel réduit, sol, silhouettes
e=np.zeros((256,512,3),np.float32); hb=int(round(256*95/180)); e[:hb]=cv2.resize(v,(512,hb),interpolation=cv2.INTER_AREA); e=np.where(e>.9,.9+(e-.9)*.55,e)   # la trouée reste nette dans les flaques sans les brûler
t=(np.arange(256)+.5)/256*np.pi; irr=(e[:128]*(np.cos(t[:128])*np.sin(t[:128]))[:,None,None]).sum((0,1))*(np.pi/256)*(2*np.pi/512); si,sc,sel=.62,(1,.955,.89),15
g=np.array((.045,.058,.07))*(irr+si*np.array(sc[::-1])*np.sin(np.radians(sel)))/np.pi; y=t/np.pi*180-90; k=np.clip((y+1.)/5,0,1)[:,None,None]; k=k*k*(3-2*k); e=e*(1-k)+g*k
E=90-(np.arange(256)+.5)/256*180; Z=((np.arange(512)+.5)/512*360-90+180)%360-180; s=np.abs(np.sin(np.radians(Z))); d=9.5/np.maximum(s,.02); lim=np.where(d<55,np.degrees(np.arctan((3.3+1.8*(Z>0))/d)),1.2)   # tribunes à |x| 9,5 : hautes sur les côtés, elles fuient vers les deux bouts
lim=cv2.GaussianBlur(np.concatenate([lim]*3)[None].astype(np.float32),(0,0),2)[0,512:1024]
q=1/(1+np.exp((E[:,None]-lim[None])/.9))/(1+np.exp((-12-E[:,None])/2.5)); cour=np.array([.052,.058,.066],np.float32)*(1+.5*rg.random((256,512,1),np.float32)); e=e*(1-q[...,None])+cour*q[...,None]
cv2.imwrite(PUB+'/env-pluie.exr',e.astype(np.float32),[cv2.IMWRITE_EXR_TYPE,cv2.IMWRITE_EXR_TYPE_HALF,cv2.IMWRITE_EXR_COMPRESSION,cv2.IMWRITE_EXR_COMPRESSION_ZIP])
J=json.load(open(PUB+'/ciels.json')); f=lambda z:[round(float(c),4) for c in z[::-1]]
ligne=(el[:,0]>.5)&(el[:,0]<5); av=np.abs(az[0]-6)<16; ar=np.abs(az[0])>150; sx,sz=.105,-.9945
J['pluie']=dict(soleil=[round(sx*np.cos(np.radians(sel)),4),round(float(np.sin(np.radians(sel))),4),round(sz*np.cos(np.radians(sel)),4)],intensite=si,couleur=list(sc),elevationHdri=sel,horizonSoleil=f(v[ligne][:,av].mean((0,1))),horizonOppose=f(v[ligne][:,ar].mean((0,1))),zenith=f(v[:n5//6].mean((0,1))))
json.dump(J,open(PUB+'/ciels.json','w'),indent=1); print(J['pluie'],'irradiance',irr[::-1].round(3))
if len(sys.argv)>2:
    p=np.roll(v,W//4,1)[int(n5*.45):]; p=cv2.resize(p,(1600,int(1600*p.shape[0]/W))); p=np.clip(p*1.3/(1+p*.5),0,1)**(1/2.2); z=np.clip(np.roll(e,128,1)*1.3/(1+np.roll(e,128,1)*.5),0,1)**(1/2.2); cv2.imwrite(sys.argv[2],np.vstack([p*255,cv2.resize(z,(1600,800))*255]).astype(np.uint8),[1,90])
