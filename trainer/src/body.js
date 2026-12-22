/* ---- landmark posing ----
   Every movement is written against the figure's own joints (shoulder, hip, limb lengths), never against fixed
   points in space, so a figure with different proportions still lands its hands on the bar and its feet on the
   floor. Units are roughly decimetres. +y up, +z the way he faces, +x his left. Local vectors are written for
   the left side; the right side is mirrored for you. */
const RX=a=>new Q().setFromAxisAngle(v(1,0,0),a),RY=a=>new Q().setFromAxisAngle(v(0,1,0),a),RZ=a=>new Q().setFromAxisAngle(v(0,0,1),a);
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),sin=Math.sin,cos=Math.cos,PI=Math.PI,V3=a=>v(a[0],a[1],a[2]);
const DIM={};
function measure(H){const r=H.rest,d=(a,b)=>r[a].distanceTo(r[b]);Object.assign(DIM,{hip:r['upperleg01.L'].clone().sub(r.root).setX(0),hipx:r['upperleg01.L'].x,T1:d('upperleg01.L','lowerleg01.L'),T2:d('lowerleg01.L','foot.L'),A1:d('upperarm01.L','lowerarm01.L'),A2:d('lowerarm01.L','wrist.L'),palm:H.H['.L'].c.distanceTo(r['wrist.L']),sh:r['upperarm01.L'].clone().sub(r['upperleg01.L']).setX(0),shx:r['upperarm01.L'].x,sole:.98});DIM.reach=DIM.A1+DIM.A2+DIM.palm;DIM.leg=DIM.T1+DIM.T2}
const slerpV=(a,b,p)=>{a=a.clone().normalize();b=b.clone().normalize();const d=clamp(a.dot(b),-1,1),o=Math.acos(d);if(o<1e-3)return a;const so=sin(o);return a.multiplyScalar(sin((1-p)*o)/so).addScaledVector(b,sin(p*o)/so).normalize()};
const mixA=(a,b,p)=>a.map((x,i)=>lerp(x,b[i],p));

/* grip: -1 overhand, 0 neutral, 1 underhand. Returns the thumb-side direction for a forearm pointing along f. */
function thumb(f,g){const n=f.clone().cross(v(1,0,0));n.z+=.35*Math.abs(f.x);n.normalize();const a=g*PI/2;return n.multiplyScalar(cos(a)).addScaledVector(v(1,0,0),sin(a)).normalize()}

/* arm keys. fk: {u:[],f:[]} upper arm and forearm directions. ik: {h:[]} hand from the shoulder in the chest frame,
   {hw:[]} the same in world directions, {W:V3} a fixed point; e = where the elbow points. */
function solveArm(k,s,S,R){
 const L=a=>v(a[0]*s,a[1],a[2]).applyQuaternion(R),inv=R.clone().invert(),un=w=>{const q=w.clone().applyQuaternion(inv);q.x*=s;return q};
 const ax=f=>k.ax?L(k.ax):k.axw?v(k.axw[0]*s,k.axw[1],k.axw[2]):(t=>v(t.x*s,t.y,t.z).applyQuaternion(R))(thumb(un(f),k.g||0));
 if(k.u){const u=L(k.u).normalize(),f=L(k.f).normalize(),E=S.clone().addScaledVector(u,DIM.A1),W=E.clone().addScaledVector(f,DIM.A2),a=ax(f);let d=k.d?L(k.d).normalize():f.clone();if(k.fl)d.applyQuaternion(new Q().setFromAxisAngle(a.clone().addScaledVector(d,-a.dot(d)).normalize(),k.fl*s));
  const m=W.clone().sub(S),pole=E.clone().sub(S).addScaledVector(m,-E.clone().sub(S).dot(m)/Math.max(1e-6,m.lengthSq()));if(pole.lengthSq()<1e-4)pole.copy(L([.3,0,-1]));return{wrist:W,dir:d,axis:a,pole,curl:k.c}}
 const G=k.P(s,S,L),pole=L(k.e||[.5,-.4,-1]);if(k.ew)pole.copy(v(k.ew[0]*s,k.ew[1],k.ew[2]));if(k.d||k.dw){const d=k.dw?v(k.dw[0]*s,k.dw[1],k.dw[2]):L(k.d);return{grip:G,dir:d.normalize(),axis:ax(d),pole,curl:k.c}}
 /* straight wrist: the hand continues the forearm, so find the elbow first */
 let d=G.clone().sub(S).normalize();const l1=DIM.A1,l2=DIM.A2+DIM.palm,D=G.clone().sub(S),l=Math.min(D.length(),(l1+l2)*.9985);D.normalize();const pp=pole.clone().addScaledVector(D,-pole.dot(D)).normalize(),x=(l1*l1-l2*l2+l*l)/(2*l),h=Math.sqrt(Math.max(0,l1*l1-x*x)),E=S.clone().addScaledVector(D,x).addScaledVector(pp,h);d=S.clone().addScaledVector(D,l).sub(E).normalize();
 if(k.fl){const a=ax(d);d.applyQuaternion(new Q().setFromAxisAngle(a.addScaledVector(d,-a.dot(d)).normalize(),k.fl*s))}
 return{grip:G,dir:d,axis:ax(d),pole,curl:k.c}}
const handP=k=>k.W?((s,...a)=>k.W instanceof V?k.W.clone().multiply(v(s,1,1)):k.W(s,...a)):k.hw?((s,S)=>S.clone().add(v(k.hw[0]*s,k.hw[1],k.hw[2]))):((s,S,L)=>S.clone().add(L(k.h)));
/* blend two arm keys at p */
function mixArm(a,b,p){const n=(x,y,d=0)=>lerp(x??d,y??d,p),o={g:n(a.g,b.g),fl:n(a.fl,b.fl),c:n(a.c,b.c,1),cu:a.cu!==undefined||b.cu!==undefined?n(a.cu,b.cu):undefined,cf:n(a.cf,b.cf)};
 if(a.ax||b.ax)o.ax=mixA(a.ax||b.ax,b.ax||a.ax,p);if(a.axw||b.axw)o.axw=mixA(a.axw||b.axw,b.axw||a.axw,p);
 if(a.u&&b.u){const m=k=>slerpV(V3(a[k]),V3(b[k]),p).toArray();o.u=m('u');o.f=m('f');if(a.d||b.d)o.d=mixA(a.d||a.f,b.d||b.f,p);return o}
 const pa=handP(a.u?asIk(a):a),pb=handP(b.u?asIk(b):b);o.P=(s,S,L)=>pa(s,S,L).lerp(pb(s,S,L),p);o.e=mixA(a.e||[.5,-.4,-1],b.e||[.5,-.4,-1],p);if(a.ew||b.ew)o.ew=mixA(a.ew||b.ew,b.ew||a.ew,p);
 if(a.d&&b.d)o.d=mixA(a.d,b.d,p);if(a.dw&&b.dw)o.dw=mixA(a.dw,b.dw,p);return o}
const asIk=k=>({...k,h:V3(k.u).normalize().multiplyScalar(DIM.A1).addScaledVector(V3(k.f).normalize(),DIM.A2+DIM.palm).toArray(),u:null});
/* several keys across 0..1 */
const track=(K,p)=>{const n=K.length-1;if(!n)return mixArm(K[0],K[0],0);const i=Math.min(n-1,Math.floor(p*n));return mixArm(K[i],K[i+1],p*n-i)};
const tr=(K,p)=>{const n=K.length-1,i=Math.min(n-1,Math.floor(p*n));return lerp(K[i],K[i+1],p*n-i)};

/* a foot on a surface. heel>0 lifts the heel about the ball, heel<0 lifts the toes. */
function foot(s,x,z,{heel=0,toe=.22,y=0}={}){const by=.8,bz=1.45,c=cos(heel),n=sin(heel),Y=RY(toe*s),b=v(0,0,bz).applyQuaternion(Y).add(v(x*s,y+DIM.sole-by,z));
 const piv=heel>=0?b:v(x*s,y,z).add(v(0,0,-.5).applyQuaternion(Y)),o=heel>=0?v(0,by*c+bz*n,-bz*c+by*n):v(0,DIM.sole*c+.5*n,.5*c-DIM.sole*n);
 return{ankle:piv.clone().add(o.applyQuaternion(Y)),toe:v(0,-n,c).applyQuaternion(Y),up:v(0,c,n).applyQuaternion(Y),pole:v(sin(toe*1.15)*s,0,cos(toe*1.15))}}
/* leg by joint directions in the pelvis frame */
function legFK(s,h,rot,{th=[.05,-1,0],sh=[0,-1,0],pf=0,toe}){const L=a=>v(a[0]*s,a[1],a[2]).normalize().applyQuaternion(rot),J=h.clone().add(v(DIM.hipx*s,0,0).applyQuaternion(rot)),t=L(th),q=L(sh),K=J.clone().addScaledVector(t,DIM.T1),A=K.clone().addScaledVector(q,DIM.T2),m=A.clone().sub(J),pole=K.clone().sub(J);pole.addScaledVector(m,-pole.dot(m)/m.lengthSq());const fw=v(0,0,1).applyQuaternion(rot);if(pole.lengthSq()<.02)pole.copy(fw);
 let f=toe?L(toe):t.clone().multiplyScalar(1).addScaledVector(q,-t.dot(q));if(!toe&&f.lengthSq()<.03)f=fw.clone().addScaledVector(q,-fw.dot(q));f.normalize();const up=q.clone().negate(),c=cos(pf),n=sin(pf);return{ankle:A,pole,toe:f.clone().multiplyScalar(c).addScaledVector(up,-n),up:up.multiplyScalar(c).addScaledVector(f,n)}}

/* standing on both feet: a = shin tilt forward, b = thigh tilt back, lean = torso forward */
function stance({a=.03,b=.05,lean=0,w=1.72,toe=.22,heel=0,y=0,z=0,...x}={}){const f=foot(1,w,z,{heel,toe,y}),dx=w-DIM.hipx,k=Math.sqrt(Math.max(.2,1-(dx/DIM.leg)**2));const h=v(0,f.ankle.y+(cos(a)*DIM.T2+cos(b)*DIM.T1)*k,f.ankle.z+(sin(a)*DIM.T2-sin(b)*DIM.T1)*k);
 return{h,rot:RX(lean),leg:s=>foot(s,w,z,{heel,toe,y}),...x}}
/* where the shoulders end up for a given hip and torso, ignoring spine bend */
const shoulderOf=(h,rot,s=0)=>h.clone().add(v(DIM.shx*s,DIM.sh.y,DIM.sh.z).applyQuaternion(rot));
const seated=(top,o={})=>({h:v(0,top+1.05,0),rot:RX(o.lean||0),leg:s=>foot(s,o.w||1.9,o.fz??(DIM.T1*.98),{heel:o.heel||0}),...o});
const LIEB=1.0;/* hip centre above whatever he lies on */
const supine=(top,inc=0,o={})=>{const rot=RX(-(PI/2-inc));return{h:v(0,top+(inc>.5?1.05:LIEB),0),rot,leg:s=>foot(s,o.w||2.6,o.fz??3.9,{toe:.3}),...o}};
const prone=(top,inc=0,o={})=>({h:v(0,top+.98,0),rot:RX(PI/2-inc),leg:s=>legFK(s,v(0,top+.98,0),RX(PI/2-inc),{th:[.06,-1,.02],sh:[.0,-1,0],toe:[0,-1,.35]}),...o});
/* straight body propped on the feet, from the angle above horizontal */
function plank(ang,{fy=0,w=1,feet=true,pike=0,knees=false}={}){const ft=s=>foot(s,w,0,{heel:PI/2-ang-.1,toe:0,y:fy}),A=knees?v(0,fy+.62,0):ft(1).ankle.clone().setX(0),L=knees?DIM.T1:DIM.leg*.995,d=v(0,sin(ang+pike),cos(ang+pike)),h=A.clone().addScaledVector(d,L),rot=RX(PI/2-ang+pike);
 return{h,rot,leg:knees?(s=>{const kn=v(DIM.hipx*s,fy+.62,0),an=kn.clone().add(v(0,cos(1.15)*DIM.T2*.9,-sin(1.15)*DIM.T2));return{ankle:an,pole:v(0,-1,.3),toe:v(0,.4,-1).normalize(),up:v(0,1,.4).normalize()}}):ft}}
/* solve an angle so the shoulders sit at a height */
const angFor=(y,o)=>{let a=-.6,b=1.4;for(let i=0;i<24;i++){const m=(a+b)/2,q=plank(m,o);shoulderOf(q.h,q.rot).y<y?a=m:b=m}return(a+b)/2};
/* hanging or propped on the hands: the shoulders decide where the hips go */
const fromShoulder=(sh,rot,o={})=>({h:sh.clone().sub(v(0,DIM.sh.y,DIM.sh.z).applyQuaternion(rot)),rot,...o});

/* turn a body description into what Human.pose wants */
function toPose(B,armOf){const root=B.h.clone().sub(DIM.hip.clone().applyQuaternion(B.rot)),keys={1:armOf(1),'-1':armOf(-1)};
 const up=k=>k.cu!==undefined?k.cu:k.u?Math.max(0,k.u[1])*.3:0;
 return{root,rot:B.rot,spine:B.spine||0,twist:B.twist||0,side:B.side||0,neck:B.neck||0,turn:B.turn||0,tilt:B.tilt||0,clav:s=>({up:up(keys[s]),f:keys[s].cf||0}),arm:(s,S,R)=>solveArm(keys[s],s,S,R),leg:s=>B.leg(s)}}
