import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;

// --- Renderer ---
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

// --- Scene & Sky ---
const scene = new THREE.Scene();
scene.background = new THREE.Color('#7eb9ea');
scene.fog = new THREE.FogExp2(0x9bc9ec, 0.0022);

// --- Camera & Controls (Desktop + Mobile Touch Ready) ---
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.35, 320);
camera.position.set(32, 28, 36);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.screenSpacePanning = false;
controls.panSpeed = 1.1;
controls.zoomSpeed = 1.1;
controls.rotateSpeed = 0.72;
controls.touches = {
  ONE: THREE.TOUCH.PAN,
  TWO: THREE.TOUCH.DOLLY_ROTATE
};
controls.minPolarAngle = Math.PI * 0.1;
controls.maxPolarAngle = Math.PI * 0.46;
controls.minDistance = 6;
controls.maxDistance = 140;
controls.target.set(0, 0, 0);
controls.update();

// --- Lighting ---
const hemiLight = new THREE.HemisphereLight(0xdaf0ff, 0x3b5934, 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff6e5, 1.7);
sunLight.position.set(45, 58, 32);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1536, 1536);
sunLight.shadow.camera.near = 5;
sunLight.shadow.camera.far = 210;
const shadowBound = 85;
sunLight.shadow.camera.left = -shadowBound;
sunLight.shadow.camera.right = shadowBound;
sunLight.shadow.camera.top = shadowBound;
sunLight.shadow.camera.bottom = -shadowBound;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// --- Clean Flat Buildable Ground Canvas (y = 0) ---
const groundGeom = new THREE.PlaneGeometry(240, 240);
groundGeom.rotateX(-Math.PI / 2);
const groundMat = new THREE.MeshStandardMaterial({
  color: 0x62964b,
  roughness: 0.94,
  metalness: 0.02
});
const groundMesh = new THREE.Mesh(groundGeom, groundMat);
groundMesh.receiveShadow = true;
scene.add(groundMesh);

// Subtle grid helper so scale is easy to judge while building from scratch
const grid = new THREE.GridHelper(160, 40, 0x4c7a39, 0x568741);
grid.position.y = 0.01;
scene.add(grid);

// --- WASD / Arrow-Key Panning ---
const pressedKeys = new Set<string>();
const panForward = new THREE.Vector3();
const panRight = new THREE.Vector3();
const panDelta = new THREE.Vector3();

window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.startsWith('arrow')) {
    pressedKeys.add(k);
  }
});
window.addEventListener('keyup', (ev) => {
  pressedKeys.delete(ev.key.toLowerCase());
});
window.addEventListener('blur', () => {
  pressedKeys.clear();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Render Loop ---
const clock = new THREE.Clock();

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());

  if (pressedKeys.size > 0) {
    camera.getWorldDirection(panForward);
    panForward.y = 0;
    panForward.normalize();
    panRight.crossVectors(panForward, camera.up).normalize();
    panDelta.set(0, 0, 0);
    if (pressedKeys.has('w') || pressedKeys.has('arrowup')) panDelta.add(panForward);
    if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) panDelta.sub(panForward);
    if (pressedKeys.has('d') || pressedKeys.has('arrowright')) panDelta.add(panRight);
    if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) panDelta.sub(panRight);
    if (panDelta.lengthSq() > 0) {
      panDelta.normalize().multiplyScalar((16 + camera.position.y * 0.4) * dt);
      controls.target.add(panDelta);
      camera.position.add(panDelta);
    }
  }

  controls.update();
  renderer.render(scene, camera);
}

animate();
