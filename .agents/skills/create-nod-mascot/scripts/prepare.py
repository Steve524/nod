
import json, numpy as np, cv2

P='../parts/'

SS=1

front,openl,closedl=[np.load(f'{n}.npy') for n in ('front','face-open','face-closed')]
winkl,thinkl=np.load('face-wink.npy'),np.load('face-think.npy')

face=cv2.imread(P+'face-open.png'); closed=cv2.imread(P+'face-closed.png'); H,W=face.shape[:2]

stable=[1,4,5,6,195,197,2,98,327,61,291,0,17,152,148,377,176,400,150,379,234,454,93,323]

def fit(src,dst): return cv2.estimateAffinePartial2D(src[stable,:2].astype(np.float32),dst[stable,:2].astype(np.float32),method=cv2.LMEDS)[0]

A=fit(openl,front); B=fit(closedl,front)

face=cv2.warpAffine(face,A,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)

closed=cv2.warpAffine(closed,B,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)

calm=[1,4,5,6,195,197,2,168,152,148,377,234,454,93,323,10,263,362]
def settled(name,marks): return cv2.warpAffine(cv2.imread(P+name),cv2.estimateAffinePartial2D(marks[calm,:2].astype(np.float32),front[calm,:2].astype(np.float32),method=cv2.LMEDS)[0],(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
wink,think=settled('face-wink.png',winkl),settled('face-think.png',thinkl)
lm=openl.copy(); lm[:,:2]=openl[:,:2]@A[:,:2].T+A[:,2]

CX=float((lm[152,0]+lm[10,0]+lm[1,0])/3); CY=590.0

v=np.stack([lm[:,0]-CX,CY-lm[:,1],-lm[:,2]],1)[:468]

tri=[[int(t.split('/')[0])-1 for t in l.split()[1:4]] for l in open('mp/canonical_face_model.obj') if l.startswith('f ')]

oval=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]

eyes=[[33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7],[362,398,384,385,386,387,388,466,263,249,390,373,374,380,381,382]]

irises=[(468,[469,470,471,472]),(473,[474,475,476,477])]

art=cv2.imread(P+'front.png'); patch=np.zeros((H,W),np.float32)

for e,out in zip(eyes,(-1,1)):

    q=front[e,:2]; c=q.mean(0); w=np.ptp(q[:,0])/2

    cv2.ellipse(patch,((c[0]+out*w*.17,c[1]-3),(w*3.05,w*1.62),out*-6),1.0,-1)

patch=cv2.GaussianBlur(patch,(0,0),7)[...,None]

face=np.clip(face*(1-patch)+art*patch,0,255).astype(np.uint8)

for e in eyes: lm[e,:2]=front[e,:2]

for c,r in irises: lm[[c]+r,:2]=front[[c]+r,:2]

v[:,:2]=np.stack([lm[:468,0]-CX,CY-lm[:468,1]],1)

v[:,0]*=1-.075*np.clip((-150-v[:,1])/230,0,1)**1.3

TRUE=np.stack([lm[:468,0]-CX,CY-lm[:468,1]],1)

mask=np.zeros((H,W),np.uint8)

for e in eyes: cv2.fillPoly(mask,[np.round(lm[e,:2]*16).astype(np.int32)],255,cv2.LINE_AA,4)

work=face.copy(); eyeinfo=[]

for (c,r),e in zip(irises,eyes):

    ctr=lm[c,:2]; rad=float(np.mean(np.linalg.norm(lm[r,:2]-ctr,axis=1)))

    pts=lm[e,:2]; top=pts[:,1].min(); bot=pts[:,1].max()

    yy,xx=np.mgrid[0:H,0:W]

    white=np.array([196,202,218],float)

    ramp=np.clip((yy-top)/(bot-top),0,1)

    shade=(.60+.40*np.clip(ramp*1.7,0,1))*(1-.22*np.clip(np.abs(xx-pts[:,0].mean())/(np.ptp(pts[:,0])/2),0,1)**3)

    fill=white*shade[...,None]

    k=cv2.erode(mask,np.ones((3,3),np.uint8)); k=cv2.GaussianBlur(k,(0,0),1.0)[...,None]/255.

    near=(np.abs(xx-pts[:,0].mean())<np.ptp(pts[:,0])*.7)[...,None]

    work=np.where(near,work*(1-k)+fill*k,work)

    rad*=1.17

    eyeinfo.append(dict(c=[float(ctr[0]-CX),float(CY-ctr[1])],r=rad,top=float(CY-top),bot=float(CY-bot),x0=float(pts[:,0].min()-CX),x1=float(pts[:,0].max()-CX)))

work=np.clip(work,0,255).astype(np.uint8)

hull=np.zeros((H,W),np.uint8); cv2.fillPoly(hull,[np.round(lm[oval,:2]).astype(np.int32)],255)

hull=cv2.erode(hull,np.ones((21,21),np.uint8))

def spread(im):

    from scipy import ndimage

    idx=ndimage.distance_transform_edt(hull==0,return_distances=False,return_indices=True)

    full=im[idx[0],idx[1]]; soft=cv2.GaussianBlur(full,(0,0),6)

    return np.where(hull[...,None]>0,im,soft)

work,closed,wink,think=spread(work),spread(closed),spread(wink),spread(think)

F=600; fx,fy=int(CX-F/2),445

reg=dict(face=[0,0,512,512],hair=[512,0,512,256],fan=[512,256,192,192],iris=[704,256,64,64],trim=[512,448,256,64],closed=[0,512,512,160],happy=[512,608,512,160],think=[0,672,512,400],ruff=[512,512,256,96])

reg={k:[x*SS for x in r] for k,r in reg.items()}

AW,AH=1024*SS,1072*SS

atlas=np.zeros((AH,AW,4),np.uint8); atlas[...,3]=255

def put(name,im,alpha=None):

    x,y,w,h=reg[name]; im=cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA if im.shape[1]>=w else cv2.INTER_CUBIC)

    atlas[y:y+h,x:x+w,:3]=im[...,:3]

    if alpha is not None: atlas[y:y+h,x:x+w,3]=cv2.resize(alpha,(w,h),interpolation=cv2.INTER_AREA)

    elif im.shape[2]==4: atlas[y:y+h,x:x+w,3]=im[...,3]

put('face',work[fy:fy+F,fx:fx+F],255-mask[fy:fy+F,fx:fx+F])

BY=95; BH=int(F*160/512)

put('closed',closed[fy+BY:fy+BY+BH,fx:fx+F])

WH=int(F*400/512)
TY=45
put('think',think[fy+TY:fy+TY+WH,fx:fx+F])
put('happy',wink[fy+BY:fy+BY+BH,fx:fx+F])
def rgba(name,crop=True):

    im=cv2.imread(P+name,cv2.IMREAD_UNCHANGED)

    if im is None: return None

    if im.shape[2]==3: im=np.dstack([im,np.full(im.shape[:2],255,np.uint8)])

    if crop:

        ys,xs=np.where(im[...,3]>40); im=im[ys.min():ys.max()+1,xs.min():xs.max()+1]

    from scipy import ndimage

    idx=ndimage.distance_transform_edt(im[...,3]<200,return_distances=False,return_indices=True)

    im[...,:3]=im[...,:3][idx[0],idx[1]]

    return im

hair=cv2.imread(P+'hair-strands.png')

if hair is None:

    n=np.random.default_rng(1).normal(0,1,(1,512)); n=cv2.GaussianBlur(n,(0,0),1.5); n=n/n.std()

    hair=np.clip(np.array([46,54,74])[None,None]*(1+.28*n[...,None]),0,255).repeat(512,0).astype(np.uint8)

put('hair',hair)

for n in ('fan','trim'):

    im=rgba(f'lace-{n}.png')

    if im is None: im=np.full((64,64,4),(200,215,235,255),np.uint8)

    if n=='trim': im=im[:,:im.shape[1]//2]

    pad=np.zeros((im.shape[0]+(24 if n=='fan' else 8),im.shape[1]+(24 if n=='fan' else 0),4),np.uint8); pad[...,:3]=im[...,:3].reshape(-1,3).mean(0)

    if n=='fan': pad[24:,12:-12]=im

    else: pad[:-8]=im

    if n=='fan':

        pad[:,[0,1,-1,-2]]=0; put('fan',pad)

        m=np.zeros((pad.shape[0],pad.shape[1]*2,4),np.uint8); step=int(pad.shape[1]*2/3)

        for q in range(-1,4):

            x=q*step-step//4; a0,a1=max(x,0),min(x+pad.shape[1],m.shape[1])

            if a1<=a0: continue

            part=pad[::-1][:,a0-x:a1-x]; al=part[...,3:]/255.; old=m[:,a0:a1]

            keep=np.maximum(old[...,3:],part[...,3:]); col=np.where(part[...,3:]>30,part[...,:3],np.where(old[...,3:]>0,old[...,:3],part[...,:3]))

            m[:,a0:a1]=np.dstack([col,keep])

        m=m[int(m.shape[0]*.30):]

        put('ruff',m); continue

    put(n,pad)

ir=rgba('iris.png')

if ir is None: ir=np.full((64,64,4),(120,140,130,255),np.uint8)

put('iris',ir)

cv2.imwrite('atlas.png',atlas)

def uv(p):

    x,y,w,h=reg['face']; return [[(x+(q[0]+CX-fx)/F*w)/AW,(y+(CY-q[1]-fy)/F*h)/AH] for q in p]

params=dict(skull_back=-560,hair_rx=372,hair_ry=402,hair_rz=440,hair_cz=-288,drape=34,tuck=.10,strand_px=300,tip_line=-305,

 ends=[[0,-60],[40,-240],[50,-370],[62,-500],[78,-545],[100,-545],[135,-470],[180,-420]],

 bangs=[],band_z=-190,band_w=32,petals=11,petal_span=79,petal=166,ruffle=[4,80],ruffle_waves=4.5,ruffle_w=88,ruffle_reps=2.6,ribbon=325,

 bow=dict(at=[418,88,-120],yaw=48,scale=.93,roll=-6),bow2=dict(at=[412,74,-215],yaw=60,scale=.9,roll=-4),small=dict(at=[318,232,-150],yaw=30),

 scale=.00098,lift=.085,push=230)

b=[(-46,-150,40,-3),(-29,-20,48,-5),(-19,-6,48,-5),(-8,-74,46,1),(2,-90,44,2),(11,-46,44,3),(21,-4,48,5),(30,-22,46,5),(46,-145,40,3)]

f=[(-53,-350,62,22),(-48,-262,36,18),(-61,-405,64,17),(53,-355,62,-22),(48,-254,36,-18),(61,-400,64,-17)]

a=[(-35,-52,22,-8),(-24,-26,24,-3),(-13,-36,26,4),(-3,-40,26,-3),(7,-20,26,4),(16,-34,24,-4),(26,-10,26,5),(36,-60,22,8),(-51,-225,30,17),(51,-235,30,-17),

 (-43,-285,15,15),(43,-272,15,-15),(-47,-330,18,20),(48,-335,18,-20),(-41,-165,13,5),(42,-158,13,-5)]

a+=[(d,e,w,s) for d,e,w,s in zip([-30,-22,-16,-10,-5,0,5,9,14,19,24,29],[-34,-30,-14,-52,-66,-72,-58,-70,-22,-26,-16,-40],[13,12,14,13,12,14,12,13,12,14,13,12],[-7,4,-6,3,-3,4,-4,4,5,-5,6,7])]

params['bangs']=[[d,e,w,s,1.01,.5+.09*((i*7)%5-2)] for i,(d,e,w,s) in enumerate(b)]+[[d,e,w,s,1.0,.45] for d,e,w,s in f]+[[d,e,w,s,1.032,.7-.1*(i%3)] for i,(d,e,w,s) in enumerate(a)]

json.dump(dict(v=v.tolist(),f=tri,uv=uv(TRUE),oval=oval,eyes=eyeinfo,atlas=dict(w=AW,h=AH,regions=reg),params=params,

  map=dict(F=F,left=fx-CX,top=CY-fy,closed_top=BY/F,closed_h=BH/F,think_top=TY/F)),open('face.json','w'))

print('eyes',[{k:np.round(x,1).tolist() for k,x in e.items()} for e in eyeinfo],'oval top y',v[10],'nose z',v[1],'edge z',v[234],v[454],'chin',v[152])

