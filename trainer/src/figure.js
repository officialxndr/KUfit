/* ---- shared figure: one mesh, one skeleton, every muscle group addressable ---- */
const V=THREE.Vector3,Q=THREE.Quaternion,v=(x,y,z)=>new V(x,y,z),lerp=(a,b,t)=>a+(b-a)*t,css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim(),lin=h=>new THREE.Color(h).convertSRGBToLinear();
const MAN=JSON.parse(document.getElementById('human-meta').textContent);
async function unpack(){const b=atob(document.getElementById('human-data').textContent.trim()),u=new Uint8Array(b.length);for(let i=0;i<u.length;i++)u[i]=b.charCodeAt(i);return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()}
function tex(id){return mk(id)}function mk(id){const t=new THREE.Texture(document.getElementById(id));t.flipY=true;t.anisotropy=8;t.needsUpdate=true;return t}
let GEO=null;const NM=MAN.names.length;
function geos(buf){GEO={};for(const[n,e]of Object.entries(MAN.m)){const g=new THREE.BufferGeometry(),ps=new Int16Array(buf,e.pos,e.v*3),p=new Float32Array(e.v*3);for(let i=0;i<p.length;i++)p[i]=ps[i]/2500;
 g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setIndex(new THREE.BufferAttribute(e.big?new Uint32Array(buf,e.tri,e.t*3):new Uint16Array(buf,e.tri,e.t*3),1));g.setAttribute('skinIndex',new THREE.BufferAttribute(new Uint8Array(buf,e.ix,e.v*4),4));g.setAttribute('skinWeight',new THREE.BufferAttribute(new Uint8Array(buf,e.wt,e.v*4),4,true));
 const by=(o,l=e.v)=>o===undefined?new Uint8Array(e.v):new Uint8Array(buf,o,l);g.setAttribute('aCov',new THREE.BufferAttribute(by(e.cov),1,true));g.setAttribute('aBeard',new THREE.BufferAttribute(by(e.beard),1,true));g.computeVertexNormals();if(e.uv!==undefined)g.setAttribute('aUv',new THREE.BufferAttribute(new Float32Array(buf,e.uv,e.v*2),2));GEO[n]={g,mus:e.mus===undefined?null:new Uint8Array(buf,e.mus,e.v*NM),v:e.v}}}
const LOOK={natural:{skin:0xb08260,shorts:0x24252b,tank:0x34363e,upper:0xd9dbe0,sole:0xffffff,hair:0x2a1f1a,eye:0xd9d6d2},mono:{skin:0x8f8f98,shorts:0x26272d,tank:0x3a3b43,upper:0xc9cad0,sole:0xf4f4f6,hair:0x1c1c20,eye:0xd4d4d8}};
/* The flat look: solid colors and one hard-edged shadow, from every angle. `paint` may repaint the base
   color `b` first; `edge` is where the shadow starts (null = none). */
const flat=(m,paint='',edge='.12')=>{m.extensions={derivatives:true};m.customProgramCacheKey=()=>'flat'+paint+edge;m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <dithering_fragment>','vec3 b=diffuse;'+paint+(edge==null?'':'{vec3 nn=normalize(vNormal)*(gl_FrontFacing?1.:-1.);float d=dot(nn,normalize(vec3(-.5,.62,.5))),w=fwidth(d)+.01,th='+edge+';b*=mix(.6,1.,smoothstep(th-w,th+w,d));}')+'gl_FragColor=vec4(pow(b,vec3(1./2.2)),diffuseColor.a);')};return m};
/* crisp-edged muscles: hi = working, lo = helping */
const EDGE='float eh=fwidth(vHi)+.01,el=fwidth(vLo)+.01,hi=smoothstep(.55-eh,.55+eh,vHi)*uHi,lo=smoothstep(.55-el,.55+el,vLo)*uLo*(1.-hi);';
/* brows, lash lines and mouth are drawn on, measured from the eyes */
const FACE={skin:EDGE+`if(vR.z>.75&&vR.y>8.6&&vR.y<10.4){vec2 e=vec2(abs(vR.x)-uE[0].x,vR.y-uE[0].y);float aa=fwidth(vR.y)+fwidth(e.x)*.5;vec3 ink=vec3(.022,.013,.01);
 float yb=.178+.03*(1.-pow((e.x-.05)/.24,2.)),tk=mix(.042,.016,smoothstep(-.16,.25,e.x)),br=(1.-smoothstep(tk-aa,tk+aa,abs(e.y-yb)))*smoothstep(-.2-aa,-.2+aa,e.x)*(1.-smoothstep(.24-aa,.24+aa,e.x));
 float le=length(vec2(e.x/.155,e.y/.066)),aw=fwidth(le),ls=smoothstep(.8-aw,.8+aw,le)*(1.-smoothstep(1.3-aw,1.3+aw,le))*step(.004,e.y);
 float ym=9.035-.018*cos(vR.x*9.),q=abs(vR.x)/.25,up=.045*(1.-q*q)*(1.-.22*exp(-pow(vR.x/.045,2.))),dn=.07*(1.-q*q),lp=(1.-smoothstep(up-aa,up+aa,vR.y-ym))*smoothstep(-dn-aa,-dn+aa,vR.y-ym)*step(q,1.);
 b=mix(b,b*vec3(.8,.56,.55),lp);b=mix(b,ink*2.,(1.-smoothstep(.009,.009+aa,abs(vR.y-ym)))*step(q,1.02));b=mix(b,ink,max(br,ls));}
 b=mix(b,mix(vec3(dot(b,vec3(.33))),uAcc,.45),lo);b=mix(b,uAcc,hi);`,
 eye:'{vec3 ec=vR.x>0.?uE[0]:uE[1];float r=length(vR.xy-ec.xy-vec2(0.,.004)),w=fwidth(r);b=mix(vec3(.72),mix(vec3(.012),vec3(.075,.045,.028),smoothstep(.04-w,.04+w,r)),1.-smoothstep(.08-w,.08+w,r));}'};
class Human{
 constructor(scene){this.u={uAcc:{value:lin('#5b95ff')},uHi:{value:0},uLo:{value:0},uTank:{value:0},uHair:{value:tex('hair-img')},uE:{value:MAN.eyes.map(e=>v(...e))},uER:{value:MAN.eyeR}};this.g=new THREE.Group();scene.add(this.g);
  this.rest={};this.par={};MAN.bones.forEach(b=>{this.rest[b.n]=v(...b.h);this.par[b.n]=b.p});
  this.bones=MAN.order.map(n=>{const b=new THREE.Bone();this.g.add(b);return b});this.sk=new THREE.Skeleton(this.bones,MAN.order.map(n=>new THREE.Matrix4().makeTranslation(-this.rest[n].x,-this.rest[n].y,-this.rest[n].z)));
  this.X={};this.R={};this.err={};this.lerr={};this.mesh={};
  for(const[n,o]of Object.entries(GEO)){const g=new THREE.BufferGeometry();for(const k in o.g.attributes)g.setAttribute(k,o.g.attributes[k]);g.setIndex(o.g.index);for(const k of['aHi','aLo'])g.setAttribute(k,new THREE.BufferAttribute(new Uint8Array(o.v),1,true));
   const fab=n=='shorts'||n=='tank',m=flat(new THREE.MeshStandardMaterial({skinning:true,side:n=='hair'||fab||n=='upper'?THREE.DoubleSide:THREE.FrontSide}),FACE[n]||'',n=='skin'?'mix(.12,-.12,step(8.3,vR.y))':n=='eye'?null:'.12'),sh=m.onBeforeCompile;
   m.onBeforeCompile=s=>{sh(s);Object.assign(s.uniforms,this.u);s.vertexShader=(n=='hair'?'attribute vec2 aUv;varying vec2 vH;\n':'')+'attribute float aHi,aLo,aCov,aBeard;varying float vHi,vLo,vCov,vBe;varying vec3 vR;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvR=position;vHi=aHi;vLo=aLo;vCov=aCov;vBe=aBeard;'+(n=='hair'?'vH=aUv;':''));
    s.fragmentShader=(n=='hair'?'uniform sampler2D uHair;varying vec2 vH;\n':'')+'uniform vec3 uAcc;uniform float uHi,uLo,uTank,uER;uniform vec3 uE[2];varying float vHi,vLo,vCov,vBe;varying vec3 vR;\n'+s.fragmentShader.replace('#include <color_fragment>',n=='skin'?'if((uTank>.5&&vCov>.93)||vBe<.5)discard;':n=='hair'?'if(vH.x>-.5){vec2 h=fract(vH);h.y=h.y*.5;if(texture2D(uHair,h).r<.2)discard;}else if(vH.x>-1.5&&vBe<.473)discard;':'')};
   m.extensions={derivatives:true};m.customProgramCacheKey=()=>n;const q=new THREE.SkinnedMesh(g,m);q.bind(this.sk,new THREE.Matrix4());q.frustumCulled=false;this.g.add(q);this.mesh[n]=q;if(fab){q.renderOrder=1;Object.assign(m,{stencilWrite:true,stencilRef:1,stencilFunc:THREE.AlwaysStencilFunc,stencilZPass:THREE.ReplaceStencilOp})}}
  this.xray();
  this.look('natural');this.tank(true);
  /* rest frames for hands */
  this.H={};for(const S of['.L','.R']){const r=this.rest,d=r['finger3-1'+S].clone().sub(r['wrist'+S]).normalize(),s=r['finger2-1'+S].clone().sub(r['finger5-1'+S]);s.addScaledVector(d,-s.dot(d)).normalize();const p=d.clone().cross(s),tip=r['finger3-3'+S].clone().sub(r['finger3-1'+S]).normalize(),sg=Math.sign(tip.dot(p))||1;p.multiplyScalar(sg);this.H[S]={d,s,p,sg,c:r['wrist'+S].clone().lerp(r['finger3-1'+S],.86).addScaledVector(p,.3)}}
 }
 /* muscles through clothes: fabric marks the stencil, then the body underneath is drawn again on those
    pixels only, pulled toward the camera past the fabric. The depth pass first keeps near limbs in front of far ones. */
 xray(){const st={skinning:true,stencilWrite:true,stencilRef:1,stencilFunc:THREE.EqualStencilFunc},pull='#include <project_vertex>\n{vec4 q=projectionMatrix*(mvPosition+vec4(0.,0.,1.6,0.));gl_Position.z=q.z/q.w*gl_Position.w;}';
  const d=new THREE.MeshBasicMaterial({...st,colorWrite:false}),m=flat(new THREE.MeshStandardMaterial({...st,transparent:true,depthWrite:false}),'b=uAcc;','.12'),sh=m.onBeforeCompile;
  d.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <project_vertex>',pull)};d.customProgramCacheKey=()=>'xd';
  m.onBeforeCompile=s=>{sh(s);Object.assign(s.uniforms,this.u);s.vertexShader='attribute float aHi,aLo;varying float vHi,vLo;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvHi=aHi;vLo=aLo;').replace('#include <project_vertex>',pull);
   s.fragmentShader='uniform vec3 uAcc;uniform float uHi,uLo;varying float vHi,vLo;\n'+s.fragmentShader.replace('#include <color_fragment>',EDGE+'if(hi+lo<.01)discard;diffuseColor=vec4(uAcc,hi+lo*.5);')};m.customProgramCacheKey=()=>'xm';
  [d,m].forEach((a,i)=>{const q=new THREE.SkinnedMesh(this.mesh.skin.geometry,a);q.bind(this.sk,new THREE.Matrix4());q.frustumCulled=false;q.renderOrder=2+i;this.g.add(q)})}
 look(k){const c=LOOK[k];for(const n in this.mesh)this.mesh[n].material.color.copy(lin(c[n]))}
 tank(on){this.mesh.tank.visible=on;this.u.uTank.value=on?1:0}
 /* highlight(['chest'],['triceps']) - any of MAN.names */
 highlight(hi,lo=[]){for(const n of['skin','shorts','tank'])for(const[k,l]of[['aHi',hi],['aLo',lo]]){const a=this.mesh[n].geometry.attributes[k],o=GEO[n],A=a.array;A.fill(0);for(const m of l){const j=MAN.names.indexOf(m)*o.v;for(let i=0;i<o.v;i++)if(o.mus[j+i]>A[i])A[i]=o.mus[j+i]}a.needsUpdate=true}}
 /* where a closed fist actually is, after solving */
 grip(s){const S=s>0?'.L':'.R';return this.H[S].c.clone().sub(this.rest['wrist'+S]).applyQuaternion(this.R['wrist'+S]).add(this.X['wrist'+S])}
 gripAxis(s){const S=s>0?'.L':'.R';return this.H[S].s.clone().applyQuaternion(this.R['wrist'+S])}
 at(n,p){this.X[n]=this.X[p].clone().add(this.rest[n].clone().sub(this.rest[p]).applyQuaternion(this.R[p]));return this.X[n]}
 basis(a,b){const y=a.clone().normalize(),x=b.clone().addScaledVector(y,-b.dot(y)).normalize(),z=x.clone().cross(y);return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,y,z))}
 map(a0,b0,a,b){return this.basis(a,b).multiply(this.basis(a0,b0).invert())}
 limb(A,B,C,tgt,pole,parR,restPole){const r=this.rest,a=r[A],b=r[B],c=r[C],u0=b.clone().sub(a),f0=c.clone().sub(b),L1=u0.length(),L2=f0.length(),S=this.X[A],D=tgt.clone().sub(S),l=Math.min(D.length(),(L1+L2)*.9985);D.normalize();const pp=pole.clone().addScaledVector(D,-pole.dot(D)).normalize(),x=(L1*L1-L2*L2+l*l)/(2*l),h=Math.sqrt(Math.max(0,L1*L1-x*x)),E=S.clone().addScaledVector(D,x).addScaledVector(pp,h),W=S.clone().addScaledVector(D,l),u=E.clone().sub(S).normalize(),f=W.clone().sub(E).normalize(),n=D.clone().cross(pp).negate();
  const n0=restPole?u0.clone().cross(restPole).negate():u0.clone().cross(f0),Ru=this.map(u0,n0,u,n),Rf=this.map(f0,n0,f,n),sw=new Q().setFromUnitVectors(u0.clone().normalize().applyQuaternion(parR),u).multiply(parR);return{E,W,Ru,Rf,sw,f0:f0.normalize()}}
 twist(q,ax){const d=q.x*ax.x+q.y*ax.y+q.z*ax.z,t=new Q(ax.x*d,ax.y*d,ax.z*d,q.w);return t.length()<1e-5?new Q():t.normalize()}
 pose(P){const X=this.X,R=this.R,r=this.rest,E=(x,y=0,z=0)=>new Q().setFromEuler(new THREE.Euler(x,y,z,'YXZ')),I=new Q();
  X.root=P.root.clone();R.root=P.rot.clone();let p='root';const sp=P.spine||0;for(const b of['spine05','spine04','spine03','spine02','spine01']){this.at(b,p);R[b]=R[p].clone().multiply(E(sp/5,(P.twist||0)/5,(P.side||0)/5));p=b}
  for(const b of['neck01','neck02','neck03','head']){this.at(b,p);R[b]=R[p].clone().multiply(E((P.neck||0)/4,(P.turn||0)/4,(P.tilt||0)/4));p=b}
  for(const S of['.L','.R']){const s=S=='.L'?1:-1,m=a=>a.clone(),cv=P.clav?P.clav(s):{};
   this.at('clavicle'+S,'spine01');R['clavicle'+S]=R.spine01.clone().multiply(E(0,-(cv.f||0)*s,(cv.up||0)*s));const cl=R['clavicle'+S];this.at('shoulder01'+S,'clavicle'+S);R['shoulder01'+S]=cl;this.at('upperarm01'+S,'shoulder01'+S);const arm=P.arm(s,X['upperarm01'+S],R.spine01),leg=P.leg(s);
   const H=this.H[S],d=m(arm.dir).normalize(),g=m(arm.axis);g.addScaledVector(d,-g.dot(d)).normalize();const Rh=this.map(H.d,H.s,d,g),W=arm.wrist?arm.wrist.clone():m(arm.grip).sub(H.c.clone().sub(r['wrist'+S]).applyQuaternion(Rh)),k=this.limb('upperarm01'+S,'lowerarm01'+S,'wrist'+S,W,m(arm.pole),cl);
   this.err[S]=k.W.distanceTo(W);R['shoulder01'+S]=cl.clone().slerp(k.sw,.3);R['upperarm01'+S]=k.sw.clone().slerp(k.Ru,.45);R['upperarm02'+S]=k.Ru;X['upperarm02'+S]=X['upperarm01'+S].clone().lerp(k.E,r['upperarm02'+S].clone().sub(r['upperarm01'+S]).length()/r['lowerarm01'+S].clone().sub(r['upperarm01'+S]).length());
   const tw=this.twist(k.Rf.clone().invert().multiply(Rh),k.f0),par=a=>k.Rf.clone().multiply(I.clone().slerp(tw,a));X['lowerarm01'+S]=k.E;R['lowerarm01'+S]=par(.25);X['lowerarm02'+S]=k.E.clone().lerp(k.W,r['lowerarm02'+S].clone().sub(r['lowerarm01'+S]).length()/r['wrist'+S].clone().sub(r['lowerarm01'+S]).length());R['lowerarm02'+S]=par(.7);X['wrist'+S]=k.W;R['wrist'+S]=Rh;
   for(let f=1;f<6;f++){let q='wrist'+S;for(let j=1;j<4;j++){const b=`finger${f}-${j}${S}`,nx=j<3?r[`finger${f}-${j+1}${S}`]:null,e0=nx?nx.clone().sub(r[b]).normalize():r[b].clone().sub(r[`finger${f}-${j-1}${S}`]).normalize(),to=f==1?H.p.clone().multiplyScalar(.9).addScaledVector(H.s,-.55):H.p,ax=e0.clone().cross(to).normalize(),c=(f==1?[.35,.45,.55]:[.95,1.35,.75])[j-1]*(arm.curl??1);this.at(b,q);R[b]=R[q].clone().multiply(new Q().setFromAxisAngle(ax,c));q=b}}
   this.at('upperleg01'+S,'root');const K=this.limb('upperleg01'+S,'lowerleg01'+S,'foot'+S,m(leg.ankle),m(leg.pole),R.root,v(0,0,1));this.lerr[S]=K.W.distanceTo(leg.ankle);R['upperleg01'+S]=K.sw.clone().slerp(K.Ru,.5);R['upperleg02'+S]=K.Ru;X['upperleg02'+S]=X['upperleg01'+S].clone().lerp(K.E,r['upperleg02'+S].clone().sub(r['upperleg01'+S]).length()/r['lowerleg01'+S].clone().sub(r['upperleg01'+S]).length());
   X['lowerleg01'+S]=K.E;R['lowerleg01'+S]=K.Rf;X['lowerleg02'+S]=K.E.clone().lerp(K.W,.5);R['lowerleg02'+S]=K.Rf;X['foot'+S]=K.W;R['foot'+S]=this.map(v(.02*s,0,1),v(0,1,0),leg.toe,leg.up||v(0,1,0));this.at('toe'+S,'foot'+S);R['toe'+S]=R['foot'+S]}
  MAN.order.forEach((n,i)=>{const b=this.bones[i];b.position.copy(X[n]);b.quaternion.copy(R[n])})}
}
