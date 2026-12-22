/* ---- lower body, trunk and whole-body positions ---- */
const st=(o={})=>stance(o);
/* squat to a depth 0..1 with the load kept over the middle of the foot; zl = where the shoulders should end up */
function sq(d=1,{w=1.9,zl=1.05,toe=.38,heel=0,y=0,max=1.5,a=.56,...x}={}){const B=stance({a:lerp(.03,a,d),b:lerp(.05,max,d),w,toe,heel,y});B.rot=RX(Math.asin(clamp((zl*(d>0?1:.4)-B.h.z)/5.05,-.6,.95)));B.neck=-.3*d;return{...B,...x}}
/* lifts from the floor: lower until the shoulders reach the height that puts straight arms on the bar */
function lift(barY,{lean=1.05,a=.28,w=1.72,reach=6.5,toe=.22,...x}={}){let lo=0,hi=1.75,B;for(let i=0;i<20;i++){const b=(lo+hi)/2;B=stance({a,b,lean,w,toe});shoulderOf(B.h,B.rot).y>barY+reach?lo=b:hi=b}return{...B,neck:-.45,...x}}
/* straight arms hanging so the load stays at a set distance in front of the ankles */
const hang=(w,z,g=-1,o={})=>({W:(s,S)=>{const x=w*s-S.x,d=z-S.z;return v(w*s,S.y-Math.sqrt(Math.max(1,6.52*6.52-x*x-d*d)),z)},ew:[.5,.1,-1],g,...o});
/* stagger stance: f = front foot z, b = back foot z, hy = hip height */
const split=(hy,{f=2.7,b=-2.7,w=1.3,lean=.12,hz=0,back=0,...x}={})=>({h:v(0,hy,hz),rot:RX(lean),leg:s=>s>0?foot(1,w,f,{toe:.08}):back?{ankle:v(-1.3,back+.55,b),pole:v(0,-.5,1),toe:v(0,-.2,-1).normalize(),up:v(0,1,-.2).normalize()}:foot(-1,w,b,{heel:hy<8?.95:.6,toe:.05}),...x});
/* on one leg: the other leg by joint directions */
const oneLeg=(o={},free={})=>{const B=stance({w:.75,toe:.1,...o});return{...B,h:B.h,leg:s=>s>0?foot(1,.75,0,{toe:.1,heel:o.heel||0,y:o.y||0}):legFK(-1,B.h,free.world?new Q():B.rot,free)}};
const LG={straight:{th:[.05,-1,.02],sh:[0,-1,0]},up90:{th:[.05,.02,1],sh:[0,-1,0]},raised:{th:[.04,0,1],sh:[.02,0,1]},tuck:{th:[.1,.45,1],sh:[0,-1,-.1]},back:{th:[.05,-1,.12],sh:[0,-.35,-1]}};
const both=(h,rot,k)=>s=>legFK(s,h,rot,k);
const lie=(k,o={})=>{const h=v(0,o.y||1.05,o.z||0),rot=RX(-PI/2+(o.inc||0));return{h,rot,leg:o.feet?(s=>({...foot(s,o.w||1.5,h.z+o.feet,{toe:.1}),pole:v(.1*s,1,.3)})):both(h,rot,k||{th:[.06,-1,0],sh:[.02,-1,0],toe:[.2,0,1]}),neck:.12,...o,inc:0,side:o.sd||0}};
const faceDown=(o={})=>{const h=v(0,o.y||1.02,0),rot=RX(PI/2);return{h,rot,leg:both(h,rot,o.k||{th:[.08,-1,0],sh:[.03,-1,0],toe:[0,-1,.25]}),neck:-.3,...o}};
const kn=(o={})=>kneel(o);
/* plank with the shoulders at a height, hands or elbows planted */
function plk(y,o={}){const P=plank(angFor(y,o),o);return{...P,neck:-.25,...o.x}}
const pz=(y,o={})=>{const P=plank(angFor(y,o),o);return shoulderOf(P.h,P.rot).z};
const palmsAt=(x,z,o={})=>palms(x,z,.28+(o.y||0),o);
/* forearm support: hand on the floor ahead of the elbow */
const elbowsAt=(x,z,y=0)=>({W:s=>v(x*s*.75,.45+y,z+3.5),dw:[-.12,-.02,1],axw:[0,1,0],e:[.3,-.3,1],c:.8});
/* hanging from a bar: sy = shoulder height below the bar */
const BAR=23.4;
function hangB(sy,{lean=0,z=-.15,legs=LG.straight,...x}={}){const B=fromShoulder(v(0,BAR-sy,z),RX(lean));return{...B,leg:s=>legFK(s,B.h,legs.world?new Q():B.rot,typeof legs=='function'?legs(s):legs),...x}}
const onBar=(w,g=-1,o={})=>({W:s=>v(w*s,BAR+(o.y||0),o.z||0),e:[g<1?1:.4,-1,g<1?.2:1],g,...o});
const barGap=w=>Math.sqrt(6.62*6.62-(w-2.23)**2);
/* propped on parallel bars or a bench edge */
const PB=9.6;function dipB(sy,{lean=0,z=0,legs=LG.back,...x}={}){const B=fromShoulder(v(0,PB+sy,z),RX(lean));return{...B,leg:both(B.h,B.rot,legs),neck:-.15,...x}}
/* on his side, right side down */
const sideLie=(o={})=>{const h=v(0,o.y||2.1,0),rot=RZ(PI/2-(o.up||.15));return{h,rot,leg:s=>{const k=(s>0?o.top:o.bot)||{th:[0,-1,.12],sh:[0,-1,-.05]};return legFK(s,h,rot,s>0?k:{...k,th:[k.th[0]-.13*Math.hypot(...k.th),k.th[1],k.th[2]],sh:[k.sh[0]-.13*Math.hypot(...k.sh),k.sh[1],k.sh[2]]})},...o,side:o.sd||0}};
const lerpK=(a,b,p)=>({th:mixA(a.th,b.th,p),sh:mixA(a.sh,b.sh,p),toe:a.toe&&b.toe?mixA(a.toe,b.toe,p):undefined});
/* Smith machine: stand the rails where the bar really travels, and keep a pressed or pulled bar on them.
   A bar that rides on the body only drifts a little, so it is left alone. */
function settleRails(M,H){const r=M.gear.find(g=>g.k=='rails');if(!r||r.set||!M.gear.some(g=>g.k=='bb'&&!g.on))return M;let a=1e9,b=-1e9;
 for(let i=0;i<=8;i++){const F=at(M,i/8,0,i/8);H.pose(toPose(F.B,F.arm));const one=M.gear.find(g=>g.k=='bb').one,z=one?H.grip(one).z:(H.grip(1).z+H.grip(-1).z)/2;a=Math.min(a,z);b=Math.max(b,z)}
 r.z=(a+b)/2;r.set=1;if(b-a>1){M.rail=r.z;M.railSide=M.gear.find(g=>g.k=='bb').one}return M}
/* move a hand onto the rail line, giving up height rather than arm length */
const onRail=(z,P)=>(s,S,L)=>{const G=P(s,S,L),m=DIM.reach*.993,dx=G.x-S.x,dz=z-S.z,y=G.y-S.y,most=Math.sqrt(Math.max(0,m*m-dx*dx-dz*dz));return v(G.x,S.y+clamp(y,-most,most),z)};
