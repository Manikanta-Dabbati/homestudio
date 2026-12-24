export const MAX_GLB_BYTES = 15 * 1024 * 1024;
export const MAX_GLB_VERTICES = 300_000;
export const MAX_GLB_MESHES = 500;

export interface GlbValidationResult {
  valid: boolean;
  error?: string;
  meshCount?: number;
  vertexCount?: number;
}

/**
 * Validates a binary glTF 2.0 (.glb) buffer for size, magic bytes, JSON chunk integrity,
 * absence of external buffer/image URIs, and mesh/vertex geometry limits.
 */
export function validateGlbBytes(buffer: ArrayBuffer): GlbValidationResult {
  if (buffer.byteLength > MAX_GLB_BYTES) {
    return { valid: false, error: 'GLB file exceeds the 15 MB size limit.' };
  }
  if (buffer.byteLength < 20) {
    return { valid: false, error: 'Invalid GLB file: header is truncated.' };
  }

  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const totalLen = view.getUint32(8, true);

  if (magic !== 0x46546c67) {
    return { valid: false, error: 'Invalid GLB file: missing glTF binary header.' };
  }
  if (version !== 2) {
    return { valid: false, error: 'Only glTF 2.0 (.glb) binary assets are supported.' };
  }
  if (totalLen > buffer.byteLength || totalLen < 20) {
    return { valid: false, error: 'Corrupt GLB length header.' };
  }

  const chunkLen = view.getUint32(12, true);
  const chunkType = view.getUint32(16, true);
  if (chunkType !== 0x4e4f534a || chunkLen <= 0 || 20 + chunkLen > buffer.byteLength) {
    return { valid: false, error: 'GLB is missing a valid JSON chunk.' };
  }

  const jsonText = new TextDecoder('utf-8').decode(new Uint8Array(buffer, 20, chunkLen));
  let root: Record<string, unknown>;
  try {
    root = JSON.parse(jsonText) as Record<string, unknown>;
  } catch {
    return { valid: false, error: 'GLB JSON chunk cannot be parsed.' };
  }

  const buffers = Array.isArray(root.buffers) ? (root.buffers as Array<Record<string, unknown>>) : [];
  for (const b of buffers) {
    if (typeof b?.uri === 'string' && b.uri.trim().length > 0) {
      return { valid: false, error: 'GLB files with external buffer URIs are not allowed.' };
    }
  }

  const images = Array.isArray(root.images) ? (root.images as Array<Record<string, unknown>>) : [];
  for (const img of images) {
    if (typeof img?.uri === 'string' && img.uri.trim().length > 0) {
      return { valid: false, error: 'GLB files with external image URIs are not allowed.' };
    }
  }

  const meshes = Array.isArray(root.meshes) ? (root.meshes as Array<Record<string, unknown>>) : [];
  if (meshes.length > MAX_GLB_MESHES) {
    return { valid: false, error: `GLB exceeds maximum of ${MAX_GLB_MESHES} meshes.` };
  }

  const accessors = Array.isArray(root.accessors) ? (root.accessors as Array<Record<string, unknown>>) : [];
  let vertexCount = 0;
  for (const mesh of meshes) {
    const prims = Array.isArray(mesh?.primitives) ? (mesh.primitives as Array<Record<string, unknown>>) : [];
    for (const prim of prims) {
      const attrs = (prim?.attributes ?? {}) as Record<string, unknown>;
      const posIdx = attrs.POSITION;
      if (typeof posIdx === 'number' && posIdx >= 0 && posIdx < accessors.length) {
        const cnt = accessors[posIdx]?.count;
        if (typeof cnt === 'number') vertexCount += cnt;
      }
    }
  }

  if (vertexCount > MAX_GLB_VERTICES) {
    return {
      valid: false,
      error: `GLB vertex count (${vertexCount.toLocaleString()}) exceeds limit of ${MAX_GLB_VERTICES.toLocaleString()}.`,
    };
  }

  return { valid: true, meshCount: meshes.length, vertexCount };
}
