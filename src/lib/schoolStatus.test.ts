import { describe, it, expect } from 'vitest';
import {
  getSchoolStatus,
  isSchoolActive,
  isSchoolOperational,
  filterSchoolsByStatus,
  filterOperationalSchools,
  getIncludedSchoolIds,
} from './schoolStatus';

describe('schoolStatus helpers', () => {
  const schools = [
    { id: 's-ativa', name: 'Escola Ativa', status: 'ativa', active: true },
    { id: 's-isolada', name: 'Escola Isolada', status: 'isolada', active: true },
    { id: 's-inativa', name: 'Escola Inativa', status: 'inativa', active: false },
    { id: 's-legacy-off', name: 'Legada Inativa', active: false },
    { id: 's-legacy-on', name: 'Legada Ativa', active: true },
  ];

  it('resolves status cleanly including legacy active-only records', () => {
    expect(getSchoolStatus(schools[0])).toBe('ativa');
    expect(getSchoolStatus(schools[1])).toBe('isolada');
    expect(getSchoolStatus(schools[2])).toBe('inativa');
    expect(getSchoolStatus(schools[3])).toBe('inativa');
    expect(getSchoolStatus(schools[4])).toBe('ativa');
  });

  it('distinguishes active vs operational schools correctly', () => {
    expect(isSchoolActive(schools[0])).toBe(true);
    expect(isSchoolActive(schools[1])).toBe(false);
    expect(isSchoolActive(schools[2])).toBe(false);

    expect(isSchoolOperational(schools[0])).toBe(true);
    expect(isSchoolOperational(schools[1])).toBe(true);
    expect(isSchoolOperational(schools[2])).toBe(false);
    expect(isSchoolOperational(schools[3])).toBe(false);
  });

  it('filters operational schools excluding only inactive ones', () => {
    const ids = filterOperationalSchools(schools).map((s) => s.id);
    expect(ids).toEqual(['s-ativa', 's-isolada', 's-legacy-on']);
  });

  it('filters schools according to SchoolStatusFilter presets', () => {
    expect(filterSchoolsByStatus(schools, 'ativa').map((s) => s.id)).toEqual(['s-ativa', 's-legacy-on']);
    expect(filterSchoolsByStatus(schools, 'operacional').map((s) => s.id)).toEqual(['s-ativa', 's-isolada', 's-legacy-on']);
    expect(filterSchoolsByStatus(schools, 'isolada').map((s) => s.id)).toEqual(['s-isolada']);
    expect(filterSchoolsByStatus(schools, 'inativa').map((s) => s.id)).toEqual(['s-inativa', 's-legacy-off']);
    expect(filterSchoolsByStatus(schools, 'todas').length).toBe(5);
  });

  it('includes an explicitly selected isolated school in summary calculations', () => {
    const defaultIds = getIncludedSchoolIds(schools, 'ativa');
    expect(defaultIds.has('s-ativa')).toBe(true);
    expect(defaultIds.has('s-isolada')).toBe(false);
    expect(defaultIds.has('s-inativa')).toBe(false);

    const explicitIsolada = getIncludedSchoolIds(schools, 'ativa', 's-isolada');
    expect(explicitIsolada.has('s-isolada')).toBe(true);
    expect(explicitIsolada.size).toBe(1);
  });
});
