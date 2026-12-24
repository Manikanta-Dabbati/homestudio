import type { Scene } from '../scene/types';
import { renderFloorPlanToSvg } from './exportSvg';

export async function renderFloorPlanToPngBlob(
  scene: Scene,
  floorId: string,
  widthPx: number,
  heightPx: number,
  showDimensions = true,
  showLabels = true,
): Promise<Blob> {
  const svgStr = renderFloorPlanToSvg(scene, floorId, { widthPx, heightPx, showDimensions, showLabels });
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to rasterize SVG floor plan.'));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = widthPx;
    canvas.height = heightPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable.');
    ctx.fillStyle = '#faf9f6';
    ctx.fillRect(0, 0, widthPx, heightPx);
    ctx.drawImage(img, 0, 0, widthPx, heightPx);

    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!pngBlob) throw new Error('PNG encoding failed.');
    return pngBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function renderThumbnailBase64(scene: Scene): Promise<string | undefined> {
  if (typeof document === 'undefined' || scene.floors.length === 0) return undefined;
  const floor0 = [...scene.floors].sort((a, b) => a.index - b.index)[0];
  try {
    const blob = await renderFloorPlanToPngBlob(scene, floor0.id, 320, 200, false, false);
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  } catch {
    return undefined;
  }
}
