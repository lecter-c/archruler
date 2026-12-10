import { describe, it, expect } from 'vitest';
import { SCENARIO_PRESETS, evaluateCompliance } from '../../engine';
import {
  footprintLimiter,
  fmtM,
  fmtM2,
  fmtM2Pair,
  shortClause,
  statusLabel,
} from '../panels/compliance/format';

function reportOf(id: string) {
  const p = SCENARIO_PRESETS.find((s) => s.id === id);
  if (!p) throw new Error(`preset yok: ${id}`);
  return evaluateCompliance(structuredClone(p.input));
}

describe('compliance format', () => {
  it('shortClause', () => {
    expect(shortClause('PAİY Md. 23')).toBe('PAİY m.23');
    expect(shortClause('PAİY Md. 5/8')).toBe('PAİY m.5/8');
    expect(shortClause('Başka Madde')).toBe('Başka Madde');
  });

  it('fmtM2 / fmtM tr-TR', () => {
    expect(fmtM2(1234.5678)).toBe('1.234,57 m²');
    expect(fmtM2(0)).toBe('0,00 m²');
    expect(fmtM(5)).toBe('5,00 m');
  });

  it('fmtM2Pair', () => {
    expect(fmtM2Pair(198, 204)).toBe('198,00 / 204,00 m²');
  });

  it('statusLabel', () => {
    expect(statusLabel('pass')).toBe('PASS');
    expect(statusLabel('warning')).toBe('WARN');
    expect(statusLabel('fail')).toBe('FAIL');
  });

  it('footprintLimiter: köşe → ÇEKME ZARFI, standart → TAKS SINIRI', () => {
    expect(footprintLimiter(reportOf('corner'))).toBe('ÇEKME ZARFI');
    expect(footprintLimiter(reportOf('standard-4'))).toBe('TAKS SINIRI');
  });
});
