import { SchoolStatus } from '../types';

export type SchoolStatusFilter = 'ativa' | 'operacional' | 'isolada' | 'inativa' | 'todas';

export interface SchoolStatusLike {
  id?: string;
  status?: string | null;
  active?: boolean | null;
}

export const SCHOOL_STATUS_META: Record<
  SchoolStatus,
  { label: string; shortLabel: string; description: string }
> = {
  ativa: {
    label: 'Ativa',
    shortLabel: 'Ativa',
    description: 'Operação completa, soma nos cards globais, alertas e faturamento BRN.',
  },
  isolada: {
    label: 'Isolada',
    shortLabel: 'Isolada (Fora do Resumo)',
    description: 'Permite lançamentos e prestações, mas fica fora dos cards globais, alertas e faturamento.',
  },
  inativa: {
    label: 'Inativa',
    shortLabel: 'Inativa',
    description: 'Oculta das listas operacionais, fora dos cards, gráficos, alertas e faturamento.',
  },
};

export const SCHOOL_STATUS_FILTER_OPTIONS: { value: SchoolStatusFilter; label: string }[] = [
  { value: 'ativa', label: 'Apenas Ativas' },
  { value: 'operacional', label: 'Ativas + Isoladas' },
  { value: 'isolada', label: 'Apenas Isoladas' },
  { value: 'inativa', label: 'Apenas Inativas' },
  { value: 'todas', label: 'Todas (incl. Inativas)' },
];

export const getSchoolStatus = (school?: SchoolStatusLike | null): SchoolStatus => {
  if (!school) return 'ativa';
  if (school.status === 'ativa' || school.status === 'isolada' || school.status === 'inativa') {
    return school.status;
  }
  return school.active === false ? 'inativa' : 'ativa';
};

export const isSchoolActive = (school?: SchoolStatusLike | null): boolean =>
  getSchoolStatus(school) === 'ativa';

export const isSchoolOperational = (school?: SchoolStatusLike | null): boolean =>
  getSchoolStatus(school) !== 'inativa';

export const matchesSchoolStatusFilter = (
  school: SchoolStatusLike | null | undefined,
  filter: SchoolStatusFilter = 'ativa'
): boolean => {
  const status = getSchoolStatus(school);
  switch (filter) {
    case 'ativa':
      return status === 'ativa';
    case 'operacional':
      return status === 'ativa' || status === 'isolada';
    case 'isolada':
      return status === 'isolada';
    case 'inativa':
      return status === 'inativa';
    case 'todas':
      return true;
    default:
      return status === 'ativa';
  }
};

export const filterSchoolsByStatus = <T extends SchoolStatusLike>(
  schools: T[],
  filter: SchoolStatusFilter = 'ativa'
): T[] => schools.filter((s) => matchesSchoolStatusFilter(s, filter));

export const filterOperationalSchools = <T extends SchoolStatusLike>(schools: T[]): T[] =>
  schools.filter((s) => isSchoolOperational(s));

/**
 * Returns the set of school IDs whose data should be included in summaries/lists.
 * If one or more explicit schools are selected, they are always allowed even if isolated/inactive.
 */
export const getIncludedSchoolIds = <T extends SchoolStatusLike & { id: string }>(
  schools: T[],
  statusFilter: SchoolStatusFilter = 'ativa',
  explicitSchoolId?: string | string[]
): Set<string> => {
  if (Array.isArray(explicitSchoolId)) {
    const cleaned = explicitSchoolId.filter(Boolean);
    if (cleaned.length > 0) {
      return new Set(cleaned);
    }
  } else if (explicitSchoolId) {
    return new Set([explicitSchoolId]);
  }
  return new Set(filterSchoolsByStatus(schools, statusFilter).map((s) => s.id));
};
