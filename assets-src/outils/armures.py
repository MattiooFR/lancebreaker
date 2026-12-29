"""Armures et casques : plaques séparées et rigides, mise au squelette commun, cuisson des cartes.
1. nice python3 armures.py prepare gothique milanaise mailles casques   -> ../prepare/<nom>.glb
2. node alleger.mjs reduire gothique:130000 …                           -> ../prepare/<nom>-leger.glb
3. nice python3 armures.py cuit gothique …                              -> cartes dans public/modeles, tranche des tôles dans <nom>-leger.glb
4. node alleger.mjs fermer gothique …
Cartes : <nom>-nx.webp, <nom>-ny.webp (relief dans le repère porté par les sommets, codé en racine), <nom>-aire.webp (R jour entre plaques, V crasse fine, B courbure),
<nom>-masque.webp (R cuir, V mailles, B laiton), <nom>-teinte.webp (couleur du cuir et des boucles)."""
import sys,json,time,numpy as np; from glb import *; from montures import soude,graphe,dseg
from scipy.ndimage import gaussian_filter,distance_transform_edt
B={o['nom']:o for o in json.load(open('../../src/donnees/corps.json'))['os']}
# articulations relevées de face (|x|, y) en unités du modèle
R={'gothique':dict(ech=1.565,ep=(.125,.935),co=(.200,.785),po=(.272,.665),pr=(.308,.585),ha=(.070,.60),ge=(.097,.375),ch=(.118,.092),col=1.0,bas=.965),
 'milanaise':dict(ech=1.586,ep=(.135,.925),co=(.215,.755),po=(.268,.625),pr=(.285,.555),ha=(.070,.585),ge=(.100,.345),ch=(.120,.092),col=.985,bas=.955),
 'mailles':dict(ech=1.572,ep=(.128,.925),co=(.222,.755),po=(.285,.625),pr=(.305,.58),ha=(.070,.585),ge=(.102,.338),ch=(.124,.092),col=.99,bas=.96)}
# os ajoutés, posés à mi-rotation par le jeu : (os du dessus, os du dessous dont ils prennent la tête)
DEMI={'epaule':('torse','bras'),'coude':('bras','avant'),'tasse':('bassin','cuisse'),'genou':('cuisse','tibia')}
RIGIDES=['epaule','bras','coude','avant','main','genou','tibia','pied']
S=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1))
def unit(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-12)
def aretes(f):
    e=np.concatenate([f[:,:2],f[:,1:],f[:,[2,0]]]); e=np.concatenate([e,e[:,::-1]]); return e
def norm_sommets(Q,f):
    fn=np.cross(Q[f[:,1]]-Q[f[:,0]],Q[f[:,2]]-Q[f[:,0]]); N=np.zeros_like(Q)
    for k in range(3):
        for i in range(3): N[:,i]+=np.bincount(f[:,k],fn[:,i],minlength=len(Q))
    return unit(N)
def planer(Q,f,tours=16,seuil=.022):
    """normales lissées comme un planage au marteau : les bosses du modèle disparaissent, les arêtes et les cannelures restent"""
    n=norm_sommets(Q,f); e=aretes(f); i,j=e[:,0],e[:,1]
    for t in range(tours):
        w=np.exp(-((1-(n[i]*n[j]).sum(1))/seuil)**2); m=n.copy()
        for c in range(3): m[:,c]+=np.bincount(i,w*n[j,c],minlength=len(Q))
        n=unit(m)
    return n
def courbure(Q,f,n):
    """>0 bombé, <0 creux, en 1/m, moyenne des arêtes"""
    e=aretes(f); i,j=e[:,0],e[:,1]; d=Q[j]-Q[i]; k=((n[j]-n[i])*d).sum(1)/np.maximum((d*d).sum(1),1e-9); return np.bincount(i,k,minlength=len(Q))/np.maximum(np.bincount(i,minlength=len(Q)),1),k,e
def jour(Q,f,n,portees=(.16,.022),D=220,pas=.0042):
    """part du ciel vue par chaque sommet, gênée seulement par ce qui se trouve à moins de `portee` ; une carte de profondeur par direction"""
    k=np.arange(D)+.5; ph=np.arccos(1-2*k/D); th=np.pi*(1+5**.5)*k; dirs=np.c_[np.cos(th)*np.sin(ph),np.sin(th)*np.sin(ph),np.cos(ph)]
    c=Q[f].mean(1); X=np.concatenate([Q,c,(Q[f[:,0]]+Q[f[:,1]])/2]); out=[np.zeros(len(Q)) for _ in portees]; tot=np.zeros(len(Q)); cen=X.mean(0); L=np.abs(X-cen).max()*1.8; W=int(2*L/pas)+4
    for d in dirs:
        u=unit(np.cross(d,[0,1,0] if abs(d[1])<.9 else [1,0,0])); v=np.cross(d,u); Y=X-cen; a=((Y@u+L)/pas).astype(np.int32); b=((Y@v+L)/pas).astype(np.int32); z=(Y@d).astype(np.float32); id=b*W+a; zb=np.full(W*W,-9.,np.float32); o=np.argsort(z,kind='stable'); zb[id[o]]=z[o]
        co=n@d; vu=co>.02; q=np.where(vu)[0]; dz=zb[id[q]]-z[q]; g=co[q]; pente=pas*1.6*np.sqrt(np.maximum(1-g*g,0))/np.maximum(g,.15)+.0012; tot[q]+=g
        for r,p in enumerate(portees): h=(dz>pente)*np.clip(1.25*(1-dz/p),0,1); out[r][q]+=g*(1-h)
    return [o/np.maximum(tot,1e-6) for o in out]
def lit_image(im,uv):
    t=np.asarray(im).astype(np.float32)/255; h,w=t.shape[:2]; return t[np.clip((uv[:,1]%1*h).astype(int),0,h-1),np.clip((uv[:,0]%1*w).astype(int),0,w-1)]
def matieres_sommets(m,nom,ui,inv,A):
    """cuir, mailles et laiton devinés sur la photo d'origine puis nettoyés sur la surface"""
    im=m['img'][0]; t=np.asarray(im.resize((2048,2048),Image.LANCZOS)).astype(np.float32)/255; l=t.mean(2); sat=(t.max(2)-t.min(2))/(t.max(2)+.05); chaud=t[:,:,0]>t[:,:,2]*1.12; flou=gaussian_filter(l,10); var=np.sqrt(np.maximum(gaussian_filter((l-gaussian_filter(l,2.5))**2,7),0))
    cuir=np.clip((sat-.22)/.12,0,1)*chaud; laiton=np.zeros_like(l)
    if nom=='heaume': laiton=np.clip((sat-.42)/.12,0,1)*np.clip((l-.32)/.1,0,1); cuir=laiton*0
    if nom=='mailles': laiton=np.clip((sat-.45)/.12,0,1)*np.clip((l-.45)/.1,0,1)*0; ma=np.clip((.50-flou)/.08,0,1)*(1-cuir)
    else: ma=np.clip((var-.042)/.03,0,1)*np.clip((.60-flou)/.1,0,1)*(1-cuir)
    k=len(ui); cnt=np.bincount(inv,minlength=k); uv=m['UV']; g=lambda a:np.bincount(inv,lit_image((np.clip(a,0,1)*255).astype(np.uint8),uv),minlength=k)/cnt
    c,b,j=g(cuir),g(ma),g(laiton)
    if nom in('crapaud','armet','heaume'): b*=0; c*=0
    if nom=='bassinet': c*=0
    for _ in range(10 if nom!='mailles' else 5): b=.4*b+.6*(A@b)
    for _ in range(2): c=.4*c+.6*(A@c)
    b=S((b-.38)/.16)
    if nom not in('mailles',): # les petites taches ne sont pas des mailles
        from scipy.sparse import diags; from scipy.sparse.csgraph import connected_components; D=diags((b>.25).astype(float)); k,l=connected_components(D@A@D,False); t=np.bincount(l,minlength=k)[l]; b=b*(t>(900 if nom!='bassinet' else 3000))
    c=S((c-.30)/.25)*(1-b); return c,b,S((j-.35)/.25),cuir
def deuxiemes(m,nom):
    im=np.asarray(m['img'][0].resize((4096 if nom=='mailles' else 1024,)*2,Image.LANCZOS)); return im
def serre(P,k,axe,ray,fer,lon=.075):
    """écarte les doigts pour que le poing se ferme juste autour d'une hampe de rayon `ray` (axe parallèle à z)"""
    d=P[k]-axe; r=np.hypot(d[:,0],d[:,1]); th=np.arctan2(d[:,1],d[:,0]); n=24; b=((th/np.pi+1)/2*n).astype(int)%n; z=np.clip(((d[:,2]+lon)/(2*lon)*10).astype(int),0,9); ri=np.full((n,10),np.nan); o=np.argsort(-r); ri[b[o],z[o]]=r[o]
    ri=np.where(np.isnan(ri),ray,ri); ri=np.minimum(ri,ray*1.0)
    for _ in range(3): ri=(ri*2+np.roll(ri,1,0)+np.roll(ri,-1,0))/4; ri[:,1:-1]=(ri[:,1:-1]*2+ri[:,2:]+ri[:,:-2])/4
    # interpolation bilinéaire du rayon intérieur
    fb=(th/np.pi+1)/2*n-.5; fz=np.clip((d[:,2]+lon)/(2*lon)*10-.5,0,8.999); b0=np.floor(fb).astype(int); z0=fz.astype(int); a,c=fb-b0,fz-z0; g=lambda i,j:ri[i%n,j]; r0=(g(b0,z0)*(1-a)+g(b0+1,z0)*a)*(1-c)+(g(b0,z0+1)*(1-a)+g(b0+1,z0+1)*a)*c
    bouge=np.maximum(ray+.0004-r0,0)*np.clip(1-(r-r0)/fer,0,1)*np.clip((lon-np.abs(d[:,2]))/.02,0,1); q=(r+bouge)/np.maximum(r,1e-5); P=P.copy(); P[k,0]=axe[0]+d[:,0]*q; P[k,1]=axe[1]+d[:,1]*q; return P
def coupe(Q,f,score,noms,n,k_ar,e,tours=260):
    """étiquette chaque sommet ; les frontières glissent vers les plis creux, là où une plaque passe sous l'autre"""
    from scipy.sparse import coo_matrix,diags
    w=np.exp(-np.maximum(-k_ar-25,0)/55)+.004; A=coo_matrix((w,(e[:,0],e[:,1])),(len(Q),len(Q))).tocsr(); A=diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1e-9))@A
    p=score/np.maximum(score.sum(1,keepdims=True),1e-9); sur=p.max(1)>.985; L=p.astype(np.float32).copy(); A=A.astype(np.float32)
    for t in range(tours): L=A@L; L[sur]=p[sur]
    return L.argmax(1)
def armure(n):
    r=R[n]; s=r['ech']; t0=time.time(); m=lire(f'../brut/{n}.glb'); P,F,UV=m['P'].copy(),m['F'],m['UV']; plates=n!='mailles'
    c=P[F].mean(1); d=np.hypot(c[:,0],c[:,2]-np.median(P[(P[:,1]>r['col']+.05)][:,2])); F=F[~((c[:,1]>r['col']+.012)&(d<.075))&~((c[:,1]>r['bas']+.01)&(d<.040))]
    P=P*s*[-1,1,-1]
    def pt(q,g,ray=.03):
        a=np.array([g*q[0]*s,q[1]*s]); k=np.hypot(P[:,0]-a[0],P[:,1]-a[1])<ray*s; z=P[k,2]; return np.array([a[0],a[1],(z.min()+z.max())/2 if k.sum()>3 else 0])
    ui,inv=soude(P); Q=P[ui]; f=inv[F]; k=np.unique(f); nom=list(B)+[d+c for c in 'DG' for d in DEMI]; I={k:i for i,k in enumerate(nom)}; W=np.zeros((len(Q),len(nom))); J={}
    x0=Q[:,0]; y=Q[:,1]; z=Q[:,2]
    if plates: wt=S((y-1.165)/.03); wv=S((y-1.075)/.05)*(1-wt); wb=1-wt-wv
    else: wt=S((y-1.215)/.05); wv=S((y-1.06)/.06)*(1-wt); wb=1-wt-wv
    W[:,I['torse']]=wt; W[:,I['ventre']]=wv; W[:,I['bassin']]=wb
    LAB=['tronc']+[a+c for c in 'DG' for a in RIGIDES]; Sc=np.zeros((len(Q),len(LAB))); lab={a:i for i,a in enumerate(LAB)}; Sc[:,0]=1
    for c,g in(('D',1),('G',-1)):
        ep,co,po,pr=[pt(r[k],g) for k in('ep','co','po','pr')]; ha,ge,ch=[pt(r[k],g,.045) for k in('ha','ge','ch')]; J.update({'bras'+c:ep,'avant'+c:co,'main'+c:po,'pr'+c:pr,'cuisse'+c:ha,'tibia'+c:ge,'pied'+c:ch}); x=g*x0
        u=unit(co-ep); t=(Q-ep)@u; dl=np.linalg.norm((Q-ep)-t[:,None]*u,axis=1); db=np.minimum(dseg(Q,ep,co)[0],np.minimum(dseg(Q,co,po)[0],dseg(Q,po,pr)[0]))
        gros=S((x-.115)/.05)*S((y-1.10)/.05)*S((.21-dl)/.05); b=np.clip(np.where(t>.09,S((.135-db)/.03)*S((x-.13)/.03),gros),0,1); b=np.where((y<1.05)&(db>.085),0,b)
        te=(Q-co)@unit(po-ep); tp=(Q-po)@unit(pr-po)
        if plates: # une pièce, une étiquette
            hep=.115 if n=='gothique' else .125; L=np.zeros((len(Q),5)); w=.026; hc=.062
            a=S((t-hep)/w+.5); L[:,0]=1-a; q1=S((te+hc)/w+.5); q2=S((te-hc)/w+.5); q3=S((tp-.0)/.03+.5); L[:,1]=a*(1-q1); L[:,2]=a*q1*(1-q2); L[:,3]=a*q2*(1-q3); L[:,4]=a*q2*q3
            for i,o in enumerate(('epaule','bras','coude','avant','main')): Sc[:,lab[o+c]]=b*L[:,i]
        else:
            a=S((t-.10)/.05+.5); av=S(te/.09+.5); ma=S(tp/.05+.5); L=[(1-a),a*(1-av),a*av*(1-ma),a*av*ma]
            for i,o in enumerate(('epaule','bras','avant','main')): W[:,I[o+c]]+=b*L[i]
            W[:,[I['torse'],I['ventre'],I['bassin']]]*=(1-b)[:,None]
        Sc[:,0]*=1-b
        cote=S((x+.012)/.024); haut=ha[1]; ax=unit(ge-ha); tj=(Q-ha)@ax; dj=np.linalg.norm((Q-ha)-tj[:,None]*ax,axis=1)
        if plates:
            wj=S((haut-y+.02)/.10); bas_tas={'gothique':.545,'milanaise':.475}[n]*s; tas=S((dj-(.100 if n=='gothique' else .110))/.012)*(y>bas_tas)*(y<haut+.06)
            av_=S((.05-z)/.09); jt=S((haut+.05-y)/.06)*(.35+.65*av_) # le dos de la jupe reste sur la selle
            k=cote*(1-b)*(y<haut+.06); wc=k*wj*(1-tas); wt_=k*tas*jt; tot=wc+wt_
            for o in('bassin','ventre'): W[:,I[o]]*=1-tot
            W[:,I['cuisse'+c]]+=wc; W[:,I['tasse'+c]]+=wt_
            g1=S((ge[1]+.070-y)/.03+.5); g2=S((ge[1]-.070-y)/.03+.5); g3=S((ch[1]-y)/.035+.5); h=cote*(y<ge[1]+.13)*(1-b)
            for o,v in(('genou',g1*(1-g2)),('tibia',g2*(1-g3)),('pied',g2*g3)): Sc[:,lab[o+c]]=h*v
            Sc[:,0]*=1-h*g1
        else:
            jupe=y>.425*s; wj=np.where(jupe,np.clip((haut+.02-y)/.42,0,.62),S((haut-y+.02)/.16)); k=wj*cote*(1-b)*(y<haut+.06); ti=S(-(y-ge[1])/.11+.5); pi=S(-(y-ch[1])/.05+.5)
            for o in('bassin','ventre'): W[:,I[o]]*=1-k
            W[:,I['cuisse'+c]]+=k*(1-ti); W[:,I['tibia'+c]]+=k*ti*(1-pi); W[:,I['pied'+c]]+=k*ti*pi
    A=graphe(f,len(Q)); Nf=planer(Q,f); cou,k_ar,e=courbure(Q,f,Nf); print(n,'lissage',round(time.time()-t0),'s',flush=True)
    for _ in range(4 if plates else 14): W=.5*W+.5*(A@W)
    W/=np.maximum(W.sum(1,keepdims=True),1e-9); et=np.zeros(len(Q),int)
    if plates: et=coupe(Q,f,Sc,LAB,Nf,k_ar,e)
    # triangles : une seule étiquette chacun ; les bords des plaques sont adoucis
    ef=et[f]; tl=np.where(ef[:,1]==ef[:,2],ef[:,1],ef[:,0]); q0=np.concatenate([f[:,:2],f[:,1:],f[:,[2,0]]]); lo=np.sort(q0,1); cle=lo[:,0]*len(Q)+lo[:,1]; o=np.argsort(cle,kind='stable'); tt=np.concatenate([tl]*3)[o]; ck=cle[o]; meme=ck[1:]==ck[:-1]; fr=np.where(meme&(tt[1:]!=tt[:-1]))[0]; bd=lo[o][fr]
    if len(bd):
        from scipy.sparse import coo_matrix,diags
        be=np.concatenate([bd,bd[:,::-1]]); G=coo_matrix((np.ones(len(be)),(be[:,0],be[:,1])),(len(Q),)*2).tocsr(); dg=np.asarray(G.sum(1)).ravel(); G=diags(1/np.maximum(dg,1))@G; ok=dg>=2
        for _ in range(5): Q=np.where(ok[:,None],.45*Q+.55*(G@Q),Q)
    # pose de repos commune : chaque os amène son segment sur le segment de référence, fondu doux entre pièces voisines
    Wf=W.copy()
    for a,i in lab.items():
        if i==0 or not plates: continue
        g=(et==i).astype(float); o,c=a[:-1],a[-1]; Wf*=(1-g)[:,None]
        if o in DEMI: h,b=DEMI[o]; Wf[:,I[h if h in B else h+c]]+=.5*g; Wf[:,I[b+c]]+=.5*g
        else: Wf[:,I[a]]+=g
    for c in 'DG':
        for o,(h,b) in DEMI.items(): v=Wf[:,I[o+c]].copy(); Wf[:,I[o+c]]=0; Wf[:,I[h if h in B else h+c]]+=.5*v; Wf[:,I[b+c]]+=.5*v
    for _ in range(12): Wf=.5*Wf+.5*(A@Wf)
    Wf/=Wf.sum(1,keepdims=True); T={}
    for o in list(B):
        if o in('bassin','ventre','torse','cou','tete'): T[o]=(np.eye(3),np.zeros(3)); continue
        c=o[-1]; a=J[o]; b_={'bras':'avant','avant':'main','main':'pr','cuisse':'tibia','tibia':'pied'}.get(o[:-1]); a2=np.array(B[o]['tete'])
        if o[:-1]=='pied': T[o]=(np.eye(3),a2-a); continue
        b=J[b_+c]; b2=np.array(B[o]['bout']); u,v_=b-a,b2-a2; lu,lv=np.linalg.norm(u),np.linalg.norm(v_); u/=lu; v_/=lv; w=np.cross(u,v_); d=u@v_; K=np.array([[0,-w[2],w[1]],[w[2],0,-w[0]],[-w[1],w[0],0]]); Rr=(np.eye(3)+K+K@K/(1+d))@(np.eye(3)+(lv/lu-1)*np.outer(u,u)); T[o]=(Rr,a2-Rr@a)
    Q2=sum(Wf[:,[I[o]]]*(Q@T[o][0].T+T[o][1]) for o in B)
    cu,ma,la,_=matieres_sommets(m,n,ui,inv,A)
    if plates: # poings refermés sur la hampe et sur les rênes ; paume de cuir
        for c,ray in(('D',.0172),('G',.0105)):
            g=et==lab['main'+c]; a=np.array(B['main'+c]['bout']); Q2=serre(Q2,g,a,ray,.034); nn=norm_sommets(Q2,f); dd=Q2-a; rr=np.hypot(dd[:,0],dd[:,1]); vers=-(nn[:,0]*dd[:,0]+nn[:,1]*dd[:,1])/np.maximum(rr,1e-6); cu=np.where(g&(vers>.25)&(rr<ray+.022)&(abs(dd[:,2])<.085),np.maximum(cu,S((vers-.25)/.3)),cu); ma=np.where(g,0,ma)
    else:
        for c,ray in(('D',.0172),('G',.0105)): a=np.array(B['main'+c]['bout']); g=(np.linalg.norm(Q2-a,axis=1)<.085)&(W[:,I['main'+c]]>.5); Q2=serre(Q2,g,a,ray,.034)
    N2=planer(Q2,f); cou,_,_=courbure(Q2,f,N2); large,fin=jour(Q2,f,N2); print(n,'jour',round(time.time()-t0),'s',flush=True)
    # sommets finaux : (sommet du fichier, étiquette)
    cle=np.stack([F,np.repeat(tl[:,None],3,1)],2).reshape(-1,2); u,iv=np.unique(cle,axis=0,return_inverse=True); iv=iv.ravel(); s0=inv[u[:,0]]; WW=np.where((u[:,1]==0)[:,None],W[s0],0)
    for a,i in lab.items():
        if i: WW[u[:,1]==i,I[a]]=1
    o4=np.argsort(-WW,1)[:,:4]; w4=np.take_along_axis(WW,o4,1); w4/=w4.sum(1,keepdims=True)
    C=np.ones((len(u),4)); C[:,0]=large[s0]; C[:,1]=ma[s0]; C[:,2]=u[:,1]/32
    joints=[(o,B[o]['parent'],B[o]['tete']) for o in B]+[(o+c,h if h in B else h+c,B[b+c]['tete']) for c in 'DG' for o,(h,b) in DEMI.items()]; joints=[next(j for j in joints if j[0]==k) for k in nom]
    ecrire(f'../prepare/{n}.glb',[dict(nom='armure',P=Q2[s0],F=iv.reshape(-1,3),N=N2[s0],UV=UV[u[:,0]],C=C,J=o4,W=w4)],joints)
    np.savez(f'../prepare/{n}-cuisson.npz',UV=UV[u[:,0]].astype(np.float32),F=iv.reshape(-1,3).astype(np.int32),N=N2[s0].astype(np.float32),aire=np.stack([large,fin,np.clip(.5+cou/600,0,1)],1)[s0].astype(np.float32),mat=np.stack([cu,ma,la],1)[s0].astype(np.float32)); print(n,len(F),'faces',Q2.min(0).round(2),Q2.max(0).round(2),{a:int((tl==i).sum()) for a,i in lab.items() if a[-1]!='G'},round(time.time()-t0),'s',flush=True)
# casque : échelle, hauteur de la fente, centre du crâne en z
K={'crapaud':(.385,.632,-.045),'heaume':(.375,.505,-.0),'bassinet':(.400,.488,-.03),'armet':(.372,.582,-.055)}
def casque(n):
    e,fy,cz=K[n]; m=lire(f'../brut/{n}.glb'); P=(m['P']-[0,fy,cz])*e*[-1,1,-1]+[0,1.695,-.005]; P[:,0]-=(P[:,0].max()+P[:,0].min())/2; F=m['F']; ui,inv=soude(P); Q=P[ui]; f=inv[F]; A=graphe(f,len(Q))
    N=planer(Q,f,22,.016); cou,_,_=courbure(Q,f,N); large,fin=jour(Q,f,N,(.10,.012),pas=.0016); cu,ma,la,_=matieres_sommets(m,n,ui,inv,A); ciel,=jour(Q,f,N,(2.,),140,.0022); cu=np.maximum(cu,S((.16-ciel)/.08)) # l'intérieur : une coiffe de cuir et de toile
    C=np.ones((len(P),4)); C[:,0]=large[inv]; C[:,1]=ma[inv]; C[:,2]=0
    ecrire(f'../prepare/{n}.glb',[dict(nom='casque',P=P,F=F,N=N[inv],UV=m['UV'],C=C)]); np.savez(f'../prepare/{n}-cuisson.npz',UV=m['UV'].astype(np.float32),F=F.astype(np.int32),N=N[inv].astype(np.float32),aire=np.stack([large,fin,np.clip(.5+cou/1500,0,1)],1)[inv].astype(np.float32),mat=np.stack([cu,ma,la],1)[inv].astype(np.float32)); print(n,P.min(0).round(3),P.max(0).round(3),flush=True)
if __name__=='__main__':
    mode,*L=sys.argv[1:]; L=[k for a in L for k in(list(K) if a=='casques' else [a])]
    if mode=='prepare':
        for a in L: casque(a) if a in K else armure(a)
    else:
        from cuisson import cuit
        for a in L: cuit(a,a in K)
