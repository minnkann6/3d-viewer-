import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';

export function createViewer(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1c23);

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.05, 100);
  camera.position.set(0, 0.95, 2.7);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const ambientLight = new THREE.AmbientLight(0xffffff, 1.3);
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
  const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.6);
  keyLight.position.set(2.5, 4, 2.5);
  fillLight.position.set(-2, 3, -3);
  scene.add(ambientLight, keyLight, fillLight);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.85, 0);
  controls.enableDamping = true;
  const transformControls = new TransformControls(camera, renderer.domElement);
  const transformHelper = transformControls.getHelper();
  transformHelper.visible = false;
  scene.add(transformHelper);
  transformControls.addEventListener('dragging-changed', event => {
    controls.enabled = !event.value;
  });

  let animationFrame = 0;
  let cameraTransition = null;
  let disposed = false;

  function renderFrame() {
    renderer.render(scene, camera);
  }

  function animate() {
    animationFrame = 0;
    if (disposed || document.hidden) return;

    if (cameraTransition) {
      camera.position.lerp(cameraTransition.position, 0.12);
      controls.target.lerp(cameraTransition.target, 0.12);
      if (camera.position.distanceTo(cameraTransition.position) < 0.01) {
        camera.position.copy(cameraTransition.position);
        controls.target.copy(cameraTransition.target);
        cameraTransition = null;
      }
    }

    controls.update();
    renderFrame();
    animationFrame = window.requestAnimationFrame(animate);
  }

  function start() {
    if (!disposed && !document.hidden && !animationFrame) {
      animationFrame = window.requestAnimationFrame(animate);
    }
  }

  function stop() {
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      stop();
      cameraTransition = null;
      return;
    }
    controls.update();
    renderFrame();
    start();
  }

  function handleResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderFrame();
  }

  controls.addEventListener('start', () => {
    cameraTransition = null;
  });
  window.addEventListener('resize', handleResize);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  start();

  const viewPresets = {
    full: { position: new THREE.Vector3(0, 0.95, 2.7), target: new THREE.Vector3(0, 0.85, 0) },
    face: { position: new THREE.Vector3(0, 1.48, 0.78), target: new THREE.Vector3(0, 1.46, 0) },
    back: { position: new THREE.Vector3(0, 0.95, -2.7), target: new THREE.Vector3(0, 0.85, 0) }
  };

  return {
    scene,
    camera,
    renderer,
    controls,
    transformControls,
    ambientLight,
    keyLight,
    render: renderFrame,
    setBackground(color) {
      scene.background.set(color);
      renderFrame();
    },
    setView(name) {
      const preset = viewPresets[name];
      if (!preset) return;
      cameraTransition = {
        position: preset.position.clone(),
        target: preset.target.clone()
      };
      start();
    },
    setGizmo(object, enabled) {
      if (enabled && object) {
        transformControls.attach(object);
        transformHelper.visible = true;
      } else {
        transformControls.detach();
        transformHelper.visible = false;
        controls.enabled = true;
      }
      renderFrame();
    },
    setGizmoMode(mode) {
      transformControls.setMode(mode);
      renderFrame();
    },
    setLightIntensity(intensity) {
      keyLight.intensity = intensity;
      ambientLight.intensity = intensity * 0.8;
      renderFrame();
    },
    setLightAngle(degrees) {
      const radians = THREE.MathUtils.degToRad(degrees);
      keyLight.position.set(Math.sin(radians) * 3.5, 4, Math.cos(radians) * 3.5);
      renderFrame();
    },
    setWireframe(enabled, materials) {
      for (const material of materials) {
        material.wireframe = enabled;
        material.needsUpdate = true;
      }
      renderFrame();
    },
    captureScreenshot() {
      renderFrame();
      return renderer.domElement.toDataURL('image/png');
    },
    dispose() {
      disposed = true;
      stop();
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      controls.dispose();
      transformControls.dispose();
      transformControls.detach();
      scene.remove(transformHelper);
      transformHelper.traverse(object => {
        object.geometry?.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material?.dispose();
      });
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}
