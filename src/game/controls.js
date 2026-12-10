import * as T from "three";
export function installControls(World) {
  const p = World.prototype,
    start = p.start,
    dispose = p.dispose;
  p.start = function (mode) {
    start.call(this, mode);
    this.canvas.style.touchAction = "none";
    this.touches = new Map();
    this.down = (e) => {
      if (e.pointerType === "mouse") return;
      this.canvas.setPointerCapture(e.pointerId);
      this.touches.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        move:
          e.clientX <
          this.canvas.getBoundingClientRect().left +
            this.canvas.clientWidth * 0.45,
      });
    };
    this.moveTouch = (e) => {
      const t = this.touches.get(e.pointerId);
      if (!t) return;
      if (t.move)
        this.touchMove = {
          x: Math.max(-1, Math.min(1, (e.clientX - t.x) / 55)),
          y: Math.max(-1, Math.min(1, (t.y - e.clientY) / 55)),
        };
      else {
        this.yaw -= (e.clientX - t.lastX) * 0.004;
        this.pitch = Math.max(
          -1.25,
          Math.min(1.25, this.pitch - (e.clientY - t.lastY) * 0.003),
        );
      }
      t.lastX = e.clientX;
      t.lastY = e.clientY;
    };
    this.up = (e) => {
      const t = this.touches.get(e.pointerId);
      if (t?.move) this.touchMove = { x: 0, y: 0 };
      this.touches.delete(e.pointerId);
    };
    this.canvas.addEventListener("pointerdown", this.down);
    this.canvas.addEventListener("pointermove", this.moveTouch);
    this.canvas.addEventListener("pointerup", this.up);
    this.canvas.addEventListener("pointercancel", this.up);
  };
  p.dispose = function () {
    this.canvas.removeEventListener("pointerdown", this.down);
    this.canvas.removeEventListener("pointermove", this.moveTouch);
    this.canvas.removeEventListener("pointerup", this.up);
    this.canvas.removeEventListener("pointercancel", this.up);
    dispose.call(this);
  };
  p.makeViewWeapon = function () {
    this.recoil = 0;
    this.viewWeapon = new T.Group();
    this.viewWeapon.position.set(0.42, -0.38, -0.75);
    this.camera.add(this.viewWeapon);
    this.weaponModels = [];
    const steel = new T.MeshStandardMaterial({
        color: "#3d4748",
        metalness: 0.8,
        roughness: 0.3,
      }),
      wood = new T.MeshStandardMaterial({ color: "#835e3b", roughness: 0.65 }),
      dark = new T.MeshStandardMaterial({ color: "#1e292b" });
    const mesh = (g, geo, mat, pos, rot) => {
      const m = new T.Mesh(geo, mat);
      m.position.set(...pos);
      if (rot) m.rotation.set(...rot);
      g.add(m);
      return m;
    };
    const skin = new T.MeshStandardMaterial({ color: "#be9270", roughness: .8 });
    const sleeve = new T.MeshStandardMaterial({ color: "#354d50", roughness: .9 });
    for (const side of [-1, 1]) {
      mesh(this.viewWeapon, new T.CapsuleGeometry(.065, .26, 8, 16), sleeve, [side * .19, -.19, .23], [-.65, 0, side * -.3]);
      const hand = mesh(this.viewWeapon, new T.SphereGeometry(.075, 16, 12), skin, [side * .12, -.07, .06]);
      hand.scale.set(.8, 1.1, 1.25);
      for (let finger = 0; finger < 4; finger++) mesh(this.viewWeapon, new T.CapsuleGeometry(.012, .055, 4, 8), skin, [side * .12 + (finger - 1.5) * .022, -.04, -.005], [Math.PI / 2, 0, 0]);
    }
    for (let k = 0; k < 3; k++) {
      const g = new T.Group();
      this.weaponModels.push(g);
      this.viewWeapon.add(g);
      g.visible = k === 0;
      if(k===2){
       for(const y of [-.25,-.1,.12,.3])mesh(g,new T.TorusGeometry(.035,.009,8,20),steel,[0,y,0],[Math.PI/2,0,0]);
       for(const side of [-1,1]){const prong=mesh(g,new T.ConeGeometry(.035,.2,12),steel,[side*.07,.45,0]);prong.rotation.z=side*-.3;}
       const halo=mesh(g,new T.TorusGeometry(.11,.012,8,32),new T.MeshStandardMaterial({color:'#a9eaff',emissive:'#4383bb',emissiveIntensity:1}),[0,.54,0]);halo.rotation.y=.35;
      }

      if (k === 0) {
        mesh(
          g,
          new T.CapsuleGeometry(0.058, 0.24, 6, 12),
          steel,
          [0, 0, -0.17],
          [Math.PI / 2, 0, 0],
        );
        mesh(
          g,
          new T.CylinderGeometry(0.024, 0.027, 0.55, 16),
          steel,
          [0, 0.02, -0.58],
          [Math.PI / 2, 0, 0],
        );
        mesh(g, new T.BoxGeometry(0.1, 0.12, 0.22), wood, [0, -0.01, 0.08]);
        mesh(
          g,
          new T.BoxGeometry(0.055, 0.16, 0.075),
          wood,
          [0, -0.1, -0.03],
          [0.22, 0, 0],
        );
        mesh(
          g,
          new T.BoxGeometry(0.055, 0.17, 0.1),
          dark,
          [0, -0.14, -0.2],
          [0.12, 0, 0],
        );
        mesh(
          g,
          new T.CylinderGeometry(0.028, 0.028, 0.14, 16),
          dark,
          [0, 0.11, -0.18],
          [Math.PI / 2, 0, 0],
        );
        mesh(
          g,
          new T.TorusGeometry(0.04, 0.009, 8, 18),
          steel,
          [0, -0.075, -0.04],
        );
        for (let i = 0; i < 5; i++)
          mesh(g, new T.BoxGeometry(0.12, 0.008, 0.01), steel, [
            0,
            0.075,
            -0.23 - i * 0.027,
          ]);
        mesh(g,new T.CylinderGeometry(.035,.035,.28,16),steel,[0,.15,-.28],[Math.PI/2,0,0]);
        mesh(g,new T.CircleGeometry(.028,16),new T.MeshStandardMaterial({color:'#76b8b2',metalness:.7,roughness:.1}),[0,.15,-.425],[0,Math.PI,0]);
        mesh(g,new T.CylinderGeometry(.037,.045,.24,16),wood,[0,-.02,-.46],[Math.PI/2,0,0]);
        mesh(g,new T.TorusGeometry(.026,.006,8,16),steel,[0,.025,-.855]);
      } else if (k === 1) {
        const points = Array.from({ length: 21 }, (_, i) => {
            const a = -Math.PI * 0.48 + (i / 20) * Math.PI * 0.96;
            return new T.Vector3(
              0,
              Math.sin(a) * 0.54,
              Math.cos(a) * 0.18 - 0.45,
            );
          }),
          curve = new T.CatmullRomCurve3(points);
        mesh(
          g,
          new T.TubeGeometry(curve, 48, 0.018, 12, false),
          wood,
          [0, 0, 0],
        );
        g.add(
          new T.Line(
            new T.BufferGeometry().setFromPoints([
              points[0],
              new T.Vector3(0, 0, -0.12),
              points.at(-1),
            ]),
            new T.LineBasicMaterial({ color: "#e4ddbb" }),
          ),
        );
        mesh(
          g,
          new T.CylinderGeometry(0.005, 0.005, 0.8, 8),
          wood,
          [0, 0, -0.44],
          [Math.PI / 2, 0, 0],
        );
        mesh(
          g,
          new T.ConeGeometry(0.025, 0.08, 4),
          steel,
          [0, 0, -0.85],
          [-Math.PI / 2, 0, 0],
        );
      } else {
        mesh(
          g,
          new T.CylinderGeometry(0.012, 0.025, 0.75, 16),
          wood,
          [0, 0, -0.3],
          [Math.PI / 2, 0, 0],
        );
        for (let i = 0; i < 4; i++) {
          const ring = mesh(
            g,
            new T.TorusGeometry(0.026, 0.006, 8, 24),
            steel,
            [0, 0, -0.4 - i * 0.05],
          );
        }
        const crystal = new T.MeshStandardMaterial({
          color: "#b2d8e6",
          emissive: "#5e9dcb",
          emissiveIntensity: 0.7,
          metalness: 0.2,
          roughness: 0.15,
        });
        mesh(g, new T.OctahedronGeometry(0.07, 1), crystal, [0, 0, -0.72]);
        for (const side of [-1, 1])
          mesh(
            g,
            new T.ConeGeometry(0.012, 0.14, 8),
            steel,
            [side * 0.04, 0, -0.7],
            [Math.PI / 2, 0, side * 0.25],
          );
      }
    }
  };
}
