import * as T from "three";
const mat = (color, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness: 0.65, metalness });
export function installCreatures(World) {
  const p = World.prototype;
  p.buildCreature = function (kind, x, z) {
    const g = new T.Group(),
      skin = mat(
        {
          chimera: "#727551",
          cyclops: "#a58f74",
          Godzilla: "#355e64",
          "fire giant": "#50332d",
          sphinx: "#c7a361",
          "wingless Chinese dragon": "#3e897c",
        }[kind],
      ),
      dark = mat("#303a34"),
      horn = mat("#e4d3a7"),
      gold = mat("#d0b16a", 0.6),
      parts = {};
    const add = (geo, m, pos, parent = g) => {
      const a = new T.Mesh(geo, m);
      a.position.set(...pos);
      parent.add(a);
      return a;
    };
    const ell = (r, scale, pos, m = skin, parent = g) => {
      const a = add(new T.SphereGeometry(r, 24, 16), m, pos, parent);
      a.scale.set(...scale);
      return a;
    };
    const tube = (pts, r, m = skin, parent = g) => {
      const curve = new T.CatmullRomCurve3(pts.map((v) => new T.Vector3(...v)));
      return add(
        new T.TubeGeometry(curve, 48, r, 12, false),
        m,
        [0, 0, 0],
        parent,
      );
    };
    const eyes = (head, y, z, size = 0.1) => {
      for (const s of [-1, 1])
        ell(size, [1, 0.65, 0.6], [s * 0.28, y, z], mat("#f3c55f", 0.2), head);
    };
    const legs = (spread = 1, length = 1) => {
      const arr = [];
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const limb = new T.Group();
          limb.position.set(a * spread, length, b * 0.95);
          g.add(limb);
          ell(0.28, [1, length * 1.6, 1], [0, -length * 0.5, 0], skin, limb);
          ell(0.3, [1.15, 0.5, 1.8], [0, -length, 0.18], dark, limb);
          arr.push(limb);
        }
      return arr;
    };
    if (kind === "cyclops" || kind === "fire giant") {
      ell(1.2, [1, 1.5, 0.7], [0, 3.2, 0]);
      ell(0.7, [1, 1.1, 0.85], [0, 5.3, 0.15]);
      for (const s of [-1, 1]) {
        ell(0.4, [1, 2.5, 1], [s * 0.65, 1.15, 0], dark);
        const arm=ell(0.5, [1, 2.2, 1], [s * 1.45, 3.1, 0]);(parts.arms ||= []).push(arm);
        ell(0.42, [1, 0.7, 1], [s * 1.6, 1.9, 0.15]);
        ell(0.4, [1.2, 0.6, 1.7], [s * 0.65, 0.3, 0.2], dark);
      }
      if (kind === "cyclops") {
        ell(0.24, [1, 0.8, 0.4], [0, 5.45, 0.75], mat("#f6ecd1"));
        ell(0.1, [1, 1, 0.5], [0, 5.45, 0.85], dark);
        const hammer = new T.Group();
        hammer.position.set(1.7, 2.6, 0.6);
        g.add(hammer);
        add(
          new T.CylinderGeometry(0.085, 0.1, 3.3, 12),
          mat("#63422c"),
          [0, 0, 0],
          hammer,
        );
        const h = add(
          new T.BoxGeometry(1.7, 0.85, 0.85, 3, 2, 2),
          mat("#6a7275", 0.7),
          [0, 1.55, 0],
          hammer,
        );
        h.rotation.z = 0.1;
        for (const s of [-1, 1])
          add(
            new T.BoxGeometry(0.18, 0.95, 0.95),
            gold,
            [s * 0.7, 1.55, 0],
            hammer,
          );
        parts.hammer = hammer;
        ell(0.65, [1, 0.25, 0.7], [0, 5.96, 0.1], dark);
      } else {
        for (let i = 0; i < 36; i++) {
          const a = i * 2.399,
            r = 0.6 + (i % 5) * 0.16;
          const ember = mat(i % 2 ? "#ff8b28" : "#f13f1d");
          ember.emissive = new T.Color("#f74513");
          ember.emissiveIntensity = 1.5;
          ell(
            0.12,
            [0.4, 2.5, 0.5],
            [Math.cos(a) * r, 1.6 + (i % 11) * 0.4, Math.sin(a) * 0.7],
            ember,
          );
        }
        for (const s of [-1, 1])
          add(new T.ConeGeometry(0.3, 1.4, 8), horn, [s * 0.7, 6.1, 0]);
        eyes(g, 5.35, 0.8, 0.15);
      }
    } else if (kind === "wingless Chinese dragon") {
      const pts = Array.from({ length: 28 }, (_, i) => {
        const t = i / 27;
        return [Math.sin(t * 7) * 2, 2 + Math.sin(t * 5) * 0.6, 3 - t * 13];
      });
      tube(pts, 0.55);
      for (let i = 0; i < 20; i++) {
        const t = i / 19;
        const spine = add(new T.ConeGeometry(0.12, 0.6, 8), gold, [
          Math.sin(t * 7) * 2,
          2.6 + Math.sin(t * 5) * 0.6,
          3 - t * 13,
        ]);
        spine.rotation.x = -0.3;
      }
      const head = new T.Group();
      head.position.set(0, 2.3, 3.6);
      g.add(head);
      ell(0.8, [0.8, 0.65, 1.3], [0, 0, 0], skin, head);
      ell(0.45, [0.8, 0.4, 1.3], [0, -0.2, 0.8], horn, head);
      eyes(head, 0.2, 0.9, 0.13);
      for (const s of [-1, 1]) {
        tube(
          [
            [s * 0.4, 0.5, 0],
            [s * 0.65, 1.2, -0.3],
            [s * 0.8, 1.5, -0.6],
          ],
          0.08,
          horn,
          head,
        );
        tube(
          [
            [s * 0.5, -0.15, 0.9],
            [s * 1.2, -0.2, 1.5],
            [s * 1.8, 0.1, 1.6],
          ],
          0.025,
          gold,
          head,
        );
      }
      for (const i of [6, 17])
        for (const s of [-1, 1])
          tube(
            [
              [Math.sin((i / 27) * 7) * 2, 2, 3 - (i / 27) * 13],
              [s * 1.6, 1, 3 - (i / 27) * 13],
              [s * 2, 0.7, 3 - (i / 27) * 13 + 0.4],
            ],
            0.12,
          );
    } else {
      const reptile = kind === "Godzilla";
      ell(reptile ? 1.8 : 1.35, reptile ? [0.8, 1.55, 0.9] : [1.2, 0.8, 1.8], [
        0,
        reptile ? 3 : 1.7,
        0,
      ]);
      const claws = legs(reptile ? 0.85 : 0.95, reptile ? 1.25 : 0.9);
      parts.claws = claws.filter(c=>c.position.z>0);
      const head = new T.Group();
      head.position.set(0, reptile ? 5.4 : 3.1, reptile ? 0.5 : 1.7);
      g.add(head);
      ell(0.7, [1, 0.8, 1.2], [0, 0, 0], skin, head);
      const jaw=ell(0.4, [1, 0.4, 1.4], [0, -0.2, 0.65], horn, head);(parts.jaws ||= []).push(jaw);
      eyes(head, 0.15, 0.65, 0.12);
      for (const s of [-1, 1]) {
        const h = add(
          new T.ConeGeometry(0.15, 0.9, 12),
          horn,
          [s * 0.4, 0.65, -0.1],
          head,
        );
        h.rotation.z = s * 0.35;
      }
      for (let i = 0; i < 8; i++)
        add(
          new T.ConeGeometry(0.06, 0.18, 8),
          horn,
          [(i - 3.5) * 0.09, -0.22, 0.96],
          head,
        );
      const tail = tube(
        [
          [0, 1, -1.7],
          [0.5, 1, -3],
          [1.5, 0.8, -4.5],
          [2, 0.5, -6],
        ],
        0.25,
      );
      parts.tail = tail;
      if (kind === "sphinx") {
        for (let i = 0; i < 9; i++) {
          const stripe = add(
            new T.BoxGeometry(0.12, 1.3, 0.15),
            i % 2 ? gold : mat("#366679"),
            [(i - 4) * 0.13, 3.5, 1.8],
          );
          stripe.rotation.z = (i - 4) * 0.06;
        }
        ell(0.8, [1.2, 0.2, 1.2], [0, 3.5, 1.7], gold);
      }
      if (kind === "chimera") {
        const goat = new T.Group();
        goat.position.set(0.9, 2.8, 0.5);
        g.add(goat);
        ell(0.45, [0.65, 1, 1], [0, 0, 0], horn, goat);
        for (const s of [-1, 1])
          tube(
            [
              [s * 0.2, 0.2, 0],
              [s * 0.4, 0.9, -0.3],
              [s * 0.25, 1.1, -0.6],
            ],
            0.07,
            horn,
            goat,
          );
        tube(
          [
            [0, 1, -1.5],
            [0.4, 2, -3],
            [0.2, 3, -3.3],
          ],
          0.13,
        );
        ell(0.23, [1, 0.7, 1.5], [0.2, 3, -3.3], skin);
      }
      if (reptile || kind === "chimera" || kind === "sphinx") {
        parts.wings = [];
        for (const s of [-1, 1]) {
          const wing = new T.Group();
          wing.position.set(s * 0.8, reptile ? 4 : 2.4, -0.4);
          g.add(wing);
          const shape = new T.Shape();
          shape.moveTo(0, 0);
          shape.lineTo(s * 3.5, 2.3);
          shape.lineTo(s * 4.4, 0.4);
          shape.lineTo(s * 2.4, -0.35);
          shape.lineTo(s * 1.5, 0.1);
          shape.closePath();
          const membrane = new T.Mesh(
            new T.ShapeGeometry(shape, 16),
            new T.MeshStandardMaterial({
              color: reptile ? "#537d81" : "#827660",
              side: T.DoubleSide,
              roughness: 0.8,
            }),
          );
          wing.add(membrane);
          for (const end of [
            [s * 3.5, 2.3, 0],
            [s * 4.4, 0.4, 0],
            [s * 2.4, -0.35, 0],
          ])
            tube([[0, 0, 0], end], 0.055, horn, wing);
          parts.wings.push(wing);
        }
      }
      if (reptile)
        for (let i = 0; i < 14; i++) {
          const spike = add(new T.ConeGeometry(0.24, 0.9, 5), mat("#73afb0"), [
            0,
            1.4 + i * 0.29,
            -1.3,
          ]);
          spike.rotation.x = -0.5;
        }
    }
    const helper = ["fire giant", "sphinx", "wingless Chinese dragon"].includes(kind);
    if (helper) {
      g.position.set(x, this.height(x, z), z);
      g.userData = { kind, ally: true, role: "helper" };
      this.scene.add(g);
    } else {
    this.creature(
      g,
      x,
      z,
      kind,
      {
        chimera: 120,
        cyclops: 150,
        Godzilla: 250,
        "fire giant": 300,
        sphinx: 240,
        "wingless Chinese dragon": 260,
      }[kind],
    );
      g.userData.role = "enemy";
    }
    Object.assign(g.userData, parts);
    return g;
  };
  for (const [method, kind] of [
    ["spawnChimera", "chimera"],
    ["spawnCyclops", "cyclops"],
    ["spawnGodzilla", "Godzilla"],
    ["spawnGiant", "fire giant"],
    ["spawnSphinx", "sphinx"],
    ["spawnDragon", "wingless Chinese dragon"],
  ])
    p[method] = function (x, y, z) {
      return this.buildCreature(kind, x, z);
    };
}
