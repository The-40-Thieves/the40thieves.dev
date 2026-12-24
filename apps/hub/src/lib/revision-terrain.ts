import * as T from 'three';
import { revisionHeights } from './atlas';

// The profile along y=0 uses the same samples as the printed commit stamp.
// Fold a fine square grid into a disk and taper its edges into the bezel.
export function relief(sha: string, day: boolean) {
  const samples = revisionHeights(sha);
  const detail = matchMedia('(max-width: 700px)').matches ? 84 : 152;
  const geometry = new T.PlaneGeometry(2, 2, detail, detail);
  const points = geometry.getAttribute('position');
  const phase = samples[4];
  const base = new T.Color(day ? 0x544238 : 0x0e1a2a);
  const snow = new T.Color(day ? 0xfff7dd : 0xd3e5ed);
  const shades = new Float32Array(points.count * 3);
  const tint = new T.Color();
  for (let i = 0; i < points.count; i++) {
    const u = points.getX(i),
      v = points.getY(i);
    const x = u * Math.sqrt(1 - (v * v) / 2),
      y = v * Math.sqrt(1 - (u * u) / 2);
    const edge = Math.max(0, 1 - x * x - y * y);
    const distance = Math.abs(y);
    const t = T.MathUtils.clamp(4 + 4 * x + y * Math.sin(8 * x + phase + 6 * y), 0, 8);
    const j = Math.min(7, Math.floor(t));
    const profile = T.MathUtils.lerp(samples[j], samples[j + 1], t - j) / 33;
    let detailHeight = 0;
    for (const frequency of [12, 26, 55, 103]) {
      detailHeight +=
        (Math.sin(x * frequency + phase + Math.sin(frequency * y)) *
          Math.sin(frequency * y) *
          0.76) /
        frequency;
    }
    const z =
      Math.max(
        0,
        profile * 0.73 * Math.exp(-3.6 * distance) + detailHeight * Math.min(1, 6 * distance),
      ) * Math.min(1, edge * 2.3);
    points.setXYZ(i, x * 0.771, y * 0.771, z + 0.013);
    tint
      .copy(base)
      .lerp(snow, Math.min(1, z * 1.68) ** 1.65)
      .toArray(shades, i * 3);
  }
  geometry.setAttribute('color', new T.BufferAttribute(shades, 3));
  geometry.computeVertexNormals();
  const surface = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.14,
    flatShading: true,
  });
  // Screen-space antialiasing keeps the elevation contours fine as the map tilts.
  surface.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float altitude;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n altitude=position.z;',
      );
    shader.fragmentShader =
      'varying float altitude;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      float level = altitude*19.;
      float width = clamp(fwidth(level), .006, .35);
      float contour = 1.-smoothstep(.08*width, .8*width, abs(fract(level+.5)-.5));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.94,.52,.15), .42*contour);
    `,
      );
  };
  return new T.Mesh(geometry, surface);
}
