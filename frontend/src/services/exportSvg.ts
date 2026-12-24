import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PlanLayers } from '../editor-2d/layers/PlanLayers';
import type { Scene } from '../scene/types';

export interface ExportSvgOptions {
  widthPx?: number;
  heightPx?: number;
  paddingMeters?: number;
  showDimensions?: boolean;
  showLabels?: boolean;
}

/**
 * Renders the 2D floor plan for a floor using the exact same pure PlanLayers component
 * used by the live interactive editor (zero duplicate 2D renderer).
 */
export function renderFloorPlanToSvg(scene: Scene, floorId: string, opts: ExportSvgOptions = {}): string {
  const widthPx = opts.widthPx ?? 1200;
  const heightPx = opts.heightPx ?? 900;
  const padM = opts.paddingMeters ?? 1.2;

  // Compute tight bounding box over floor walls (or full plot if empty)
  const floorWalls = scene.walls.filter((w) => w.floorId === floorId);
  let minX = 0;
  let minY = 0;
  let maxX = scene.plot.width;
  let maxY = scene.plot.depth;

  if (floorWalls.length > 0) {
    minX = Infinity;
    minY = Infinity;
    maxX = -Infinity;
    maxY = -Infinity;
    for (const w of floorWalls) {
      minX = Math.min(minX, w.start.x, w.end.x);
      maxX = Math.max(maxX, w.start.x, w.end.x);
      minY = Math.min(minY, w.start.y, w.end.y);
      maxY = Math.max(maxY, w.start.y, w.end.y);
    }
    minX = Math.max(-1, minX - padM);
    minY = Math.max(-1, minY - padM);
    maxX = Math.min(scene.plot.width + 1, maxX + padM);
    maxY = Math.min(scene.plot.depth + 1, maxY + padM);
  }

  const spanX = Math.max(2, maxX - minX);
  const spanY = Math.max(2, maxY - minY);
  const zoom = Math.min((widthPx - 40) / spanX, (heightPx - 40) / spanY);
  const offsetX = (widthPx - spanX * zoom) / 2 - minX * zoom;
  const offsetY = (heightPx - spanY * zoom) / 2 - minY * zoom;

  const markup = renderToStaticMarkup(
    React.createElement(
      'svg',
      {
        xmlns: 'http://www.w3.org/2000/svg',
        width: widthPx,
        height: heightPx,
        viewBox: `0 0 ${widthPx} ${heightPx}`,
        style: { background: '#faf9f6', fontFamily: 'Inter, -apple-system, sans-serif' },
      },
      React.createElement('rect', { width: widthPx, height: heightPx, fill: '#faf9f6' }),
      React.createElement(
        'g',
        { transform: `translate(${offsetX.toFixed(2)}, ${offsetY.toFixed(2)}) scale(${zoom.toFixed(4)})` },
        React.createElement(PlanLayers, {
          scene,
          floorId,
          units: scene.units,
          zoom,
          showGhostFloor: false,
          showDimensions: opts.showDimensions ?? true,
          showLabels: opts.showLabels ?? true,
        }),
      ),
    ),
  );

  return `<?xml version="1.0" encoding="UTF-8"?>\n${markup}`;
}

export function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
