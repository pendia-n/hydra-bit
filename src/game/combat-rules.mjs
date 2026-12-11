import {ranges,attackDistance,shieldCharges} from './balance.mjs';
export function safeZone(time, mode, elapsed, duration=180) {
 const progress=Math.max(0,Math.min(1,1-time/(mode==='versus'?600:duration)));
 return {x:Math.sin(elapsed*.07)*18*progress,z:Math.cos(elapsed*.05)*14*progress,radius:240-progress*(mode==='versus'?205:208)};
}
export function monsterTarget(aggro,player,npcs,position) {
 if(aggro)return player;
 let target=null,nearest=Infinity;
 for(const npc of npcs){if(!npc.userData.alive)continue;const d=Math.hypot(npc.position.x-position.x,npc.position.z-position.z);if(d<nearest){nearest=d;target=npc}}
 return target;
}
// Safety has priority: outside the boundary every escape vector makes inward progress.
export function npcDirection(position,zone,threat,wander,neighbors=[]){
 const dx=position.x-zone.x,dz=position.z-zone.z,d=Math.hypot(dx,dz)||.001,inward={x:-dx/d,z:-dz/d};
 const threats=(Array.isArray(threat)?threat:threat?[threat]:[]).filter(Boolean);
 let fx=0,fz=0;
 for(const t of threats){const x=position.x-t.x,z=position.z-t.z,l=Math.hypot(x,z)||.01;fx+=x/l/Math.max(1,l);fz+=z/l/Math.max(1,l)}
 for(const n of neighbors){const x=position.x-n.x,z=position.z-n.z,l=Math.hypot(x,z);if(l>.01&&l<3){fx+=x/l*(3-l)*.4;fz+=z/l*(3-l)*.4}}
 if(d>zone.radius-5){
  const side=Math.sign(fx*(-inward.z)+fz*inward.x)||Math.sign(Math.sin(wander))||1;
  // Avoid a blocker on the shortest inward route without circling away from safety.
  const obstructed=threats.some(t=>{const x=t.x-position.x,z=t.z-position.z,along=x*inward.x+z*inward.z;return along>0&&along<12&&Math.abs(x*inward.z-z*inward.x)<6});
  const tangent=obstructed?.7:0;
  return {x:inward.x-inward.z*side*tangent,z:inward.z+inward.x*side*tangent,speed:4.2,outside:d>zone.radius};
 }
 let x=threats.length?fx:Math.sin(wander)+fx,z=threats.length?fz:Math.cos(wander)+fz;
 const l=Math.hypot(x,z)||1,px=position.x+x/l*5,pz=position.z+z/l*5;
 if(Math.hypot(px-zone.x,pz-zone.z)>zone.radius-3){const tangent=Math.max(-.7,Math.min(.7,x*(-inward.z)+z*inward.x));x=inward.x-inward.z*tangent;z=inward.z+inward.x*tangent}
 return {x,z,speed:threats.length?4.2:1.4,outside:false};
}
export const attackDuration=1.1;
export const impactTime=.52;
export function hammerAngle(elapsed){
 if(elapsed<0||elapsed>attackDuration)return -.2;
 if(elapsed<.38)return -.2-elapsed/.38*2.15;
 if(elapsed<impactTime)return -2.35+(elapsed-.38)/(.52-.38)*3.2;
 return .85-(elapsed-impactTime)/(attackDuration-impactTime)*1.05;
}
export const bodyRadius={hydra:5.5,'three-headed lion':3.2,chimera:3.4,cyclops:2.6,Godzilla:4.3,storm:6,slap:3,burn:2.4};
export function attackPlan(type,distance,targetRadius=.55){
 const contact=(bodyRadius[type]||3)+targetRadius+.9;
 const kind=type==='chimera'?'fire':type==='Godzilla'?(distance<=attackDistance(type,'tail',targetRadius)?'tail':'beam'):type==='cyclops'?'hammer':type==='hydra'?'bite':'claw';
 const range=attackDistance(type,kind,targetRadius);
 const ranged=kind==='beam'||kind==='fire';
 return {kind,range,trigger:ranged?range:Math.min(range,contact+.4),stop:ranged?Math.max(contact,range-(kind==='beam'?8:3)):contact,cooldown:kind==='beam'?3.3:kind==='fire'||kind==='tail'?2.8:2.1};
}
export function attackEnvelope(elapsed){if(elapsed<.24||elapsed>1.1)return 0;return elapsed<.52?(elapsed-.24)/.28:Math.max(0,1-(elapsed-.52)/.58)}
// Positions are mutable {x,z}; the same solver runs in solo and ranked authority.
export function separateBodies(bodies){
 for(let pass=0;pass<6;pass++)for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
  const a=bodies[i],b=bodies[j],dx=b.position.x-a.position.x,dz=b.position.z-a.position.z,min=a.radius+b.radius+((a.large||b.large)? .9:.12),distanceSquared=dx*dx+dz*dz;
  if(distanceSquared>=min*min)continue;const distance=Math.sqrt(distanceSquared);const nx=distance>1e-6?dx/distance:Math.cos((i+j)*2.399),nz=distance>1e-6?dz/distance:Math.sin((i+j)*2.399),depth=min-distance+.001,weight=(a.weight||1)+(b.weight||1);
  a.position.x-=nx*depth*(a.weight||1)/weight;a.position.z-=nz*depth*(a.weight||1)/weight;
  b.position.x+=nx*depth*(b.weight||1)/weight;b.position.z+=nz*depth*(b.weight||1)/weight;
 }
}
export const shieldPower={copper:1,silver:2,gold:3};
export function shieldTier(type){return type.endsWith('gold')?'gold':type.endsWith('silver')?'silver':'copper'}
export function equipNextShield(queue,npc){if(!queue.length||npc.shieldHits>0)return null;const tier=queue.shift();npc.defense=shieldPower[tier];npc.shieldTier=tier;npc.shieldHits=shieldCharges[tier];return tier}

// Helpers pursue their target to physical contact; they have no shooting cap.
export function helperContact(kind,type){return (bodyRadius[kind]||3)+(bodyRadius[type]||3)+.9}
export function helperPursuitSpeed(speed=0){return Math.max(14,(speed||0)+7)}
export function helperCanStrike(helper,target){return Math.hypot(helper.position.x-target.position.x,helper.position.z-target.position.z)<=helperContact(helper.kind,target.type)+1.05}

export function helperPursuitStep(position,target,kind,targetType,targetSpeed,blockers,dt){
 const dx=target.x-position.x,dz=target.z-position.z,distance=Math.hypot(dx,dz),stop=helperContact(kind,targetType);if(distance<=stop)return {x:0,z:0};
 const nx=dx/distance,nz=dz/distance,px=-nz,pz=nx;let steer=0;
 for(const body of blockers){const bx=body.position.x-position.x,bz=body.position.z-position.z,along=bx*nx+bz*nz,across=bx*px+bz*pz,clearance=(bodyRadius[kind]||3)+body.radius+1.2;
  if(along>-.5&&along<clearance+8&&Math.abs(across)<clearance+1)steer+=(across>0?-1:1)*(1.5+2*(1-Math.max(0,along)/(clearance+8)));
 }
 steer=Math.max(-3,Math.min(3,steer));const x=nx+px*steer,z=nz+pz*steer,norm=Math.hypot(x,z),step=Math.min(helperPursuitSpeed(targetSpeed)*dt,distance-stop);return {x:x/norm*step,z:z/norm*step};
}
