export const supplyTypes=['bullets','arrows','shield_copper','bullets','arrows','shield_silver','bullets','shield_gold','potion','bandage'];
export const supplyAmount={bullets:30,arrows:14};
// Concentrate replenishment near the player, inside the current safe area.
export function supplyPosition(player,zone,random=Math.random){const a=random()*Math.PI*2,r=5+random()*11;let x=player.x+Math.cos(a)*r,z=player.z+Math.sin(a)*r;const dx=x-zone.x,dz=z-zone.z,d=Math.hypot(dx,dz),limit=Math.max(2,zone.radius-4);if(d>limit){x=zone.x+dx/d*limit;z=zone.z+dz/d*limit}return {x,z}}
