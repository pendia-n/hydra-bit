import {helperNames} from './helper-models.js';
import {roundStats,monsterStats} from './balance.mjs';
export function installAuthoritativeVersus(World){
 const p=World.prototype,damage=p.damageMonster,end=p.endGame,originalSnapshot=p.serverInputSnapshot;
 p.serverInputSnapshot=function(){return {...originalSnapshot.call(this),actions:(this.pendingActions||[]).slice(0,20),touchMove:this.touchMove,autoRun:!!this.autoRun}};
 p.acknowledgeActions=function(actions=[]){const ids=new Set(actions.map(a=>a.id));this.pendingActions=(this.pendingActions||[]).filter(a=>!ids.has(a.id))};
 p.damageMonster=function(m,amount,source='player'){if(this.mode==='versus'){if(source==='player')m.userData.aggro=true;return}damage.call(this,m,amount,source)};
 p.endGame=function(won){if(this.mode==='versus')return;end.call(this,won)};
 p.applyServerState=function(s){
  if(!this.serverActors){this.clearActors();this.serverActors=new Map();this.serverNpcs=new Map();this.serverPickups=new Map();this.serverHelpers=new Map();this.player.position.set(s.player.x,0,s.player.z)}
  this.player.position.x+=(s.player.x-this.player.position.x)*.35;this.player.position.z+=(s.player.z-this.player.position.z)*.35;
  this.balance=roundStats(s.difficulty||50);this.maxHp=s.player.maxHp||this.balance.playerHp;this.hp=s.player.hp;this.time=Math.max(0,600-s.elapsed);this.kills=s.kills;this.npcDeaths=s.lost;this.npcDeathLimit=s.deathLimit||this.balance.deathLimit;this.ammoCounts=[...s.ammo];this.potions=s.potions;this.shieldQueue=[...(s.shieldQueue||Array(s.shields).fill('copper'))];this.shields=this.shieldQueue.length;this.summonReady=s.ready;
  for(const n of s.npcs){let avatar=this.serverNpcs.get(n.id);if(!avatar){avatar=this.spawnNpc(n.x,n.z);this.serverNpcs.set(n.id,avatar)}Object.assign(avatar.userData,{hp:n.hp,maxHp:n.maxHp||this.balance.npcHp,alive:n.hp>0,defense:n.defense,shieldTier:n.shieldTier,shieldHits:n.shieldHits});avatar.position.set(n.x,this.height(n.x,n.z),n.z);this.wearShield?.(avatar,n.shieldTier);if(n.hp>0)this.scene.add(avatar);else this.scene.remove(avatar)}
  const methods={hydra:'spawnHydra','three-headed lion':'spawnLion',chimera:'spawnChimera',cyclops:'spawnCyclops',Godzilla:'spawnGodzilla'};
  for(const e of s.enemies){let model=this.serverActors.get(e.id);if(!model){this[methods[e.type]](e.x,0,e.z);model=this.monsters.at(-1);this.serverActors.set(e.id,model)}Object.assign(model.userData,{hp:e.hp,maxHp:monsterStats(e.type,this.balance.level).hp,defense:e.defense,speed:monsterStats(e.type,this.balance.level).speed,alive:e.hp>0,aggro:e.aggro});model.position.set(e.x,this.height(e.x,e.z),e.z);model.userData.strike=e.strike?{...e.strike,target:e.strike.player?this.player:this.serverNpcs.get(e.strike.target)}:null;if(e.hp>0)this.scene.add(model);else this.scene.remove(model)}
  for(const q of s.pickups){let model=this.serverPickups.get(q.id);if(!model){this.spawnPickup(q.type,q.x,q.z);model=this.pickups.at(-1);this.serverPickups.set(q.id,model)}model.userData.alive=q.alive;if(q.alive)this.scene.add(model);else this.scene.remove(model)}
  const activePickupIds=new Set(s.pickups.map(q=>q.id));for(const [id,q] of this.serverPickups)if(!activePickupIds.has(id)){this.scene.remove(q);q.userData.alive=false;this.serverPickups.delete(id);this.pickups=this.pickups.filter(p=>p!==q)}
  for(const h of s.helpers){let helper=this.serverHelpers.get(h.id);if(!helper){const method={storm:'spawnDragon',slap:'spawnSphinx',burn:'spawnGiant'}[h.kind];const group=this[method](h.x,0,h.z);helper={group,kind:h.kind,life:h.life,cd:0,target:null,serverDriven:true,phase:0};this.report({notice:helperNames[h.kind]+' summoned · 72 seconds'});this.serverHelpers.set(h.id,helper);this.myths.push(helper)}helper.life=h.life;helper.attackTime=h.attackTime??2;helper.target=this.serverActors.get(h.target)||null;const strike=s.elapsed-(h.attackTime??2);if(helper.target&&h.attackTime<1.1&&strike>(helper.lastStrike??-Infinity)+.6){helper.lastStrike=strike;this.attackFx(h.kind,helper.target.position)}helper.group.position.set(h.x,this.height(h.x,h.z),h.z)}
  const alive=new Set(s.helpers.map(h=>h.id));for(const [id,h] of this.serverHelpers)if(!alive.has(id)){this.retireHelper?.(h.group);h.life=0;this.serverHelpers.delete(id)}
  this.resolveActorContacts?.();this.report();
 };
}
