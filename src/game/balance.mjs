// Design ranges use a fixed 10 reference pixels per world metre, independent of viewport.
export const RANGE_SCALE=10;
export const ranges=Object.freeze({gun:500/RANGE_SCALE,arrow:230/RANGE_SCALE,magic:950/RANGE_SCALE,tail:200/RANGE_SCALE,beam:950/RANGE_SCALE,bite:260/RANGE_SCALE,fire:200/RANGE_SCALE,claw:40/RANGE_SCALE,hammer:120/RANGE_SCALE});
export const progress=round=>Math.max(0,Math.min(1,((Number(round)||1)-1)/99));
export const lerpStat=(a,b,round)=>a+(b-a)*progress(round);
const profiles={Godzilla:[700,7000,80,800,3.3],hydra:[440,4400,100,1000,4],cyclops:[300,3000,50,500,3.7],chimera:[210,2100,35,350,4.8],'three-headed lion':[130,1300,15,150,5.5]};
export function monsterStats(type,round){const [a,b,c,d,speed]=profiles[type]||profiles.hydra;return {hp:lerpStat(a,b,round),defense:lerpStat(c,d,round),speed:speed*lerpStat(1,1.5,round)}}
export function roundStats(round){const npcCount=Math.round(lerpStat(100,50,round)),allowedDeaths=Math.floor(npcCount*lerpStat(.95,.5,round)+1e-8);return {level:Math.max(1,Math.min(100,round)),playerHp:Math.round(lerpStat(1000,100000,round)),npcHp:Math.round(lerpStat(2000,3300,round)),npcCount,allowedDeaths,deathLimit:allowedDeaths+1,duration:lerpStat(180,300,round),npcSpeed:lerpStat(1,1.35,round),weaponDamage:[lerpStat(160,700,round),lerpStat(100,380,round),lerpStat(210,670,round)]}}
const attacks={tail:[110,1000],beam:[230,2300],bite:[110,1000],hammer:[80,800],fire:[60,600],claw:[30,300]};
export function attackDamage(kind,round){return lerpStat(...(attacks[kind]||attacks.claw),round)}
export const armoredDamage=(attack,defense=0)=>attack*500/(500+Math.max(0,defense));
export const shieldCharges={gold:25,silver:19,copper:12};
export function shieldAbsorption(tier,round){return lerpStat(...({gold:[100,1000],silver:[50,500],copper:[20,200]}[tier]||[0,0]),round)}
export function shieldedDamage(npc,attack,round){if(!npc.shieldTier||!(npc.shieldHits>0))return attack;const damage=Math.max(0,attack-shieldAbsorption(npc.shieldTier,round));if(--npc.shieldHits===0){npc.shieldTier=null;npc.defense=0}return damage}
export function attackDistance(type,kind,targetRadius=.55){return (type==='hydra'?5.5:type==='Godzilla'?4.3:type==='cyclops'?2.6:type==='chimera'?3.4:3.2)+targetRadius+ranges[kind]}
