"""Montures : peau lissée, yeux creusés, os, poids de peau, champs du pelage. montures.py [--os] cheval [poney …]
-> ../prepare/<nom>.glb et public/pelage/<nom>.json ; --os réécrit aussi src/donnees/montures.json (lu par la physique).
Repère de sortie : mètres, y en haut, avant = -z, droite = +x."""
import sys,json,os,numpy as np; from glb import *; from champs import *; from scipy.sparse import coo_matrix,diags; from scipy.spatial import cKDTree
# points relevés sur les vues graduées, en unités du modèle : (z avant, y)
E={
 'cheval':dict(ech=2.634,om=(.20,.56),ep=(.325,.41),co=(.225,.37),ge=(.238,.21),bo=(.225,.085),cr=(.245,.04),pi=(.29,0),ha=(-.265,.465),gr=(-.20,.37),ja=(-.315,.215),boa=(-.318,.082),cra=(-.29,.038),pia=(-.24,0),
  ba=(-.25,.50),re=(-.12,.50),do=(.01,.49),ga=(.16,.51),e1=(.27,.50),e2=(.33,.62),e3=(.385,.70),te=(.435,.72),mu=(.59,.585),ma=(.45,.665),or_=(.47,.755),ob=(.492,.795),q=[(-.335,.54),(-.40,.45),(-.42,.33),(-.43,.21),(-.43,.10)],siege=(.03,.56),masse=620),
 'poney':dict(ech=2.32,om=(.17,.46),ep=(.29,.36),co=(.215,.30),ge=(.225,.17),bo=(.222,.065),cr=(.24,.032),pi=(.28,0),ha=(-.29,.43),gr=(-.25,.32),ja=(-.34,.205),boa=(-.345,.065),cra=(-.32,.032),pia=(-.275,0),
  ba=(-.27,.45),re=(-.13,.42),do=(0,.41),ga=(.15,.44),e1=(.26,.44),e2=(.33,.52),e3=(.385,.59),te=(.435,.64),mu=(.595,.50),ma=(.44,.585),or_=(.465,.675),ob=(.488,.717),q=[(-.345,.515),(-.41,.43),(-.43,.31),(-.435,.19),(-.435,.085)],siege=(.02,.51),masse=290),
 'vache':dict(ech=2.37,om=(.16,.55),ep=(.25,.41),co=(.18,.35),ge=(.192,.18),bo=(.182,.06),cr=(.20,.03),pi=(.245,0),ha=(-.36,.51),gr=(-.31,.36),ja=(-.385,.23),boa=(-.385,.065),cra=(-.36,.03),pia=(-.315,0),
  ba=(-.33,.54),re=(-.16,.53),do=(0,.52),ga=(.15,.53),e1=(.26,.51),e2=(.33,.54),e3=(.385,.565),te=(.435,.59),mu=(.625,.475),ma=(.46,.52),or_=(.445,.60),ob=(.45,.60),q=[(-.43,.60),(-.445,.49),(-.47,.37),(-.49,.27),(-.492,.145)],siege=(.0,.595),masse=680),
 'taureau':dict(ech=2.56,om=(.15,.50),ep=(.23,.36),co=(.145,.29),ge=(.16,.155),bo=(.15,.055),cr=(.168,.028),pi=(.21,0),ha=(-.37,.42),gr=(-.32,.31),ja=(-.405,.19),boa=(-.408,.055),cra=(-.385,.028),pia=(-.34,0),
  ba=(-.33,.46),re=(-.16,.44),do=(-.01,.43),ga=(.13,.45),e1=(.23,.44),e2=(.30,.455),e3=(.355,.475),te=(.40,.49),mu=(.565,.385),ma=(.42,.43),or_=(.40,.49),ob=(.40,.49),q=[(-.445,.50),(-.47,.40),(-.48,.29),(-.49,.19),(-.49,.09)],siege=(-.03,.525),masse=980)}
def soude(P):
    _,i,inv=np.unique(np.round(P,5),axis=0,return_index=True,return_inverse=True); return i,inv.ravel()
def graphe(F,k):
    e=np.concatenate([F[:,:2],F[:,1:],F[:,[2,0]]]); e=np.concatenate([e,e[:,::-1]]); A=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(k,k)).tocsr(); A.data[:]=1; return diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
def dseg(P,a,b):
    d=b-a; t=np.clip(((P-a)@d)/(d@d+1e-12),0,1); return np.linalg.norm(P-(a+t[:,None]*d),axis=1),t
def fais(n):
    e=E[n]; m=lire(f'../brut/{n}.glb'); P,F,UV=m['P'].copy(),m['F'],m['UV']; s=e['ech']
    # recentre : le plan de symétrie passe par le milieu du corps
    k=(abs(P[:,2])<.1); P[:,0]-=(P[k,0].max()+P[k,0].min())/2
    P=P*s*[-1,1,-1]; T=lambda q,x=0.:np.array([x*s,q[1]*s,-q[0]*s])
    def lat(q,r=.03):  # écart latéral réel de la patte à cette hauteur
        a=T(q); d=np.hypot(P[:,1]-a[1],P[:,2]-a[2]); k=(d<r*s)&(P[:,0]>.01*s); return float((P[k,0].min()+P[k,0].max())/2) if k.sum()>5 else .05*s
    xa,xg=lat(e['bo']),lat(e['boa']); xga,xja=lat(e['ge']),lat(e['ja'])
    J={}; os_=[]
    def o(nom,pa,a,b,r,cote=0): J[nom]=a; os_.append((nom,pa,a,b,r*s,cote))
    X=lambda q,x:np.array([x,q[1]*s,-q[0]*s])
    o('dos',None,T(e['do']),T(e['ga']),.115); o('reins','dos',T(e['re']),T(e['do']),.115); o('bassin','reins',T(e['ba']),T(e['re']),.11)
    o('garrot','dos',T(e['ga']),T(e['e1']),.11); o('enc1','garrot',T(e['e1']),T(e['e2']),.085); o('enc2','enc1',T(e['e2']),T(e['e3']),.07); o('enc3','enc2',T(e['e3']),T(e['te']),.058)
    o('tete','enc3',T(e['te']),T(e['mu']),.05); mb=(e['mu'][0]-.03,e['mu'][1]-.028); o('machoire','tete',T(e['ma']),T(mb),.018)
    q=e['q']
    for i in range(4): o(f'queue{i+1}',f'queue{i}' if i else 'bassin',T(q[i]),T(q[i+1]),.024)
    for c,g in(('D',1),('G',-1)):
        ox=max(lat(e['or_'],.02) if n in('cheval','poney') else .06*s,.02*s)
        if n in('cheval','poney'): o('oreille'+c,'tete',X(e['or_'],g*ox),X(e['ob'],g*ox*1.15),.014,g)
        o('omoplate'+c,'garrot',X(e['om'],g*.055*s),X(e['ep'],g*xga*1.12),.045,g); o('bras'+c,'omoplate'+c,X(e['ep'],g*xga*1.12),X(e['co'],g*xga*1.05),.045,g)
        o('avantbras'+c,'bras'+c,X(e['co'],g*xga*1.05),X(e['ge'],g*xga),.034,g); o('canon'+c,'avantbras'+c,X(e['ge'],g*xga),X(e['bo'],g*xa),.022,g)
        o('paturon'+c,'canon'+c,X(e['bo'],g*xa),X(e['cr'],g*xa),.022,g); o('sabot'+c,'paturon'+c,X(e['cr'],g*xa),X(e['pi'],g*xa),.026,g)
        o('femur'+c,'bassin',X(e['ha'],g*.06*s),X(e['gr'],g*xja*1.25),.07,g); o('tibia'+c,'femur'+c,X(e['gr'],g*xja*1.25),X(e['ja'],g*xja),.042,g)
        o('canonA'+c,'tibia'+c,X(e['ja'],g*xja),X(e['boa'],g*xg),.024,g); o('paturonA'+c,'canonA'+c,X(e['boa'],g*xg),X(e['cra'],g*xg),.022,g); o('sabotA'+c,'paturonA'+c,X(e['cra'],g*xg),X(e['pia'],g*xg),.026,g)
    ui,inv=soude(P); Q=P[ui]; f=inv[F]; f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]
    A=graphe(f,len(Q)); et=lambda M,k:[M:=.5*M+.5*(A@M) for _ in range(k)][-1]
    if n=='vache':  # le générateur a mis un second pis entre les pattes avant : on le rentre et on lisse le dessous du poitrail
        l=composantes(f,(Q[:,1]<.58)&(Q[:,2]<-.25)&(Q[:,2]>-1.),len(Q)); pis=np.zeros(len(Q),bool)
        for v in np.unique(l[l>=0]):
            k=l==v
            if k.sum()>300 and Q[k,1].min()>.3: pis|=k
        Q[pis,1]=.60+(Q[pis,1]-.58)*.02; p=et((pis|((abs(Q[:,0])<.10)&(Q[:,1]<.66)&(Q[:,2]<-.27)&(Q[:,2]>-.80)))*1.,8); Q=fond(A,Q,160,np.clip(p*1.4,0,1))
    N=normales(Q,f)
    W=np.zeros((len(Q),len(os_))); y0=e['co'][1]*s
    tex=np.asarray(m['img'][0]).astype(float)/255; h,w=tex.shape[:2]; uv=UV%1; C=tex[(uv[:,1]*(h-1)).astype(int),(uv[:,0]*(w-1)).astype(int)]
    for i,(nom,pa,a,b,r,c) in enumerate(os_):
        d,_=dseg(Q,a,b); x=np.maximum(d/r,.25); wi=x**-7.
        if c: wi*=np.clip(.5+c*Q[:,0]/(.012*s),0,1)
        if nom.startswith('queue'): wi*=np.clip((.034*s-abs(Q[:,0]))/(.008*s),0,1)
        if nom[:5] in('avant','canon','patur','sabot'): wi*=np.clip((y0*1.02+.05*s-Q[:,1])/(.03*s),0,1) if nom[-2]!='A' else 1
        W[:,i]=wi
    # la queue ne prend pas la croupe, la croupe ne prend pas la queue
    iq=[i for i,o_ in enumerate(os_) if o_[0].startswith('queue')]; zq=-(q[0][0])*s
    dq=np.min([dseg(Q,os_[i][2],os_[i][3])[0] for i in iq],0); estq=(dq<.045*s)&(Q[:,2]>zq+(.012*s)+(q[0][1]*s-Q[:,1])*.10)&(abs(Q[:,0])<.05*s)
    # sous l'attache, la queue est un morceau séparé des pattes : on le prend entier
    yq=J['queue1'][1]*.42+J['queue2'][1]*.58
    while True:
        l=composantes(f,(Q[:,1]<yq)&(Q[:,2]>J['canonAD'][2]-.12),len(Q)); k=l==l[np.argmin(np.linalg.norm(Q-J['queue3'],axis=1)+(l<0)*9)]
        if Q[k,1].min()>.12 or yq<.7: break
        yq-=.02
    assert Q[k,1].min()>.12,'la queue touche une patte'; estq=np.where(Q[:,1]<yq,k,estq&(Q[:,2]>J['queue1'][2]-.04)); W[np.ix_(estq,[i for i in range(len(os_)) if i not in iq])]*=1e-4; W[np.ix_(~estq&(Q[:,2]<zq),iq)]*=.02
    W/=W.sum(1,keepdims=True)
    for _ in range(26): W=.4*W+.6*(A@W)
    W0=W; o4=np.argsort(-W,1)[:,:4]; w4=np.take_along_axis(W,o4,1); w4/=w4.sum(1,keepdims=True)
    # masques : R crins, G corne (sabots, cornes), B bas de patte, A creux et plis
    CQ=C[ui]; lum=CQ.mean(1); X_,Y_,Z_=Q.T; ax=abs(X_); eq=n in('cheval','poney'); boeuf=not eq
    haut=J['canonD'][1]*(1.10 if eq else .8); bas=ss(haut+.10*s/2.6,haut-.06*s/2.6,Y_)*(ax>.008*s)*(~estq)
    sab=np.zeros(len(Q))
    for c in 'DG':
        for a_ in('sabot','sabotA'):
            j,h=J[a_+c],J[('paturon' if a_=='sabot' else 'paturonA')+c]; pe=-.30 if a_=='sabot' else -.28 # la couronne descend vers les talons
            sab=np.maximum(sab,ss(.004,-.004,Y_-(e['cr'][1]*s*(1.02 if eq else 1.0)+(Z_-j[2])*pe*.55))*(np.hypot(X_-j[0],Z_-j[2]+.03*s)<.085*s))
    crin=np.zeros(len(Q)); crin[estq]=1; ligne=[T(e['e1']),T(e['e2']),T(e['e3']),T(e['te'])]; tt=T(e['te']); corne=np.zeros(len(Q)); toup=np.zeros(len(Q))
    if eq:
        t=np.interp(-Z_,[-l[2] for l in ligne],[l[1] for l in ligne]); cou=(-Z_>e['ga'][0]*s*.9)&(-Z_<(e['te'][0]+.045)*s)&(Y_>t); crete=cou*(ax<(.017 if n=='cheval' else .024)*s)*(N[:,1]>-.2)*1.
        if n=='cheval': toup=((Z_>-1.385)&(Z_<-1.255)&(Y_>1.865)&(ax<.085)&(lum<.27))|((Z_>-1.245)&(Z_<-1.155)&(Y_<1.965)&(Y_>1.70)&(lum<.27))
        else: toup=(Y_>1.573-(-Z_-1.115)*.88)&(Z_<-1.10)&(Z_>-1.32)&(ax<.075)&(Y_<1.62)&~((ax>.035)&(Z_>-1.145)&(Y_>1.57))
        toup=np.clip(et(toup*1.,3)*1.6-.2,0,1); crin=np.maximum(crin,np.maximum(crete,toup))
    else:
        if n=='taureau': corne=(Y_>tt[1])&(lum>.42)&(ax>.035*s)&(-Z_>(e['te'][0]-.05)*s)&(np.ptp(CQ,axis=1)<.2)
        else: corne=(Y_>.632*s)&(-Z_>.41*s)&(ax>.03*s)
        # la corne est la composante qui dépasse : on bouche les trous de peinture
        corne=et(corne*1.,6)>.42
        if n=='taureau':  # pointes noires : une fois la partie claire retirée, elles forment des morceaux isolés
            am2=np.array([(.125,1.345,-1.035),(.17,1.335,-1.08),(.215,1.320,-1.14),(.25,1.308,-1.20),(.275,1.308,-1.26),(.285,1.325,-1.32),(.270,1.375,-1.375),(.240,1.425,-1.41),(.212,1.465,-1.428)]); rq=np.array([.050,.048,.046,.044,.040,.034,.024,.014,.006]); V_=np.c_[ax,Q[:,1:]]
            for _ in range(4):  # l'axe de la corne se recentre tout seul dans la matière
                D_=np.linalg.norm(V_[:,None]-am2[None],axis=2); k_=D_.argmin(1); pr=np.take_along_axis(D_,k_[:,None],1)[:,0]<rq[k_]*1.5
                for a_ in range(1,8):
                    v_=V_[pr&(k_==a_)]; am2[a_]=.5*am2[a_]+.5*v_.mean(0); rq[a_]=np.median(np.linalg.norm(v_-am2[a_],axis=1))*.95
            dm_=np.full(len(Q),9.); tm=np.zeros(len(Q))
            for a_ in range(8):
                A_,B_=am2[a_],am2[a_+1]; t_=np.clip(((V_-A_)@(B_-A_))/((B_-A_)@(B_-A_)),0,1); d_=np.linalg.norm(V_-A_-t_[:,None]*(B_-A_),axis=1)-(rq[a_]+(rq[a_+1]-rq[a_])*t_)*1.0; k_=d_<dm_; dm_[k_]=d_[k_]; tm[k_]=(a_+t_)[k_]
            corne|=(dm_<.010)&(tm>.45); corne&=(dm_<.022); corne&=~((Y_<1.335)&(-Z_<1.085)&(dm_>-.004)&((tm<.9)|(Y_<1.30)))
            print('  corne :',int(corne.sum()),'sommets, axe',np.round(am2,3).tolist(),np.round(rq,3).tolist())
        if boeuf: corne&=W[:,[i for i,o_ in enumerate(os_) if o_[0].startswith('oreille')]].sum(1)<.35
        sab=np.maximum(sab,corne); crin=np.zeros(len(Q)); crin[estq&(Y_<J['queue3'][1]*1.02)]=1
    # queue et crinière sculptées : maigres, elles ne servent plus que de fond sous les vraies mèches
    if n!='vache':
        am=np.stack([J['queue1'],J['queue2'],J['queue3'],J['queue4'],T(q[4])]); cy=np.interp(-Q[:,1],-am[:,1],am[:,2]); m_=np.clip(et(estq*1.,6)*1.3-.15,0,1)*ss(J['queue1'][1]+.06*s/2.6,J['queue1'][1]-.10*s/2.6,Y_); Q[:,0]-=Q[:,0]*m_*(.74 if eq else .58); Q[:,2]-=(Q[:,2]-cy)*m_*(.70 if eq else .55)
        bout=ss(J['queue3'][1],J['queue4'][1]-.05,Y_)*m_; Q[:,1]+=bout*(J['queue4'][1]+.02-Q[:,1])*.6
        # il ne reste que le tronçon osseux : la suite est en vrais crins
        yb=J['queue2'][1]*.45+J['queue3'][1]*.55 if eq else J['queue3'][1]; kq=eq&estq&(Q[:,1]<yb+.10*s/2.6); f_=np.clip((yb+.10*s/2.6-Q[:,1])/(.10*s/2.6),0,1); cx=np.interp(-Q[:,1],-am[:,1],am[:,2]); r_=np.sqrt(np.clip(1-f_**2,0,1)); zb=np.interp(-yb,-am[:,1],am[:,2]); Q[kq,0]*=r_[kq]; Q[kq,2]=(np.where(Q[:,1]<yb,zb,cx)+(Q[:,2]-cx)*r_)[kq]; Q[kq,1]=np.maximum(Q[kq,1],yb)
        if eq:  # le bout raccourci suit l'os où il se trouve maintenant, sinon il s'étire en pointe
            iq2,iq3,iq4=[[o_[0] for o_ in os_].index(k_) for k_ in('queue2','queue3','queue4')]; W[kq,iq2]+=W[kq,iq3]+W[kq,iq4]; W[kq,iq3]=0; W[kq,iq4]=0
            # la membrane et le cône du modèle rentrent dans la fesse : seul reste un moignon, d'où partent les crins
            py,pz,(yq0,yq1),ym=((.7,1.,1.05,1.1,1.15,1.2,1.25,1.3,1.35,1.4,1.45),(.80,.895,.913,.925,.933,.936,.933,.922,.904,.876,.828),(1.29,1.39),1.17) if n=='cheval' else ((.6,.7,.75,.8,.85,.9,1.,1.05,1.1,1.15,1.2),(.767,.787,.811,.838,.857,.866,.860,.849,.841,.822,.79),(1.07,1.16),.92)
            zt=np.interp(Q[:,1],py,pz)-.055*np.exp(-(Q[:,0]/.045)**2); de=np.where((abs(Q[:,0])<.16)&(Q[:,1]>py[0])&(Q[:,1]<J['queue1'][1]+.05),np.maximum(Q[:,2]-zt,0),0); gw=ss(yq0,yq1,Q[:,1]); sort=ss(.004,.02,de)*(1-gw); bas_=sort*ss(ym+.05,ym,Q[:,1])
            Q[:,2]=np.where(de>0,zt+de*gw,Q[:,2])-.045*bas_; Q[:,1]+=bas_*np.maximum(ym-Q[:,1],0); Q[:,0]*=1-.5*bas_; moignon=(de*gw>.012)&(Q[:,1]>(yq0+yq1)/2); J['_moignon']=moignon
            from scipy.spatial import cKDTree
            sain=np.where((de<=0)&(abs(Q[:,0])<.2)&(Q[:,2]>.5))[0]; ks=np.where(sort>0)[0]; W[ks]+=sort[ks,None]*(W[sain[cKDTree(Q[sain]).query(Q[ks])[1]]]-W[ks]); Q=fond(A,Q,30,np.clip(et((sort>.02)*1.,3),0,1)*(bas_<.01)); print('  queue rentrée :',len(ks),'moignon',int(moignon.sum()))
            for _ in range(8): W=.5*W+.5*(A@W)
            o4=np.argsort(-W,1)[:,:4]; w4=np.take_along_axis(W,o4,1); w4/=w4.sum(1,keepdims=True)
        Q=fond(A,Q,30,np.clip(et(np.maximum(crete*.8 if eq else 0*Y_,m_),4),0,1))
    else: Q=fond(A,Q,25,np.clip(et((estq&(Y_<J['queue3'][1]))*1.,3),0,1)); k=estq&(Y_<J['queue3'][1]); Q[k,0]*=.6
    if boeuf:  # le toupet sculpté se réduit à une mèche fine : les vrais crins l'habillent
        ab=np.stack([J['queue1'],J['queue2'],J['queue3'],J['queue4'],T(q[4])]); cz=np.interp(-Q[:,1],-ab[:,1],ab[:,2]); mt=np.clip(et(estq*1.,4)*1.3-.15,0,1)*ss(J['queue3'][1]+.02*s/2.6,J['queue3'][1]-.07*s/2.6,Q[:,1]); Q[:,0]-=Q[:,0]*mt*.80; Q[:,2]-=(Q[:,2]-cz)*mt*.80; yb=J['queue4'][1]; Q[:,1]+=mt*np.maximum(yb-Q[:,1],0)*.75
    if eq:
        Q=membrane(A,Q,et((toup>.35)*1.,3)>.12); X_,Y_,Z_=Q.T; zf=((Z_>-1.40)&(Z_<-1.24)&(Y_>1.85)&(abs(X_)<.10)&~((Y_>1.965)&(abs(X_)>.045))) if n=='cheval' else ((Z_>-1.31)&(Z_<-1.105)&(Y_>1.46)&(abs(X_)<.075)&~((Y_>1.55)&(abs(X_)>.045)&(Z_>-1.15)))
        for _ in range(3):  # brins isolés restants
            ec=np.linalg.norm(fond(A,Q,40,zf*1.)-Q,axis=1); k=et((zf&(ec>.0028))*1.,4)>.06
            if k.sum()<20: break
            Q=membrane(A,Q,k)
        if n=='poney':  # le toupet sculpté forme un auvent au-dessus du front : on le rabat sur le vrai front, puis on jette l'envers
            am_=np.array([-.743,-.669]); dm=np.array([.669,-.743]); q_=Q[:,1:]-[1.60,-1.115]; u_=q_@am_; h_=q_@dm; x_=abs(Q[:,0]); ci=np.interp(u_,[-.02,0,.02,.06,.10,.135,.18],[-.013,-.010,-.008,-.011,-.0145,-.0155,-.0115])-7*x_**2
            zm=(u_>.012)&(u_<.150)&(x_<np.interp(u_,[.03,.05],[.050,.105]))&(h_>ci+.0008)&(h_<.05); cp=composantes(f,np.ones(len(Q),bool),len(Q)); nb_=np.bincount(cp[cp>=0]); petit=(cp>=0)&(nb_[cp]<400)&(u_>-.03)&(u_<.16)&(x_<.11)&(h_>-.09)
            Q[zm,1:]+=((ci-h_)[:,None]*dm)[zm]; Q=fond(A,Q,10,np.clip(et(zm*1.,3),0,1)*.6); fn=np.cross(Q[f[:,1]]-Q[f[:,0]],Q[f[:,2]]-Q[f[:,0]]); zf_=zm[f].any(1); inv_f=((fn[:,1:]@dm)<=0.05*np.linalg.norm(fn,axis=1))&zf_; mort=petit[f].any(1)|inv_f; garde_f=~mort; ff=inv[F]; fn2=np.cross(Q[ff[:,1]]-Q[ff[:,0]],Q[ff[:,2]]-Q[ff[:,0]]); F=F[~(petit[ff].any(1)|(((fn2[:,1:]@dm)<=0.05*np.linalg.norm(fn2,axis=1))&zm[ff].any(1)))]; f=f[garde_f]; A=graphe(f,len(Q)); print('  auvent :',int(zm.sum()),'sommets rabattus,',int(mort.sum()),'triangles jetés')
        if n=='cheval':  # plis laissés par le toupet sculpté sur les tempes
            ye=np.array([.108,1.812,-1.335])
            for _ in range(3):
                X_,Y_,Z_=Q.T; zt=(Z_>-1.375)&(Z_<-1.165)&(Y_>1.70)&(Y_<1.965)&(np.linalg.norm(np.abs(Q)*[1,1,0]+Q*[0,0,1]-ye,axis=1)>.052); ec=np.linalg.norm(fond(A,Q,30,zt*1.)-Q,axis=1); k=et((zt&(ec>.0011))*1.,4)>.07
                if k.sum()<20: break
                Q=membrane(A,Q,k)
        X_,Y_,Z_=Q.T; ax=abs(X_); crin=np.clip(et(crin*(1-toup),2),0,1); lum=np.where(toup>.1,np.median(lum[(Z_<-1.0)&(crin<.1)]),lum)
    # lissage : fort sur le corps, faible sur la tête et les plis de fanon
    est_t=W[:,[i for i,o_ in enumerate(os_) if o_[0] in('tete','machoire') or o_[0].startswith('oreille')]].sum(1); patte=ss(J['brasD'][1]*.95,J['avantbrasD'][1]*.8,Y_); pl=(1 if eq else .72)*(1-.85*est_t)*(1-.45*patte)*(1-sab)
    Q=lisse(A,Q,26 if eq else 14,np.clip(et(pl,4),0,1)); Q=lisse(A,Q,3,(1-sab)*1.); N=normales(Q,f); Q,yx,enf=yeux(n,Q,A,N); N=normales(Q,f); X_,Y_,Z_=Q.T; ax=abs(X_)
    ao=et(occlusion(Q,f,N),2); lap=(A@Q)-Q; creux=et(np.clip(.5+np.einsum('ij,ij->i',lap,N)/(.0009*s),0,1),4)
    # peau nue : lèvres, tour des naseaux, paupières, mufle, pis ; humide : mufle, intérieur des naseaux et de la bouche
    mu=T(e['mu']); u=((Q-tt)@(mu-tt))/((mu-tt)@(mu-tt)); oe=np.min([np.linalg.norm(Q-np.array(y['c']),axis=1)-y['r'] for y in yx],0); pau=ss(.011,.002,oe)
    nasc={'cheval':(-1.562,1.557,.021),'poney':(-1.437,1.19,.020),'vache':(-1.507,1.138,.017),'taureau':(-1.447,1.012,.016)}[n]; dn=np.hypot(Z_-nasc[0],Y_-nasc[1]); nas=ss(nasc[2]*1.35,nasc[2]*.8,dn)*(ax>.012)*ss(.42,.24,ao); bou=(u>.55)*ss(.22,.10,ao)
    if eq: nu=np.maximum(np.maximum(.72*ss(.90,1.05,u)*(est_t>.5),ss(nasc[2]*2.1,nasc[2]*1.2,dn)*.8),np.maximum(pau*.9,nas)); hum=np.maximum(np.maximum(nas*.75,bou*.8),pau*.55)
    else:
        muf=ss(.0,.012,-Z_-({'vache':1.462,'taureau':1.408}[n]+.35*np.clip(ax-.035,0,1)+(Y_-{'vache':1.115,'taureau':.985}[n]<0)*.03))*(Y_>{'vache':1.085,'taureau':.948}[n]); nu=np.maximum(np.maximum(muf,pau*.9),np.maximum(nas,ss(.95,1.03,u)*.6)); hum=np.maximum(np.maximum(muf*.9,nas),np.maximum(bou*.8,pau*.55))
    pisv=np.zeros(len(Q))
    if n=='vache': pisv=et(((Z_>.42)&(Z_<.80)&(ax<.17)&(Y_<.84-.25*abs(Z_-.6))&(Y_>.40)&(C[ui][:,0]-C[ui][:,2]>.10)&(C[ui][:,0]>.45))*1.,6); pisv=ss(.35,.65,pisv); nu=np.maximum(nu,pisv*.85)
    if n=='taureau': pisv=ss(.35,.65,et(((Z_>.62)&(Z_<.86)&(ax<.09)&(Y_<.68)&(Y_>.45))*1.,5)); nu=np.maximum(nu,pisv*.7)
    nu=np.clip(et(nu,2),0,1); hum=np.clip(et(hum,1),0,1)
    # longueur du poil en mètres
    L0=dict(cheval=.0055,poney=.0095,vache=.0075,taureau=.0085)[n]; L=np.full(len(Q),L0); L*=1-.42*est_t*(N[:,1]>-.35)
    gan=est_t*ss(-.25,-.75,N[:,1])*ss(.95,.75,u); L+=gan*dict(cheval=.010,poney=.018,vache=.006,taureau=.010)[n]; L*=1+.7*ss(-.45,-.8,N[:,1])*(1-est_t)*(1-patte)
    for c in 'DG':
        for a_ in('paturon','paturonA'):
            j=J[a_+c]; r=np.linalg.norm((Q-j)*[1,.72,1],axis=1); L+=ss(.115,.04,r)*(.30+.70*ss(-.3,.5,N[:,2]))*dict(cheval=.030,poney=.020,vache=.004,taureau=.005)[n]; h=J[('sabot' if a_=='paturon' else 'sabotA')+c]; L+=ss(.045,.008,abs(Y_-e['cr'][1]*s-.012))*(np.hypot(X_-h[0],Z_-h[2])<.12)*dict(cheval=.012,poney=.009,vache=.004,taureau=.004)[n]
    ore=W[:,[i for i,o_ in enumerate(os_) if o_[0].startswith('oreille')]].sum(1) if eq else (((Z_>-1.13)&(Z_<-.99)&(ax>.115)&(Y_>1.33)&(Y_<1.47)) if n=='vache' else ((Z_>-1.03)&(Z_<-.955)&(ax>.12)&(Y_>1.20)&(Y_<1.35)))*1.
    ore=np.clip(et(ore*(1-corne),3),0,1); L+=ore*ss(.55,.3,ao)*dict(cheval=.010,poney=.014,vache=.016,taureau=.018)[n]
    if boeuf:
        ch=J['_cache'] if '_cache' in J else tt; fr=ss(.12*s,.04*s,np.linalg.norm((Q-np.array([0,tt[1]+.035*s,tt[2]-.02*s]))*[1,.9,1],axis=1))*(1-ore); L+=fr*dict(vache=.016,taureau=.024)[n]
        if n=='taureau': cr=ss(-.05,.35,N[:,1]*.6+(Y_-1.12)*1.1)*ss(-.38,-.62,Z_)*(1-est_t); L+=cr*.013
    L=np.maximum(L,np.clip(crin,0,1)*.012); L*=(1-.97*np.clip(nu*1.15,0,1))*(1-sab)*(1-ss(.028,.006,oe)*.75); L=np.maximum(et(L,3)*(1-sab),0)
    TT=flux(n,Q,N,A,W0,os_,J,e,s,yx)
    # signes de robe : R taches peintes (vache), G liste de tête et balzanes, B ombré (dos, genoux, bout du nez), A éclairci (ventre, fesses, tour du nez)
    if n=='vache': t=(CQ[:,0]-CQ[:,2])/np.maximum(CQ[:,0],.05); ta=ss(.30,.52,t)*ss(.80,.55,lum)*(1-pisv)
    else: ta=np.zeros(len(Q))
    g_=ss(-.35,.10,((Q-J['_epi'])@nrm((mu-J['_epi'])[None])[0])/np.linalg.norm(mu-J['_epi'])); lar=.018*s*(.55+.75*g_); hautf=ss(.15,.45,-N[:,2]*.6+N[:,1]*.8); li=est_t*ss(lar*1.15,lar*.75,ax)*hautf*g_
    bz=ss(J['paturonD'][1]*1.75,J['paturonD'][1]*1.45,Y_+.012*np.sin(Q[:,2]*60+X_*45)); signe=np.maximum(li,bz*(~estq))
    dos=ss(.55,.95,N[:,1])*(1-est_t)*ss(J['brasD'][1],J['omoplateD'][1],Y_); gen=sum(ss(.13,.04,np.linalg.norm(Q-J[k],axis=1)) for k in('canonD','canonG','canonAD','canonAG')); som=np.clip(.55*dos*ss(.10,.02,ax)+.35*dos+.35*gen+.9*ss(.78,1.02,u)*est_t+.45*ss(.05,.01,oe)+.55*ore*ss(.75,1.,(Y_-J['oreilleD'][1])/(J['oreilleD'][1]*.05) if eq else ore*0),0,1)
    cla=np.clip(.9*ss(-.2,-.85,N[:,1])*(1-est_t)*(1-patte)+.7*ss(.2,.9,N[:,2])*(Z_>J['femurD'][2]-.05)*(1-patte)+.5*ss(.55,.80,u)*ss(1.,.85,u)*est_t+.5*ss(.10,.02,oe)*ss(.02,.04,oe)+.45*ss(.06,.0,np.hypot(Z_-J['avantbrasD'][2]-.04,Y_-J['avantbrasD'][1])),0,1)
    mc=et(crin*1.,3)
    if n in('cheval','poney'):  # attache de la queue : le haut du tronçon garde la robe, la couleur des crins n'arrive que là où ils poussent
        y1_=J['queue1'][1]; hors=(Z_>J['queue1'][2]-.25)&(Y_>.6*y1_); mc=np.where(hors,et((moignon&(ax<.05*(1 if n=='cheval' else .86)))*1.,2)*ss(y1_+.012,y1_-.010,Y_),mc); O_=(N[:,2]>.12)&(Y_<y1_+.006)&(Y_>y1_-.085)&(ax<.034*(1 if n=='cheval' else .86)); J['_moignon']=moignon&O_; print('  attache de la queue : racines possibles',int(J['_moignon'].sum()))
    M=np.stack([mc,et(sab*1.,1),et(bas*1.,2),creux],1); PE=np.stack([nu,hum,ao,np.clip(np.sqrt(L/.05),0,1)],1); SI=np.stack([et(ta,22),et(signe,1),et(som,3),et(cla,4)],1)
    os.makedirs('../prepare',exist_ok=True); P=Q[inv]
    NN=N[inv]; ecrire(f'../prepare/{n}.glb',[dict(nom='corps',P=P,F=F,N=NN,UV=UV,C=M[inv],J=o4[inv],W=w4[inv],X=dict(_FLUX=TT[inv],_PEAU=PE[inv],_SIGNE=SI[inv]))],[(a,b,c) for a,b,c,*_ in os_])
    m['img'][0].resize((2048,2048),Image.LANCZOS).save(f'../prepare/{n}.webp',quality=92)
    # luminance peinte sans le détail fin : sert à ne garder que le détail, pas la lumière cuite dans la peinture
    np.save(f'../prepare/{n}-fond.npy',np.stack([et(lum,60),et(lum,8),ta],1)[inv].astype(np.float32))
    racines(n,Q,N,TT,W,o4,w4,M,PE,os_,J,e,s,yx,crin,toup,estq)
    r=lambda v:[round(float(x),4) for x in v]
    ls=(abs(Q[:,2]+e['siege'][0]*s)<.03*s)&(Q[:,1]>e['siege'][1]*s*.72); 
    return dict(masse=e['masse'],echelle=s,garrot=round(float(Q[(abs(Q[:,2]+e['om'][0]*s)<.03*s)][:,1].max()),3),siege=r([0,float(Q[ls&(abs(Q[:,0])<.03*s)][:,1].max()),-e['siege'][0]*s]),largeur=round(float(abs(Q[ls][:,0]).max()),3),bornes=[r(Q.min(0)),r(Q.max(0))],os=[dict(nom=a,parent=b,tete=r(c),bout=r(d),rayon=round(float(rr),4)) for a,b,c,d,rr,_ in os_])
def racines(n,Q,N,TT,W,o4,w4,M,PE,os_,J,e,s,yx,crin,toup,estq):
    """points d'implantation des crins et des poils longs, répartis au hasard mais régulièrement ; écrit public/pelage/<nom>.json"""
    noms=[o[0] for o in os_]; g=np.random.default_rng(7)
    def seme(k,nb,r0):
        """tirage régulier : on garde un point si aucun déjà gardé n'est trop près"""
        i=np.where(k)[0]; g.shuffle(i); r=r0
        while True:
            t=cKDTree(Q[i]); pris=np.ones(len(i),bool)
            for a in range(len(i)):
                if pris[a]:
                    v=np.array(t.query_ball_point(Q[i[a]],r)); pris[v[v>a]]=False
            q=i[pris]
            if len(q)<=nb*1.1: return q
            r*=1.12
    def ligne(q): return [[round(float(x),4) for x in (*Q[a],*N[a],*TT[a])]+[int(x) for x in o4[a]]+[round(float(x),3) for x in w4[a]] for a in q]
    O=dict(yeux=yx,os=noms,fentes=[list(v) for v in YEUX[n][1]]); X_,Y_,Z_=Q.T; ax=abs(X_)
    if n in('cheval','poney'):
        cou=(crin>.5)&(Z_<-.35)&(toup<.3)&(~estq)&(N[:,1]>.15); O['criniere']=ligne(seme(cou,150,.012)); fr=T0=None
        ep=J['_epi']; k=(Y_>ep[1]+.02)&(Z_>ep[2]-.035)&(Z_<J['oreilleD'][2]+.0)&(ax<.045)&(N[:,1]>.1); O['toupet']=ligne(seme(k,34,.008))
    else: 
        k=(ax<.07)&(np.linalg.norm(Q-np.array([0,J['tete'][1]+.045*s,J['tete'][2]-.015*s]),axis=1)<.075*s)&(N[:,1]>.0)&(M[:,1]<.1); O['toupet']=ligne(seme(k,40,.008))
    q=[J['queue1'],J['queue2'],J['queue3'],J['queue4']]; O['queue']=ligne(seme(J['_moignon'],80,.005)) if n in('cheval','poney') else ligne(seme(estq&(Y_>J['queue4'][1]-.02*s)&(Y_<J['queue3'][1]-.05*s),60,.008))
    if n in('cheval','poney'):
        k=np.zeros(len(Q),bool)
        for c in 'DG':
            for a_ in('paturon','paturonA'): j=J[a_+c]; k|=(np.linalg.norm((Q-j-np.array([0,.0,.02]))*[1,.65,1],axis=1)<.085)&(N[:,2]>-.15)&(Y_>J[a_+c][1]-.085*s/2.6)
        O['fanons']=ligne(seme(k,220,.008))
    os.makedirs('../../public/pelage',exist_ok=True); json.dump(O,open(f'../../public/pelage/{n}.json','w'),separators=(',',':')); print(n,'racines',{k:len(v) for k,v in O.items()},'yeux',[(y['c'],y['ecart'],y['nb']) for y in yx])
if __name__=='__main__':
 f='../../src/donnees/montures.json'; D=json.load(open(f)); ecrit='--os' in sys.argv
 for n in [a for a in sys.argv[1:] if a!='--os']: d=fais(n); print(n,{k:(v,D[n][k]) for k,v in d.items() if k!='os'},len(d['os']),'os','écart',max(abs(x-y) for a,b in zip(d['os'],D[n]['os']) for x,y in zip(a['tete']+a['bout'],b['tete']+b['bout'])),flush=True); D[n]=d
 if ecrit: json.dump(D,open(f,'w'),separators=(',',':'))
