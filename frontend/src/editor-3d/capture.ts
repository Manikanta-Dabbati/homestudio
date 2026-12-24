import * as THREE from 'three';
import type { Viewport3DHandle } from './Viewport3D';

export async function captureViewportPng(
  handle: Viewport3DHandle,
  width: number,
  height: number,
): Promise<Blob> {
  const gl = handle.getRenderer();
  const threeScene = handle.getThreeScene();
  const camera = handle.getCamera();
  if (!gl || !threeScene || !camera) {
    throw new Error('3D viewport is not mounted.');
  }

  const clampedW = Math.max(320, Math.min(4096, Math.round(width)));
  const clampedH = Math.max(240, Math.min(4096, Math.round(height)));

  const prevSize = new THREE.Vector2();
  gl.getSize(prevSize);
  const prevDpr = gl.getPixelRatio();
  const prevAspect = camera instanceof THREE.PerspectiveCamera ? camera.aspect : null;

  try {
    gl.setPixelRatio(1);
    gl.setSize(clampedW, clampedH, false);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.aspect = clampedW / clampedH;
      camera.updateProjectionMatrix();
    }
    gl.render(threeScene, camera);

    const blob = await new Promise<Blob | null>((resolve) => gl.domElement.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Failed to encode 3D capture PNG.');
    return blob;
  } finally {
    gl.setPixelRatio(prevDpr);
    gl.setSize(prevSize.x, prevSize.y, false);
    if (camera instanceof THREE.PerspectiveCamera && prevAspect !== null) {
      camera.aspect = prevAspect;
      camera.updateProjectionMatrix();
    }
    gl.render(threeScene, camera);
  }
}
