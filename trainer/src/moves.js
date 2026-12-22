/* ---- movements ----
   A movement = where the body is (a post), what the arms do (keys across the rep), and what he is holding.
   p runs 0..1..0 over a rep. c = {p, L, R, ph} with L/R the per-side progress for alternating work, ph 0..1 for loops. */
const smooth=p=>p*p*(3-2*p),W=(x,y,z)=>v(x,y,z);
const tower=(x,y,z,o={})=>({k:'tower',x,y,z,yaw:Math.atan2(x,z),...o}),from=t=>[t.x+.1*sin(t.yaw),t.y,t.z+.1*cos(t.yaw)];
/* ---- held positions ---- */
const HOLD={
 side:{hw:[.95,-6.35,.35],ew:[.3,0,-1],g:0,c:.25},hips:{h:[.15,-4.1,.55],e:[1,0,-.5],g:0,c:.2,d:[-.6,-.6,.6]},
 cross:{h:[-2.9,-1.2,1.9],e:[.6,-1,.5],d:[-1,.25,.1],ax:[0,1,0],c:.15},head:{h:[-1.1,2.6,-.6],e:[1,.35,.25],d:[-.7,.3,-.6],ax:[0,.6,-.5],c:.3,cu:.12},
 back:{h:[1.35,.55,-1.15],e:[.35,-1,-.55],g:-1,cu:.05},lowback:{h:[1.7,.1,-1.55],e:[.5,-.7,-.9],g:-1},
 rack:{h:[-.1,.45,1.75],e:[.25,-.35,1],d:[-.1,.9,-.55],ax:[1,0,0],c:.55,cu:.06},xrack:{h:[-2.0,.55,1.75],e:[.5,-.1,1],d:[-1,.2,.1],ax:[0,.3,1],c:.4},
 goblet:{h:[-1.85,-1.0,2.0],e:[.35,-1,.1],g:0,d:[-.25,.95,.2],ax:[0,0,-1],c:.7},zercher:{h:[-1.3,-1.9,3.3],e:[.3,-1,.2],g:1},
 over:{h:[.6,6.35,-.1],e:[1,0,.2],g:-1,cu:.28},front:{h:[-.4,0,6.35],e:[.4,-1,0],g:0,c:.3},low:{hw:[-1.1,-6.1,1.15],ew:[.6,0,-1],g:-1},lowwide:{hw:[1.2,-6.1,1.1],ew:[.6,0,-1],g:-1},
 kbrack:{h:[-.7,-.1,1.7],e:[.3,-1,.2],g:0,d:[-.35,1,.1],ax:[.4,.1,-1]},suit:{hw:[.95,-6.4,.1],ew:[.3,0,-1],g:0}};
const hk=(n,x={})=>({...HOLD[n],...x});
/* ---- arm actions: keys from p=0 to p=1 ---- */
const Z=w=>Math.sqrt(6.5*6.5-w*w-.3);
const ARM={
 press:({w=1.5,g=-1,lo=-1.9,hi=-.5,db}={})=>db?[{h:[-.7,hi+.2,Math.sqrt(41-(hi+.2)**2)],e:[.9,-.5,-.3],g},{h:[g?1.75:.7,g?-1.1:-1.6,1.15],e:[g?.9:.35,g?-.6:-1,-.8],g}]:[{h:[w,hi,Math.sqrt(Z(w)**2+.25-hi*hi)],e:[w<.4?.35:.9,-.7,-.3],g},{h:[w,lo,1.25],e:[w<.4?.3:.85,-.65,-.7],g}],
 fly:({up=0,bottom=-.1}={})=>[{u:[-.26,-.1+up,1],f:[-.24,up,1],g:0},{u:[1,-.18+up*.5,bottom],f:[.86,up*.6,.62],g:0}],
 ohp:({w=1,g=-1,db,bn}={})=>[db?{h:[g?1.5:.5,1.5,g?.4:1.2],e:[g?.9:.35,-1,g?.15:.7],g}:{h:[w,bn?1.5:.45,bn?-1.15:1.65],e:[.6,-1,bn?-.1:.35],g},{h:[db?-.4:w,6.35,db?.1:-.1],e:[1,.1,.25],g,cu:.28}],
 pulldown:({w=2.2,g=-1,bn}={})=>[{h:[w,Math.sqrt(40.5-w*w),.75],e:[.7,-.4,.4],g,cu:.3},{h:[w,bn?1.4:.25,bn?-1.15:1.75],e:[w>1?.9:.35,-1,-.35],g,cu:0}],
 row:({w=.4,g=-1,free,y=-2.9,z=1.15,flare=.35}={})=>[free?{hw:[w,-6.35,.25],e:[.4,0,-1],g,cf:.16}:{h:[w,-.9,6.2],e:[.4,-.6,-.4],g,cf:.2},{h:[w+(g?0:.1),y,z],e:[flare,-.25,-1],g,cf:-.12}],
 uprow:({w=-.9}={})=>[{hw:[w,-6.25,.95],ew:[.8,0,-.4],g:-1},{h:[w,-.1,1.6],e:[1,.45,.1],d:[-.15,-1,.35],ax:[-1,0,0],cu:.12}],
 facepull:()=>[{h:[-1.2,1.2,6.1],e:[.8,-.2,0],g:-1},{h:[.9,1.6,1.5],e:[1,.05,-.4],d:[.15,.6,.6],ax:[-.6,.4,-.6]}],
 lateral:({bend=.12,top=1}={})=>[{u:[.16,-1,.08],f:[.12,-1,.22],g:0},{u:[1,.02*top,.16],f:[1,-bend*.4,.34],ax:[0,-.12,1]}],
 front:({g=-1,over}={})=>[{u:[.05,-1,.1],f:[-.02,-1,.22],g},over?{u:[.12,1,.12],f:[0,1,.1],g}:{u:[.02,.08,1],f:[-.05,.08,1],g}],
 rearfly:()=>[{hw:[-.7,-6.2,.2],e:[.8,.2,-.2],g:0,cf:.15},{h:[5.7,-.3,.55],e:[.2,.4,-1],ax:[0,1,0],cf:-.14}],
 revpec:()=>[{u:[-.15,0,1],f:[-.15,0,1],ax:[0,1,0]},{u:[1,-.05,-.12],f:[1,0,.12],ax:[0,1,0]}],
 yraise:({t}={})=>[{hw:[0,-6.3,.3],e:[.6,0,-.6],g:0},t?{h:[6.0,.5,.2],e:[.2,0,-1],ax:[0,1,0]}:{h:[2.6,5.7,.6],e:[1,0,-.5],ax:[-.2,.1,-1],cu:.2}],
 curl:({g=1,w=.12,fw=.06}={})=>[{u:[w,-1,.04],f:[w+.06,-1,.2],g},{u:[w,-1,.26],f:[fw,.86,.62],g,fl:.12}],
 drag:()=>[{hw:[.1,-6.3,.9],e:[.3,0,-1],g:1},{h:[.1,-2.2,1.6],e:[.3,-.1,-1],d:[0,.55,.85],ax:[1,0,0]}],
 zott:()=>[{u:[.12,-1,.04],f:[.18,-1,.2],g:-1},{u:[.12,-1,.26],f:[.06,.86,.62],g:1}],
 preach:({g=1}={})=>[{u:[-.12,-.62,.78],f:[-.08,-.62,.86],g},{u:[-.12,-.62,.78],f:[-.05,.95,.15],g}],
 spider:({g=1}={})=>[{hw:[-.2,-6.35,.1],ew:[.3,0,-1],g},{u:[-.05,-.25,1],f:[-.05,.85,-.15],g}],
 highcurl:()=>[{u:[1,.12,.1],f:[1,.12,.2],g:1,cu:.05},{u:[1,.12,.1],f:[-.75,.55,.25],g:1,cu:.05}],
 pushdown:({g=-1,w=-.25}={})=>[{u:[.1,-1,.1],f:[w*.55,.42,.9],g},{u:[.12,-1,-.02],f:[w*.4,-1,.12],g}],
 overtri:({g=0,w=-.2}={})=>[{u:[.12,1,.22],f:[w,-.62,-.78],g,cu:.25},{u:[.12,1,.12],f:[w,1,.02],g,cu:.28}],
 skull:({g=-1,w=-.12}={})=>[{u:[.0,.06,1],f:[w*.6,.02,1],g},{u:[.02,.22,1],f:[w,.96,-.3],g}],
 kick:({g=0}={})=>[{u:[.12,-1,-.12],f:[.06,-.12,1],g},{u:[.12,-1,-.2],f:[.12,-1,-.12],g}],
 tate:()=>[{u:[.25,-.1,1],f:[-.2,0,1],g:-1},{u:[.45,-.1,1],f:[-.9,0,-.45],ax:[0,-1,0]}],
 shrug:({w=.95,g=0,z=.35}={})=>[{hw:[w,-6.4,z],ew:[.3,0,-1],g,cu:-.02},{hw:[w,-6.4,z],ew:[.3,0,-1],g,cu:.42}],
 pullover:({b=.16}={})=>[{u:[-.12,0,1],f:[-.12,b,1],g:-1},{u:[-.08,1,-.05],f:[-.16,1,-.35],g:-1,cu:.28}],
 straight:()=>[{u:[.05,.62,.8],f:[.02,.55,.85],g:-1,cu:.15},{u:[.12,-1,.12],f:[.05,-1,.3],g:-1}],
 wrist:({g=1}={})=>[{fl:g>0?.75:.75,g,_w:1},{fl:-.6,g,_w:1}],
 ext:()=>[{u:[.06,-1,0],f:[-.7,0,.75],ax:[0,1,0]},{u:[.06,-1,0],f:[.95,0,.35],ax:[0,1,0]}],int:()=>[{u:[.06,-1,0],f:[.95,0,.35],ax:[0,1,0]},{u:[.06,-1,0],f:[-.7,0,.75],ax:[0,1,0]}],
 cuban:()=>[{u:[1,0,.1],f:[.05,-1,.15],g:-1},{u:[1,0,.1],f:[.05,1,.1],g:-1}],
 arnold:()=>[{h:[-.5,.6,1.9],e:[.3,-1,.6],g:1},{h:[1.5,2.2,.4],e:[.9,-1,.1],g:-.4},{h:[-.4,6.35,.1],e:[1,.1,.25],g:-1,cu:.28}],
 svend:()=>[{h:[-2.0,-.8,1.9],e:[1,-.3,0],d:[-.35,.1,1],ax:[0,1,0]},{h:[-2.0,-.5,6],e:[1,-.3,0],d:[-.15,.1,1],ax:[0,1,0]}],
 windmill:()=>[{hw:[.3,6.4,0],e:[1,0,0],g:-1,cu:.28}]};
/* ---- where the body is ---- */
const incHinge=i=>{const s=sin(i),k=cos(i),t=(k-1.05)/(Math.abs(s)<.05?.05:s);return-s-t*k};
const benchLegs2=(h,o={})=>s=>({...foot(s,o.w||2.7,o.fz??3.7,{toe:.3}),pole:v(.25*s,.75,1)}),footOn=(w,z,o={})=>s=>foot(s,w,z,o);
const POST={
 stand:o=>({b:()=>stance({w:o.w||1.72,lean:o.lean||0,a:o.a??.03,b:o.b??.06,neck:o.neck,spine:o.spine})}),
 hinge:o=>({b:()=>stance({a:.12,b:.5,lean:o.lean??1.12,neck:-.5,w:1.8})}),
 split:o=>({b:()=>{const h=W(0,9.9,0);return{h,rot:RX(o.lean??.12),leg:s=>s>0?foot(1,1.4,1.7,{toe:.1}):foot(-1,1.4,-3.1,{heel:.45,toe:.1})}}}),
 sit:o=>({b:()=>({...seated(4.5,{lean:o.lean??.02,w:1.95}),neck:o.neck}),g:[{k:'seat',y:4.5}]}),
 sitbent:o=>({b:()=>({...seated(4.5,{lean:1.15,w:1.5}),neck:-.4}),g:[{k:'seat',y:4.5}]}),
 back:o=>({b:()=>{const i=o.inc??1.33;return{...supine(4.5,i),leg:benchLegs2(0,{w:2.1,fz:4.5})}},g:[{k:'bench',y:4.5,ang:o.inc??1.33,hinge:incHinge(o.inc??1.33)}]}),
 incline:o=>({b:()=>({...supine(4.5,o.inc??.62),leg:benchLegs2()}),g:[{k:'bench',y:4.5,ang:o.inc??.62,hinge:incHinge(o.inc??.62)}]}),
 decline:o=>({b:()=>{const h=W(0,6.5,0);return{h,rot:RX(-(PI/2+.38)),leg:s=>({ankle:v(1.25*s,3.0,4.9),pole:v(0,1,.6),toe:v(.1*s,-.1,1),up:v(0,1,.1)})}},g:[{k:'bench',y:5.5,ang:-.38,hinge:.35,seat:3.4},{k:'roller',y:4.0,z:3.75,l:3.6,to:[0,5,2.2]}]}),
 flat:o=>({b:()=>({h:W(0,5.45,0),rot:RX(-PI/2),leg:benchLegs2(),neck:.1,spine:-.1}),g:[{k:'bench',y:4.5}]}),
 floor:o=>({b:()=>({h:W(0,1.05,0),rot:RX(-PI/2),leg:s=>({...foot(s,1.6,4.6,{toe:.1}),pole:v(.1*s,1,.3)}),neck:.1}),g:[{k:'mat',z:-2}]}),
 prone:o=>({b:()=>{const i=o.inc??.62;return{h:W(0,4.6,0),rot:RX(PI/2-i),neck:-.25,leg:s=>({...foot(s,1.7,-3.6,{heel:.55,toe:.1}),pole:v(.1*s,-.3,1)})}},g:[{k:'pad',y:4.6+sin(o.inc??.62)*3-1.25,z:cos(o.inc??.62)*3+.65,rx:-(o.inc??.62),d:8,w:2.4,pz:1}]}),
 proneflat:o=>({b:()=>prone(o.y||5.6),g:[{k:'bench',y:o.y||5.6,z:1.6,len:o.len||9.6}]}),
 kneel:o=>({b:()=>kneel(o),g:[{k:'mat',z:-1.5,l:8}]}),
 halfkneel:o=>({b:()=>({h:W(0,5.7,0),rot:RX(o.lean||.03),leg:s=>s>0?foot(1,1.5,4.0,{toe:.05}):kneeLeg(-1,0)}),g:[{k:'mat',z:-1,l:9}]}),
 floorsit:o=>({b:()=>({h:W(0,1.15,0),rot:RX(o.lean??0),leg:s=>o.bent?({...foot(s,1.3,5.6,{toe:.1}),pole:v(.1*s,1,.2)}):legFK(s,W(0,1.15,0),new Q(),{th:[.1,-.02,1],sh:[.04,-.02,1],toe:[.12,1,.12]})}),g:[{k:'mat',z:3}]}),
 rowseat:o=>({b:()=>({h:W(0,4.2,0),rot:RX(o.lean??.02),leg:s=>({ankle:v(1.5*s,3.1,8.5),pole:v(.15*s,1,0),toe:v(.1*s,.75,.6),up:v(0,.6,-.75)})}),g:[{k:'pad',y:2.85,z:0,d:3.4,w:3},{k:'plane',y:2.6,z:9.7,l:3,w:5,rx:-.9}]}),
 downseat:o=>({b:()=>({...seated(4.6,{lean:o.lean??-.12,w:1.6})}),g:[{k:'seat',y:4.6},{k:'roller',y:6.7,z:3.3,l:4,to:[0,4.4,2.0]}]}),
 sidelie:o=>({b:()=>({h:W(0,1.75,0),rot:RZ(PI/2).multiply(RY(0)),leg:s=>legFK(s,W(0,1.75,0),RZ(PI/2),{th:[-.1*0,-1,.3],sh:[0,-1,-.25]})}),g:[{k:'mat',z:0,l:6.5,w:18}]}),
 quad:o=>({b:()=>quadruped(),g:[{k:'mat',z:2.5,l:12}]}),
 onearm:o=>({b:()=>{const h=W(0,8.7,0);return{h,rot:RX(1.32),neck:-.45,leg:s=>s>0?foot(1,2.3,-1.2,{toe:.2}):({ankle:v(-1.1,4.75,-4.6),pole:v(0,-1,.6),toe:v(0,-.15,-1),up:v(0,1,-.1)})}},g:[{k:'bench',y:4.2,z:1.4,len:9.6}]}),
 preacher:o=>({b:()=>({...seated(4.4,{lean:.18,w:2.1})}),g:[{k:'seat',y:4.4},{k:'pad',y:7.85,z:3.55,rx:.68,w:4.6,d:3.6,t:.5,pz:.4}]})};
function kneeLeg(s,z=0,x=1.35){return{ankle:v(x*s,.72,z-DIM.T2),pole:v(0,0,1),toe:v(0,-.25,-1).normalize(),up:v(0,1,-.25).normalize()}}
const kneel=(o={})=>({h:W(0,.62+DIM.T1*cos(o.sit||0),-DIM.T1*sin(o.sit||0)),rot:RX(o.lean||0),leg:s=>kneeLeg(s),neck:o.neck||0,spine:o.spine||0});
const quadruped=(o={})=>{const h=W(0,5.3,0);return{h,rot:RX(PI/2-.02),neck:-.35,leg:s=>kneeLeg(s,.1),spine:o.spine||0}};
/* flat on a surface, palm down. Defaults go after ...o so an option passed as undefined can't wipe them. */
const palms=(x,z,y=.28,o={})=>({...o,W:s=>v(x*s,y,z),dw:o.dw||[-.05,-.12,1],ax:null,axw:o.axw||[-1,0,0],e:o.e||[.6,-.6,-.6],c:o.c??0});
/* ---- frames ----
   Every movement is a list of key frames [body, arms]; arms is one key for both sides or {L,R}. Reps run through
   the frames and back; alternating movements mirror the whole thing on every second rep. */
function mixB(A,B,p){if(p<=0)return A;if(p>=1)return B;const n=k=>lerp(A[k]||0,B[k]||0,p);return{h:A.h.clone().lerp(B.h,p),rot:A.rot.clone().slerp(B.rot,p),spine:n('spine'),twist:n('twist'),side:n('side'),neck:n('neck'),turn:n('turn'),tilt:n('tilt'),leg:s=>{const a=A.leg(s),b=B.leg(s),m=(x,y,z)=>x.clone().lerp(y||z,p);return{ankle:m(a.ankle,b.ankle),pole:m(a.pole,b.pole),toe:slerpV(a.toe,b.toe,p),up:slerpV(a.up||v(0,1,0),b.up||v(0,1,0),p)}}}}
const mx=a=>v(-a.x,a.y,a.z),flipB=B=>({...B,h:mx(B.h),rot:new Q(B.rot.x,-B.rot.y,-B.rot.z,B.rot.w),twist:-(B.twist||0),side:-(B.side||0),turn:-(B.turn||0),tilt:-(B.tilt||0),leg:s=>{const l=B.leg(-s);return{ankle:mx(l.ankle),pole:mx(l.pole),toe:mx(l.toe),up:l.up?mx(l.up):undefined}}});
const armK=(a,s)=>Array.isArray(a)?a:a.L||a.R?(s>0?a.L:a.R):a;
/* o: alt (mirror every second rep), t seconds per rep, hold, loop(ph)->{B,a}, view yaw, load 'up' when the effort is p falling */
function mv(frames,gear=[],o={}){return{frames,gear,...o}}
function at(M,p,flip,ph=0){let B,arm;if(M.loop){const r=M.loop(ph);B=r.B;arm=s=>mixArm(armK(r.a,s),armK(r.a,s),0)}else{const F=M.frames,n=F.length-1,i=n?Math.min(n-1,Math.floor(p*n)):0,t=n?p*n-i:0,X=F[i],Y=F[i+1]||X;B=mixB(X[0],Y[0],t);arm=s=>mixArm(armK(X[1],s),armK(Y[1],s),t)}
 if(flip){const a=arm;B=flipB(B);arm=s=>{const k=a(-s);if(!k.P)return k;const P=k.P;return{...k,P:(s,S,L)=>mx(P(-s,mx(S),q=>mx(L(q))))}}}
 if(M.rail!==undefined){const a=arm;arm=s=>{const k=a(s);if(M.railSide&&s!=M.railSide)return k;const j=k.P?k:{...asIk(k),e:k.u};return{...j,P:onRail(M.rail,j.P||handP(j))}}}return{B,arm}}
/* arms-only movement in a fixed body position */
function arms(post,keys,o={},gear=[]){const P=POST[post](o),B=P.b();const rest=o.rest||HOLD.side;return mv(keys.map((k,i)=>{const b=o.sway?{...B,...o.sway(i/(keys.length-1),B)}:B;return[b,o.one||o.alt?{L:k,R:o.hold2||rest}:k]}),[...(P.g||[]),...gear],{alt:o.alt,view:o.view,t:o.t})}
