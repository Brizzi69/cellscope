import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';

// D16: Tabletop placement — 0.4 scale gives an ~0.8 m wide cloud at chest height.
// Easiest option: gives a good overview while seated or standing, easy to walk around.
const XR_SCALE    = 0.4;
const XR_POSITION = new THREE.Vector3(0, 1.1, -0.8);  // 1.1 m high, 0.8 m in front

export function initXR({ describe, onCell }) {
  const { renderer, scene, controls, dataGroup } = window.cs;

  renderer.xr.enabled = true;
  document.body.appendChild(VRButton.createButton(renderer));

  // D17: Hand-locked panel (attached to left controller) — always at hand,
  // natural for quick reads, matches the starter code's default.

  renderer.xr.addEventListener('sessionstart', () => {
    dataGroup.scale.setScalar(XR_SCALE);
    dataGroup.position.copy(XR_POSITION);
    controls.enabled = false;
  });

  renderer.xr.addEventListener('sessionend', () => {
    dataGroup.scale.setScalar(1);
    dataGroup.position.set(0, 0, 0);
    dataGroup.quaternion.identity();
    controls.enabled = true;
  });

  const panel = makePanel();
  const raycaster = new THREE.Raycaster();
  const models = new XRControllerModelFactory();
  const controllers = [];

  for (let k = 0; k < 2; k++) {
    const controller = renderer.xr.getController(k);
    controller.add(makeRay());
    controller.addEventListener('selectstart', () => select(controller));
    // D18: World-in-hand navigation via squeeze — no artificial locomotion
    // (safest comfort option, no motion sickness risk).
    controller.addEventListener('squeezestart', () => controller.attach(dataGroup));
    controller.addEventListener('squeezeend',   () => scene.attach(dataGroup));
    scene.add(controller);
    controllers.push(controller);

    const grip = renderer.xr.getControllerGrip(k);
    grip.add(models.createControllerModel(grip));
    scene.add(grip);
  }

  // Info panel attached to left controller (hand-locked)
  controllers[1].add(panel.mesh);
  panel.mesh.position.set(0, 0.06, -0.12);
  panel.mesh.rotation.x = -0.6;
  panel.write(['Point at a cell and', 'pull the trigger']);

  // D19: Ray-casting selection with trigger — standard VR interaction,
  // already implemented in starter code, works with all controller types.
  function select(controller) {
    const { points, uniforms } = window.cs;
    if (!points) return;
    raycaster.setFromXRController(controller);
    raycaster.params.Points.threshold = uniforms.uWorldSize.value
                                      * dataGroup.scale.x / 2;
    const hit = raycaster.intersectObject(points)[0];
    if (!hit) return;
    panel.write(describe(hit.index));
    onCell(hit.index);
  }

  return { panel, controllers, select };
}

function makeRay() {
  const geometry = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0,  0),
    new THREE.Vector3(0, 0, -1),
  ]);
  const line = new THREE.Line(geometry,
    new THREE.LineBasicMaterial({ color: 0xffffff }));
  line.scale.z = 2;
  return line;
}

function makePanel() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.1),
    new THREE.MeshBasicMaterial({ map: texture }),
  );

  function write(lines) {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#eee';
    ctx.font = '32px sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, 20, 50 + i * 48));
    texture.needsUpdate = true;
  }

  return { mesh, write, canvas };
}
