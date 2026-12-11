import {soloMilestones,rewardAmount,rewardDay} from '../src/game/rewards.mjs';
import {roundStats} from '../src/game/balance.mjs';
import {createMatch,stepMatch,matchResult,publicMatch} from './versus-simulation.mjs';
const json = (body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const HUB='https://balagan.live', GAME='hydra-bit', SESSION='__Host-balagan', PENDING='__Host-balagan-handoff'
const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)))
const cookie=(request,name)=>request.headers.get('Cookie')?.split(/;\s*/).find(x=>x.startsWith(name+'='))?.slice(name.length+1)
const redirect=(url,cookies=[])=>{const h=new Headers({Location:url,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});for(const c of cookies)h.append('Set-Cookie',c);return new Response(null,{status:303,headers:h})}
const safePath=value=>typeof value==='string'&&value.startsWith('/')&&!value.startsWith('//')&&!/[\\\x00-\x1f\x7f]/.test(value)?new URL(value,'https://game.invalid').pathname+new URL(value,'https://game.invalid').search+new URL(value,'https://game.invalid').hash:'/';
async function auth(request,env){
 const url=new URL(request.url);if(request.method!=='GET')return null
 if(url.pathname==='/auth/start'){
  const verifier=random(32),state=random(16),challenge=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))))
  const query=new URLSearchParams({game:GAME,challenge,state});const next=safePath(url.searchParams.get('next'))
  return redirect(HUB+'/api/authorize?'+query,[PENDING+'='+encodeURIComponent(JSON.stringify({verifier,state,next}))+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=900'])
 }
 if(url.pathname!=='/auth/callback')return null
 let pending;try{pending=JSON.parse(decodeURIComponent(cookie(request,PENDING)||'null'))}catch{pending=null}
 const code=url.searchParams.get('code');if(!pending||!code||pending.state!==url.searchParams.get('state'))return new Response('Sign-in expired. Return to Hydra Bit and sign in again.',{status:400})
 const exchange=await env.BALAGAN.fetch(new Request(HUB+'/api/exchange',{method:'POST',headers:{'X-Balagan-Game':GAME,'X-Balagan-Code':code,'X-Balagan-Proof':pending.verifier}}))
 if(!exchange.ok)return new Response('Sign-in expired. Return to Hydra Bit and sign in again.',{status:401})
 const data=await exchange.json();if(typeof data.token!=='string'||!Number.isSafeInteger(data.expiresAt))return new Response('Could not verify sign-in.',{status:502})
 const age=Math.max(0,Math.min(data.expiresAt-Math.floor(Date.now()/1000),77*86400));if(!age)return new Response('Sign-in expired.',{status:401})
 return redirect(safePath(pending.next),[PENDING+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0',SESSION+'='+data.token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age])
}
async function gameUser(request,env){const token=cookie(request,SESSION);if(!token)return null;const res=await env.BALAGAN.fetch(new Request(HUB+'/api/session',{headers:{'X-Balagan-Game':GAME,Authorization:'Bearer '+token}}));return res.ok?res.json():null}
const wallet=(env,path,data)=>env.BALAGAN_WALLET.fetch(new Request('https://wallet.internal/'+path.replace(/^\/+/, ''),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}))

async function sessionRpc(env,body){
 const objectId=env.SOLO_SESSIONS.idFromName('hydra-solo-cap');
 for(let attempt=0;attempt<2;attempt++){try{const stub=env.SOLO_SESSIONS.get(objectId);return await stub.fetch('https://sessions/'+body.action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})}catch{if(attempt)return json({ok:false,error:'Session connection interrupted. Retry shortly.',retryable:true},503)}}
}
export class SoloSessionRegistry {
  constructor(state) {
    this.state=state
    this.ready=state.blockConcurrencyWhile(async()=>{
      state.storage.sql.exec('CREATE TABLE IF NOT EXISTS active_solo (id TEXT PRIMARY KEY, touched INTEGER NOT NULL, started INTEGER NOT NULL DEFAULT 0, awarded INTEGER NOT NULL DEFAULT 0)')
      try{state.storage.sql.exec('ALTER TABLE active_solo ADD COLUMN started INTEGER NOT NULL DEFAULT 0')}catch{}
      try{state.storage.sql.exec('ALTER TABLE active_solo ADD COLUMN awarded INTEGER NOT NULL DEFAULT 0')}catch{}
      try{state.storage.sql.exec('ALTER TABLE active_solo ADD COLUMN user_id TEXT')}catch{}
      state.storage.sql.exec('CREATE TABLE IF NOT EXISTS solo_completed_days(user_id TEXT NOT NULL,day INTEGER NOT NULL,run_id TEXT NOT NULL,PRIMARY KEY(user_id,day))')
    })
  }
  async fetch(request) {
    await this.ready
    const body=await request.json().catch(()=>null)
    if(!body||!uuid.test(body.id||''))return json({error:'session'},400)
    const now=Date.now(), stale=now-120000
    this.state.storage.sql.exec('DELETE FROM active_solo WHERE touched < ?',now-86400000)
    if(body.action==='start'){
      if(body.userId&&this.state.storage.sql.exec('SELECT 1 FROM solo_completed_days WHERE user_id=? AND day=?',body.userId,rewardDay(now)).toArray().length)return json({error:'You have completed today’s 100-round solo expedition. Return after 00:05 UTC+3.'},429);
      if(body.userId&&this.state.storage.sql.exec('SELECT 1 FROM active_solo WHERE user_id=? AND id!=? AND touched>=?',body.userId,body.id,stale).toArray().length)return json({error:'Finish or leave your active solo expedition before starting another.'},409);
      const current=this.state.storage.sql.exec('SELECT id,touched FROM active_solo WHERE id=?',body.id).toArray()
      if((!current.length||current[0].touched<stale)&&this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM active_solo WHERE touched>=?',stale).toArray()[0].count>=35)return json({error:'All 35 solo expeditions are occupied. Try again shortly.'},429);
      if(!current.length){
        const count=this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM active_solo WHERE touched >= ?',stale).toArray()[0]?.count??0
        if(count>=35)return json({error:'All 35 solo expeditions are occupied. Try again shortly.',active:count,limit:35},429)
        this.state.storage.sql.exec('INSERT INTO active_solo(id,touched,started,awarded,user_id) VALUES(?,?,?,0,?)',body.id,now,now,body.userId||null)
      }else this.state.storage.sql.exec('UPDATE active_solo SET touched=? WHERE id=?',now,body.id)
      return json({ok:true,active:this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM active_solo WHERE touched >= ?',stale).toArray()[0].count,limit:35})
    }
    if(body.action==='heartbeat'){
      const record=this.state.storage.sql.exec('SELECT touched FROM active_solo WHERE id=?',body.id).toArray()[0];
      if(record&&record.touched<stale&&this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM active_solo WHERE touched>=?',stale).toArray()[0].count>=35)return json({ok:false,error:'capacity'},409);
      const result=this.state.storage.sql.exec('UPDATE active_solo SET touched=? WHERE id=?',now,body.id)
      return json({ok:result.rowsWritten>0})
    }
    if(body.action==='reward'){
      if(!soloMilestones.includes(body.milestone))return json({error:'milestone'},400)
      const row=this.state.storage.sql.exec('SELECT started,awarded,user_id FROM active_solo WHERE id=?',body.id).toArray()[0]
      if(!row||now-row.started<Array.from({length:body.milestone},(_,i)=>roundStats(i+1).duration*1000).reduce((a,b)=>a+b,0))return json({error:'not-earned'},409)
      if(!row.user_id&&body.userId&&body.legacyOwnerVerified)this.state.storage.sql.exec('UPDATE active_solo SET user_id=? WHERE id=?',body.userId,body.id);
      if(!body.userId||(row.user_id&&row.user_id!==body.userId)||!row.user_id&&!body.legacyOwnerVerified)return json({error:'run-owner'},403);
      const bit=body.milestone===35?1:body.milestone===70?2:4
      if(row.awarded&bit)return json({ok:true,duplicate:true})
      if(body.milestone===100){
       const day=rewardDay(now),completed=this.state.storage.sql.exec('SELECT run_id FROM solo_completed_days WHERE user_id=? AND day=?',body.userId,day).toArray()[0];
       if(completed&&completed.run_id!==body.id)return json({error:'daily-completion-limit'},409);
       this.state.storage.sql.exec('INSERT OR IGNORE INTO solo_completed_days(user_id,day,run_id) VALUES(?,?,?)',body.userId,day,body.id);
      }
      this.state.storage.sql.exec('UPDATE active_solo SET awarded=awarded|? WHERE id=?',bit,body.id)
      return json({ok:true})
    }
    if(body.action==='end'){
      this.state.storage.sql.exec('DELETE FROM active_solo WHERE id=?',body.id)
      return json({ok:true})
    }
    return json({error:'action'},400)
  }
}

// The versus match owns movement, hit detection, rescue scoring, survival, and rank.
// Clients send controls only; they cannot submit points, kills, or a requested rank.
export class VersusMatchRegistry {
 constructor(state){this.state=state;this.ready=state.blockConcurrencyWhile(async()=>{state.storage.sql.exec('CREATE TABLE IF NOT EXISTS versus_v2(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,started INTEGER NOT NULL,touched INTEGER NOT NULL,seq INTEGER NOT NULL,simulation TEXT NOT NULL,result TEXT)')})}
 async fetch(request){
  await this.ready;const body=await request.json().catch(()=>null);if(!body||!uuid.test(body.id||'')||!uuid.test(body.userId||''))return json({error:'match'},400);
  const now=Date.now();let row=this.state.storage.sql.exec('SELECT * FROM versus_v2 WHERE id=?',body.id).toArray()[0];
  if(row&&row.user_id!==body.userId)return json({error:'match-owner'},403);
  if(body.action==='start'){
   if(!row){const simulation=createMatch(now);simulation.username=body.username||'Guest';this.state.storage.sql.exec('INSERT INTO versus_v2(id,user_id,started,touched,seq,simulation) VALUES(?,?,?,?,0,?)',body.id,body.userId,now,now,JSON.stringify(simulation));row={started:now,simulation:JSON.stringify(simulation)}}
   return json({ok:true,started:row.started,state:publicMatch(JSON.parse(row.simulation))});
  }
  if(!row)return json({error:'match-not-found'},404);
  if(row.result)return json(JSON.parse(row.result));
  const sim=JSON.parse(row.simulation);if(body.username)sim.username=body.username;
  if(body.action==='step'){
   if(!Number.isSafeInteger(body.seq)||body.seq<=row.seq)return json({error:'sequence'},409);
   stepMatch(sim,body,Math.max(0,(now-row.touched)/1000));
   sim.elapsed=Math.max(sim.elapsed,Math.min(600,(now-row.started)/1000));sim.ended=sim.player.hp<=0||sim.lost>=(sim.deathLimit||20)||sim.elapsed>=600;
   const result=sim.ended?matchResult(sim):null;
   this.state.storage.sql.exec('UPDATE versus_v2 SET touched=?,seq=?,simulation=?,result=? WHERE id=?',now,body.seq,JSON.stringify(sim),result?JSON.stringify(result):null,body.id);
   return json(result?{...result,state:publicMatch(sim)}:{ok:true,acknowledgedActionIds:sim.seen,state:publicMatch(sim),score:sim.npcs.filter(n=>n.hp>0).length*1000+sim.kills});
  }
  if(body.action==='finish'){
   if(!sim.ended)return json({error:'The active match has not finished.'},409);
   const result=matchResult(sim);this.state.storage.sql.exec('UPDATE versus_v2 SET result=? WHERE id=?',JSON.stringify(result),body.id);return json(result);
  }
  return json({error:'action'},400);
 }
}

export default {
  async fetch(request,env){
    const url=new URL(request.url)
    const authResponse=await auth(request,env);if(authResponse)return authResponse
    if(url.pathname==='/api/me'&&request.method==='GET'){const user=await gameUser(request,env);return json({user:user?{id:user.id,username:user.username}:null})}
    if(url.pathname.startsWith('/api/solo-sessions/')){
      if(request.method!=='POST')return json({error:'method'},405)
      const action=url.pathname.split('/').at(-1)
      if(!['start','heartbeat','end'].includes(action))return json({error:'route'},404)
      const body=await request.json().catch(()=>({}))
      const user=action==='start'?await gameUser(request,env):null;
      const id=env.SOLO_SESSIONS.idFromName('hydra-solo-cap')
      const response=await sessionRpc(env,{...body,action,userId:user?.id||null})
      if(action==='start'&&response.ok){if(user?.id){const paid=await wallet(env,'/entry',{userId:user.id,game:'hydra-bit-solo',runId:body.id});if(!paid.ok){await env.SOLO_SESSIONS.get(id).fetch('https://sessions/end',{method:'POST',body:JSON.stringify({id:body.id,action:'end'})});return paid}}return json({...await response.json(),user:user?{id:user.id,username:user.username}:null})}
      return response
    }
    if(url.pathname.startsWith('/api/versus/')){
      if(request.method!=='POST')return json({error:'method'},405)
      const action=url.pathname.split('/').at(-1)
      if(!['start','step','finish'].includes(action))return json({error:'route'},404)
      const user=await gameUser(request,env);if(!user?.id)return json({error:'Sign in to enter a ranked match.'},401)
      const data=await request.json().catch(()=>({}));if(typeof data.runId!=='string'||!uuid.test(data.runId))return json({error:'run'},400)
      const stub=env.VERSUS_MATCHES.get(env.VERSUS_MATCHES.idFromName(data.runId))
      if(action==='start'){
        const paid=await wallet(env,'/entry',{userId:user.id,game:GAME,runId:data.runId});if(!paid.ok)return paid
      }
      const payload=action==='step'
        ?{id:data.runId,userId:user.id,username:user.username,action,seq:data.seq,keys:data.keys,yaw:data.yaw,pitch:data.pitch,weapon:data.weapon,shotIds:data.shotIds,actions:data.actions,touchMove:data.touchMove,autoRun:data.autoRun}
        :{id:data.runId,userId:user.id,username:user.username,action}
      const response=await stub.fetch('https://versus/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      if(action==='start'&&response.ok)return json({...await response.json(),user:{id:user.id,username:user.username}});
      if(action!=='finish'||!response.ok)return response
      const outcome=await response.json()
      if(outcome.rank<=3){const reward=await wallet(env,'/hydra-versus-reward',{userId:user.id,game:GAME,runId:data.runId,rank:outcome.rank});if(reward.ok)outcome.reward=(await reward.json()).amount??0}
      return json(outcome)
    }
    if(url.pathname==='/api/economy/entry'||url.pathname==='/api/economy/reward'){
      if(request.method!=='POST')return json({error:'method'},405)
      const user=await gameUser(request,env);if(!user?.id)return json({error:'Sign in to use the Balagan wallet.',signIn:'/auth/start'},401)
      const data=await request.json().catch(()=>({}));if(typeof data.runId!=='string'||!uuid.test(data.runId))return json({error:'run'},400)
      if(url.pathname.endsWith('/entry'))return wallet(env,'/entry',{userId:user.id,game:GAME,runId:data.runId})
      if(!Number.isSafeInteger(data.milestone)||!soloMilestones.includes(data.milestone))return json({error:'milestone'},400)
      const id=env.SOLO_SESSIONS.idFromName('hydra-solo-cap')
      const ownership=await wallet(env,'/hydra-solo-owner',{userId:user.id,game:GAME,runId:data.runId});if(!ownership.ok)return ownership;
      const earned=await env.SOLO_SESSIONS.get(id).fetch('https://sessions/reward',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:data.runId,userId:user.id,action:'reward',legacyOwnerVerified:true,milestone:data.milestone})})
      if(!earned.ok)return earned
      return wallet(env,'/hydra-reward',{userId:user.id,game:GAME,runId:data.runId,milestone:data.milestone})
    }
    return new Response(null,{status:404})
  }
}
