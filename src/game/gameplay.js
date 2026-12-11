import {steerAroundSolids,worldSolids} from './world-solids.mjs';
import {helperNames} from './helper-models.js';
import {supplyTypes,supplyAmount,supplyPosition} from './supplies.mjs';
import {roundStats,monsterStats,ranges,attackDamage,armoredDamage,shieldedDamage,progress,helperDamage,withinRange} from './balance.mjs';
import {safeZone, monsterTarget, npcDirection, hammerAngle, attackDuration, impactTime, attackPlan, bodyRadius, shieldTier, equipNextShield,helperContact,helperPursuitSpeed,helperCanStrike,helperPursuitStep} from "./combat-rules.mjs";
import * as THREE from "three";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const material = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
export function installGameplay(World) {
  const p = World.prototype,
    originalNpc = p.spawnNpc,
    originalCreature = p.creature;
  p.creature = function (g, x, z, type, hp) {
    const stats=monsterStats(type,this.balance?.level||this.round||1);
    originalCreature.call(this, g, x, z, type, stats.hp);
    Object.assign(g.userData,{hp:stats.hp,maxHp:stats.hp,defense:stats.defense});
    g.userData.hpBar = new THREE.Group();
    const bg = new THREE.Mesh(
        new THREE.PlaneGeometry(3, 0.16),
        new THREE.MeshBasicMaterial({ color: "#331b1b", depthTest: false }),
      ),
      fill = new THREE.Mesh(
        new THREE.PlaneGeometry(2.9, 0.12),
        new THREE.MeshBasicMaterial({ color: "#eb7661", depthTest: false }),
      );
    fill.position.z = 0.01;
    g.userData.hpBar.add(bg, fill);
    g.userData.hpBar.position.y = type === "hydra" ? 13 : 7;
    g.add(g.userData.hpBar);
    g.userData.hpFill = fill;
    g.userData.speed=stats.speed;
    g.userData.cd = 2;
    g.userData.attackMotion = 0;
    if (type === "hydra") g.userData.heads = [...(this.hydraHeads || [])];
    if (type === "three-headed lion") {
      g.userData.claws = [];
      for (const side of [-1, 1]) {
        const paw = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.22, 0.6, 6, 12),
          material("#b98a4f"),
        );
        paw.position.set(side * 0.8, 0.7, 1);
        g.add(paw);
        g.userData.claws.push(paw);
      }
    }
    return g;
  };
  p.spawnNpc = function (x, z) {
    originalNpc.call(this, x, z);
    const n = this.npcs.at(-1);
    Object.assign(n.userData, {
      hp: this.balance?.npcHp||2000,
      maxHp: this.balance?.npcHp||2000,
      defense: 0,
      dir: Math.random() * 6.28,
      outT: 0,
    });
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
      material(["#3f2d25", "#a88653", "#5d3d2c"][this.npcs.length % 3]),
    );
    hair.position.y = 1.77;
    n.add(hair);
    if (this.npcs.length % 2) {
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.37, 0.45, 16),
        material(
          ["#536d6b", "#73534d", "#b27845", "#526b45"][this.npcs.length % 4],
        ),
      );
      skirt.position.y = 0.6;
      n.add(skirt);
    }
    return n;
  };
  p.clearActors = function (preserveMyths = false) {
    for (const list of [this.monsters, this.npcs, this.pickups]) {
      for (const g of list) this.scene.remove(g);
      list.length = 0;
    }
    if(!preserveMyths){for (const m of this.myths){if(this.retireHelper)this.retireHelper(m.group);else this.scene.remove(m.group);}this.myths = [];}
    for (const shot of this.shots || []) { this.scene.remove(shot.mesh); shot.mesh.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
    this.shots = [];
    this.enemyHits=[];this.helperHits=[];
    this.anim = this.anim.filter(
      (a) => a.mesh.parent && a.mesh.parent === this.scene,
    );
    for (const q of this.projectiles) this.scene.remove(q.mesh);
    this.projectiles = [];
  };
  p.start = function (mode) {
    this.clearActors();
    this.mode = mode;
    this.round = 1;
    this.dead = false;
    this.paused = false;
    this.killWindow = [];
    this.carriedQuota = 0;
    this.effects = [];
    this.setupRound();
    this.viewWeapon.visible = true;
    this.last = performance.now();
  };
  p.setupRound = function () {
    this.clearActors(true);
    this.balance=roundStats(this.round);
    this.maxHp=this.balance.playerHp;this.hp=this.maxHp;
    this.player.position.set(0, 0, 20);
    this.yaw = this.pitch = 0;
    this.kills = 0;
    this.npcDeaths = 0;
    this.saved = 0;
    this.time = this.mode === "versus" ? 600 : this.balance.duration;
    this.ammoCounts =
      this.mode === "versus"
        ? [30, 10, 2]
        : [
            22 + this.round,
            6 + Math.floor(this.round / 2),
            1 + Math.floor(this.round / 3),
          ];
    this.potions = 0;
    this.shieldQueue = Array(this.mode==='versus'?2:1).fill('copper');
    this.shields = this.shieldQueue.length;
    this.weapon = 0;
    this.ammo = this.ammoCounts[0];
    this.fireCd = 0;
    this.iframes = 0;
    this.zoneTime = 0;
    this.outT = 0;
    this.spawnTimer = 4;this.supplyTimer=5;this.supplyIndex=0;
    this.summonsUsed = 0;
    this.summonReady = !!this.carriedQuota;
    this.carriedQuota = 0;
    this.killWindow = [];
    this.npcCount=this.balance.npcCount;
    this.npcDeathLimit=this.balance.deathLimit;
    for (let i = 0; i < this.npcCount; i++) {
      const a = Math.random() * 6.28,
        r = 25 + Math.sqrt(Math.random()) * 170;
      this.spawnNpc(Math.cos(a) * r, Math.sin(a) * r);
    }
    const count =
      this.mode === "versus"
        ? 14
        : 6 + Math.min(6, Math.floor(this.round * 0.5));
    for (let i = 0; i < count; i++) {
      const a = i * 2.399,
        r = 170 + Math.random() * 55;
      this.spawnRandomEnemy(Math.cos(a) * r, Math.sin(a) * r);
    }
    for (const [type, count] of [
      ["bandage", 9],
      ["potion", 7],
      ["bullets", 24],
      ["arrows", 20],
      ["shield_copper", 10],
      ["shield_silver", 8],
      ["shield_gold", 6],
    ])
      for (let i = 0; i < count; i++)
        this.spawnPickup(
          type,
          (Math.random() - 0.5) * 95,
          (Math.random() - 0.5) * 95,
        );
    this.setWeapon(0);
    this.report({
      notice: `ROUND ${this.round} · Protect ${this.npcCount} travellers`,
    });
  };
  p.report = function (extra = {}) {
    this.onUpdate({
      hp: Math.round(this.hp),
      maxHp:this.maxHp||1000,npcMaxHp:this.balance?.npcHp||2000,npcDeathLimit:this.npcDeathLimit,
      round: this.round,
      time: this.format(this.time),
      kills: this.kills,
      npc: `${this.npcs.filter((n) => n.userData.alive).length} alive · ${this.npcDeaths}/${this.npcDeathLimit} lost`,
      npcDeaths: this.npcDeaths,
      ammo: this.ammoCounts?.[this.weapon] ?? 0,
      ammoCounts: this.ammoCounts ? [...this.ammoCounts] : [],
      potions: this.potions,
      shields: this.shields,
      nextShield: this.shieldQueue?.[0] || null,
      summonReady: !!this.summonReady,
      nearNpc: !!this.nearNpc,
      map: {player:{x:this.player.position.x,z:this.player.position.z,yaw:this.yaw},zone:this.zone,npcs:this.npcs.filter(n=>n.userData.alive).map(n=>({x:n.position.x,z:n.position.z,hp:n.userData.hp})),monsters:this.monsters.filter(m=>m.userData.alive).map(m=>({x:m.position.x,z:m.position.z}))},
      autoRun:!!this.autoRun,summonPending:(this.pendingActions||[]).some(a=>a.type==='myth'),activeMyths:this.myths.filter(m=>m.life>0).map(m=>({name:helperNames[m.kind],seconds:Math.ceil(m.life)})),
      ...extra,
    });
  };
  p.snapshot = function(){return {hp:Math.round(this.hp),round:this.round,time:this.format(this.time),kills:this.kills};};
  p.setWeapon = function (n) {
    this.weapon = clamp(n, 0, 2);
    this.ammo = this.ammoCounts?.[this.weapon] ?? 0;
    this.weaponModels?.forEach((g, i) => (g.visible = i === n));
    this.report({ notice: ["Rifle", "Bow", "Lightning staff"][n] });
  };
  p.playWeaponSound=function(weapon){try{const ctx=this.weaponAudio ||= new (globalThis.AudioContext||globalThis.webkitAudioContext)();ctx.resume();const now=ctx.currentTime,duration=[.16,.22,.85][weapon],gain=ctx.createGain(),filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=[2600,4200,1600][weapon];const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1);const noise=ctx.createBufferSource();noise.buffer=buffer;noise.connect(filter);filter.connect(gain);gain.connect(ctx.destination);gain.gain.setValueAtTime([.2,.09,.24][weapon],now);gain.gain.exponentialRampToValueAtTime(.001,now+duration);noise.start();noise.stop(now+duration);const tone=ctx.createOscillator(),tg=ctx.createGain();tone.type=weapon===0?'sawtooth':'sine';tone.frequency.setValueAtTime([150,700,95][weapon],now);tone.frequency.exponentialRampToValueAtTime([40,160,30][weapon],now+duration);tg.gain.setValueAtTime(.1,now);tg.gain.exponentialRampToValueAtTime(.001,now+duration);tone.connect(tg);tg.connect(ctx.destination);tone.start();tone.stop(now+duration)}catch{}};
  p.fire = function () {
    if (this.dead || this.paused || this.fireCd > 0) return;
    if (!this.ammoCounts || this.ammoCounts[this.weapon] <= 0) {
      this.report({ notice: "Collect ammunition from the field" });
      return;
    }
    this.playWeaponSound?.(this.weapon);
    this.ammoCounts[this.weapon]--;
    this.ammo = this.ammoCounts[this.weapon];
    this.fireCd = [0.15, 0.28, 0.85][this.weapon];
    this.recoil = 0.15;
    if (this.mode === "versus")
      this.pendingServerShots.push(crypto.randomUUID());
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    this.scene.updateMatrixWorld(true);
    if (this.weapon === 2) {
      let target = null,
        best = 6.5;
      for (const m of this.monsters.filter((m) => m.userData.alive)) {
        const v = m.position
            .clone()
            .add(new THREE.Vector3(0, 2, 0))
            .sub(this.camera.position),
          proj = v.dot(dir);
        if (proj > 0 && withinRange(this.camera.position,m.position,ranges.magic,0,bodyRadius[m.userData.type]||3)) {
          const d = v.clone().addScaledVector(dir, -proj).length();
          if (d < best) {
            best = d;
            target = m;
          }
        }
      }
      const pos = target
        ? target.position.clone()
        : this.camera.position.clone().addScaledVector(dir, 30);
      this.attackFx("storm", pos);
      if (target) this.damageMonster(target, this.balance.weaponDamage[2]);
    } else {
      const arrow = this.weapon === 1;
      const projectile = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(arrow ? .018 : .025, arrow ? .018 : .025, arrow ? 1 : .22, 8), material(arrow ? "#9b7144" : "#ffe19b"));
      shaft.rotation.x = Math.PI / 2;
      projectile.add(shaft);
      if (arrow) {
        const tip = new THREE.Mesh(new THREE.ConeGeometry(.065, .18, 4), material("#bdcad0"));
        tip.rotation.x = -Math.PI / 2; tip.position.z = -.57; projectile.add(tip);
        for (const side of [-1, 1]) {
          const feather = new THREE.Mesh(new THREE.BoxGeometry(.13, .012, .22), material("#e9dfc5"));
          feather.position.set(side * .05, 0, .35); projectile.add(feather);
        }
      }
      projectile.position.copy(this.camera.position).addScaledVector(dir, .8);
      projectile.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
      this.scene.add(projectile);
      (this.shots ||= []).push({ mesh: projectile, velocity: dir.clone().multiplyScalar(arrow ? 62 : 75), gravity: arrow ? 8 : 0, damage: this.balance.weaponDamage[this.weapon], origin:this.camera.position.clone(),range:arrow?ranges.arrow:ranges.gun,remaining:(arrow?ranges.arrow:ranges.gun)-.8, life: 10 });
    }
    this.report();
  };
  p.damageMonster = function (m, amount, source = "player") {
    if (!m.userData.alive || m.userData.ally) return;
    const u = m.userData;
    u.hp -= armoredDamage(amount,u.defense);
    if(source === "player") { u.aggro = true; if(u.strike && !u.strike.player)u.strike=null; }
    this.report({ notice: `${u.type} · ${Math.max(0, Math.ceil(u.hp))} HP` });
    if (u.hp <= 0) {
      u.alive = false;
      this.scene.remove(m);
      this.kills++;
      const now = performance.now() / 1000;
      this.killWindow.push(now);
      this.killWindow = this.killWindow.filter((t) => now - t < 60);
      if (
        this.killWindow.length >= 7 &&
        this.summonsUsed < (this.mode === "versus" ? 3 : 1)
      )
        this.summonReady = true;
      if (this.kills % 5 === 0) this.ammoCounts[2]++;
      this.report({ notice: `${u.type} defeated` });
    }
  };
  p.spawnPickup = function (type, x, z) {
    const g = new THREE.Group(),
      gold = material("#c89f42", { metalness: 0.7 }),
      wood = material("#765137"),
      glass = material("#88d8df", {
        transparent: true,
        opacity: 0.75,
        roughness: 0.2,
      });
    const add = (geo, mat, pos) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...pos);
      g.add(m);
      return m;
    };
    if (type === "potion") {
      add(new THREE.SphereGeometry(0.28, 18, 14), glass, [0, 0.36, 0]);
      add(
        new THREE.CylinderGeometry(0.13, 0.13, 0.22, 14),
        glass,
        [0, 0.64, 0],
      );
      add(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 12), wood, [0, 0.78, 0]);
      add(
        new THREE.SphereGeometry(0.22, 14, 12),
        material("#4968dd"),
        [0, 0.3, 0],
      );
    } else if (type === "bandage") {
      for (let i = 0; i < 5; i++) {
        const leaf = add(
          new THREE.SphereGeometry(0.16, 12, 8),
          material(i % 2 ? "#4d9c4a" : "#83bf52"),
          [Math.sin(i * 2.4) * 0.18, 0.2 + i * 0.11, 0],
        );
        leaf.scale.set(0.55, 1.8, 0.24);
        leaf.rotation.z = i * 0.6;
      }
      add(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6), wood, [0, 0.3, 0]);
    } else if (type === "arrows") {
      for (let i = 0; i < 3; i++) {
        add(new THREE.CylinderGeometry(0.018, 0.018, 0.95, 8), wood, [
          (i - 1) * 0.12,
          0.5,
          0,
        ]);
        add(
          new THREE.ConeGeometry(0.075, 0.2, 4),
          material("#afb8b9", { metalness: 0.6 }),
          [(i - 1) * 0.12, 1.05, 0],
        );
      }
    } else if (type.startsWith("shield")) {
      const color = type.endsWith("gold")
        ? "#d7ad4c"
        : type.endsWith("silver")
          ? "#bdc9d1"
          : "#b77746";
      const shape = new THREE.Shape();
      shape.moveTo(-0.35, 0.8);
      shape.lineTo(0.35, 0.8);
      shape.lineTo(0.29, 0.3);
      shape.quadraticCurveTo(0, -0.02, -0.29, 0.3);
      shape.closePath();
      const m = add(
        new THREE.ExtrudeGeometry(shape, {
          depth: 0.07,
          bevelEnabled: true,
          bevelSize: 0.035,
          bevelThickness: 0.03,
          bevelSegments: 2,
          steps: 1,
        }),
        material(color, { metalness: 0.75 }),
        [0, 0, 0],
      );
      add(new THREE.SphereGeometry(0.1, 12, 8), gold, [0, 0.48, 0.12]);
    } else {
      for (let i = 0; i < 5; i++) {
        add(new THREE.CylinderGeometry(0.045, 0.045, 0.36, 10), gold, [
          (i - 2) * 0.12,
          0.25,
          0,
        ]);
        add(
          new THREE.ConeGeometry(0.045, 0.12, 10),
          material("#c1c6c6", { metalness: 0.7 }),
          [(i - 2) * 0.12, 0.49, 0],
        );
      }
    }
    g.position.set(x, this.height(x, z) + 0.1, z);
    g.userData = { type, alive: true };
    g.traverse((m) => {
      if (m.isMesh) m.castShadow = true;
    });
    this.scene.add(g);
    this.pickups.push(g);
  };
  p.lineFx = function (from, to, color, life = 0.35) {
    const mesh = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([from, to]),
      new THREE.LineBasicMaterial({ color }),
    );
    this.scene.add(mesh);
    this.effects.push({ mesh, life });
  };
  p.attackFx = function (type, pos, target) {
    if (type === "storm") {
      for (let i = 0; i < 12; i++) {
        const ice = new THREE.Mesh(
          new THREE.BoxGeometry(.7,.7,.7),
          material("#b5e6f4", { emissive: "#5cabc5", emissiveIntensity: 0.3 }),
        );
        ice.position
          .copy(pos)
          .add(
            new THREE.Vector3(
              (Math.random() - 0.5) * 6,
              6 + Math.random() * 5,
              (Math.random() - 0.5) * 6,
            ),
          );
        this.scene.add(ice);
        this.effects.push({
          mesh: ice,
          life: 1,
          velocity: new THREE.Vector3(0, -10, 0),
        });
      }
      for(let j=0;j<4;j++){
        const ring=new THREE.Mesh(new THREE.TorusGeometry(2+j*.45,.055,6,40,Math.PI*1.6),new THREE.MeshBasicMaterial({color:'#b9e8f4',transparent:true,opacity:.6,depthWrite:false}));
        ring.position.copy(pos).add(new THREE.Vector3(0,1.5+j*1.3,0));ring.rotation.x=Math.PI/2+j*.12;this.scene.add(ring);this.effects.push({mesh:ring,life:.8,spin:5});
      }
    } else if (type === "fire" || type === "burn") {
      for (let i = 0; i < 10; i++) {
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.3 + Math.random() * 0.45, 10, 8),
          new THREE.MeshBasicMaterial({
            color: i % 2 ? "#ffa633" : "#f05325",
            transparent: true,
            opacity: 0.85,
          }),
        );
        mesh.position
          .copy(pos)
          .add(
            new THREE.Vector3(
              (Math.random() - 0.5) * 2,
              1 + Math.random() * 2,
              (Math.random() - 0.5) * 2,
            ),
          );
        this.scene.add(mesh);
        const v = target
          ? target.clone().add(new THREE.Vector3(0,1.2,0)).sub(pos.clone().add(new THREE.Vector3(0,2.4,0))).normalize().multiplyScalar(Math.max(15,target.distanceTo(pos)/.55))
          : new THREE.Vector3(0, 3, 0);
        this.effects.push({ mesh, life: 0.65, velocity: v });
      }
    } else if (type === "beam") {
      const from=pos.clone().add(new THREE.Vector3(0,5.25,0)).addScaledVector(target.clone().sub(pos).setY(0).normalize(),1.5),to=target.clone().add(new THREE.Vector3(0,1.3,0)),dir=to.clone().sub(from),length=dir.length();
      for(const [radius,color,opacity] of [[.85,'#318bdc',.22],[.42,'#71e6ff',.7],[.15,'#edffff',1]]){
        const beam=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,length,16),new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending}));
        beam.position.copy(from).add(to).multiplyScalar(.5);beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());this.scene.add(beam);this.effects.push({mesh:beam,life:.6});
      }
      const flare=new THREE.Mesh(new THREE.SphereGeometry(1.3,16,12),new THREE.MeshBasicMaterial({color:'#b8f4ff',transparent:true,opacity:.8,depthWrite:false,blending:THREE.AdditiveBlending}));flare.position.copy(to);this.scene.add(flare);this.effects.push({mesh:flare,life:.45});
    } else {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(
          type === "hammer" ? 2 : 1,
          0.045,
          6,
          32,
          Math.PI * 1.6,
        ),
        new THREE.MeshBasicMaterial({
          color: type === "hammer" ? "#d9b786" : "#fff1c8",
          transparent: true,
          opacity: 0.8,
        }),
      );
      ring.position
        .copy(pos)
        .add(new THREE.Vector3(0, type === "hammer" ? 0.2 : 1.5, 0));
      ring.rotation.x = type === "hammer" ? Math.PI / 2 : 0;
      this.scene.add(ring);
      this.effects.push({ mesh: ring, life: 0.45 });
    }
  };
  p.gift = function (kind) {
    const n = this.npcs.filter(n=>n.userData.alive && dist(n.position,this.player.position)<3.4 && (kind!=="potion"||n.userData.hp<(n.userData.maxHp||100)) && (kind!=="shield"||!(n.userData.shieldHits>0))).sort((a,b)=>a.userData.hp-b.userData.hp)[0];
    if (!n) { this.report({notice:"Move close to an injured traveller for a potion, or an unprotected traveller for a shield"}); return; }
    if (kind === "potion" && this.potions > 0) {
      n.userData.hp = Math.min(n.userData.maxHp||100, n.userData.hp + (n.userData.maxHp||100)*.5);
      this.potions--;
      this.report({notice:`Traveller healed to ${Math.round(n.userData.hp)} HP`});
    }
    if (kind === "shield" && this.shields > 0) {
      const tier=equipNextShield(this.shieldQueue ||= Array(this.shields).fill('copper'),n.userData);
      if(tier){this.shields=this.shieldQueue.length;this.wearShield?.(n,tier);this.report({notice:`${tier} shield equipped · ${n.userData.shieldHits} hits`});}
    }
    this.report();
  };
  p.summon = function () {
    if (!this.summonReady || this.dead || this.paused) return false;
    const methods=[this.spawnDragon,this.spawnSphinx,this.spawnGiant],index=Math.floor(Math.random()*3),kind=['storm','slap','burn'][index];
    let g;
    try{g=methods[index].call(this,this.player.position.x+12,0,this.player.position.z-10);if(!g?.isObject3D)throw Error('helper-model')}catch{this.report({notice:'Summon could not finish · quota retained · try again'});return false}
    this.myths.push({group:g,kind,life:72,target:null,cd:0,phase:0,attackTime:2});
    this.summonReady=false;this.summonsUsed++;this.killWindow=[];
    this.report({notice:helperNames[kind]+' summoned · 72 seconds'});return true;
  };
  p.finishRound = function () {
    if (this.dead) return;
    this.carriedQuota = this.summonReady && this.summonsUsed === 0 ? 1 : 0;
    this.round++;
    if (this.round > 100) {
      this.endGame(true);
      return;
    }
    this.setupRound();
  };
  p.endGame = function (won) {
    if (this.dead) return;
    this.dead = true;
    this.onEnd({ won, round:this.round, kills:this.kills, saved:this.npcs.filter(n=>n.userData.alive).length, standings: [] });
  };
  p.jump = function () {
    if (!this.dead && !this.jumpVelocity && this.player.position.y <= 0.01)
      this.jumpVelocity = 7.8;
  };
  p.updatePlayer = function (dt) {
    const oldX=this.player.position.x,oldZ=this.player.position.z;
    let f =
        (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0) -
        (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0),
      s =
        (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) -
        (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    if (this.touchMove) {
      s += this.touchMove.x;
      f += this.touchMove.y;
    }
    if(this.autoRun && !f && !s)f=1;
    const norm = Math.max(1, Math.hypot(f, s)),
      speed = this.burstTime>0?19:(this.inWater ? 4.5 : 8.2);
    this.walk += dt * (f || s ? 8 : 1);
    this.moveCooldown=Math.max(0,(this.moveCooldown||0)-dt);
    if(this.burstTime>0){this.burstTime-=dt;f=this.burstDirection;}

    this.player.position.x = clamp(
      this.player.position.x +
        ((Math.cos(this.yaw) * s - Math.sin(this.yaw) * f) / norm) * speed * dt,
      -340,
      340,
    );
    this.player.position.z = clamp(
      this.player.position.z +
        ((-Math.cos(this.yaw) * f - Math.sin(this.yaw) * s) / norm) *
          speed *
          dt,
      -340,
      340,
    );
    const blocked=(x,z)=>(this.obstacles||worldSolids).some(o=>Math.hypot(x-o.x,z-o.z)<o.r+.61);
    if(blocked(this.player.position.x,oldZ))this.player.position.x=oldX;
    if(blocked(this.player.position.x,this.player.position.z))this.player.position.z=oldZ;
    if (this.jumpVelocity || this.player.position.y > 0) {
      this.player.position.y += this.jumpVelocity * dt;
      this.jumpVelocity -= 19 * dt;
      if (this.player.position.y <= 0) {
        this.player.position.y = 0;
        this.jumpVelocity = 0;
      }
    }
    this.inWater =
      Math.hypot(this.player.position.x + 17, this.player.position.z + 31) < 21;
    this.camera.position.set(
      this.player.position.x,
      this.height(this.player.position.x, this.player.position.z) +
        2 +
        this.player.position.y,
      this.player.position.z,
    );
    this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ");
    this.recoil = Math.max(0, this.recoil - dt * 0.8);
    this.viewWeapon.position.z = -0.8 + this.recoil;
    this.viewWeapon.position.y = -0.42 + Math.sin(this.walk) * 0.008;
  };
  p.updateActors = function (dt) {
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.iframes = Math.max(0, this.iframes - dt);
    this.zoneTime += dt;
    const zone = safeZone(this.time, this.mode, this.zoneTime,this.balance?.duration);
    const center = zone, radius = zone.radius;
    this.zone = zone;
    this.updateZoneVisual?.(zone);
    if (dist(this.player.position, center) > radius) {
      this.outT += dt;
      if (this.outT >= 10) {
        this.hp = Math.max(0, this.hp - 18);
        this.outT = 0;
        this.report({ notice: "Outside the safe area · return to the field" });
      }
    } else this.outT = 0;
    for (const q of this.pickups)
      if (q.userData.alive) {
        q.rotation.y += dt * 0.5;
        if (dist(q.position, this.player.position) < 1.8) {
          q.userData.alive = false;
          this.scene.remove(q);
          const t = q.userData.type;
          if (t === "bandage") this.hp = Math.min(this.maxHp, this.hp + this.maxHp*.3);
          if (t === "potion") this.potions++;
          if (t === "bullets") this.ammoCounts[0] += supplyAmount.bullets;
          if (t === "arrows") this.ammoCounts[1] += supplyAmount.arrows;
          if (t.startsWith("shield")) { (this.shieldQueue ||= []).push(shieldTier(t)); this.shields=this.shieldQueue.length; }
          this.report({ notice: `Collected ${t.replace("_", " ")}` });
        }
      }
    this.nearNpc = null;
    for (const n of this.npcs.filter((n) => n.userData.alive)) {
      const u = n.userData;
      let nearest = null,
        nd = 18;
      for (const m of this.monsters.filter((m) => m.userData.alive)) {
        const d = dist(n.position, m.position);
        if (d < nd) {
          nearest = m;
          nd = d;
        }
      }
      const movement = npcDirection(n.position, zone, this.monsters.filter(m=>m.userData.alive&&dist(m.position,n.position)<24).map(m=>m.position), u.dir,this.npcs.filter(other=>other!==n&&other.userData.alive&&dist(n.position,other.position)<3).map(other=>other.position));
      const route=steerAroundSolids(n.position,movement,.45,this.obstacles);
      let vx = route.x, vz = route.z, speed = movement.speed*(this.balance?.npcSpeed||1);
      if(movement.outside){u.outT+=dt;if(u.outT>20){u.hp-=5;u.outT=0}}else u.outT=0;
      if(!nearest)u.dir+=(Math.random()-.5)*dt;
      const l = Math.hypot(vx, vz) || 1;
      n.position.x += (vx / l) * speed * dt;
      n.position.z += (vz / l) * speed * dt;
      n.position.y = this.height(n.position.x, n.position.z);
      n.rotation.y = Math.atan2(vx, vz);
      if (dist(n.position, this.player.position) < 3.4) this.nearNpc = n;
      if (u.hp <= 0) this.killNpc(n);
    }
    for (const m of this.monsters.filter((m) => m.userData.alive)) {
      const u = m.userData;
      u.phase += dt;
      u.cd -= dt;
      u.attackMotion = Math.max(0, u.attackMotion - dt);
      let target=u.aggro?this.player:u.targetNpc;
      if(!target||target!==this.player&&!target.userData.alive)target=monsterTarget(u.aggro,this.player,this.npcs,m.position);
      u.targetNpc=target;
      if(!target)continue;
      const player = target === this.player;
      const dx = target.position.x - m.position.x,
        dz = target.position.z - m.position.z,
        d = Math.hypot(dx, dz) || 1;
      const plan=attackPlan(u.type,d,player?.55:.45);
      if (d > plan.stop && !(u.strike&&u.strike.elapsed>=.38&&u.strike.elapsed<=.6)) {
        const speed = u.speed;
        const route=steerAroundSolids(m.position,{x:dx/d,z:dz/d},bodyRadius[u.type]||3,this.obstacles);
        m.position.x += route.x * speed * dt;
        m.position.z += route.z * speed * dt;
      }
      m.position.y = this.height(m.position.x, m.position.z);
      m.rotation.y = Math.atan2(dx, dz);
      if (d < plan.trigger && u.cd <= 0 && !u.strike) {
        u.cd=plan.cooldown;u.strike={elapsed:0,target,player,hit:false,kind:plan.kind,range:plan.range};
      }
      if(u.strike){
        const a=u.strike;a.elapsed+=dt;u.attackMotion=Math.sin(Math.min(1,a.elapsed/attackDuration)*Math.PI)*.65;
        if(!a.hit&&a.elapsed>=impactTime){
          a.hit=true;
          const type=a.kind || plan.kind;
          this.attackFx(type,m.position,a.target.position);
          if(dist(m.position,a.target.position)<=(a.range||plan.range)){
            if(type==='fire') (this.enemyHits ||= []).push({target:a.target,player:a.player,point:a.target.position.clone(),origin:m.position.clone(),range:a.range||plan.range,delay:.55,damage:attackDamage(type,this.balance?.level||this.round)});
            else if(a.player&&this.iframes===0){this.hp=Math.max(0,this.hp-attackDamage(type,this.balance?.level||this.round));this.iframes=.7}
            else if(!a.player&&a.target.userData.alive){this.harmNpcGroup(a.target,attackDamage(type,this.balance?.level||this.round),m.position,a.range||plan.range)}
          }
        }
        if(a.elapsed>=attackDuration)u.strike=null;
      }
      if (u.heads)
        for (const h of u.heads) {
          h.head.position.y = h.homeY + Math.sin(u.phase + h.phase) * 0.2;
          h.head.position.z =
            h.homeZ + Math.sin((u.attackMotion / 0.65) * Math.PI) * 1.3;
        }
      if (u.hammer) u.hammer.rotation.x = hammerAngle(u.strike?.elapsed ?? -1);
      if (u.claws) for (const c of u.claws) c.rotation.x = -u.attackMotion * 3;
      if (u.wings)
        u.wings.forEach(
          (w, i) =>
            (w.rotation.z = (i ? 1 : -1) * (0.2 + Math.sin(u.phase * 3) * 0.2)),
        );
      if (u.tail) u.tail.rotation.y = Math.sin(u.attackMotion * 8) * 0.9;
      this.animateCreatureStrike?.(m);
      u.hpBar.quaternion.copy(this.camera.quaternion);
      u.hpFill.scale.x = Math.max(0, u.hp / u.maxHp);
      u.hpBar.visible = dist(m.position, this.player.position) < 55;
    }
    for (const shot of this.shots || []) {
      shot.life -= dt;
      const from = shot.mesh.position.clone();
      shot.velocity.y -= shot.gravity * dt;
      const step = shot.velocity.clone().multiplyScalar(dt);
      if(Number.isFinite(shot.remaining)){step.clampLength(0,shot.remaining);shot.remaining-=step.length();if(shot.remaining<=0)shot.life=0;}
      const ray = new THREE.Raycaster(from, step.clone().normalize(), 0, step.length());
      const meshes = [];
      for (const enemy of this.monsters) if (enemy.userData.alive) enemy.traverse(o => { if (o.isMesh && o.parent !== enemy.userData.hpBar) meshes.push(o); });
      const hit = ray.intersectObjects(meshes, false)[0];
      if (hit) {
        let root = hit.object;
        while (root.parent && !this.monsters.includes(root)) root = root.parent;
        if (this.monsters.includes(root)&&(!shot.origin||hit.point.distanceTo(shot.origin)<=shot.range+1e-8)) this.damageMonster(root, shot.damage);
        shot.life = 0;
      }
      shot.mesh.position.add(step);
      shot.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), shot.velocity.clone().normalize());
      if (shot.life <= 0) { this.scene.remove(shot.mesh); shot.mesh.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
    }
    this.shots = (this.shots || []).filter(shot => shot.life > 0);
    for (const my of this.myths) {
      if(my.serverDriven){my.phase=(my.phase||0)+dt;my.attackTime=(my.attackTime??2)+dt;this.poseHelper?.(my);continue;}
      my.life -= dt;
      my.cd -= dt;
      const g = my.group;
      if (my.life <= 0) { if(this.retireHelper)this.retireHelper(g);else this.scene.remove(g);continue; }
      if (!my.target?.userData.alive || !this.monsters.includes(my.target)) {
        my.target = null;
        let nearest = Infinity;
        for (const monster of this.monsters) {
          if (!monster.userData.alive || monster.userData.ally) continue;
          const distance = dist(g.position, monster.position);
          if (distance < nearest) { nearest = distance; my.target = monster; }
        }
      }
      const target = my.target;
      const bd = target ? dist(g.position, target.position) : Infinity;
      my.phase=(my.phase||0)+dt;my.attackTime=(my.attackTime??2)+dt;
      if (target) {
        const contact=helperContact(my.kind,target.userData.type),reach=contact+1,stop=contact;
        const dx = target.position.x - g.position.x,
          dz = target.position.z - g.position.z;
        g.rotation.y = Math.atan2(dx, dz);
        if (bd > stop) {
          const blockers=[...(this.obstacles||worldSolids).map(o=>({position:o,radius:o.r})),...this.monsters.filter(m=>m!==target&&m.userData.alive).map(m=>({position:m.position,radius:bodyRadius[m.userData.type]||3})),...this.npcs.filter(n=>n.userData.alive).map(n=>({position:n.position,radius:.45})),...this.myths.filter(h=>h!==my&&h.life>0).map(h=>({position:h.group.position,radius:bodyRadius[h.kind]||3}))];
          const move=helperPursuitStep(g.position,target.position,my.kind,target.userData.type,target.userData.speed,blockers,dt);g.position.x+=move.x;g.position.z+=move.z;
        }
        g.position.y = this.height(g.position.x, g.position.z);
        if (bd < reach && my.cd <= 0) {
          my.cd = 1.2;my.attackTime=0;
          this.attackFx(my.kind, target.position);
          (this.helperHits ||= []).push({target,source:my,kind:my.kind,delay:.52});
          if (my.kind === "slap") g.rotation.x = -0.5;
        }
        this.poseHelper?.(my);

      }
      if (my.life <= 0) this.scene.remove(g);
    }
    this.myths = this.myths.filter((m) => m.life > 0);
    for(const hit of this.helperHits||[]){hit.delay-=dt;if(hit.delay<=0&&hit.source?.life>0&&hit.target.userData.alive&&this.monsters.includes(hit.target)&&helperCanStrike({position:hit.source.group.position,kind:hit.kind},{position:hit.target.position,type:hit.target.userData.type}))this.damageMonster(hit.target,helperDamage(hit.kind,this.balance?.level||this.round),'helper');}
    this.helperHits=(this.helperHits||[]).filter(h=>h.delay>0);
    for(const hit of this.enemyHits||[]){hit.delay-=dt;if(hit.delay<=0&&dist(hit.target.position,hit.point)<4&&withinRange(hit.origin,hit.target.position,hit.range)){if(hit.player&&this.iframes===0){this.hp=Math.max(0,this.hp-hit.damage);this.iframes=.7}else if(!hit.player&&hit.target.userData.alive){this.harmNpcGroup(hit.target,hit.damage,hit.origin,hit.range)}}}
    this.enemyHits=(this.enemyHits||[]).filter(h=>h.delay>0);
    this.resolveActorContacts?.();
    for (const e of this.effects) {
      e.life -= dt;if(e.spin)e.mesh.rotation.z+=dt*e.spin;
      if (e.velocity) e.mesh.position.addScaledVector(e.velocity, dt);
      if (e.mesh.material.transparent)
        e.mesh.material.opacity = Math.max(0, e.life);
      if (e.life <= 0){this.scene.remove(e.mesh);e.mesh.geometry?.dispose();if(Array.isArray(e.mesh.material))e.mesh.material.forEach(m=>m.dispose());else e.mesh.material?.dispose();}
    }
    this.effects = this.effects.filter((e) => e.life > 0);
    this.supplyTimer=(this.supplyTimer??5)-dt;
    if(this.supplyTimer<=0){this.supplyTimer=5;this.supplyIndex ||= 0;for(let i=0;i<3;i++){const pos=supplyPosition(this.player.position,zone);this.spawnPickup(supplyTypes[this.supplyIndex++%supplyTypes.length],pos.x,pos.z)}
      const live=this.pickups.filter(q=>q.userData.alive);for(const q of live.slice(0,Math.max(0,live.length-110))){q.userData.alive=false;this.scene.remove(q)}this.pickups=this.pickups.filter(q=>q.userData.alive);}
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 4.5 + Math.random() * 3;
      if (
        this.monsters.filter((m) => m.userData.alive).length <
        (this.mode === "versus"
          ? 16
          : 7 + Math.min(6, Math.floor(this.round * 0.5)))
      ) {
        const a = Math.random() * 6.28,
          r = radius * 0.55 + 25;
        this.spawnRandomEnemy(
          center.x + Math.cos(a) * r,
          center.z + Math.sin(a) * r,
        );
      }
    }
    if (this.hp <= 0 || this.npcDeaths >= this.npcDeathLimit)
      this.endGame(false);
  };
  p.harmNpcGroup=function(target,amount,origin,range){for(const n of this.npcs)if(n.userData.alive&&dist(n.position,target.position)<1.5&&withinRange(origin,n.position,range)){n.userData.hp-=shieldedDamage(n.userData,amount,this.balance?.level||this.round);if(n.userData.hp<=0)this.killNpc(n)}};
  p.killNpc = function (n) {
    if (!n.userData.alive) return;
    n.userData.alive = false;
    this.scene.remove(n);
    this.npcDeaths++;
    this.report({ notice: "A traveller was lost" });
  };
  p.animate = function (now) {
    this.raf = requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, Math.max(0, (now - (this.last || now)) / 1000));
    this.last = now;
    if (!this.paused && !this.dead) {
      this.time -= dt;
      if (this.time <= 0) {
        if (this.mode === "versus") this.endGame(true);
        else this.finishRound();
      }
      if (!this.dead) {
        this.updatePlayer(dt);
        this.updateActors(dt);
        this.report();
      }
    }
    this.renderer.render(this.scene, this.camera);
  };
}
