import * as T from 'three';
export const bindings={KeyZ:'auto',KeyQ:'turn',KeyE:'fallback',KeyR:'dash',KeyF:'jump',KeyM:'myth',KeyJ:'magic',KeyI:'gun',KeyK:'bow',KeyP:'potion',KeyO:'shield'};
export function installReliableControls(World){
 const p=World.prototype,start=p.start,dispose=p.dispose;
 p.command=function(action){
  if(this.dead||this.paused)return;
  if(this.mode==='versus'&&['dash','fallback','myth','potion','shield'].includes(action)){if(action==='myth'&&(!this.summonReady||(this.pendingActions||[]).some(a=>a.type==='myth')))return;(this.pendingActions||=[]).push({id:crypto.randomUUID(),type:action});if(action==='myth')this.report({notice:'Summoning… waiting for match confirmation'});}
  if(action==='turn')this.yaw+=Math.PI;
  if(action==='jump')this.jump();
  if(action==='auto'){this.autoRun=!this.autoRun;this.report()}
  if((action==='dash'||action==='fallback')&&!this.moveCooldown){this.burstDirection=action==='dash'?1:-1;this.burstTime=.25;this.moveCooldown=.85}
  if(['gun','bow','magic'].includes(action)){this.setWeapon({gun:0,bow:1,magic:2}[action]);this.fire()}
  if(action==='myth'&&this.mode!=='versus')this.summon();
  if(action==='potion'&&this.mode!=='versus')this.gift('potion');
  if(action==='shield'&&this.mode!=='versus')this.gift('shield');
 };
 const move=p.updatePlayer;
 p.updatePlayer=function(dt){move.call(this,dt);for(const [key,weapon] of [['KeyI',0],['KeyK',1],['KeyJ',2]])if(this.keys.has(key)&&!this.paused){if(this.weapon!==weapon)this.setWeapon(weapon);this.fire();break}};
 p.start=function(mode){
  start.call(this,mode);this.autoRun=false;
  window.removeEventListener('keydown',this.keyDown);
  this.keyDown=e=>{
   if(/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName))return;
   if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space',...Object.keys(bindings)].includes(e.code))e.preventDefault();
   this.keys.add(e.code);if(!e.repeat&&bindings[e.code])this.command(bindings[e.code]);
  };
  window.addEventListener('keydown',this.keyDown);
  this.blurControls=()=>{this.keys.clear();this.touchMove={x:0,y:0}};
  window.addEventListener('blur',this.blurControls);
  if(!this.zoneRing){
   this.zoneRing=new T.LineLoop(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(128*3),3)),new T.LineBasicMaterial({color:'#7befe6',transparent:true,opacity:.9,depthTest:false}));
   this.zoneRing.renderOrder=10;this.scene.add(this.zoneRing);
  }
 };
 p.installArenaShading=function(ground){
  this.arenaZone={value:new T.Vector3(0,0,240)};
  ground.material.onBeforeCompile=shader=>{shader.uniforms.arenaZone=this.arenaZone;shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vArenaPosition;').replace('#include <begin_vertex>','#include <begin_vertex>\nvArenaPosition=(modelMatrix*vec4(position,1.0)).xyz;');shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vArenaPosition;uniform vec3 arenaZone;').replace('#include <color_fragment>','#include <color_fragment>\nfloat storm=smoothstep(arenaZone.z-3.0,arenaZone.z+8.0,length(vArenaPosition.xz-arenaZone.xy));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.17,0.21,0.27),storm*0.8);')};
 };
 p.updateZoneVisual=function(zone){
  this.arenaZone?.value.set(zone.x,zone.z,zone.radius);
  if(!this.zoneRing)return;
  const p=this.zoneRing.geometry.attributes.position;for(let i=0;i<128;i++){const a=i/128*Math.PI*2,x=zone.x+Math.cos(a)*zone.radius,z=zone.z+Math.sin(a)*zone.radius;p.setXYZ(i,x,this.height(x,z)+.5,z)}p.needsUpdate=true;this.zoneRing.geometry.computeBoundingSphere();
 };
 p.dispose=function(){window.removeEventListener('blur',this.blurControls);dispose.call(this)};
}
