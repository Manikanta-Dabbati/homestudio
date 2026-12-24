/// <reference types="vite/client" />

declare module 'gltf-validator' {
  export interface GltfValidationReport {
    issues: {
      numErrors: number;
      numWarnings: number;
      numInfos: number;
      numHints: number;
      messages: Array<{ code: string; message: string; severity: number; pointer?: string }>;
    };
  }
  export function validateBytes(data: Uint8Array, options?: Record<string, unknown>): Promise<GltfValidationReport>;
}
