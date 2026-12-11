import * as T from "three";
export function installScenery(World) {
  const p = World.prototype;
  p.makeForest = function () {
    this.obstacles = [];
    const trunkMat = new T.MeshStandardMaterial({
        color: "#594734",
        roughness: 1,
      }),
      leafMats = ["#466b43", "#64834a", "#355c42", "#82925a"].map(
        (color) => new T.MeshStandardMaterial({ color, roughness: 0.95 }),
      );
    for (let i = 0; i < 110; i++) {
      const a = i * 2.399,
        r = 55 + (i % 20) * 10,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      if (Math.hypot(x + 17, z + 31) < 28) continue;
      const g = new T.Group();
      g.position.set(x, this.height(x, z), z);
      const h = 5 + (i % 5) * 0.8;
      const trunk = new T.Mesh(
        new T.CylinderGeometry(0.13, 0.35, h, 9, 4),
        trunkMat,
      );
      trunk.position.y = h / 2;
      trunk.castShadow = true;
      g.add(trunk);
      for (let b = 0; b < 5; b++) {
        const angle = b * 2.4 + i,
          branch = new T.Mesh(
            new T.CylinderGeometry(0.05, 0.13, h * 0.45, 7),
            trunkMat,
          );
        branch.position.set(
          Math.cos(angle) * 0.65,
          h * 0.58 + b * 0.28,
          Math.sin(angle) * 0.65,
        );
        branch.rotation.z = Math.sin(angle) * 0.6;
        branch.rotation.x = Math.cos(angle) * 0.6;
        g.add(branch);
        for (let j = 0; j < 4; j++) {
          const c = new T.Mesh(
            new T.IcosahedronGeometry(0.8 + ((i + b + j) % 5) * 0.12, 1),
            leafMats[(i + b + j) % 4],
          );
          c.position.set(
            Math.cos(angle) * 1.3 + Math.sin(j * 2.4) * 0.7,
            h * 0.72 + b * 0.3 + Math.cos(j) * 0.4,
            Math.sin(angle) * 1.3 + Math.cos(j * 2.4) * 0.7,
          );
          c.scale.set(1.2, 0.7, 1);
          c.castShadow = true;
          g.add(c);
        }
      }
      this.obstacles.push({x,z,r:.55});
      this.scene.add(g);
    }
  };
  p.makeMountains = function () {
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2,
        r = 155 + (i % 3) * 15,
        h = 25 + ((i * 7) % 21);
      const geo = new T.ConeGeometry(25, h, 24, 12);
      const pos = geo.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j),
          y = pos.getY(j),
          z = pos.getZ(j),
          k =
            1 +
            Math.sin(x * 0.31 + z * 0.27 + y * 0.11) * 0.13 +
            Math.cos(z * 0.47 - y * 0.22) * 0.07;
        pos.setX(j, x * k);
        pos.setZ(j, z * k);
      }
      geo.computeVertexNormals();
      const mesh = new T.Mesh(
        geo,
        new T.MeshStandardMaterial({
          color: ["#879080", "#737f73", "#a0a38c"][i % 3],
          roughness: 1,
        }),
      );
      mesh.position.set(Math.cos(a) * r, h / 2 - 5, Math.sin(a) * r);
      this.scene.add(mesh);
    }
  };
}
