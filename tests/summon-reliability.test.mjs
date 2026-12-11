import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installGameplay} from '../src/game/gameplay.js';
import {createMatch,stepMatch} from '../server/versus-simulation.mjs';
class Fixture {} installGameplay(Fixture);
test('failed helper construction retains earned solo quota',()=>{const w=new Fixture();Object.assign(w,{summonReady:true,dead:false,summonsUsed:0,killWindow:[1,2],player:{position:{x:0,z:0}},myths:[],report:()=>{},spawnDragon:()=>{throw Error('build')},spawnSphinx:()=>{throw Error('build')},spawnGiant:()=>{throw Error('build')}});try{w.summon()}catch{}assert.equal(w.summonReady,true);assert.equal(w.summonsUsed,0)});
test('ranked summon waits for authority quota instead of dropping the input',()=>{const s=createMatch(0,()=>0);const action={id:'00000000-0000-0000-0000-000000000022',type:'myth'};stepMatch(s,{actions:[action]},0);assert.ok(!s.seen.includes(action.id));s.ready=true;stepMatch(s,{actions:[action]},0);assert.equal(s.helpers.length,1);stepMatch(s,{actions:[action]},0);assert.equal(s.helpers.length,1)});
