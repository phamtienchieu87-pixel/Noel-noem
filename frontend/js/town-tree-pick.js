import * as THREE from 'three';

export function createTownTreePicker({ treeGroup, camera, canvas, treeHeight, baseY, homes = [] }) {
  const proxy = new THREE.Mesh(new THREE.ConeGeometry(2.55, treeHeight + .7, 20),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  proxy.name = 'square-tree-interaction'; proxy.visible = false;
  proxy.position.y = baseY + (treeHeight + .7) / 2; treeGroup.add(proxy);
  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  return (x, y) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    pointer.set((x - rect.left) / rect.width * 2 - 1, -(y - rect.top) / rect.height * 2 + 1);
    camera.updateMatrixWorld(); treeGroup.updateWorldMatrix(true, true);
    ray.setFromCamera(pointer, camera); ray.far = Infinity;
    const hit = ray.intersectObject(proxy)[0];
    if (!hit) return false;
    ray.far = hit.distance;
    return ray.intersectObjects(homes.map(home => home.house), true).length === 0;
  };
}
