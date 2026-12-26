import {
  Scene,
  Group,
  OrthographicCamera,
  AmbientLight,
  DirectionalLight,
  WebGLRenderer,
  Mesh,
  MeshStandardMaterial,
  CylinderGeometry,
  BoxGeometry,
} from 'three';

// A single draw per changed state, no animation loop or hidden GPU work.
export function mount(
  host: HTMLElement,
  input: HTMLInputElement,
  label: HTMLElement,
  failed: () => void,
) {
  const canvas = document.createElement('canvas');
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  });
  let disposed = false;
  let width = 0;
  const scene = new Scene(),
    plate = new Group(),
    camera = new OrthographicCamera(-2.45, 2.45, 2.45, -2.45, 0.1, 20);
  camera.position.set(0, 6, 5);
  camera.lookAt(0, 0, 0);
  const lamp = new DirectionalLight(0xfff1dc, 3);
  lamp.position.set(-4, 6, 2);
  scene.add(plate, new AmbientLight(0xffffff, 1.45), lamp);
  const key = input.id === 'decimal';
  const metals = [0x243143, 0xedc585, 0xd33248, 0x8493a8].map(
    (color) => new MeshStandardMaterial({ color, roughness: 0.36, metalness: 0.3 }),
  );
  const drum = new CylinderGeometry(2, 2, 0.35, 72);
  const box = new BoxGeometry(1, 1, 1);
  plate.add(new Mesh(drum, metals[0]));
  const keys = Array.from({ length: key ? 16 : 13 }, (_, i) => {
    const mesh = new Mesh(box, metals[1]);
    mesh.position.set(
      key ? ((i % 4) - 1.5) * 0.66 : (i - 6) * 0.27,
      0,
      key ? (Math.floor(i / 4) - 1.5) * 0.66 : 0,
    );
    plate.add(mesh);
    return mesh;
  });
  let visible = true;
  const render = () => {
    if (disposed || !visible || document.hidden) return;
    const size = Math.min(480, Math.round(host.clientWidth * devicePixelRatio));
    if (!size) return;
    if (size !== width) {
      renderer.setSize(size, size, false);
      width = size;
    }
    const value = input.valueAsNumber,
      valid = input.validity.valid && Number.isFinite(value);
    label.textContent = valid
      ? key
        ? 'Register · ' + value.toString(16).padStart(4, '0').toUpperCase()
        : 'Gain · ' + input.value + ' dB'
      : 'Check the input';
    keys.forEach((mesh, i) => {
      const active = valid && (key ? Boolean(value & (1 << (15 - i))) : true);
      const h = key
        ? active
          ? 0.74
          : 0.12
        : 0.08 + (active ? (0.45 + 0.32 * Math.cos(i * 2.6)) * 10 ** (value / 20) : 0);
      mesh.scale.set(key ? 0.54 : 0.18, h, key ? 0.54 : 0.4);
      mesh.position.y = 0.18 + h / 2;
      const material = metals[active ? (key || h < 1 ? 1 : 2) : 3];
      mesh.material = material;
    });
    renderer.render(scene, camera);
  };
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    render();
  });
  const change = () => {
    queueMicrotask(render);
  };
  const register = input.closest('.conversion')?.querySelector('.register');
  const resize = new ResizeObserver(render);
  const theme = new MutationObserver(render);
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    resize.disconnect();
    observer.disconnect();
    theme.disconnect();
    input.removeEventListener('input', change);
    register?.removeEventListener('click', change);
    document.removeEventListener('visibilitychange', render);
    canvas.removeEventListener('webglcontextlost', failed);
    drum.dispose();
    box.dispose();
    metals.forEach((m) => {
      m.dispose();
    });
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };
  try {
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    host.appendChild(canvas);
    observer.observe(host);
    resize.observe(host);
    input.addEventListener('input', change);
    register?.addEventListener('click', change);
    document.addEventListener('visibilitychange', render);
    canvas.addEventListener('webglcontextlost', failed);
    render();
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
