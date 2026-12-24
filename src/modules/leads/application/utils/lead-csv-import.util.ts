import { normalizeAcademicYear } from '../../../../common/utils/academic-year.util.js';
import {
  isCanonicalBranch,
  normalizeBranchName,
} from '../../../../common/utils/branch-access.util.js';
import { Gender } from '../../../students/domain/enums/gender.enum.js';
import {
  LEAD_APPLICATION_STATUS_OPTIONS,
  LEAD_CALL_OUTCOME_OPTIONS,
  LEAD_FEE_DISCUSSION_OPTIONS,
  LEAD_FOLLOW_UP_PRIORITY_OPTIONS,
} from '../../domain/enums/lead-excel-options.js';
import { LeadSource } from '../../domain/enums/lead-source.enum.js';
import { LeadStatus } from '../../domain/enums/lead-status.enum.js';
import { StudyMode } from '../../domain/enums/study-mode.enum.js';

export const EXPECTED_LEAD_CSV_COLUMNS = [
  'Lead / Application ID',
  'Student Name',
  'Student Phone',
  'Parent Phone',
  'Address (City, District, etc.)',
  'Educational Qualification',
  'Stream / Specialisation',
  'Passout Year',
  'Percentage',
  'University / Board',
  'Mode (Online / Distance / Regular)',
  'Additional Qualifications',
  'Age',
  'Gender',
  'Interested Course',
  'Preferred College',
  'Country / State / Area',
  'Academic Year',
  'Budget Range',
  'Study Mode',
  'Branch',
  'Assigned Telecaller',
  'Assigned Counsellor',
  'Lead Status',
  'Lead Source',
  'Last Call Date',
  'Call Outcome',
  'Next Follow-up Date & Time',
  'Follow-up Priority',
  'Application Status',
  'Documents Pending',
  'Fee Discussion',
  'College Visit Date',
  'Admission Deadline',
  'Admission Confirmed Date',
  'Lost Reason',
  'Next Action',
  'Remarks',
] as const;

export type CanonicalLeadCsvField =
  | 'leadId'
  | 'studentName'
  | 'phoneNumber'
  | 'parentPhone'
  | 'address'
  | 'educationalQualification'
  | 'streamSpecialisation'
  | 'passoutYear'
  | 'percentage'
  | 'universityBoard'
  | 'qualificationMode'
  | 'additionalQualifications'
  | 'age'
  | 'gender'
  | 'courseDemanded'
  | 'preferredCollege'
  | 'areaPreferred'
  | 'academicYear'
  | 'budgetRange'
  | 'studyMode'
  | 'branch'
  | 'assignedTelecaller'
  | 'assignedCounsellor'
  | 'leadStatus'
  | 'source'
  | 'previousFollowUp'
  | 'callOutcome'
  | 'nextFollowUp'
  | 'followUpPriority'
  | 'applicationStatus'
  | 'documentsPending'
  | 'feeDiscussion'
  | 'collegeVisitDate'
  | 'admissionDeadline'
  | 'admissionConfirmedDate'
  | 'lostReason'
  | 'nextAction'
  | 'remarks';

const HEADER_TO_FIELD_MAP: Record<string, CanonicalLeadCsvField> = {
  'lead / application id': 'leadId',
  'lead id': 'leadId',
  'application id': 'leadId',
  'student name': 'studentName',
  'student phone': 'phoneNumber',
  'parent phone': 'parentPhone',
  'address (city, district, etc.)': 'address',
  address: 'address',
  'educational qualification': 'educationalQualification',
  'stream / specialisation': 'streamSpecialisation',
  stream: 'streamSpecialisation',
  specialisation: 'streamSpecialisation',
  'passout year': 'passoutYear',
  percentage: 'percentage',
  'university / board': 'universityBoard',
  'mode (online / distance / regular)': 'qualificationMode',
  'additional qualifications': 'additionalQualifications',
  age: 'age',
  gender: 'gender',
  'interested course': 'courseDemanded',
  'preferred college': 'preferredCollege',
  'country / state / area': 'areaPreferred',
  'academic year': 'academicYear',
  'budget range': 'budgetRange',
  'study mode': 'studyMode',
  branch: 'branch',
  'assigned telecaller': 'assignedTelecaller',
  'assigned counsellor': 'assignedCounsellor',
  'lead status': 'leadStatus',
  'lead source': 'source',
  'last call date': 'previousFollowUp',
  'call outcome': 'callOutcome',
  'next follow-up date & time': 'nextFollowUp',
  'follow-up priority': 'followUpPriority',
  'application status': 'applicationStatus',
  'documents pending': 'documentsPending',
  'fee discussion': 'feeDiscussion',
  'college visit date': 'collegeVisitDate',
  'admission deadline': 'admissionDeadline',
  'admission confirmed date': 'admissionConfirmedDate',
  'lost reason': 'lostReason',
  'next action': 'nextAction',
  remarks: 'remarks',
};

const CANONICAL_HEADER_NAMES_SET = new Set(
  EXPECTED_LEAD_CSV_COLUMNS.map((c) => normalizeHeaderKey(c)),
);

const LEAD_STATUS_INPUT_MAP: Record<string, LeadStatus> = {
  new: LeadStatus.NEW,
  contacted: LeadStatus.CONTACTED,
  'counselling done': LeadStatus.COUNSELLING_DONE,
  counselling_done: LeadStatus.COUNSELLING_DONE,
  'parent contacted': LeadStatus.PARENT_CONTACTED,
  parent_contacted: LeadStatus.PARENT_CONTACTED,
  interested: LeadStatus.INTERESTED,
  'college visit planned': LeadStatus.COLLEGE_VISIT_PLANNED,
  college_visit_planned: LeadStatus.COLLEGE_VISIT_PLANNED,
  'application started': LeadStatus.APPLICATION_STARTED,
  application_started: LeadStatus.APPLICATION_STARTED,
  'admission processing': LeadStatus.ADMISSION_PROCESSING,
  admission_processing: LeadStatus.ADMISSION_PROCESSING,
  'admission confirmed': LeadStatus.ADMISSION_CONFIRMED,
  admission_confirmed: LeadStatus.ADMISSION_CONFIRMED,
  'not interested': LeadStatus.NOT_INTERESTED,
  not_interested: LeadStatus.NOT_INTERESTED,
  lost: LeadStatus.LOST,
  hot: LeadStatus.HOT,
  warm: LeadStatus.WARM,
  cold: LeadStatus.COLD,
  'follow up': LeadStatus.FOLLOW_UP,
  follow_up: LeadStatus.FOLLOW_UP,
  converted: LeadStatus.CONVERTED,
};

const LEAD_SOURCE_INPUT_MAP: Record<string, LeadSource> = {
  website: LeadSource.WEBSITE,
  'website inquiry': LeadSource.WEBSITE,
  facebook: LeadSource.FACEBOOK,
  instagram: LeadSource.INSTAGRAM,
  referral: LeadSource.REFERRAL,
  other: LeadSource.OTHER,
};

const STUDY_MODE_INPUT_MAP: Record<string, StudyMode> = {
  regular: StudyMode.REGULAR,
  online: StudyMode.ONLINE,
  distance: StudyMode.DISTANCE,
  nios: StudyMode.NIOS,
  bosse: StudyMode.BOSSE,
  irregular: StudyMode.IRREGULAR,
  'lateral entry': StudyMode.LATERAL_ENTRY,
  lateral_entry: StudyMode.LATERAL_ENTRY,
};

const GENDER_INPUT_MAP: Record<string, Gender> = {
  male: Gender.MALE,
  female: Gender.FEMALE,
  other: Gender.OTHER,
};

const QUALIFICATION_MODE_INPUT_MAP: Record<string, string> = {
  online: 'Online',
  distance: 'Distance',
  regular: 'Regular',
};

export function normalizeHeaderKey(header: string): string {
  return header.trim().replace(/\s+/g, ' ').replace(/:+$/, '').toLowerCase();
}

export function unwrapImportedCell(raw: string): string {
  let value = raw.trim();
  const formulaTextMatch = value.match(/^="([\s\S]*)"$/);
  if (formulaTextMatch) {
    value = formulaTextMatch[1].replace(/""/g, '"').trim();
  }
  if (/^'[=+\-@\t\r]/.test(value)) {
    value = value.slice(1);
  }
  return value;
}

export function parseCsvMatrix(csvInput: string): Array<{ rowNumber: number; cells: string[] }> {
  const text = csvInput.replace(/^\uFEFF/, '');
  const rows: Array<{ rowNumber: number; cells: string[] }> = [];

  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;
  let currentRowNumber = 1;
  let cellStartRow = 1;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentCell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\n') currentRowNumber++;
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }

    if (ch === ',') {
      currentRow.push(unwrapImportedCell(currentCell));
      currentCell = '';
      continue;
    }

    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i++;
      }
      currentRow.push(unwrapImportedCell(currentCell));
      if (currentRow.some((cell) => cell !== '')) {
        rows.push({ rowNumber: cellStartRow, cells: currentRow });
      }
      currentRow = [];
      currentCell = '';
      currentRowNumber++;
      cellStartRow = currentRowNumber;
      continue;
    }

    currentCell += ch;
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(unwrapImportedCell(currentCell));
    if (currentRow.some((cell) => cell !== '')) {
      rows.push({ rowNumber: cellStartRow, cells: currentRow });
    }
  }

  return rows;
}

export interface DetectedCsvHeaderResult {
  headerRowIndex: number;
  columnFieldByIndex: Map<number, CanonicalLeadCsvField>;
  missingColumns: string[];
  unexpectedColumns: string[];
}

function isGroupHeadingRow(cells: string[]): boolean {
  const joined = cells.join(' ').toLowerCase();
  return (
    joined.includes('group 1') ||
    joined.includes('student profile and educational details') ||
    joined.includes('group 2') ||
    joined.includes('group 3')
  );
}

export function detectLeadCsvHeaders(
  matrix: Array<{ rowNumber: number; cells: string[] }>,
): DetectedCsvHeaderResult {
  if (matrix.length === 0) {
    throw new Error('CSV file is empty.');
  }

  let headerRowIndex = 0;
  if (isGroupHeadingRow(matrix[0].cells)) {
    if (matrix.length < 2) {
      throw new Error('CSV file contains only the group headings row and no column headers.');
    }
    headerRowIndex = 1;
  }

  const headerCells = matrix[headerRowIndex].cells;
  const columnFieldByIndex = new Map<number, CanonicalLeadCsvField>();
  const matchedFields = new Set<CanonicalLeadCsvField>();
  const unexpectedColumns: string[] = [];

  headerCells.forEach((rawHeader, index) => {
    const trimmed = rawHeader.trim();
    if (!trimmed) return;
    const key = normalizeHeaderKey(trimmed);
    const mappedField = HEADER_TO_FIELD_MAP[key];
    if (mappedField) {
      if (!matchedFields.has(mappedField)) {
        columnFieldByIndex.set(index, mappedField);
        matchedFields.add(mappedField);
      }
    } else if (!CANONICAL_HEADER_NAMES_SET.has(key)) {
      unexpectedColumns.push(trimmed);
    }
  });

  if (!matchedFields.has('studentName') && !matchedFields.has('phoneNumber')) {
    throw new Error(
      'Invalid CSV format. Expected Enquiries / Leads column headers such as "Lead / Application ID", "Student Name", and "Student Phone".',
    );
  }

  const missingColumns: string[] = [];
  for (const expectedCol of EXPECTED_LEAD_CSV_COLUMNS) {
    const mappedField = HEADER_TO_FIELD_MAP[normalizeHeaderKey(expectedCol)];
    if (mappedField && !matchedFields.has(mappedField)) {
      missingColumns.push(expectedCol);
    }
  }

  return {
    headerRowIndex,
    columnFieldByIndex,
    missingColumns,
    unexpectedColumns,
  };
}

export function normalizePhoneDigits(raw?: string | null): string {
  if (!raw) return '';
  return raw.replace(/\D/g, '');
}

export function getPhoneMatchKey(raw?: string | null): string {
  const digits = normalizePhoneDigits(raw);
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return digits;
}

export function validatePhoneValue(raw: string): boolean {
  const digits = normalizePhoneDigits(raw);
  if (digits.length < 7 || digits.length > 20) return false;
  return /^[\d+\s().-]+$/.test(raw.trim());
}

export function parseLeadIdentifier(raw?: string | null): {
  serialNumber?: number;
  id?: string;
  normalizedKey?: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) return {};

  const ldMatch = trimmed.match(/^LD-(\d+)$/i);
  if (ldMatch) {
    const serial = Number(ldMatch[1]);
    return { serialNumber: serial, normalizedKey: `SERIAL:${serial}` };
  }

  if (/^\d+$/.test(trimmed)) {
    const serial = Number(trimmed);
    return { serialNumber: serial, normalizedKey: `SERIAL:${serial}` };
  }

  return { id: trimmed, normalizedKey: `ID:${trimmed}` };
}

export function parseFlexibleDateToIso(raw: string, includeTime: boolean): string | null {
  const value = raw.trim();
  if (!value) return null;

  const isoDateOnly = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoDateOnly) {
    const year = Number(isoDateOnly[1]);
    const month = Number(isoDateOnly[2]);
    const day = Number(isoDateOnly[3]);
    const d = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    if (d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day) {
      return d.toISOString();
    }
    return null;
  }

  const isoDateTime = value.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (isoDateTime) {
    const year = Number(isoDateTime[1]);
    const month = Number(isoDateTime[2]);
    const day = Number(isoDateTime[3]);
    const hour = Number(isoDateTime[4]);
    const minute = Number(isoDateTime[5]);
    const second = isoDateTime[6] ? Number(isoDateTime[6]) : 0;
    const d = new Date(year, month - 1, day, hour, minute, second, 0);
    if (
      !Number.isNaN(d.getTime()) &&
      d.getFullYear() === year &&
      d.getMonth() === month - 1 &&
      d.getDate() === day
    ) {
      return includeTime
        ? d.toISOString()
        : new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0)).toISOString();
    }
    return null;
  }

  const dmyMatch = value.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const hour = dmyMatch[4] ? Number(dmyMatch[4]) : 0;
    const minute = dmyMatch[5] ? Number(dmyMatch[5]) : 0;
    const second = dmyMatch[6] ? Number(dmyMatch[6]) : 0;
    const d = includeTime && dmyMatch[4]
      ? new Date(year, month - 1, day, hour, minute, second, 0)
      : new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    if (
      !Number.isNaN(d.getTime()) &&
      (includeTime && dmyMatch[4] ? d.getMonth() === month - 1 && d.getDate() === day : d.getUTCMonth() === month - 1 && d.getUTCDate() === day)
    ) {
      return d.toISOString();
    }
    return null;
  }

  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString();
  }

  return null;
}

export function matchInOptionsCaseInsensitive(
  raw: string,
  allowed: readonly string[],
): string | null {
  const key = raw.trim().toLowerCase();
  return allowed.find((opt) => opt.toLowerCase() === key) ?? null;
}

export function parseLeadStatusInput(raw: string): LeadStatus | null {
  return LEAD_STATUS_INPUT_MAP[raw.trim().toLowerCase()] ?? null;
}

export function parseLeadSourceInput(raw: string): LeadSource | null {
  return LEAD_SOURCE_INPUT_MAP[raw.trim().toLowerCase()] ?? null;
}

export function parseStudyModeInput(raw: string): StudyMode | null {
  return STUDY_MODE_INPUT_MAP[raw.trim().toLowerCase()] ?? null;
}

export function parseGenderInput(raw: string): Gender | null {
  return GENDER_INPUT_MAP[raw.trim().toLowerCase()] ?? null;
}

export function parseQualificationModeInput(raw: string): string | null {
  return QUALIFICATION_MODE_INPUT_MAP[raw.trim().toLowerCase()] ?? null;
}

export function validateAcademicYearInput(raw: string): string | null {
  const normalized = normalizeAcademicYear(raw);
  if (!normalized) return null;
  if (!/^\d{4}-\d{4}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

export function parseBranchInput(raw: string): string | null {
  const normalized = normalizeBranchName(raw);
  if (!normalized || !isCanonicalBranch(normalized)) {
    return null;
  }
  return normalized;
}

export function validateDropdownOptions(raw: {
  callOutcome?: string;
  followUpPriority?: string;
  applicationStatus?: string;
  feeDiscussion?: string;
}) {
  return {
    callOutcome: raw.callOutcome
      ? matchInOptionsCaseInsensitive(raw.callOutcome, LEAD_CALL_OUTCOME_OPTIONS)
      : undefined,
    followUpPriority: raw.followUpPriority
      ? matchInOptionsCaseInsensitive(raw.followUpPriority, LEAD_FOLLOW_UP_PRIORITY_OPTIONS)
      : undefined,
    applicationStatus: raw.applicationStatus
      ? matchInOptionsCaseInsensitive(raw.applicationStatus, LEAD_APPLICATION_STATUS_OPTIONS)
      : undefined,
    feeDiscussion: raw.feeDiscussion
      ? matchInOptionsCaseInsensitive(raw.feeDiscussion, LEAD_FEE_DISCUSSION_OPTIONS)
      : undefined,
  };
}
