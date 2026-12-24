import { BadRequestException, Injectable } from '@nestjs/common';
import {
  getUserAuthorizedBranches,
  HEAD_OFFICE_BRANCH,
  resolveAssignableBranch,
} from '../../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { Gender } from '../../../students/domain/enums/gender.enum.js';
import { LeadSource } from '../../domain/enums/lead-source.enum.js';
import { LeadStatus } from '../../domain/enums/lead-status.enum.js';
import { Sector } from '../../domain/enums/sector.enum.js';
import { StudyMode } from '../../domain/enums/study-mode.enum.js';
import {
  CanonicalLeadCsvField,
  detectLeadCsvHeaders,
  getPhoneMatchKey,
  parseBranchInput,
  parseCsvMatrix,
  parseFlexibleDateToIso,
  parseGenderInput,
  parseLeadIdentifier,
  parseLeadSourceInput,
  parseLeadStatusInput,
  parseQualificationModeInput,
  parseStudyModeInput,
  validateAcademicYearInput,
  validateDropdownOptions,
  validatePhoneValue,
} from '../utils/lead-csv-import.util.js';
import { CreateLeadInput, CreateLeadUseCase } from './create-lead.use-case.js';
import { UpdateLeadInput, UpdateLeadUseCase } from './update-lead.use-case.js';

export type ImportPreviewRowStatus = 'NEW' | 'UPDATE' | 'DUPLICATE' | 'INVALID';

export interface DuplicateLeadMatchSummary {
  id: string;
  leadIdLabel: string;
  studentName: string;
  phoneNumber: string;
  branch: string | null;
}

export interface LeadCsvImportPreviewRow {
  rowNumber: number;
  leadIdInput: string;
  studentName: string;
  phoneNumber: string;
  branch: string;
  leadStatus: string;
  status: ImportPreviewRowStatus;
  existingLeadId?: string;
  existingLeadLabel?: string;
  existingStudentName?: string;
  changedFields: string[];
  duplicateMatches: DuplicateLeadMatchSummary[];
  errors: string[];
}

export interface LeadCsvImportPreviewResult {
  fileName: string;
  headerWarnings: {
    missingColumns: string[];
    unexpectedColumns: string[];
  };
  summary: {
    totalRows: number;
    newLeads: number;
    existingLeadsToUpdate: number;
    duplicateRecords: number;
    invalidRows: number;
  };
  rows: LeadCsvImportPreviewRow[];
}

export interface LeadCsvImportFailedRow {
  rowNumber: number;
  leadIdInput: string;
  studentName: string;
  reason: string;
}

export interface LeadCsvImportSkippedDuplicateRow {
  rowNumber: number;
  leadIdInput: string;
  studentName: string;
  phoneNumber: string;
  reason: string;
  matchedLeads: DuplicateLeadMatchSummary[];
}

export interface LeadCsvImportConfirmResult {
  importLogId: string;
  fileName: string;
  totalRows: number;
  createdCount: number;
  updatedCount: number;
  skippedDuplicates: number;
  failedCount: number;
  createdLeads: Array<{ rowNumber: number; id: string; leadIdLabel: string; studentName: string }>;
  updatedLeads: Array<{ rowNumber: number; id: string; leadIdLabel: string; studentName: string }>;
  skippedDuplicateRows: LeadCsvImportSkippedDuplicateRow[];
  failedRows: LeadCsvImportFailedRow[];
}

interface ExistingLeadLookupRecord {
  id: string;
  serialNumber: number;
  studentName: string;
  phoneNumber: string;
  branch: string | null;
  calledById: string | null;
  createdById: string | null;
  assignedAdmins: Array<{ adminId: string }>;
}

interface ParsedExecutableRow {
  preview: LeadCsvImportPreviewRow;
  createInput?: CreateLeadInput;
  updateTargetId?: string;
  updateInput?: UpdateLeadInput;
}

@Injectable()
export class ImportLeadsCsvUseCase {
  constructor(
    private readonly prisma: PrismaService,
    private readonly createLeadUseCase: CreateLeadUseCase,
    private readonly updateLeadUseCase: UpdateLeadUseCase,
  ) {}

  async preview(
    fileBuffer: Buffer,
    fileName: string,
    currentUser: SafeUser,
  ): Promise<LeadCsvImportPreviewResult> {
    const analyzed = await this.analyzeCsvFile(fileBuffer, fileName, currentUser);
    return {
      fileName,
      headerWarnings: analyzed.headerWarnings,
      summary: {
        totalRows: analyzed.rows.length,
        newLeads: analyzed.rows.filter((r) => r.preview.status === 'NEW').length,
        existingLeadsToUpdate: analyzed.rows.filter((r) => r.preview.status === 'UPDATE').length,
        duplicateRecords: analyzed.rows.filter((r) => r.preview.status === 'DUPLICATE').length,
        invalidRows: analyzed.rows.filter((r) => r.preview.status === 'INVALID').length,
      },
      rows: analyzed.rows.map((r) => r.preview),
    };
  }

  async confirm(
    fileBuffer: Buffer,
    fileName: string,
    currentUser: SafeUser,
  ): Promise<LeadCsvImportConfirmResult> {
    const analyzed = await this.analyzeCsvFile(fileBuffer, fileName, currentUser);

    const createdLeads: LeadCsvImportConfirmResult['createdLeads'] = [];
    const updatedLeads: LeadCsvImportConfirmResult['updatedLeads'] = [];
    const skippedDuplicateRows: LeadCsvImportSkippedDuplicateRow[] = [];
    const failedRows: LeadCsvImportFailedRow[] = [];

    for (const item of analyzed.rows) {
      if (item.preview.status === 'INVALID') {
        failedRows.push({
          rowNumber: item.preview.rowNumber,
          leadIdInput: item.preview.leadIdInput,
          studentName: item.preview.studentName,
          reason: item.preview.errors.join('; ') || 'Validation error',
        });
        continue;
      }

      if (item.preview.status === 'DUPLICATE') {
        skippedDuplicateRows.push({
          rowNumber: item.preview.rowNumber,
          leadIdInput: item.preview.leadIdInput,
          studentName: item.preview.studentName,
          phoneNumber: item.preview.phoneNumber,
          reason:
            item.preview.errors[0] ||
            'Duplicate phone number detected; flagged for manual review',
          matchedLeads: item.preview.duplicateMatches,
        });
        continue;
      }

      if (item.preview.status === 'UPDATE' && item.updateTargetId && item.updateInput) {
        try {
          const updated = await this.updateLeadUseCase.execute(
            item.updateTargetId,
            item.updateInput,
            currentUser,
          );
          updatedLeads.push({
            rowNumber: item.preview.rowNumber,
            id: updated.id,
            leadIdLabel: `LD-${updated.serialNumber}`,
            studentName: updated.studentName,
          });
        } catch (err) {
          failedRows.push({
            rowNumber: item.preview.rowNumber,
            leadIdInput: item.preview.leadIdInput,
            studentName: item.preview.studentName || item.preview.existingStudentName || '',
            reason: err instanceof Error ? err.message : 'Failed to update existing lead',
          });
        }
        continue;
      }

      if (item.preview.status === 'NEW' && item.createInput) {
        try {
          const created = await this.createLeadUseCase.execute(item.createInput, currentUser);
          createdLeads.push({
            rowNumber: item.preview.rowNumber,
            id: created.id,
            leadIdLabel: `LD-${created.serialNumber}`,
            studentName: created.studentName,
          });
        } catch (err) {
          failedRows.push({
            rowNumber: item.preview.rowNumber,
            leadIdInput: item.preview.leadIdInput,
            studentName: item.preview.studentName,
            reason: err instanceof Error ? err.message : 'Failed to create lead',
          });
        }
      }
    }

    const importLog = await this.prisma.leadImportLog.create({
      data: {
        fileName,
        importedById: currentUser.id,
        totalRows: analyzed.rows.length,
        createdCount: createdLeads.length,
        updatedCount: updatedLeads.length,
        skippedDuplicates: skippedDuplicateRows.length,
        failedCount: failedRows.length,
        detailsJson: JSON.parse(
          JSON.stringify({
            headerWarnings: analyzed.headerWarnings,
            failedRows: failedRows.slice(0, 200),
            skippedDuplicates: skippedDuplicateRows.slice(0, 200),
          }),
        ),
      },
    });

    return {
      importLogId: importLog.id,
      fileName,
      totalRows: analyzed.rows.length,
      createdCount: createdLeads.length,
      updatedCount: updatedLeads.length,
      skippedDuplicates: skippedDuplicateRows.length,
      failedCount: failedRows.length,
      createdLeads,
      updatedLeads,
      skippedDuplicateRows,
      failedRows,
    };
  }

  private async analyzeCsvFile(
    fileBuffer: Buffer,
    fileName: string,
    currentUser: SafeUser,
  ): Promise<{
    headerWarnings: { missingColumns: string[]; unexpectedColumns: string[] };
    rows: ParsedExecutableRow[];
  }> {
    if (!fileBuffer || fileBuffer.length === 0) {
      throw new BadRequestException('Uploaded CSV file is empty.');
    }

    const lowerName = (fileName || '').toLowerCase();
    if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
      throw new BadRequestException(
        'Excel (.xlsx/.xls) files are not supported. Please export or download as a .csv file.',
      );
    }

    const csvText = fileBuffer.toString('utf8');
    const matrix = parseCsvMatrix(csvText);

    let headerResult: ReturnType<typeof detectLeadCsvHeaders>;
    try {
      headerResult = detectLeadCsvHeaders(matrix);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Invalid CSV headers');
    }

    const dataRows = matrix.slice(headerResult.headerRowIndex + 1);
    if (dataRows.length === 0) {
      throw new BadRequestException('CSV file does not contain any lead data rows.');
    }

    const [allExistingLeads, allUsers] = await Promise.all([
      this.prisma.lead.findMany({
        select: {
          id: true,
          serialNumber: true,
          studentName: true,
          phoneNumber: true,
          branch: true,
          calledById: true,
          createdById: true,
          assignedAdmins: {
            select: { adminId: true },
          },
        },
      }),
      this.prisma.user.findMany({
        where: { status: 'ACTIVE' },
        select: { id: true, name: true, email: true, role: true },
      }),
    ]);

    const leadById = new Map<string, ExistingLeadLookupRecord>();
    const leadBySerial = new Map<number, ExistingLeadLookupRecord>();
    const leadsByPhoneKey = new Map<string, ExistingLeadLookupRecord[]>();

    for (const lead of allExistingLeads) {
      leadById.set(lead.id, lead);
      leadBySerial.set(lead.serialNumber, lead);
      const phoneKey = getPhoneMatchKey(lead.phoneNumber);
      if (phoneKey) {
        const list = leadsByPhoneKey.get(phoneKey) || [];
        list.push(lead);
        leadsByPhoneKey.set(phoneKey, list);
      }
    }

    const userByNameOrEmail = new Map<string, { id: string; name: string }>();
    for (const user of allUsers) {
      if (user.name) userByNameOrEmail.set(user.name.trim().toLowerCase(), user);
      if (user.email) userByNameOrEmail.set(user.email.trim().toLowerCase(), user);
    }

    const isSuperAdmin = currentUser.role === Role.SUPER_ADMIN;
    const isPrivileged =
      isSuperAdmin || currentUser.role === Role.ADMIN || currentUser.role === Role.MANAGER;
    const authorizedBranches = getUserAuthorizedBranches(currentUser);

    const seenCsvLeadEntityIds = new Map<string, number>();
    const seenCsvRawLeadIds = new Map<string, number>();
    const seenCsvNewPhones = new Map<string, number>();
    const analyzedRows: ParsedExecutableRow[] = [];

    for (const rawRow of dataRows) {
      const record: Partial<Record<CanonicalLeadCsvField, string>> = {};
      for (const [colIndex, fieldName] of headerResult.columnFieldByIndex.entries()) {
        record[fieldName] = (rawRow.cells[colIndex] ?? '').trim();
      }

      const rowNumber = rawRow.rowNumber;
      const leadIdInput = record.leadId || '';
      const rawName = record.studentName || '';
      const rawPhone = record.phoneNumber || '';
      const parsedId = parseLeadIdentifier(leadIdInput);

      let matchedLead: ExistingLeadLookupRecord | undefined;
      if (parsedId.serialNumber !== undefined) {
        matchedLead = leadBySerial.get(parsedId.serialNumber);
      } else if (parsedId.id) {
        matchedLead = leadById.get(parsedId.id);
      }

      const errors: string[] = [];
      const changedFields: string[] = [];

      // Enforce duplicate Lead ID check within CSV (both matched DB IDs and raw Lead ID values)
      if (parsedId.normalizedKey) {
        const firstRawSeen = seenCsvRawLeadIds.get(parsedId.normalizedKey);
        if (firstRawSeen !== undefined) {
          errors.push(
            `Duplicate Lead / Application ID "${leadIdInput}" in CSV (already appears at row ${firstRawSeen})`,
          );
        } else {
          seenCsvRawLeadIds.set(parsedId.normalizedKey, rowNumber);
        }
      }

      if (matchedLead) {
        const firstSeen = seenCsvLeadEntityIds.get(matchedLead.id);
        if (firstSeen !== undefined) {
          if (errors.length === 0) {
            errors.push(
              `Duplicate Lead / Application ID "${leadIdInput}" in CSV (already appears at row ${firstSeen})`,
            );
          }
        } else {
          seenCsvLeadEntityIds.set(matchedLead.id, rowNumber);
        }
      }

      // If updating an existing lead, enforce branch & staff permissions
      if (matchedLead) {
        if (!isSuperAdmin && matchedLead.branch && !authorizedBranches.includes(matchedLead.branch)) {
          errors.push(
            `Access denied: Lead belongs to branch "${matchedLead.branch}", outside your authorized branches`,
          );
        }
        if (!isPrivileged) {
          const isAssigned =
            matchedLead.createdById === currentUser.id ||
            matchedLead.calledById === currentUser.id ||
            matchedLead.assignedAdmins.some((a) => a.adminId === currentUser.id);
          if (!isAssigned) {
            errors.push('You are not authorized to update leads assigned to other users');
          }
        }
      }

      // Validate core fields
      if (!matchedLead) {
        if (!rawName || rawName.length < 2) {
          errors.push('Student Name is required (minimum 2 characters)');
        }
        if (!rawPhone || !validatePhoneValue(rawPhone)) {
          errors.push('Valid Student Phone is required');
        }
      } else {
        if (rawName && rawName.length < 2) {
          errors.push('Student Name must be at least 2 characters');
        }
        if (rawPhone && !validatePhoneValue(rawPhone)) {
          errors.push('Student Phone format is invalid');
        }
      }

      if (record.parentPhone && !validatePhoneValue(record.parentPhone)) {
        errors.push('Parent Phone format is invalid');
      }

      // Numeric validations
      let passoutYear: number | undefined;
      if (record.passoutYear) {
        const num = Number(record.passoutYear);
        if (!Number.isInteger(num) || num < 1950 || num > 2100) {
          errors.push(`Passout Year "${record.passoutYear}" must be a 4-digit year (1950–2100)`);
        } else {
          passoutYear = num;
        }
      }

      let percentage: number | undefined;
      if (record.percentage) {
        const stripped = record.percentage.replace(/%$/, '').trim();
        const num = Number(stripped);
        if (Number.isNaN(num) || num < 0 || num > 100) {
          errors.push(`Percentage "${record.percentage}" must be between 0 and 100`);
        } else {
          percentage = num;
        }
      }

      let age: number | undefined;
      if (record.age) {
        const num = Number(record.age);
        if (!Number.isInteger(num) || num < 10 || num > 100) {
          errors.push(`Age "${record.age}" must be a whole number between 10 and 100`);
        } else {
          age = num;
        }
      }

      // Dropdown validations
      let gender: Gender | undefined;
      if (record.gender) {
        const parsed = parseGenderInput(record.gender);
        if (!parsed) {
          errors.push(`Invalid Gender "${record.gender}" (allowed: Male, Female, Other)`);
        } else {
          gender = parsed;
        }
      }

      let qualificationMode: string | undefined;
      if (record.qualificationMode) {
        const parsed = parseQualificationModeInput(record.qualificationMode);
        if (!parsed) {
          errors.push(
            `Invalid Mode "${record.qualificationMode}" (allowed: Online, Distance, Regular)`,
          );
        } else {
          qualificationMode = parsed;
        }
      }

      let academicYear: string | undefined;
      if (record.academicYear) {
        const parsed = validateAcademicYearInput(record.academicYear);
        if (!parsed) {
          errors.push(`Invalid Academic Year "${record.academicYear}" (e.g. 2026-27 or 2026-2027)`);
        } else {
          academicYear = parsed;
        }
      }

      let studyMode: StudyMode | undefined;
      if (record.studyMode) {
        const parsed = parseStudyModeInput(record.studyMode);
        if (!parsed) {
          errors.push(`Invalid Study Mode "${record.studyMode}"`);
        } else {
          studyMode = parsed;
        }
      }

      let branch: string | undefined;
      if (record.branch) {
        const parsed = parseBranchInput(record.branch);
        if (!parsed) {
          errors.push(
            `Invalid Branch "${record.branch}" (allowed: Kollam, Calicut, Changanassery, Perinthalmanna, Perambra, Bangalore)`,
          );
        } else if (!isSuperAdmin && !authorizedBranches.includes(parsed)) {
          errors.push(`Access denied: You are not authorized for branch "${parsed}"`);
        } else {
          branch = parsed;
        }
      } else if (!matchedLead) {
        branch = resolveAssignableBranch(currentUser, undefined) || HEAD_OFFICE_BRANCH;
      }

      let leadStatus: LeadStatus | undefined;
      if (record.leadStatus) {
        const parsed = parseLeadStatusInput(record.leadStatus);
        if (!parsed) {
          errors.push(`Invalid Lead Status "${record.leadStatus}"`);
        } else {
          leadStatus = parsed;
        }
      }

      let source: LeadSource | undefined;
      if (record.source) {
        const parsed = parseLeadSourceInput(record.source);
        if (!parsed) {
          errors.push(`Invalid Lead Source "${record.source}"`);
        } else {
          source = parsed;
        }
      }

      const dropdowns = validateDropdownOptions({
        callOutcome: record.callOutcome,
        followUpPriority: record.followUpPriority,
        applicationStatus: record.applicationStatus,
        feeDiscussion: record.feeDiscussion,
      });

      if (record.callOutcome && !dropdowns.callOutcome) {
        errors.push(`Invalid Call Outcome "${record.callOutcome}"`);
      }
      if (record.followUpPriority && !dropdowns.followUpPriority) {
        errors.push(`Invalid Follow-up Priority "${record.followUpPriority}"`);
      }
      if (record.applicationStatus && !dropdowns.applicationStatus) {
        errors.push(`Invalid Application Status "${record.applicationStatus}"`);
      }
      if (record.feeDiscussion && !dropdowns.feeDiscussion) {
        errors.push(`Invalid Fee Discussion "${record.feeDiscussion}"`);
      }

      // Assigned Telecaller resolution
      let calledById: string | undefined;
      if (record.assignedTelecaller) {
        const staff = userByNameOrEmail.get(record.assignedTelecaller.trim().toLowerCase());
        if (!staff) {
          errors.push(`Assigned Telecaller "${record.assignedTelecaller}" was not found`);
        } else if (!isPrivileged) {
          const existingCalledById = matchedLead?.calledById;
          if (staff.id !== currentUser.id && staff.id !== existingCalledById) {
            errors.push('Staff and Agents cannot reassign telecaller to another user');
          }
        } else {
          calledById = staff.id;
        }
      }

      // Date validations
      let previousFollowUp: string | undefined;
      if (record.previousFollowUp) {
        const iso = parseFlexibleDateToIso(record.previousFollowUp, false);
        if (!iso) {
          errors.push(`Invalid Last Call Date "${record.previousFollowUp}"`);
        } else {
          previousFollowUp = iso;
        }
      }

      let nextFollowUp: string | undefined;
      if (record.nextFollowUp) {
        const iso = parseFlexibleDateToIso(record.nextFollowUp, true);
        if (!iso) {
          errors.push(`Invalid Next Follow-up Date & Time "${record.nextFollowUp}"`);
        } else {
          nextFollowUp = iso;
        }
      }

      let collegeVisitDate: string | undefined;
      if (record.collegeVisitDate) {
        const iso = parseFlexibleDateToIso(record.collegeVisitDate, false);
        if (!iso) {
          errors.push(`Invalid College Visit Date "${record.collegeVisitDate}"`);
        } else {
          collegeVisitDate = iso;
        }
      }

      let admissionDeadline: string | undefined;
      if (record.admissionDeadline) {
        const iso = parseFlexibleDateToIso(record.admissionDeadline, false);
        if (!iso) {
          errors.push(`Invalid Admission Deadline "${record.admissionDeadline}"`);
        } else {
          admissionDeadline = iso;
        }
      }

      let admissionConfirmedDate: string | undefined;
      if (record.admissionConfirmedDate) {
        const iso = parseFlexibleDateToIso(record.admissionConfirmedDate, false);
        if (!iso) {
          errors.push(`Invalid Admission Confirmed Date "${record.admissionConfirmedDate}"`);
        } else {
          admissionConfirmedDate = iso;
        }
      }

      // Duplicate phone detection when row is NOT matched by Lead ID
      const duplicateMatches: DuplicateLeadMatchSummary[] = [];
      let isDuplicateRow = false;

      if (!matchedLead && errors.length === 0) {
        const phoneKey = getPhoneMatchKey(rawPhone);
        if (phoneKey) {
          const dbMatches = leadsByPhoneKey.get(phoneKey) || [];
          if (dbMatches.length > 0) {
            isDuplicateRow = true;
            for (const m of dbMatches) {
              const canViewBranch = isSuperAdmin || !m.branch || authorizedBranches.includes(m.branch);
              duplicateMatches.push({
                id: m.id,
                leadIdLabel: `LD-${m.serialNumber}`,
                studentName: canViewBranch ? m.studentName : 'Existing Lead (Restricted Branch)',
                phoneNumber: canViewBranch ? m.phoneNumber : rawPhone,
                branch: m.branch,
              });
            }
          }

          const firstCsvPhoneRow = seenCsvNewPhones.get(phoneKey);
          if (firstCsvPhoneRow !== undefined) {
            isDuplicateRow = true;
            errors.push(`Duplicate Student Phone within CSV (first seen at row ${firstCsvPhoneRow})`);
          } else if (!isDuplicateRow) {
            seenCsvNewPhones.set(phoneKey, rowNumber);
          }
        }
      }

      const displayBranch =
        branch ||
        matchedLead?.branch ||
        resolveAssignableBranch(currentUser, undefined) ||
        HEAD_OFFICE_BRANCH;
      const displayStatus = record.leadStatus || (matchedLead ? 'Keep Existing' : 'New');

      if (errors.length > 0 && !isDuplicateRow) {
        analyzedRows.push({
          preview: {
            rowNumber,
            leadIdInput,
            studentName: rawName || matchedLead?.studentName || '',
            phoneNumber: rawPhone || matchedLead?.phoneNumber || '',
            branch: displayBranch,
            leadStatus: displayStatus,
            status: 'INVALID',
            existingLeadId: matchedLead?.id,
            existingLeadLabel: matchedLead ? `LD-${matchedLead.serialNumber}` : undefined,
            existingStudentName: matchedLead?.studentName,
            changedFields: [],
            duplicateMatches: [],
            errors,
          },
        });
        continue;
      }

      if (isDuplicateRow) {
        const duplicateMessage =
          duplicateMatches.length > 1
            ? `Multiple existing leads (${duplicateMatches.length}) match phone "${rawPhone}" — manual review required`
            : duplicateMatches.length === 1
              ? `Matches existing lead ${duplicateMatches[0].leadIdLabel} (${duplicateMatches[0].studentName}) by phone`
              : errors[0] || 'Duplicate phone detected in CSV';

        analyzedRows.push({
          preview: {
            rowNumber,
            leadIdInput,
            studentName: rawName,
            phoneNumber: rawPhone,
            branch: displayBranch,
            leadStatus: displayStatus,
            status: 'DUPLICATE',
            changedFields: [],
            duplicateMatches,
            errors: [duplicateMessage],
          },
        });
        continue;
      }

      if (matchedLead) {
        const updateInput: UpdateLeadInput = {};
        const assignIfPresent = <K extends keyof UpdateLeadInput>(
          key: K,
          label: string,
          value: UpdateLeadInput[K] | undefined,
        ) => {
          if (value !== undefined) {
            updateInput[key] = value;
            changedFields.push(label);
          }
        };

        assignIfPresent('studentName', 'Student Name', rawName || undefined);
        assignIfPresent('phoneNumber', 'Student Phone', rawPhone || undefined);
        assignIfPresent('parentPhone', 'Parent Phone', record.parentPhone || undefined);
        assignIfPresent('address', 'Address', record.address || undefined);
        assignIfPresent(
          'educationalQualification',
          'Educational Qualification',
          record.educationalQualification || undefined,
        );
        assignIfPresent(
          'streamSpecialisation',
          'Stream / Specialisation',
          record.streamSpecialisation || undefined,
        );
        assignIfPresent('passoutYear', 'Passout Year', passoutYear);
        assignIfPresent('percentage', 'Percentage', percentage);
        assignIfPresent('universityBoard', 'University / Board', record.universityBoard || undefined);
        assignIfPresent('qualificationMode', 'Mode', qualificationMode);
        assignIfPresent(
          'additionalQualifications',
          'Additional Qualifications',
          record.additionalQualifications || undefined,
        );
        assignIfPresent('age', 'Age', age);
        assignIfPresent('gender', 'Gender', gender);
        assignIfPresent('courseDemanded', 'Interested Course', record.courseDemanded || undefined);
        assignIfPresent('preferredCollege', 'Preferred College', record.preferredCollege || undefined);
        assignIfPresent('areaPreferred', 'Country / State / Area', record.areaPreferred || undefined);
        assignIfPresent('academicYear', 'Academic Year', academicYear);
        assignIfPresent('budgetRange', 'Budget Range', record.budgetRange || undefined);
        assignIfPresent('studyMode', 'Study Mode', studyMode);
        assignIfPresent('branch', 'Branch', branch);
        assignIfPresent('calledById', 'Assigned Telecaller', calledById);
        assignIfPresent(
          'assignedCounsellor',
          'Assigned Counsellor',
          record.assignedCounsellor || undefined,
        );
        assignIfPresent('leadStatus', 'Lead Status', leadStatus);
        assignIfPresent('source', 'Lead Source', source);
        assignIfPresent('previousFollowUp', 'Last Call Date', previousFollowUp);
        assignIfPresent('callOutcome', 'Call Outcome', dropdowns.callOutcome ?? undefined);
        assignIfPresent('nextFollowUp', 'Next Follow-up Date & Time', nextFollowUp);
        assignIfPresent(
          'followUpPriority',
          'Follow-up Priority',
          dropdowns.followUpPriority ?? undefined,
        );
        assignIfPresent(
          'applicationStatus',
          'Application Status',
          dropdowns.applicationStatus ?? undefined,
        );
        assignIfPresent('documentsPending', 'Documents Pending', record.documentsPending || undefined);
        assignIfPresent('feeDiscussion', 'Fee Discussion', dropdowns.feeDiscussion ?? undefined);
        assignIfPresent('collegeVisitDate', 'College Visit Date', collegeVisitDate);
        assignIfPresent('admissionDeadline', 'Admission Deadline', admissionDeadline);
        assignIfPresent(
          'admissionConfirmedDate',
          'Admission Confirmed Date',
          admissionConfirmedDate,
        );
        assignIfPresent('lostReason', 'Lost Reason', record.lostReason || undefined);
        assignIfPresent('nextAction', 'Next Action', record.nextAction || undefined);
        assignIfPresent('remarks', 'Remarks', record.remarks || undefined);

        analyzedRows.push({
          preview: {
            rowNumber,
            leadIdInput: leadIdInput || `LD-${matchedLead.serialNumber}`,
            studentName: rawName || matchedLead.studentName,
            phoneNumber: rawPhone || matchedLead.phoneNumber,
            branch: displayBranch,
            leadStatus: displayStatus,
            status: 'UPDATE',
            existingLeadId: matchedLead.id,
            existingLeadLabel: `LD-${matchedLead.serialNumber}`,
            existingStudentName: matchedLead.studentName,
            changedFields,
            duplicateMatches: [],
            errors: [],
          },
          updateTargetId: matchedLead.id,
          updateInput,
        });
      } else {
        const createInput: CreateLeadInput = {
          studentName: rawName,
          phoneNumber: rawPhone,
          sector: Sector.EDUCATION,
          leadStatus: leadStatus ?? LeadStatus.NEW,
          source: source ?? LeadSource.OTHER,
          branch,
          ...(record.parentPhone ? { parentPhone: record.parentPhone } : {}),
          ...(record.address ? { address: record.address } : {}),
          ...(record.educationalQualification
            ? { educationalQualification: record.educationalQualification }
            : {}),
          ...(record.streamSpecialisation
            ? { streamSpecialisation: record.streamSpecialisation }
            : {}),
          ...(passoutYear !== undefined ? { passoutYear } : {}),
          ...(percentage !== undefined ? { percentage } : {}),
          ...(record.universityBoard ? { universityBoard: record.universityBoard } : {}),
          ...(qualificationMode ? { qualificationMode } : {}),
          ...(record.additionalQualifications
            ? { additionalQualifications: record.additionalQualifications }
            : {}),
          ...(age !== undefined ? { age } : {}),
          ...(gender ? { gender } : {}),
          ...(record.courseDemanded ? { courseDemanded: record.courseDemanded } : {}),
          ...(record.preferredCollege ? { preferredCollege: record.preferredCollege } : {}),
          ...(record.areaPreferred ? { areaPreferred: record.areaPreferred } : {}),
          ...(academicYear ? { academicYear } : {}),
          ...(record.budgetRange ? { budgetRange: record.budgetRange } : {}),
          ...(studyMode ? { studyMode } : {}),
          ...(calledById ? { calledById } : {}),
          ...(record.assignedCounsellor
            ? { assignedCounsellor: record.assignedCounsellor }
            : {}),
          ...(previousFollowUp ? { previousFollowUp } : {}),
          ...(dropdowns.callOutcome ? { callOutcome: dropdowns.callOutcome } : {}),
          ...(nextFollowUp ? { nextFollowUp } : {}),
          ...(dropdowns.followUpPriority ? { followUpPriority: dropdowns.followUpPriority } : {}),
          ...(dropdowns.applicationStatus
            ? { applicationStatus: dropdowns.applicationStatus }
            : {}),
          ...(record.documentsPending ? { documentsPending: record.documentsPending } : {}),
          ...(dropdowns.feeDiscussion ? { feeDiscussion: dropdowns.feeDiscussion } : {}),
          ...(collegeVisitDate ? { collegeVisitDate } : {}),
          ...(admissionDeadline ? { admissionDeadline } : {}),
          ...(admissionConfirmedDate ? { admissionConfirmedDate } : {}),
          ...(record.lostReason ? { lostReason: record.lostReason } : {}),
          ...(record.nextAction ? { nextAction: record.nextAction } : {}),
          ...(record.remarks ? { remarks: record.remarks } : {}),
        };

        analyzedRows.push({
          preview: {
            rowNumber,
            leadIdInput,
            studentName: rawName,
            phoneNumber: rawPhone,
            branch: displayBranch,
            leadStatus: displayStatus,
            status: 'NEW',
            changedFields: ['New Lead'],
            duplicateMatches: [],
            errors: [],
          },
          createInput,
        });
      }
    }

    return {
      headerWarnings: {
        missingColumns: headerResult.missingColumns,
        unexpectedColumns: headerResult.unexpectedColumns,
      },
      rows: analyzedRows,
    };
  }
}
