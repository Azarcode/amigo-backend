export const DEFAULT_ACADEMIC_YEARS: readonly string[] = [
  '2027-2028',
  '2026-2027',
  '2025-2026',
  '2024-2025',
] as const;

export function normalizeAcademicYear(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[–—]/g, '-').replace(/\s*-\s*/g, '-');
  if (!cleaned || cleaned.toUpperCase() === 'ALL') return null;

  const shortMatch = cleaned.match(/^(\d{4})-(\d{2})$/);
  if (shortMatch) {
    const startYear = shortMatch[1];
    const endYear = `${startYear.slice(0, 2)}${shortMatch[2]}`;
    return `${startYear}-${endYear}`;
  }

  const fullMatch = cleaned.match(/^(\d{4})-(\d{4})$/);
  if (fullMatch) {
    return `${fullMatch[1]}-${fullMatch[2]}`;
  }

  return cleaned;
}

export function getDynamicDefaultAcademicYears(referenceDate: Date = new Date()): string[] {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth(); // 0-indexed (3 = April)
  const activeStartYear = month >= 3 ? year : year - 1;

  const calendarYears = [
    `${activeStartYear + 1}-${activeStartYear + 2}`,
    `${activeStartYear}-${activeStartYear + 1}`,
    `${activeStartYear - 1}-${activeStartYear}`,
  ];

  return mergeAcademicYears([...DEFAULT_ACADEMIC_YEARS], calendarYears);
}

export function mergeAcademicYears(
  ...sources: Array<Array<string | null | undefined> | undefined>
): string[] {
  const unique = new Set<string>();
  for (const list of sources) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const normalized = normalizeAcademicYear(item);
      if (normalized) {
        unique.add(normalized);
      }
    }
  }

  return Array.from(unique).sort((a, b) => {
    const aStart = Number(a.slice(0, 4));
    const bStart = Number(b.slice(0, 4));
    const aValid = !Number.isNaN(aStart) && /^\d{4}/.test(a);
    const bValid = !Number.isNaN(bStart) && /^\d{4}/.test(b);
    if (aValid && bValid) {
      if (bStart !== aStart) return bStart - aStart;
      return b.localeCompare(a);
    }
    if (aValid) return -1;
    if (bValid) return 1;
    return a.localeCompare(b);
  });
}
