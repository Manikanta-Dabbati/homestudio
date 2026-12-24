import { describe, expect, it } from 'vitest';
import { formatArea, formatLength, parseLength } from './units';

describe('units', () => {
  it('formats metric and imperial lengths', () => {
    expect(formatLength(4.2, 'metric')).toBe('4.20 m');
    expect(formatLength(4.2, 'imperial')).toBe(`13' 9½"`);
    expect(formatLength(3.048, 'imperial')).toBe(`10' 0"`);
  });

  it('formats metric and imperial areas', () => {
    expect(formatArea(18.24, 'metric')).toBe('18.24 m²');
    expect(formatArea(18.24, 'imperial')).toBe('196.3 ft²');
  });

  it('parses metric and imperial length inputs to meters', () => {
    expect(parseLength('4.2', 'metric')).toBeCloseTo(4.2, 6);
    expect(parseLength('4.2 m', 'imperial')).toBeCloseTo(4.2, 6);
    expect(parseLength('420cm', 'metric')).toBeCloseTo(4.2, 6);
    expect(parseLength('4200mm', 'metric')).toBeCloseTo(4.2, 6);
    expect(parseLength(`13'9"`, 'metric')).toBeCloseTo(13 * 0.3048 + 9 * 0.0254, 6);
    expect(parseLength(`13' 9½"`, 'metric')).toBeCloseTo(13 * 0.3048 + 9.5 * 0.0254, 6);
    expect(parseLength('13ft 9in', 'metric')).toBeCloseTo(13 * 0.3048 + 9 * 0.0254, 6);
    expect(parseLength('10', 'imperial')).toBeCloseTo(3.048, 6);
    expect(parseLength('not-a-length', 'metric')).toBeNull();
  });
});
