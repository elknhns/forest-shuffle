import { BufferGeometry, CylinderGeometry, DirectionalLight, DoubleSide, FrontSide, Group, HemisphereLight, Mesh, MeshStandardMaterial, OrthographicCamera, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

/** Shows models next to each other on a turntable, all at the same height. Returns a clean-up function. */
export function createModelStage(container: HTMLElement, geometries: BufferGeometry[], smooth: boolean): () => void {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  container.append(renderer.domElement);

  const scene = new Scene();
  const material = new MeshStandardMaterial({ vertexColors: true, flatShading: !smooth, roughness: 0.9, side: smooth ? DoubleSide : FrontSide });
  const sizes = geometries.map((geometry) => {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    return { height: max.y - min.y, depth: max.z - min.z };
  });
  const scale = 2 / Math.max(...sizes.map(({ height }) => height));
  const meshes = geometries.map((geometry, index) => {
    const mesh = new Mesh(geometry, material);
    mesh.scale.setScalar(scale);
    mesh.position.z = (index - (geometries.length - 1) / 2) * -1.3;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  });
  scene.add(...meshes, new HemisphereLight("#eef6ff", "#8d9468", 1.7));

  const ground = new Mesh(new CylinderGeometry(2.3, 2.2, 0.1, 64), new MeshStandardMaterial({ color: "#93b56a", roughness: 1 }));
  ground.position.y = -0.05;
  ground.receiveShadow = true;
  const sun = new DirectionalLight("#fff0d4", 2.7);
  sun.position.set(2.5, 5, 3.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, far: 14 });
  scene.add(ground, sun);

  const camera = new PerspectiveCamera(35, 1, 0.05, 50);
  camera.position.copy(new Vector3(0.55, 0.42, 1).normalize().multiplyScalar(geometries.length > 1 ? 8 : 5.4));
  camera.position.y += 1;
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.95, 0);
  controls.maxPolarAngle = Math.PI * 0.52;
  controls.update();

  const render = () => renderer.render(scene, camera);
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = container;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    render();
  };
  controls.addEventListener("change", render);
  const observer = new ResizeObserver(resize);
  observer.observe(container);

  return () => {
    observer.disconnect();
    controls.dispose();
    material.dispose();
    ground.geometry.dispose();
    ground.material.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}

/** Draws many models at once in a grid, each filling its own cell. Returns a clean-up function. */
export function createContactSheet(container: HTMLElement, geometries: BufferGeometry[], columns: number, turn: number, tilt: number): () => void {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.append(renderer.domElement);
  const { clientWidth: width, clientHeight: height } = container;
  renderer.setSize(width, height);

  const scene = new Scene();
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: DoubleSide });
  const rows = Math.ceil(geometries.length / columns);
  geometries.forEach((geometry, index) => {
    geometry.computeBoundingSphere();
    const { center, radius } = geometry.boundingSphere!;
    const holder = new Group();
    const mesh = new Mesh(geometry, material);
    mesh.position.copy(center).negate();
    holder.add(mesh);
    holder.scale.setScalar(0.56 / radius);
    holder.rotation.set(tilt, turn, 0, "XYZ");
    holder.position.set((index % columns) - (columns - 1) / 2, (rows - 1) / 2 - Math.floor(index / columns), 0);
    scene.add(holder);
  });
  const sun = new DirectionalLight("#fff0d4", 2.7);
  sun.position.set(1.5, 4, 4);
  scene.add(sun, new HemisphereLight("#eef6ff", "#8d9468", 1.7));

  const halfHeight = Math.max(rows / 2, columns / 2 / (width / height));
  const camera = new OrthographicCamera((-halfHeight * width) / height, (halfHeight * width) / height, halfHeight, -halfHeight, 0.1, 20);
  camera.position.z = 8;
  renderer.render(scene, camera);
  return () => {
    material.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
