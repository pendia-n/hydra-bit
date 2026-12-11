import * as T from 'three';
const sphere=new T.SphereGeometry(1,24,16),detailSphere=new T.SphereGeometry(1,10,6),cone=new T.ConeGeometry(1,1,10),box=new T.BoxGeometry(1,1,1),cylinder=new T.CylinderGeometry(1,1,1,12);
const materials=new Map();
const fireTime={value:0};
const fireMaterial=new T.MeshBasicMaterial({color:'#ff9c21',transparent:true,opacity:.8,depthWrite:false,blending:T.NormalBlending});
fireMaterial.onBeforeCompile=shader=>{shader.uniforms.fireTime=fireTime;shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float fireTime;varying float vFlame;').replace('#include <begin_vertex>','#include <begin_vertex>\nvFlame=position.y+0.5;transformed.x+=sin(fireTime*5.0+position.y*7.0)*0.14*vFlame;transformed.z+=cos(fireTime*4.0+position.y*9.0)*0.1*vFlame;');shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vFlame;uniform float fireTime;').replace('#include <color_fragment>','#include <color_fragment>\nfloat flicker=0.8+0.2*sin(fireTime*9.0+vFlame*13.0);diffuseColor.rgb=mix(vec3(1.0,0.12,0.005),vec3(1.0,0.9,0.35),vFlame);diffuseColor.a*=flicker*(1.0-vFlame*0.65);')};
const material=(color,glow=false,metal=false)=>{const key=color+glow+metal;if(!materials.has(key))materials.set(key,new T.MeshStandardMaterial({color,roughness:metal?.3:.7,metalness:metal?.65:0,emissive:glow?color:'#000000',emissiveIntensity:glow?1.5:0}));return materials.get(key)};
function part(parent,geo,color,pos,scale,options={}){const m=new T.Mesh(geo,material(color,options.glow,options.metal));m.position.set(...pos);m.scale.set(...scale);m.castShadow=!options.glow;parent.add(m);return m}
const ell=(p,c,pos,scale,o)=>part(p,sphere,c,pos,scale,o);
function curve(parent,points,r,color){const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));const m=new T.Mesh(new T.TubeGeometry(path,48,r,10,false),material(color));m.castShadow=true;parent.add(m);return m}
function instances(parent,geometry,color,items,glow=false){const mesh=new T.InstancedMesh(geometry===sphere?detailSphere:geometry,glow?fireMaterial:material(color,glow),items.length),o=new T.Object3D();items.forEach((v,i)=>{o.position.set(...v.p);o.scale.set(...v.s);o.rotation.set(...(v.r||[0,0,0]));o.updateMatrix();mesh.setMatrixAt(i,o.matrix)});mesh.instanceMatrix.needsUpdate=true;parent.add(mesh);return mesh}
function label(root,name,y){if(typeof document==='undefined')return;const c=document.createElement('canvas');c.width=256;c.height=64;const ctx=c.getContext('2d');ctx.fillStyle='#132827dd';ctx.fillRect(10,4,236,52);ctx.fillStyle='#e7f7e6';ctx.font='bold 34px sans-serif';ctx.textAlign='center';ctx.fillText(name,128,43);const sprite=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),depthTest:false,transparent:true}));sprite.position.set(0,y,0);sprite.scale.set(3.2,.8,1);root.add(sprite)}
export const helperNames={storm:'dragon',slap:'daemon',burn:'giant'};
export function buildHelper(kind){const g=new T.Group();g.userData={role:'helper',ally:true,kind,displayName:helperNames[kind]};
 if(kind==='storm')buildDragon(g);else if(kind==='slap')buildDaemon(g);else buildGiant(g);
 label(g,g.userData.displayName,kind==='burn'?8.5:kind==='slap'?6.5:7);return g;
}
function buildDragon(g){
 const blue='#467f9f',light='#9ec6cc',navy='#284f71',ivory='#d7cfb5';
 const points=Array.from({length:42},(_,i)=>{const t=i/41;return [Math.sin(t*7.5)*2.1,3.8+Math.sin(t*7)*1.25,4-t*18]});
 const body=curve(g,points,.62,blue);g.userData.serpent=body;
 const scales=[],belly=[],spines=[];
 for(let i=0;i<42;i++){const t=i/41,p=points[i],size=.62*(1-t*.65);for(let j=0;j<7;j++){const a=j/7*Math.PI*2;scales.push({p:[p[0]+Math.cos(a)*size,p[1]+Math.sin(a)*size,p[2]],s:[.16,.065,.26],r:[a,0,a]})}belly.push({p:[p[0],p[1]-.52,p[2]],s:[.46,.06,.18]});spines.push({p:[p[0],p[1]+.75,p[2]],s:[.12,.6,.18],r:[-.4,0,0]})}
 instances(g,sphere,light,scales);instances(g,box,ivory,belly);instances(g,cone,navy,spines);
 const head=new T.Group();head.position.set(...points[0]);g.add(head);g.userData.head=head;
 ell(head,blue,[0,.2,.6],[.7,.58,1.05]);ell(head,light,[0,-.05,1.45],[.49,.29,.85]);ell(head,navy,[0,-.27,1.3],[.47,.1,.76]);
 for(const side of [-1,1]){
  ell(head,light,[side*.43,.48,.85],[.29,.15,.4]);ell(head,'#b4efff',[side*.5,.34,1.08],[.14,.11,.08],{glow:true});ell(head,navy,[side*.27,.05,2],[.09,.05,.06]);
  curve(head,[[side*.45,.55,.15],[side*.75,1.5,-.35],[side*1.1,2,-.8],[side*.95,2.4,-1]],.085,ivory);
  curve(head,[[side*.78,1.5,-.35],[side*1.35,1.9,-.35],[side*1.55,2.3,-.55]],.06,ivory);
  curve(head,[[side*.38,-.1,1.8],[side*1.1,.05,2.6],[side*2,.4,2.4],[side*2.7,.8,2]],.025,ivory);
  curve(head,[[side*.45,.35,0],[side*.95,.5,-.7],[side*1.3,.25,-1.2]],.11,navy);
 }
 const mane=[];for(let i=0;i<26;i++){const a=i/26*Math.PI*2;mane.push({p:[Math.cos(a)*.67,.2+Math.sin(a)*.52,-.1-(i%3)*.17],s:[.12,.8,.18],r:[-.7,0,-a]})}instances(head,cone,navy,mane);
 for(const index of [8,25])for(const side of [-1,1]){const p=points[index];curve(g,[[p[0]+side*.3,p[1]-.25,p[2]],[p[0]+side*1.15,p[1]-.6,p[2]+.3],[p[0]+side*1.65,p[1]-1.2,p[2]+1]],.14,blue);for(let j=0;j<3;j++)curve(g,[[p[0]+side*1.6,p[1]-1.2,p[2]+1],[p[0]+side*(1.9+j*.13),p[1]-1.4,p[2]+1.2+j*.25]],.045,ivory)}
 curve(g,[[...points.at(-1)],[1.7,4.2,-16],[2.5,4.8,-18]],.14,navy);
 g.userData.hover=1;
}
function buildDaemon(g){
 const fur='#d4d7ce',shadow='#616c75',hair='#293b4e',gold='#c6a567';
 const rearRig=new T.Group();rearRig.position.set(0,0,-1.4);g.add(rearRig);g.userData.rearRig=rearRig;
 ell(rearRig,fur,[0,1.65,1.2],[1.05,.78,2.2]);ell(rearRig,shadow,[0,1.95,.1],[.85,.44,1.05]);ell(rearRig,fur,[0,2.1,2.7],[.78,1,.85]);
 const face=new T.Group();face.position.set(0,3.55,3.1);rearRig.add(face);ell(face,'#a8b4bc',[0,0,0],[.44,.64,.4]);ell(face,'#b7bfc4',[0,-.36,.1],[.29,.2,.25]);
 part(face,cone,'#bcc2c4',[0,-.03,.4],[.085,.25,.13]).rotation.x=.45;
 for(const side of [-1,1]){ell(face,'#d7faff',[side*.18,.12,.35],[.13,.052,.04],{glow:true});ell(face,hair,[side*.38,-.45,-.08],[.19,1.2,.32]);curve(face,[[side*.3,.4,0],[side*.9,.6,0],[side*1.45,.95,-.2]],.075,gold);}
 ell(face,hair,[0,.5,-.08],[.5,.23,.43]);part(face,box,gold,[0,.34,.31],[.82,.065,.08],{metal:true});ell(face,'#60d7e5',[0,.36,.38],[.09,.12,.04],{glow:true});
 const strands=[];for(let i=0;i<20;i++){const a=i/20*Math.PI*2;strands.push({p:[Math.sin(a)*.47,-.6,Math.cos(a)*.27-.13],s:[.045,1.15,.06],r:[0,0,Math.sin(a)*.13]})}instances(face,sphere,hair,strands);
 const collar=part(rearRig,cylinder,gold,[0,2.55,2.7],[.64,.18,.64],{metal:true});collar.rotation.x=.2;
 const arms=[];
 for(const side of [-1,1])for(const front of [false,true]){const parent=front?rearRig:g,leg=new T.Group();leg.position.set(side*.78,front?1.9:1.55,front?2.8:-2.3);parent.add(leg);ell(leg,fur,[0,-.5,0],[.23,.7,.25]);ell(leg,fur,[0,-1.25,.25],[.33,.25,.52]);part(leg,cylinder,gold,[0,-.96,0],[.27,.15,.29],{metal:true});for(let j=0;j<4;j++)ell(leg,shadow,[(j-1.5)*.12,-1.35,.61],[.06,.08,.19]);if(front)arms.push(leg)}
 g.userData.frontArms=arms;
 curve(g,[[0,1.5,-2.8],[.8,1.35,-4.2],[2,1.6,-4.7],[2.6,2.4,-4.1]],.14,fur);ell(g,hair,[2.6,2.4,-4.1],[.24,.32,.4]);
 const wings=[];
 for(const side of [-1,1]){const wing=new T.Group();wing.position.set(side*.7,2.2,.8);rearRig.add(wing);const feathers=[];for(let row=0;row<3;row++)for(let j=0;j<14;j++){const t=j/13;feathers.push({p:[side*(.35+t*3.7),.4+t*1.45-row*.24,-t*.7-row*.45],s:[.16,.2,1.05+row*.2],r:[.15,side*(.45+t*.45),side*(-.15-t*.22)]})}instances(wing,sphere,hair,feathers);curve(wing,[[0,0,0],[side*1.6,1.1,-.2],[side*4,1.8,-1]],.12,shadow);wings.push(wing)}
 g.userData.wings=wings;
}
function buildGiant(g){
 const basalt='#302b2a',ridge='#51403a',lava='#ff6c14',hot='#ffe49c';
 ell(g,basalt,[0,3.8,0],[1.4,1.7,.78]);ell(g,ridge,[0,4.65,.3],[1.5,.65,.62]);ell(g,basalt,[0,2.4,0],[.85,.5,.65]);
 for(const side of [-1,1]){
  ell(g,ridge,[side*.65,1.4,0],[.47,1.1,.45]);ell(g,basalt,[side*.67,.35,.3],[.5,.32,.8]);
  ell(g,ridge,[side*1.35,4.8,0],[.58,.65,.65]);
  for(let i=0;i<3;i++)ell(g,ridge,[side*.48,3.2+i*.43,.64],[.38,.22,.21]);
 }
 const head=ell(g,basalt,[0,6.1,.15],[.65,.86,.61]);ell(g,ridge,[0,5.76,.46],[.36,.27,.25]);part(g,cone,ridge,[0,6.02,.76],[.13,.3,.23]).rotation.x=.35;
 for(const side of [-1,1]){ell(g,hot,[side*.23,6.25,.67],[.17,.07,.07],{glow:true});ell(g,ridge,[side*.3,6.44,.55],[.29,.13,.16]);}
 ell(g,'#120d0b',[0,5.86,.68],[.28,.08,.06]);
 const flames=[];for(let i=0;i<66;i++){const a=i*2.399,r=.35+(i%5)*.1;flames.push({p:[Math.cos(a)*r,6.45+(i%5)*.23,Math.min(.1,Math.sin(a)*.58)-.12],s:[.1,.7+(i%4)*.1,.12],r:[Math.cos(a)*.3,0,-Math.sin(a)*.5]})}g.userData.flameMesh=instances(g,cone,lava,flames,true);const beard=[];for(let i=0;i<14;i++)beard.push({p:[(i-6.5)*.07,5.52,.52],s:[.05,.5,.08],r:[0,0,(i-6.5)*.06]});instances(g,cone,lava,beard,true);
 const cracks=[];for(let i=0;i<54;i++){const a=i*2.399;cracks.push({p:[Math.cos(a)*(i%2?.85:1.25),2.7+i%9*.27,Math.sin(a)*.7],s:[.035,.13,.025],r:[0,0,a]})}instances(g,box,lava,cracks,true);
 const arm=new T.Group();arm.position.set(1.55,4.7,0);g.add(arm);ell(arm,ridge,[.25,-.6,0],[.35,.85,.39]);ell(arm,basalt,[.38,-1.4,.15],[.4,.42,.42]);
 const sword=new T.Group();sword.position.set(.4,-1.45,.2);arm.add(sword);part(sword,cylinder,'#282421',[0,.15,0],[.12,.85,.12]);part(sword,box,'#b97837',[0,.65,0],[1.25,.15,.24],{metal:true});part(sword,box,lava,[0,2.6,0],[.45,3.8,.17],{glow:true});part(sword,box,hot,[0,2.6,-.1],[.13,3.8,.06],{glow:true});part(sword,cone,hot,[0,4.65,0],[.24,.7,.1],{glow:true});
 const swordFire=[];for(let i=0;i<22;i++)swordFire.push({p:[Math.sin(i*2.4)*.28,.9+i*.16,0],s:[.12,.6,.12],r:[0,0,Math.sin(i)*.45]});instances(sword,cone,lava,swordFire,true);
 const other=new T.Group();other.position.set(-1.6,4.6,0);g.add(other);ell(other,ridge,[-.12,-.7,0],[.36,.9,.42]);ell(other,basalt,[-.2,-1.45,.15],[.38,.38,.38]);
 g.userData.swordArm=arm;g.userData.sword=sword;g.userData.idleArm=other;
}
export function poseHelper(helper){fireTime.value=typeof performance!=='undefined'?performance.now()/1000:helper.phase||0;const g=helper.group,u=g.userData,t=helper.attackTime??2,w=t<.18||t>1.1?0:t<.52?(t-.18)/.34:Math.max(0,1-(t-.52)/.58),phase=helper.phase||0;
 if(helper.kind==='slap'&&u.rearRig){u.rearRig.rotation.x=-w*.8;for(const arm of u.frontArms||[]){arm.rotation.x=-w*1.5;arm.rotation.z=arm.position.x>0?-w*.3:w*.3}}
 if(helper.kind==='burn'&&u.swordArm){u.swordArm.rotation.x=w*2.15;u.swordArm.rotation.z=-w*.12;u.swordArm.rotation.y=-w*.15;u.swordArm.position.y=4.7-w*.8;u.idleArm.rotation.x=-w*.45;u.flameMesh.scale.y=1+Math.sin(phase*8)*.04}
 if(helper.kind==='storm'){g.rotation.x=Math.sin(phase*1.7)*.035;if(u.head)u.head.rotation.x=-w*.2}
}
export function installHelperModels(World){const p=World.prototype;p.retireHelper=function(g){this.scene.remove(g);g.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry&&![sphere,detailSphere,cone,box,cylinder].includes(o.geometry))o.geometry.dispose();if(o.isSprite){o.material.map?.dispose();o.material.dispose()}})};for(const [method,kind] of [['spawnDragon','storm'],['spawnSphinx','slap'],['spawnGiant','burn']])p[method]=function(x,y,z){const g=buildHelper(kind);g.position.set(x,this.height(x,z),z);this.scene.add(g);return g};p.poseHelper=poseHelper;}
