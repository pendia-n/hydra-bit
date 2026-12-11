import {ranges,attackDistance,shieldCharges} from './balance.mjs';
export function safeZone(time, mode, elapsed, duration=180) {
 const progress=Math.max(0,Math.min(1,1-time/(mode==='versus'?600:duration)));
 return {x:Math.sin(elapsed*.07)*18*progress,z:Math.cos(elapsed*.05)*14*progress,radius:(mode==='versus'?90:100)-progress*(mode==='versus'?55:68)};
}
export function monsterTarget(aggro,player,npcs,position) {
 if(aggro)return player;
 let target=null,nearest=Infinity;
 for(const npc of npcs){if(!npc.userData.alive)continue;const d=Math.hypot(npc.position.x-position.x,npc.position.z-position.z);if(d<nearest){nearest=d;target=npc}}
 return target;
}
export function npcDirection(position,zone,threat,wander){
 const dx=position.x-zone.x,dz=position.z-zone.z,d=Math.hypot(dx,dz);
 if(d>zone.radius-5)return {x:-dx,z:-dz,speed:4.2,outside:d>zone.radius};
 let x=Math.sin(wander),z=Math.cos(wander),speed=1.4;
 if(threat){x=position.x-threat.x;z=position.z-threat.z;speed=4.2}
 const n=Math.hypot(x,z)||1;
 // Project predicted escape back into the safe interior.
 const px=position.x+x/n*5,pz=position.z+z/n*5;
 if(Math.hypot(px-zone.x,pz-zone.z)>zone.radius-3){x=zone.x-position.x;z=zone.z-position.z}
 return {x,z,speed,outside:false};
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
