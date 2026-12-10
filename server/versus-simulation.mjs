import {safeZone,npcDirection,monsterTarget,impactTime,attackDuration} from '../src/game/combat-rules.mjs';
const d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),hpByType={hydra:420,'three-headed lion':120,chimera:120,cyclops:150,Godzilla:250};
const speeds={hydra:4,'three-headed lion':5.5,chimera:4.8,cyclops:3.7,Godzilla:3.3},damage={hydra:17,'three-headed lion':12,chimera:15,cyclops:19,Godzilla:24};
export function createMatch(now){
 return {version:1,started:now,elapsed:0,player:{x:0,z:20,hp:100,yaw:0,pitch:0},ammo:[30,10,2],potions:0,shields:2,kills:0,lost:0,outT:0,fireCd:0,moveCd:0,burst:0,burstDir:1,iframes:0,summons:0,ready:false,killTimes:[],seen:[],wave:0,
 npcs:Array.from({length:50},(_,i)=>{const a=i*2.399,r=15+i%10*2;return{id:i,x:Math.cos(a)*r,z:Math.sin(a)*r,hp:100,defense:0,dir:a,outT:0}}),
 enemies:Object.keys(hpByType).map((type,i)=>({id:i,type,x:Math.cos(i*1.25)*45,z:Math.sin(i*1.25)*45,hp:hpByType[type],aggro:false,cd:2,phase:0,strike:null})),
 pickups:Array.from({length:36},(_,i)=>({id:i,type:['potion','bandage','bullets','arrows','shield_gold','shield_silver'][i%6],x:Math.cos(i*2.4)*(8+i%8*5),z:Math.sin(i*2.4)*(8+i%8*5),alive:true})),helpers:[],projectiles:[],rivals:Array.from({length:6},(_,i)=>({name:['NORTH WATCH','BASIN CREW','RIDGE TEAM','LAKE GUARD','ASH PATROL','FOREST LINE'][i],saved:25+(i*7%23),kills:8+(i*5%17)}))};
}
function harmEnemy(s,e,amount,player){if(!e||e.hp<=0)return;e.hp-=amount*(1-(e.type==='hydra'?.25:e.type==='Godzilla'?.35:.1));if(player){e.aggro=true;if(e.strike&&!e.strike.player)e.strike=null}if(e.hp<=0){s.kills++;s.killTimes.push(s.elapsed);s.killTimes=s.killTimes.filter(t=>s.elapsed-t<60);if(s.killTimes.length>=7&&s.summons<3)s.ready=true;if(s.kills%5===0)s.ammo[2]++}}
export function stepMatch(s,input,seconds){
 const actions=(input.actions||[]).filter(a=>a&&typeof a.id==='string'&&/^[a-f0-9-]{36}$/i.test(a.id)&&!s.seen.includes(a.id)).slice(0,20);
 for(const a of actions){s.seen.push(a.id);s.seen=s.seen.slice(-512);
  if(a.type==='dash'||a.type==='fallback'){if(s.moveCd<=0){s.burst=.25;s.burstDir=a.type==='dash'?1:-1;s.moveCd=.85}}
  if(a.type==='potion'||a.type==='shield'){const n=s.npcs.filter(n=>n.hp>0&&d(n,s.player)<3.4&&(a.type==='potion'?n.hp<100:n.defense<3)).sort((a,b)=>a.hp-b.hp)[0];if(n&&a.type==='potion'&&s.potions){n.hp=Math.min(100,n.hp+50);s.potions--}if(n&&a.type==='shield'&&s.shields){n.defense++;s.shields--}}
  if(a.type==='myth'&&s.ready){s.ready=false;s.summons++;s.killTimes=[];s.helpers.push({id:a.id,kind:['storm','slap','burn'][Math.floor(Math.random()*3)],x:s.player.x+3,z:s.player.z-5,life:72,cd:0,target:null})}
 }
 s.player.yaw=Number.isFinite(input.yaw)?input.yaw:s.player.yaw;s.player.pitch=Number.isFinite(input.pitch)?Math.max(-1.25,Math.min(1.25,input.pitch)):s.player.pitch;
 for(const id of (input.shotIds||[]).slice(0,3)){
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id)||s.seen.includes(id))continue;
  s.seen.push(id);const weapon=Number.isInteger(input.weapon)?Math.max(0,Math.min(2,input.weapon)):0;
  if(s.fireCd>0||s.ammo[weapon]<=0)continue;s.ammo[weapon]--;s.fireCd=[.15,.28,.85][weapon];
  const dir={x:-Math.sin(s.player.yaw),z:-Math.cos(s.player.yaw)};let target=null,nearest=weapon===2?55:140;
  for(const enemy of s.enemies){if(enemy.hp<=0)continue;const x=enemy.x-s.player.x,z=enemy.z-s.player.z,along=x*dir.x+z*dir.z,across=Math.abs(x*dir.z-z*dir.x);if(along>0&&along<nearest&&across<(weapon===2?6.5:2.5)){target=enemy;nearest=along}}
  if(target)s.projectiles.push({enemy:target.id,life:weapon===2?0:nearest/(weapon===1?62:75),damage:[50,68,140][weapon]});
 }
 let remaining=Math.min(2,Math.max(0,seconds));while(remaining>0&&s.player.hp>0&&s.lost<20&&s.elapsed<600){const dt=Math.min(.025,remaining);remaining-=dt;s.elapsed+=dt;s.fireCd=Math.max(0,s.fireCd-dt);s.moveCd=Math.max(0,s.moveCd-dt);s.iframes=Math.max(0,s.iframes-dt);
  const keys=input.keys||[];let f=(keys.includes('KeyW')||keys.includes('ArrowUp')?1:0)-(keys.includes('KeyS')||keys.includes('ArrowDown')?1:0),side=(keys.includes('KeyD')||keys.includes('ArrowRight')?1:0)-(keys.includes('KeyA')||keys.includes('ArrowLeft')?1:0);
  if(input.touchMove){f+=Math.max(-1,Math.min(1,Number(input.touchMove.y)||0));side+=Math.max(-1,Math.min(1,Number(input.touchMove.x)||0))}if(input.autoRun&&!f&&!side)f=1;let speed=8.2;if(s.burst>0){s.burst-=dt;f=s.burstDir;speed=19}const norm=Math.max(1,Math.hypot(f,side)),yaw=s.player.yaw;
  s.player.x=Math.max(-170,Math.min(170,s.player.x+(Math.cos(yaw)*side-Math.sin(yaw)*f)/norm*speed*dt));s.player.z=Math.max(-170,Math.min(170,s.player.z+(-Math.cos(yaw)*f-Math.sin(yaw)*side)/norm*speed*dt));
  const zone=safeZone(600-s.elapsed,'versus',s.elapsed);s.zone=zone;if(d(s.player,zone)>zone.radius){s.outT+=dt;if(s.outT>=10){s.player.hp=Math.max(0,s.player.hp-18);s.outT=0}}else s.outT=0;
  for(const q of s.pickups)if(q.alive&&d(q,s.player)<1.8){q.alive=false;if(q.type==='potion')s.potions++;if(q.type==='bandage')s.player.hp=Math.min(100,s.player.hp+30);if(q.type==='bullets')s.ammo[0]+=8;if(q.type==='arrows')s.ammo[1]+=3;if(q.type.startsWith('shield'))s.shields++}
  for(const n of s.npcs){if(n.hp<=0)continue;let threat=null,nearest=18;for(const e of s.enemies)if(e.hp>0&&d(n,e)<nearest){nearest=d(n,e);threat=e}const v=npcDirection(n,zone,threat,n.dir),length=Math.hypot(v.x,v.z)||1;n.x+=v.x/length*v.speed*dt;n.z+=v.z/length*v.speed*dt;if(v.outside){n.outT+=dt;if(n.outT>=20){n.hp-=5;n.outT=0;if(n.hp<=0)s.lost++}}else n.outT=0}
  for(const e of s.enemies){if(e.hp<=0)continue;e.cd-=dt;e.phase+=dt;const proxy=s.npcs.map(n=>({position:n,userData:{alive:n.hp>0},npc:n}));const chosen=monsterTarget(e.aggro,{position:s.player,player:true},proxy,e);if(!chosen)continue;const target=chosen.player?s.player:chosen.npc,isPlayer=!!chosen.player,distance=d(e,target);if(distance>2.4&&!e.strike){e.x+=(target.x-e.x)/distance*speeds[e.type]*.81*dt;e.z+=(target.z-e.z)/distance*speeds[e.type]*.81*dt}if(distance<5.5&&e.cd<=0&&!e.strike){e.cd=2.1;e.strike={elapsed:0,player:isPlayer,target:isPlayer?null:target.id,hit:false}}
   if(e.strike){const a=e.strike;a.elapsed+=dt;const victim=a.player?s.player:s.npcs.find(n=>n.id===a.target);if(!a.hit&&a.elapsed>=impactTime){a.hit=true;if(victim&&victim.hp>0&&d(e,victim)<6.5){if(a.player&&s.iframes<=0){s.player.hp=Math.max(0,s.player.hp-damage[e.type]*.725);s.iframes=.7}else if(!a.player){victim.hp-=damage[e.type]*1.1*(1-.18*victim.defense);if(victim.hp<=0)s.lost++}}}if(a.elapsed>=attackDuration)e.strike=null}
  }
  for(const p of s.projectiles){p.life-=dt;if(p.life<=0&&!p.hit){p.hit=true;harmEnemy(s,s.enemies.find(e=>e.id===p.enemy),p.damage,true)}}s.projectiles=s.projectiles.filter(p=>!p.hit);
  for(const h of s.helpers){h.life-=dt;h.cd-=dt;if(h.life<=0)continue;let target=s.enemies.find(e=>e.id===h.target&&e.hp>0);if(!target){target=s.enemies.filter(e=>e.hp>0).sort((a,b)=>d(a,h)-d(b,h))[0];h.target=target?.id}if(target){const distance=d(h,target);if(distance>3){h.x+=(target.x-h.x)/distance*9.5*dt;h.z+=(target.z-h.z)/distance*9.5*dt}if(distance<5.5&&h.cd<=0){h.cd=.8;harmEnemy(s,target,45,false)}}}s.helpers=s.helpers.filter(h=>h.life>0);
  s.wave+=dt;if(s.wave>=6){s.wave=0;if(s.enemies.filter(e=>e.hp>0).length<16){const id=s.enemies.length,type=Object.keys(hpByType)[id%5],angle=id*2.4;s.enemies.push({id,type,x:zone.x+Math.cos(angle)*(zone.radius*.55+25),z:zone.z+Math.sin(angle)*(zone.radius*.55+25),hp:hpByType[type],aggro:false,cd:2,phase:0,strike:null})}}
 }
 s.ended=s.player.hp<=0||s.lost>=20||s.elapsed>=600;return s;
}
export function matchResult(s){const player={name:'FIELD PLAYER',eliminated:s.player.hp<=0||s.lost>=20,saved:s.npcs.filter(n=>n.hp>0).length,kills:s.kills};const standings=[player,...s.rivals].sort((a,b)=>Number(!!a.eliminated)-Number(!!b.eliminated)||b.saved-a.saved||b.kills-a.kills).map(r=>({...r,score:r.saved*1000+r.kills}));return {ok:true,ended:true,rank:standings.findIndex(r=>r.name==='FIELD PLAYER')+1,score:player.saved*1000+player.kills,standings}}
export function publicMatch(s){return {player:s.player,elapsed:s.elapsed,ammo:s.ammo,potions:s.potions,shields:s.shields,kills:s.kills,lost:s.lost,ready:s.ready,npcs:s.npcs,enemies:s.enemies,helpers:s.helpers,pickups:s.pickups};}
