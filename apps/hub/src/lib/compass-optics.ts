import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { relief } from './revision-terrain';
import { instrument } from './instrument';

export async function createOptics(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  sha?: string,
  slug?: string,
) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  if (!gl) throw Error('WebGL unavailable');
  const response = await fetch('/brand/survey.glb', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!response.ok) throw Error('Missing survey model');
  const model = (await new GLTFLoader().parseAsync(await response.arrayBuffer(), '/brand/')).scene;
  signal.throwIfAborted();
  const ring = model.getObjectByName('Limb');
  const needle = model.getObjectByName('Bearing');
  if (!ring || !needle || gl.isContextLost()) throw Error('Instrument unavailable');
  const limb = ring,
    index = needle;
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.setClearColor(0, 0);
  const studio = new RoomEnvironment();
  const probe = new T.PMREMGenerator(renderer);
  const environment = probe.fromScene(studio, 0.04, 0.1, 100, { size: 64 });
  studio.dispose();
  probe.dispose();
  const scene = new T.Scene();
  scene.environment = environment.texture;
  const camera = new T.OrthographicCamera(-1.02, 1.02, 1.02, -1.02, 0.1, 10);
  camera.position.z = 4;
  const key = new T.DirectionalLight(0xffeddb, 2.85);
  const rim = new T.DirectionalLight(0xbadfff, 0.8);
  rim.position.set(2, 1, 0.6);
  scene.add(model, key, rim);
  const terrain = sha ? relief(sha, document.documentElement.dataset.theme === 'light') : null;
  if (terrain) {
    // A single small depth pass gives the ridge a cast shadow under grazing light.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    Object.assign(key.shadow.camera, {
      left: -1.2,
      right: 1.2,
      top: 1.2,
      bottom: -1.2,
      near: 0.1,
      far: 8,
    });
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias = 0.006;
    terrain.castShadow = terrain.receiveShadow = true;
    const back = new T.Mesh(
      new T.CylinderGeometry(0.77, 0.77, 0.125, 96),
      new T.MeshStandardMaterial({ color: 0x19212e, metalness: 0.7, roughness: 0.4 }),
    );
    back.rotation.x = Math.PI / 2;
    back.position.z = -0.054;
    model.add(terrain, back);
  }
  const compact = matchMedia('(max-width: 850px)');
  let face: T.Group | undefined;
  function render(x: number, y: number, bearing: number, spread = 0, showFace = false) {
    if (terrain && slug) {
      if (showFace && !face) {
        face = instrument(slug);
        model.add(face);
      }
      terrain.visible = !showFace;
      if (face) {
        face.visible = showFace;
        face.position.z = spread * 0.18;
        face.rotation.z = spread * -0.4;
      }
    }
    const size = Math.max(
      1,
      Math.min(
        compact.matches ? 576 : 1024,
        Math.round(canvas.clientWidth * Math.min(devicePixelRatio, compact.matches ? 1.5 : 2)),
      ),
    );
    if (canvas.width !== size || canvas.height !== size) renderer.setSize(size, size, false);
    const day = document.documentElement.dataset.theme === 'light';
    scene.environmentIntensity = day ? 0.64 : 0.39;
    renderer.toneMappingExposure = day ? 0.9 : 0.85;
    key.position.set(-2 + 1.5 * Math.sin(x), 2.3 - y, 2);
    model.rotation.set(terrain ? -y : y * 0.102, terrain ? 0 : x * 0.102, terrain ? x : 0);
    index.rotation.z = bearing;
    limb.rotation.z = terrain ? spread * 0.25 : x * 0.08;
    if (terrain) {
      limb.position.z = spread * 0.35;
      index.position.z = spread * 0.72;
      model.position.y = -Math.sin(y) * (0.13 + spread * 0.27);
      camera.zoom = 0.9 - spread * 0.12;
      camera.updateProjectionMatrix();
    }
    renderer.render(scene, camera);
  }
  return {
    render,
    dispose() {
      model.traverse((child) => {
        if (child instanceof T.Mesh) {
          const mesh = child as T.Mesh;
          mesh.geometry.dispose();
          for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            material.dispose();
          }
        }
      });
      key.shadow.dispose();
      environment.dispose();
      renderer.dispose();
    },
  };
}
