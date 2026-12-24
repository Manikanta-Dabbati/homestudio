import * as THREE from 'three';
import { degToRad } from '../../scene/coords';
import type { MaterialDef } from '../../scene/types';

const textureCache = new Map<string, THREE.CanvasTexture>();

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  if (Number.isNaN(n)) return [200, 200, 200];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(rgb: [number, number, number], factor: number): string {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] * factor)));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] * factor)));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] * factor)));
  return `rgb(${r},${g},${b})`;
}

// Deterministic pseudo-random generator for reproducible procedural textures
function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawPattern(ctx: CanvasRenderingContext2D, size: number, mat: MaterialDef): void {
  const rgb = hexToRgb(mat.color);
  ctx.fillStyle = mat.color;
  ctx.fillRect(0, 0, size, size);

  const rand = mulberry32(rgb[0] * 65536 + rgb[1] * 256 + rgb[2] + mat.pattern.length * 17);

  if (mat.pattern === 'none') {
    return;
  }

  if (mat.pattern === 'plank' || mat.pattern === 'wood') {
    const rows = mat.pattern === 'plank' ? 8 : 4;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const variation = 0.93 + rand() * 0.14;
      ctx.fillStyle = shade(rgb, variation);
      ctx.fillRect(0, r * rowH, size, rowH);

      // Subtle wood grain streaks
      ctx.strokeStyle = shade(rgb, variation * 0.88);
      ctx.lineWidth = 1;
      for (let g = 0; g < 6; g++) {
        const y = r * rowH + rand() * rowH;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(size * 0.33, y + (rand() - 0.5) * 4, size * 0.66, y + (rand() - 0.5) * 4, size, y);
        ctx.stroke();
      }
      if (mat.pattern === 'plank') {
        ctx.strokeStyle = shade(rgb, 0.7);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, r * rowH);
        ctx.lineTo(size, r * rowH);
        ctx.stroke();
        const jointX = ((r * 137) % size) + 20;
        ctx.beginPath();
        ctx.moveTo(jointX % size, r * rowH);
        ctx.lineTo(jointX % size, (r + 1) * rowH);
        ctx.stroke();
      }
    }
    return;
  }

  if (mat.pattern === 'tile') {
    const cells = 4;
    const step = size / cells;
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        ctx.fillStyle = shade(rgb, 0.96 + rand() * 0.08);
        ctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      }
    }
    ctx.strokeStyle = shade(rgb, 0.72);
    ctx.lineWidth = 4;
    for (let i = 0; i <= cells; i++) {
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * step);
      ctx.lineTo(size, i * step);
      ctx.stroke();
    }
    return;
  }

  if (mat.pattern === 'brick') {
    const rows = 12;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;
    ctx.fillStyle = '#c8c2b8'; // mortar
    ctx.fillRect(0, 0, size, size);
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw / 2);
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = shade(rgb, 0.86 + rand() * 0.24);
        ctx.fillRect(c * cw + offset + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
    return;
  }

  if (mat.pattern === 'roof-tile') {
    const rows = 10;
    const cols = 6;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw / 2);
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = shade(rgb, 0.9 + rand() * 0.18);
        ctx.fillRect(c * cw + offset + 1, r * rh + 1, cw - 2, rh - 2);
      }
      ctx.fillStyle = shade(rgb, 0.68);
      ctx.fillRect(0, (r + 1) * rh - 3, size, 3);
    }
    return;
  }

  if (mat.pattern === 'fabric') {
    ctx.strokeStyle = shade(rgb, 0.9);
    ctx.lineWidth = 1;
    for (let i = 0; i < size; i += 6) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    return;
  }

  if (mat.pattern === 'grass' || mat.pattern === 'gravel' || mat.pattern === 'concrete' || mat.pattern === 'stone') {
    const count = mat.pattern === 'concrete' ? 1400 : 2200;
    const dotSize = mat.pattern === 'gravel' ? 4 : mat.pattern === 'stone' ? 12 : 3;
    for (let i = 0; i < count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const f = mat.pattern === 'stone' ? 0.88 + rand() * 0.2 : 0.82 + rand() * 0.3;
      ctx.fillStyle = shade(rgb, f);
      ctx.fillRect(x, y, dotSize, dotSize);
    }
  }
}

export function getProceduralTexture(mat: MaterialDef): THREE.CanvasTexture | null {
  if (mat.pattern === 'none' || typeof document === 'undefined') return null;

  const key = `${mat.pattern}|${mat.color}|${mat.textureScale.toFixed(3)}|${mat.textureRotationDeg.toFixed(1)}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  drawPattern(ctx, size, mat);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  const scale = Math.max(0.05, mat.textureScale);
  tex.repeat.set(scale, scale);
  tex.center.set(0.5, 0.5);
  tex.rotation = degToRad(mat.textureRotationDeg);
  tex.needsUpdate = true;

  textureCache.set(key, tex);
  return tex;
}

export interface CreateMaterialOptions {
  selected?: boolean;
  clippingPlanes?: THREE.Plane[];
  doubleSided?: boolean;
}

export function createStandardMaterial(
  mat: MaterialDef | undefined,
  fallbackColor = '#d6d3cd',
  opts: CreateMaterialOptions = {},
): THREE.MeshStandardMaterial {
  const tex = mat ? getProceduralTexture(mat) : null;
  const isTransparent = (mat?.opacity ?? 1) < 0.99;
  const m = new THREE.MeshStandardMaterial({
    name: mat?.id ?? 'default',
    color: tex ? '#ffffff' : (mat?.color ?? fallbackColor),
    map: tex ?? undefined,
    roughness: mat?.roughness ?? 0.82,
    metalness: mat?.metalness ?? 0,
    opacity: mat?.opacity ?? 1,
    transparent: isTransparent,
    depthWrite: !isTransparent,
    side: opts.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    clippingPlanes: opts.clippingPlanes ?? [],
    clipShadows: true,
    emissive: opts.selected ? new THREE.Color('#2563eb') : new THREE.Color('#000000'),
    emissiveIntensity: opts.selected ? 0.25 : 0,
  });
  return m;
}
