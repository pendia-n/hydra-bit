export function safeZone(time, mode, elapsed) {
 const progress=Math.max(0,Math.min(1,1-time/(mode==='versus'?600:180)));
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
