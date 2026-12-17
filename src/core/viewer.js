import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createViewer(container) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1c23);
  scene.environmentIntensity = 0.7;

  const initialWidth = Math.max(1, container.clientWidth);
  const initialHeight = Math.max(1, container.clientHeight);
  const camera = new THREE.PerspectiveCamera(45, initialWidth / initialHeight, 0.05, 100);
  camera.position.set(0, 0.95, 2.7);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(initialWidth, initialHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  container.appendChild(renderer.domElement);

  const ambientLight = new THREE.AmbientLight(0xffffff, 1.3);
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
  const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.6);
  const rimLight = new THREE.DirectionalLight(0xffffff, 0.5);
  keyLight.position.set(2.5, 4, 2.5);
  fillLight.position.set(-2, 3, -3);
  rimLight.position.set(0, 3, -3);
  keyLight.shadow.mapSize.set(512, 512);
  keyLight.shadow.bias = -0.0001;
  scene.add(ambientLight, keyLight, fillLight, rimLight);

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
  let animationUpdate = null;
  let onResume = null;
  let lastFrameTime = 0;
  let pmremGenerator = null;
  let environmentTarget = null;
  let shadowFloor = null;
  let shadowEnabled = false;

  const lightingPresets = {
    studio: { key: 1.6, fill: 0.6, rim: 0.5, ambient: 1.3, exposure: 1, environment: 0.7, angle: 45, keyColor: '#ffffff', fillColor: '#dbeafe', rimColor: '#ffffff' },
    gloss: { key: 2.3, fill: 0.35, rim: 1.1, ambient: 0.8, exposure: 1.05, environment: 0.9, angle: 35, keyColor: '#ffffff', fillColor: '#dbeafe', rimColor: '#ffffff' },
    sunset: { key: 1.8, fill: 0.45, rim: 0.8, ambient: 0.9, exposure: 1, environment: 0.65, angle: 25, keyColor: '#ffd0a1', fillColor: '#f1a47d', rimColor: '#ffb56d' },
    moonlight: { key: 1.25, fill: 0.7, rim: 1, ambient: 0.65, exposure: 1.15, environment: 0.8, angle: 200, keyColor: '#cbdcff', fillColor: '#a9c5ff', rimColor: '#d5e5ff' },
    flat: { key: 0.8, fill: 0.8, rim: 0.25, ambient: 1.6, exposure: 1, environment: 0.4, angle: 45, keyColor: '#ffffff', fillColor: '#ffffff', rimColor: '#ffffff' }
  };

  function renderFrame() {
    renderer.render(scene, camera);
  }

  function animate() {
    animationFrame = 0;
    if (disposed || document.hidden) return;
    const now = performance.now();
    const deltaTime = lastFrameTime ? Math.min((now - lastFrameTime) / 1000, 1 / 30) : 0;
    lastFrameTime = now;
    animationUpdate?.(deltaTime);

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
      lastFrameTime = 0;
      cameraTransition = null;
      return;
    }
    lastFrameTime = 0;
    onResume?.();
    controls.update();
    renderFrame();
    start();
  }

  function handleResize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    renderFrame();
  }

  controls.addEventListener('start', () => {
    cameraTransition = null;
  });
  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);
  window.addEventListener('resize', handleResize);
  window.visualViewport?.addEventListener('resize', handleResize);
  document.addEventListener('visibilitychange', handleVisibilityChange);
  handleResize();
  start();

  const viewPresets = {
    full: { position: new THREE.Vector3(0, 0.95, 2.7), target: new THREE.Vector3(0, 0.85, 0) },
    face: { position: new THREE.Vector3(0, 1.48, 0.78), target: new THREE.Vector3(0, 1.46, 0) },
    back: { position: new THREE.Vector3(0, 0.95, -2.7), target: new THREE.Vector3(0, 0.85, 0) }
  };

  function setEnvironmentEnabled(enabled) {
    if (enabled && !environmentTarget) {
      pmremGenerator ||= new THREE.PMREMGenerator(renderer);
      const environment = new RoomEnvironment();
      environmentTarget = pmremGenerator.fromScene(environment);
      environment.traverse(object => {
        object.geometry?.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material?.dispose();
      });
    }
    scene.environment = enabled ? environmentTarget?.texture || null : null;
    renderFrame();
  }

  function setShadowEnabled(enabled, model) {
    shadowEnabled = Boolean(enabled);
    renderer.shadowMap.enabled = shadowEnabled;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    keyLight.castShadow = shadowEnabled;
    for (const object of model?.root ? [model.root] : []) {
      object.traverse(child => {
        if (child.isMesh) {
          child.castShadow = shadowEnabled;
          child.receiveShadow = shadowEnabled;
        }
      });
    }
    if (shadowEnabled && !shadowFloor) {
      shadowFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(20, 20),
        new THREE.ShadowMaterial({ opacity: 0.25 })
      );
      shadowFloor.rotation.x = -Math.PI / 2;
      shadowFloor.position.y = 0.001;
      shadowFloor.receiveShadow = true;
      scene.add(shadowFloor);
    } else if (!shadowEnabled && shadowFloor) {
      scene.remove(shadowFloor);
      shadowFloor.geometry.dispose();
      shadowFloor.material.dispose();
      shadowFloor = null;
    }
    renderFrame();
  }

  return {
    scene,
    camera,
    renderer,
    controls,
    transformControls,
    ambientLight,
    keyLight,
    render: renderFrame,
    setAnimationUpdate(callback) {
      animationUpdate = callback;
    },
    setOnResume(callback) {
      onResume = callback;
    },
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
    setLightingPreset(name) {
      const preset = lightingPresets[name];
      if (!preset) return null;
      keyLight.intensity = preset.key;
      fillLight.intensity = preset.fill;
      rimLight.intensity = preset.rim;
      ambientLight.intensity = preset.ambient;
      renderer.toneMappingExposure = preset.exposure;
      scene.environmentIntensity = preset.environment;
      const radians = THREE.MathUtils.degToRad(preset.angle);
      keyLight.position.set(Math.sin(radians) * 3.5, 4, Math.cos(radians) * 3.5);
      keyLight.color.set(preset.keyColor);
      fillLight.color.set(preset.fillColor);
      rimLight.color.set(preset.rimColor);
      renderFrame();
      return { ...preset };
    },
    setLightValue(light, value) {
      const lights = { key: keyLight, fill: fillLight, rim: rimLight };
      if (!lights[light]) return;
      lights[light].intensity = value;
      renderFrame();
    },
    setLightColor(light, color) {
      const lights = { key: keyLight, fill: fillLight, rim: rimLight };
      if (!lights[light]) return;
      lights[light].color.set(color);
      renderFrame();
    },
    setToneExposure(value) {
      renderer.toneMappingExposure = value;
      renderFrame();
    },
    setEnvironmentEnabled,
    setEnvironmentIntensity(value) {
      scene.environmentIntensity = value;
      renderFrame();
    },
    setShadowEnabled,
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
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      controls.dispose();
      transformControls.dispose();
      transformControls.detach();
      scene.remove(transformHelper);
      setShadowEnabled(false);
      scene.environment = null;
      environmentTarget?.dispose();
      pmremGenerator?.dispose();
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
