import {resolveWorldBodies} from './world-solids.mjs';
import * as T from 'three';
import {bodyRadius,separateBodies,attackEnvelope,hammerAngle} from './combat-rules.mjs';
const colors={gold:'#e9bf49',silver:'#c5d5df',copper:'#b97a4e'};
export function installCombatVisuals(World){
 const p=World.prototype;
 p.resolveActorContacts=function(){
  const bodies=[{position:this.player.position,radius:.55,weight:1}];
  for(const n of this.npcs)if(n.userData.alive)bodies.push({position:n.position,radius:.45,weight:1});
  for(const m of this.monsters)if(m.userData.alive)bodies.push({position:m.position,radius:bodyRadius[m.userData.type]||3,weight:.12,large:true});
  for(const h of this.myths)if(h.life>0)bodies.push({position:h.group.position,radius:bodyRadius[h.kind]||3,weight:.12,large:true});
  for(let pass=0;pass<3;pass++){separateBodies(bodies);resolveWorldBodies(bodies,this.obstacles)}
  for(const n of this.npcs)if(n.userData.wornShield&&!n.userData.shieldTier)this.wearShield(n,null);
  this.camera.position.x=this.player.position.x;this.camera.position.z=this.player.position.z;
  for(const n of [...this.npcs,...this.monsters])if(n.userData.alive)n.position.y=this.height(n.position.x,n.position.z);
 };
 p.wearShield=function(n,tier){
  if(!tier){const old=n.userData.shieldMesh;if(old){n.remove(old);old.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})}n.userData.shieldMesh=null;n.userData.wornShield=null;return;}
  if(!tier||n.userData.wornShield===tier)return;
  const old=n.userData.shieldMesh;if(old){n.remove(old);old.traverse(o=>{o.geometry?.dispose();if(o.material)o.material.dispose()})}
  const g=new T.Group(),face=new T.Shape();face.moveTo(-.27,.28);face.lineTo(.27,.28);face.lineTo(.23,-.13);face.quadraticCurveTo(0,-.43,-.23,-.13);face.closePath();
  const metal=new T.MeshStandardMaterial({color:colors[tier],metalness:.65,roughness:.35});const plate=new T.Mesh(new T.ExtrudeGeometry(face,{depth:.07,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.02,bevelThickness:.02}),metal);g.add(plate);
  const boss=new T.Mesh(new T.SphereGeometry(.09,12,8),new T.MeshStandardMaterial({color:'#fff1c1',metalness:.7,roughness:.3}));boss.scale.z=.5;boss.position.set(0,.01,.095);g.add(boss);
  const strap=new T.Mesh(new T.BoxGeometry(.045,.65,.025),new T.MeshStandardMaterial({color:'#463629'}));strap.rotation.z=.55;strap.position.z=-.08;g.add(strap);
  g.position.set(0,1.08,.23);n.add(g);n.userData.shieldMesh=g;n.userData.wornShield=tier;
 };
 p.animateCreatureStrike=function(m){
  const u=m.userData,w=attackEnvelope(u.strike?.elapsed??-1);
  if(u.heads)for(const h of u.heads){h.head.position.y=h.homeY+Math.sin(u.phase+h.phase)*.15-w*(h.homeY-2.1);h.head.position.z=h.homeZ+w*8;
   if(h.neck?.geometry){const attr=h.neck.geometry.attributes.position,base=h.neck.userData.rest||(h.neck.userData.rest=attr.array.slice());for(let i=0;i<attr.count;i++){const t=Math.max(0,Math.min(1,(base[i*3+1]-2.2)/(h.homeY-2.2)));attr.setXYZ(i,base[i*3],base[i*3+1]-w*(h.homeY-2.1)*t,base[i*3+2]+w*8*t)}attr.needsUpdate=true;h.neck.geometry.computeBoundingSphere()}}
  if(u.hammer){u.hammer.rotation.x=hammerAngle(u.strike?.elapsed??-1);u.hammer.position.y=2.6-w*1.35;u.hammer.position.z=.6+w*2.7}
  if(u.claws)for(const c of u.claws){const rest=c.userData.rest||(c.userData.rest=c.position.clone());c.rotation.x=-w*1.9;c.position.y=rest.y+w*.9;c.position.z=rest.z+w*3.8}
  if(u.tail){u.tail.rotation.y=w*Math.PI;u.tail.scale.z=1+w*.6;}
  if(u.jaws)for(const jaw of u.jaws)jaw.rotation.x=w*.7;
 };
}
