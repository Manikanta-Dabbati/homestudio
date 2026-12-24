import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

/**
 * Exports the `house-root` group (excluding sky, lights, camera helpers, and transform gizmos)
 * as a self-contained binary glTF 2.0 (.glb) ArrayBuffer with embedded PBR materials and procedural textures.
 */
export async function exportHouseRootToGlb(rootGroup: THREE.Group): Promise<ArrayBuffer> {
  rootGroup.updateMatrixWorld(true);

  // Clone material states without selection emissive glow or clipping planes for clean glTF export
  const savedState: Array<{ mat: THREE.MeshStandardMaterial; emissive: THREE.Color; emissiveIntensity: number }> = [];
  rootGroup.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial && m.emissiveIntensity > 0) {
          savedState.push({ mat: m, emissive: m.emissive.clone(), emissiveIntensity: m.emissiveIntensity });
          m.emissive.set('#000000');
          m.emissiveIntensity = 0;
        }
      }
    }
  });

  const exporter = new GLTFExporter();
  try {
    const result = await exporter.parseAsync(rootGroup, {
      binary: true,
      onlyVisible: true,
      includeCustomExtensions: false,
    });
    if (!(result instanceof ArrayBuffer)) {
      throw new Error('GLB export did not return binary output.');
    }
    return result;
  } finally {
    for (const s of savedState) {
      s.mat.emissive.copy(s.emissive);
      s.mat.emissiveIntensity = s.emissiveIntensity;
    }
  }
}

export function downloadBinaryFile(filename: string, data: ArrayBuffer | Blob, mime: string): void {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
