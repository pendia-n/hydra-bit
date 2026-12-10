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

export class SoloSessionRegistry {
  constructor(state) {
    this.state=state
    this.ready=state.blockConcurrencyWhile(async()=>{
      state.storage.sql.exec('CREATE TABLE IF NOT EXISTS active_solo (id TEXT PRIMARY KEY, touched INTEGER NOT NULL, started INTEGER NOT NULL DEFAULT 0, awarded INTEGER NOT NULL DEFAULT 0)')
      try{state.storage.sql.exec('ALTER TABLE active_solo ADD COLUMN started INTEGER NOT NULL DEFAULT 0')}catch{}
      try{state.storage.sql.exec('ALTER TABLE active_solo ADD COLUMN awarded INTEGER NOT NULL DEFAULT 0')}catch{}
    })
  }
  async fetch(request) {
    await this.ready
    const body=await request.json().catch(()=>null)
    if(!body||!uuid.test(body.id||''))return json({error:'session'},400)
    const now=Date.now(), stale=now-120000
    this.state.storage.sql.exec('DELETE FROM active_solo WHERE touched < ?',stale)
    if(body.action==='start'){
      const current=this.state.storage.sql.exec('SELECT id FROM active_solo WHERE id=?',body.id).toArray()
      if(!current.length){
        const count=this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM active_solo').toArray()[0]?.count??0
        if(count>=35)return json({error:'All 35 solo expeditions are occupied. Try again shortly.',active:count,limit:35},429)
        this.state.storage.sql.exec('INSERT INTO active_solo(id,touched,started,awarded) VALUES(?,?,?,0)',body.id,now,now)
      }else this.state.storage.sql.exec('UPDATE active_solo SET touched=? WHERE id=?',now,body.id)
      return json({ok:true,active:this.state.storage.sql.exec('SELECT COUNT(*) AS count FROM active_solo').toArray()[0].count,limit:35})
    }
    if(body.action==='heartbeat'){
      const result=this.state.storage.sql.exec('UPDATE active_solo SET touched=? WHERE id=?',now,body.id)
      return json({ok:result.rowsWritten>0})
    }
    if(body.action==='reward'){
      if(![35,70].includes(body.milestone))return json({error:'milestone'},400)
      const row=this.state.storage.sql.exec('SELECT started,awarded FROM active_solo WHERE id=?',body.id).toArray()[0]
      if(!row||now-row.started<body.milestone*180000)return json({error:'not-earned'},409)
      const bit=body.milestone===35?1:2
      if(row.awarded&bit)return json({ok:true,duplicate:true})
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
  constructor(state) {
    this.state=state
    this.ready=state.blockConcurrencyWhile(async()=>{
      state.storage.sql.exec('CREATE TABLE IF NOT EXISTS versus_matches (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, started INTEGER NOT NULL, touched INTEGER NOT NULL, x REAL NOT NULL, z REAL NOT NULL, yaw REAL NOT NULL, pitch REAL NOT NULL, hp REAL NOT NULL, ammo INTEGER NOT NULL, score INTEGER NOT NULL, threats INTEGER NOT NULL, rescues INTEGER NOT NULL, lost INTEGER NOT NULL, last_fire INTEGER NOT NULL, last_attack INTEGER NOT NULL, seq INTEGER NOT NULL, enemies TEXT NOT NULL, npcs TEXT NOT NULL, rivals TEXT NOT NULL, result TEXT)')
      state.storage.sql.exec('CREATE TABLE IF NOT EXISTS versus_shots (run_id TEXT NOT NULL, shot_id TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(run_id,shot_id))')
    })
  }
  async fetch(request) {
    await this.ready
    const body=await request.json().catch(()=>null)
    if(!body||!uuid.test(body.id||'')||!uuid.test(body.userId||''))return json({error:'match'},400)
    const now=Date.now()
    if(body.action==='start'){
      const current=this.state.storage.sql.exec('SELECT user_id,started FROM versus_matches WHERE id=?',body.id).toArray()[0]
      if(current)return current.user_id===body.userId?json({ok:true,started:current.started}):json({error:'match-owner'},403)
      const enemies=[[-10,-45,'hydra',90,2.1],[26,-25,'lion',60,1.2],[-32,-8,'chimera',70,1.4],[21,9,'cyclops',65,1.4],[38,-49,'godzilla',120,2.4],[-40,-38,'giant',95,1.8],[2,-50,'sphinx',65,1.3],[-27,-42,'dragon',85,1.7]].map(([x,z,type,hp,r])=>({x,z,type,hp,maxHp:hp,r,attackAt:0}))
      const npcs=Array.from({length:17},(_,i)=>{const a=i*2.399,r=18+(i%6)*3;return{x:Math.cos(a)*r,z:Math.sin(a)*r,alive:true}})
      const rivals=[{name:'NORTH WATCH',score:43+crypto.getRandomValues(new Uint8Array(1))[0]%14},{name:'BASIN CREW',score:29+crypto.getRandomValues(new Uint8Array(1))[0]%12},{name:'RIDGE TEAM',score:22+crypto.getRandomValues(new Uint8Array(1))[0]%12}]
      this.state.storage.sql.exec('DELETE FROM versus_matches WHERE started < ?',now-86400000)
      this.state.storage.sql.exec('INSERT INTO versus_matches(id,user_id,started,touched,x,z,yaw,pitch,hp,ammo,score,threats,rescues,lost,last_fire,last_attack,seq,enemies,npcs,rivals) VALUES(?,?,?,?,0,0,0,0,100,24,0,0,0,0,0,0,0,?,?,?)',body.id,body.userId,now,now,JSON.stringify(enemies),JSON.stringify(npcs),JSON.stringify(rivals))
      return json({ok:true,started:now})
    }
    let row=this.state.storage.sql.exec('SELECT * FROM versus_matches WHERE id=?',body.id).toArray()[0]
    if(!row)return json({error:'match-not-found'},404)
    if(row.user_id!==body.userId)return json({error:'match-owner'},403)
    if(body.action==='step'){
      if(row.result)return json(JSON.parse(row.result))
      if(!Number.isSafeInteger(body.seq)||body.seq<=row.seq)return json({error:'sequence'},409)
      const dt=Math.max(0,Math.min(.3,(now-row.touched)/1000))
      const keys=Array.isArray(body.keys)?body.keys.filter(k=>['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k)):[]
      const yaw=Number.isFinite(body.yaw)?body.yaw:row.yaw
      const pitch=Number.isFinite(body.pitch)?Math.max(-.7,Math.min(.7,body.pitch)):row.pitch
      const weapon=Number.isSafeInteger(body.weapon)&&body.weapon>=0&&body.weapon<=2?body.weapon:0
      const forward=(keys.includes('KeyW')||keys.includes('ArrowUp')?1:0)-(keys.includes('KeyS')||keys.includes('ArrowDown')?1:0)
      const side=(keys.includes('KeyD')||keys.includes('ArrowRight')?1:0)-(keys.includes('KeyA')||keys.includes('ArrowLeft')?1:0)
      const norm=Math.hypot(forward,side)||1
      let x=Math.max(-88,Math.min(88,row.x+(Math.cos(yaw)*side+Math.sin(yaw)*forward)/norm*10*dt))
      let z=Math.max(-88,Math.min(88,row.z+(-Math.cos(yaw)*forward+Math.sin(yaw)*side)/norm*10*dt))
      let hp=row.hp,ammo=row.ammo,score=row.score,threats=row.threats,rescues=row.rescues,lost=row.lost,lastFire=row.last_fire,lastAttack=row.last_attack
      const enemies=JSON.parse(row.enemies),npcs=JSON.parse(row.npcs),rivals=JSON.parse(row.rivals)
      for(const npc of npcs)if(npc.alive&&Math.hypot(npc.x-x,npc.z-z)<3.6){npc.alive=false;rescues++;score+=3}
      const shotIds=Array.isArray(body.shotIds)?body.shotIds.filter(value=>uuid.test(value)).slice(0,3):[]
      for(const shotId of shotIds)if(ammo>0&&now-lastFire>=450){
        const inserted=this.state.storage.sql.exec('INSERT OR IGNORE INTO versus_shots(run_id,shot_id,created) VALUES(?,?,?)',body.id,shotId,now)
        if(!inserted.rowsWritten)continue
        ammo--;lastFire=now
        const dx=-Math.sin(yaw)*Math.cos(pitch),dy=Math.sin(pitch),dz=-Math.cos(yaw)*Math.cos(pitch)
        let target=null,nearest=76
        for(const enemy of enemies)if(enemy.hp>0){const vx=enemy.x-x,vy=1.2-(1.55+Math.sin(x*.031)*1.25)*0,vz=enemy.z-z,dist=Math.hypot(vx,vy,vz),dot=(dx*vx+dy*vy+dz*vz)/dist;if(dot>.992&&dist<nearest){nearest=dist;target=enemy}}
        if(target){target.hp-=[24,38,60][weapon];if(target.hp<=0){threats++;score+=2}}
      }
      for(const enemy of enemies)if(enemy.hp>0){const dx=x-enemy.x,dz=z-enemy.z,d=Math.hypot(dx,dz);if(d<29&&d>2){const move=Math.min(d-2,enemy.r*dt);enemy.x+=dx/d*move;enemy.z+=dz/d*move}if(d<4.2&&now-lastAttack>=1600){lastAttack=now;hp=Math.max(0,hp-2.5)}const victim=npcs.filter(n=>n.alive).sort((a,b)=>Math.hypot(a.x-enemy.x,a.z-enemy.z)-Math.hypot(b.x-enemy.x,b.z-enemy.z))[0];if(victim&&Math.hypot(victim.x-enemy.x,victim.z-enemy.z)<2.7&&now-enemy.attackAt>=1800){enemy.attackAt=now;victim.alive=false;lost++}}
      const result=hp<=0||lost>=5?{ok:true,ended:true,rank:4,score,standings:[{name:'FIELD PLAYER',score},...rivals].sort((a,b)=>b.score-a.score)}:null
      this.state.storage.sql.exec('UPDATE versus_matches SET touched=?,x=?,z=?,yaw=?,pitch=?,hp=?,ammo=?,score=?,threats=?,rescues=?,lost=?,last_fire=?,last_attack=?,seq=?,enemies=?,npcs=?,result=COALESCE(?,result) WHERE id=?',now,x,z,yaw,pitch,hp,ammo,score,threats,rescues,lost,lastFire,lastAttack,body.seq,JSON.stringify(enemies),JSON.stringify(npcs),result?JSON.stringify(result):null,body.id)
      return json(result??{ok:true,hp:Math.round(hp),ammo,score,threats,rescues,lost})
    }
    if(body.action==='finish'){
      if(row.result)return json(JSON.parse(row.result))
      if(now-row.started<600000||now-row.touched>2500)return json({error:'The 10-minute match must finish from an active session.'},409)
      const standings=[{name:'FIELD PLAYER',score:row.score},...JSON.parse(row.rivals)].sort((a,b)=>b.score-a.score)
      const result={ok:true,rank:standings.findIndex(item=>item.name==='FIELD PLAYER')+1,score:row.score,standings}
      this.state.storage.sql.exec('UPDATE versus_matches SET result=? WHERE id=?',JSON.stringify(result),body.id)
      return json(result)
    }
    return json({error:'action'},400)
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
      const id=env.SOLO_SESSIONS.idFromName('hydra-solo-cap')
      const response=await env.SOLO_SESSIONS.get(id).fetch('https://sessions/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,action})})
      if(action==='start'&&response.ok){const user=await gameUser(request,env);if(user?.id){const paid=await wallet(env,'/entry',{userId:user.id,game:'hydra-bit-solo',runId:body.id});if(!paid.ok)return paid}}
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
        ?{id:data.runId,userId:user.id,action,seq:data.seq,keys:data.keys,yaw:data.yaw,pitch:data.pitch,weapon:data.weapon,shotIds:data.shotIds}
        :{id:data.runId,userId:user.id,action}
      const response=await stub.fetch('https://versus/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
      if(action!=='finish'||!response.ok)return response
      const outcome=await response.json()
      if(outcome.rank<=3){const reward=await wallet(env,'/hydra-versus-reward',{userId:user.id,game:GAME,runId:data.runId,rank:outcome.rank});if(reward.ok)outcome.reward=(await reward.json()).amount??0}
      return json(outcome)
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
        ?{id:data.runId,userId:user.id,action,seq:data.seq,keys:data.keys,yaw:data.yaw,pitch:data.pitch,shotIds:data.shotIds}
        :{id:data.runId,userId:user.id,action}
      const response=await stub.fetch('https://versus/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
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
      if(!Number.isSafeInteger(data.milestone)||![35,70].includes(data.milestone))return json({error:'milestone'},400)
      const id=env.SOLO_SESSIONS.idFromName('hydra-solo-cap')
      const earned=await env.SOLO_SESSIONS.get(id).fetch('https://sessions/reward',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:data.runId,action:'reward',milestone:data.milestone})})
      if(!earned.ok)return earned
      return wallet(env,'/hydra-reward',{userId:user.id,game:GAME,runId:data.runId,milestone:data.milestone})
    }
    return new Response(null,{status:404})
  }
}
