import * as T from 'three';

export function instrument(slug: string) {
  const group = new T.Group();
  const brass = new T.MeshStandardMaterial({ color: 0xe1b477, metalness: 0.83, roughness: 0.26 });
  const enamel = new T.MeshStandardMaterial({ color: 0x8bc4d3, metalness: 0.44, roughness: 0.25 });
  const ruby = new T.MeshStandardMaterial({ color: 0xce3445, roughness: 0.35 });
  const part = (
    geometry: T.BufferGeometry,
    material: T.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const ring = (r: number, z: number) => part(new T.TorusGeometry(r, 0.017, 8, 64), brass, 0, 0, z);
  const bar = (x: number, y: number, h: number, a: number, accent = false) => {
    const mesh = part(new T.BoxGeometry(0.043, h, 0.07), accent ? ruby : enamel, x, y, 0.09);
    mesh.rotation.z = a;
  };
  ring(0.7, 0.04);
  if (slug === 'reliquary-tc') {
    for (let i = 0; i < 3; i++) ring(0.22 + i * 0.16, 0.06 + i * 0.032);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      bar(0.42 * Math.sin(a), 0.42 * Math.cos(a), 0.44, -a, i === 0);
    }
    part(new T.OctahedronGeometry(0.16), brass, 0, 0, 0.16);
  } else if (slug === 'audio-forge' || slug === 'aetheris-rs') {
    for (let i = -9; i <= 9; i++) {
      const h =
        slug === 'audio-forge'
          ? 0.09 + Math.abs(Math.cos(i * 0.83)) * (1 - Math.abs(i) / 11)
          : 0.14 + ((i + 9) % 5) * 0.13;
      bar(i * 0.066, 0, h, 0, i === 0);
    }
  } else if (['agent-graph', 'caravanserai', 'alexandria-mcp', 'deepmind-math-ds'].includes(slug)) {
    const count =
      slug === 'agent-graph' ? 5 : slug === 'caravanserai' ? 3 : slug === 'alexandria-mcp' ? 7 : 6;
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count;
      bar(0.26 * Math.sin(a), 0.26 * Math.cos(a), 0.52, -a);
      part(
        new T.SphereGeometry(0.083, 16, 10),
        i === 0 ? ruby : brass,
        0.54 * Math.sin(a),
        0.54 * Math.cos(a),
        0.1,
      );
    }
    part(new T.IcosahedronGeometry(0.16, 1), enamel, 0, 0, 0.11);
  } else {
    for (let i = 0; i < 3; i++) {
      const r = 0.21 + 0.17 * i;
      ring(r, 0.085);
      const a = ((slug.charCodeAt(i % slug.length) % 12) * Math.PI) / 6;
      part(
        new T.SphereGeometry(0.059, 16, 10),
        i === 2 ? ruby : enamel,
        r * Math.cos(a),
        r * Math.sin(a),
        0.11,
      );
    }
  }
  return group;
}
