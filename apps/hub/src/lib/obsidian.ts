import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Display-referred studio lighting. Analytic strip lights let the highlights travel
// across the lathed surfaces without an HDR environment or an extra render pass.
const vertexShader = `
  varying vec3 n, p, eye;
  void main(){
    p = position;
    n = normalMatrix * normal;
    vec4 view = modelViewMatrix * vec4(position,1.);
    eye = -view.xyz;
    gl_Position = projectionMatrix * view;
  }
`;
const fragmentShader = `
  varying vec3 n, p, eye;
  uniform float day, finish, sweep;
  float softbox(float u,float w){return 1. - smoothstep(0.,w,abs(u));}
  void main(){
    vec3 N = normalize(n);
    vec3 R = reflect(-normalize(eye),N);
    float r = length(p.xy);
    float a = atan(p.y,p.x);
    float edge = pow(max(1.-abs(N.z),0.),3.);
    float u = dot(R,vec3(.78,.42,-.35))+dot(p.xy,vec2(.32,.18))+sweep;
    float gleam = softbox(u+.59,.46) + .7*softbox(u-.58,.22);
    float strip = softbox(u+.69,.042)+.7*softbox(u-.46,.03);
    float radial = pow(abs(cos(a+.79+sweep)),8.);
    float light = .16 + .46*gleam + .21*strip + .23*radial + .13*N.y + .17*edge;
    float grain = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
    float brush = .024*sin(1400.*r)*clamp(1.-fwidth(r)*320.,0.,1.);
    vec3 silver = vec3(.91,.945,1.);
    vec3 gold = mix(vec3(1.,.81,.55),vec3(.92,.65,.31),day);
    vec3 color = silver * (light * (.46+.32*day) + day*.31 + brush);
    if(finish==1.) color = silver*(.07+.26*day+light*.93);
    if(finish==2.) color = silver*(.02+light*.14+day*.18);
    if(finish==3.) color = gold*(.13+light*.91) + .23*strip;
    if(finish==4.){
      // Convex crystal above the inset dial. A darker edge sits beneath the lip.
      float reflection = softbox(u+.54,.42) + .38*softbox(u-.31,.18);
      color = mix(vec3(.036,.047,.065)+silver*.22*reflection,
                  vec3(.73,.71,.675)+.28*reflection,day);
      color *= 1.-.41*smoothstep(.38,.525,r);
    }
    if(finish==5.) color = vec3(.79,.04,.06)*(.64+light)+.23*strip;
    if(finish==6.) {
      color = mix(gold*(.56+.59*light)+.2*gleam,silver*(.045+.26*light),day);
      if (r<.4) color *= mix(.35,1.,smoothstep(.15,.85,N.z));
    }
    gl_FragColor = vec4(color+grain*.046,1.);
  }
`;

export async function createInstrument(canvas: HTMLCanvasElement, signal: AbortSignal) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  if (!gl) throw Error('No WebGL');
  const response = await fetch('/brand/obsidian.bin', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
  });
  if (!response.ok || !response.body) throw Error('Missing instrument');
  const data = response.body.pipeThrough(new DecompressionStream('gzip'));
  const model = (
    await new GLTFLoader().parseAsync(await new Response(data).arrayBuffer(), '/brand/')
  ).scene;
  signal.throwIfAborted();
  function part(name: string) {
    const object = model.getObjectByName(name);
    if (!object) throw Error('Missing instrument part ' + name);
    return object;
  }
  const outer = part('Case'),
    inner = part('Gimbal'),
    dial = part('Dial');
  const needle = part('Needle'),
    mark = part('Emblem');
  dial.add(needle, mark);
  const day = { value: 0 },
    sweep = { value: 0 };
  const finishes = ['Titanium', 'Edge', 'Recess', 'Gold', 'Crystal', 'Lacquer', 'Inlay'];
  const materials = finishes.map(
    (_, finish) =>
      new T.ShaderMaterial({
        uniforms: { day, sweep, finish: { value: finish } },
        vertexShader,
        fragmentShader,
      }),
  );
  const meshes: T.Mesh[] = [];
  model.traverse((object) => {
    if (!(object instanceof T.Mesh)) return;
    const mesh = object as T.Mesh<T.BufferGeometry, T.Material>;
    const finish = finishes.indexOf(mesh.material.name);
    mesh.material.dispose();
    mesh.material = materials[finish] ?? materials[0];
    meshes.push(mesh);
  });
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  renderer.setClearColor(0, 0);
  const camera = new T.PerspectiveCamera(29, 1, 0.1, 12);
  camera.position.z = 4.4;
  const scene = new T.Scene();
  scene.add(model);
  function resize() {
    const size = Math.max(
      1,
      Math.round(
        Math.min(
          canvas.clientWidth * Math.min(2, devicePixelRatio),
          canvas.clientWidth < 360 ? 540 : 1024,
        ),
      ),
    );
    if (size !== canvas.width || size !== canvas.height) renderer.setSize(size, size, false);
  }
  return {
    resize,
    render(t: number, x: number, y: number, angle: number, opening = 0) {
      day.value = Number(document.documentElement.dataset.theme === 'light');
      // Unseat the two rings, turn independently, and settle back into the case.
      const spread = opening + (1 - opening) * 0.48 * Math.pow(0.5 - 0.5 * Math.cos(t * 0.39), 4);
      sweep.value = 0.14 * Math.sin(0.47 * t) + x * 0.1 + 0.31 * opening;
      model.rotation.set(
        -0.39 + y * 0.12 + 0.095 * Math.sin(0.46 * t) - opening * 0.38,
        -0.52 + x * 0.16 + 0.16 * Math.sin(t * 0.36) + opening * 0.29,
        -0.09,
      );
      model.position.y = 0.023 * Math.sin(0.85 * t);
      outer.rotation.set(-0.07 - spread * 0.21, -0.07 + 0.08 * Math.sin(t * 0.44), t * 0.093);
      inner.rotation.set(0.04 + 0.09 * Math.sin(t * 0.54), 0.025 + spread * 0.32, -t * 0.16);
      outer.position.z = -0.07 - 0.18 * spread - 0.15 * opening;
      inner.position.z = 0.035 + 0.045 * spread;
      dial.position.z = 0.075 + 0.18 * spread + 0.08 * opening;
      mark.position.z = opening * 0.12;
      needle.position.z = opening * 0.08;
      camera.zoom = 1 - opening * 0.17;
      camera.updateProjectionMatrix();
      dial.rotation.set(0.09, 0.11, 0.06);
      needle.rotation.z = angle;
      renderer.render(scene, camera);
    },
    dispose() {
      for (const mesh of meshes) mesh.geometry.dispose();
      for (const material of materials) material.dispose();
      renderer.dispose();
    },
  };
}
