import React from 'react';
import type { UnitSystem, Vec2 } from '../scene/types';
import { METERS_PER_FOOT } from '../scene/units';

interface RulersProps {
  width: number;
  height: number;
  zoom: number;
  pan: Vec2;
  units: UnitSystem;
}

const RULER_SIZE = 22;

export const Rulers: React.FC<RulersProps> = ({ width, height, zoom, pan, units }) => {
  if (width <= RULER_SIZE || height <= RULER_SIZE) return null;

  const stepUnit = units === 'metric' ? 1 : METERS_PER_FOOT; // 1 m or 1 ft
  const majorMultiple = zoom * stepUnit < 28 ? 5 : zoom * stepUnit < 55 ? 2 : 1;
  const majorMeters = stepUnit * majorMultiple;

  const startX = Math.floor((0 - pan.x) / zoom / majorMeters) * majorMeters;
  const endX = Math.ceil((width - pan.x) / zoom / majorMeters) * majorMeters;

  const startY = Math.floor((0 - pan.y) / zoom / majorMeters) * majorMeters;
  const endY = Math.ceil((height - pan.y) / zoom / majorMeters) * majorMeters;

  const xTicks: { px: number; label: string }[] = [];
  for (let m = startX; m <= endX; m += majorMeters) {
    const px = pan.x + m * zoom;
    if (px < RULER_SIZE || px > width) continue;
    const val = units === 'metric' ? Math.round(m * 10) / 10 : Math.round(m / METERS_PER_FOOT);
    xTicks.push({ px, label: units === 'metric' ? `${val}m` : `${val}'` });
  }

  const yTicks: { px: number; label: string }[] = [];
  for (let m = startY; m <= endY; m += majorMeters) {
    const px = pan.y + m * zoom;
    if (px < RULER_SIZE || px > height) continue;
    const val = units === 'metric' ? Math.round(m * 10) / 10 : Math.round(m / METERS_PER_FOOT);
    yTicks.push({ px, label: units === 'metric' ? `${val}m` : `${val}'` });
  }

  return (
    <g data-layer="rulers" style={{ pointerEvents: 'none' }}>
      {/* Top ruler */}
      <rect x={RULER_SIZE} y={0} width={width - RULER_SIZE} height={RULER_SIZE} fill="#f8f7f4" stroke="#e4e1da" />
      {xTicks.map((t, i) => (
        <g key={`rx-${i}`}>
          <line x1={t.px} y1={RULER_SIZE - 6} x2={t.px} y2={RULER_SIZE} stroke="#a8a29e" strokeWidth={1} />
          <text x={t.px + 3} y={13} fontSize={9.5} fill="#57534a">
            {t.label}
          </text>
        </g>
      ))}

      {/* Left ruler */}
      <rect x={0} y={RULER_SIZE} width={RULER_SIZE} height={height - RULER_SIZE} fill="#f8f7f4" stroke="#e4e1da" />
      {yTicks.map((t, i) => (
        <g key={`ry-${i}`}>
          <line x1={RULER_SIZE - 6} y1={t.px} x2={RULER_SIZE} y2={t.px} stroke="#a8a29e" strokeWidth={1} />
          <text
            x={11}
            y={t.px + 3}
            fontSize={9.5}
            fill="#57534a"
            textAnchor="middle"
            transform={`rotate(-90 11 ${t.px + 3})`}
          >
            {t.label}
          </text>
        </g>
      ))}

      {/* Corner square */}
      <rect x={0} y={0} width={RULER_SIZE} height={RULER_SIZE} fill="#efede8" stroke="#e4e1da" />
    </g>
  );
};
