import { PaymentParty } from './enums/payment-party.enum.js';
import { PaymentStatus } from './enums/payment-status.enum.js';

export interface AdditionalCostItem {
  title: string;
  price: number;
}

export interface FeeStructureLike {
  id?: string;
  collegeId?: string;
  courseId?: string;
  academicYear?: string | null;
  durationYears?: number | null;
  yearlyFees?: number[] | null;
  additionalCosts?: unknown;
  totalFee?: number | null;
  college?: { id?: string; name?: string | null } | null;
  course?: { id?: string; name?: string | null } | null;
}

export interface StudentPaymentLike {
  amount: number;
  paymentFrom?: string | null;
  paymentTo?: string | null;
  paymentStatus?: string | null;
}

function normalizeLabel(value?: string | null): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeAdditionalCosts(raw: unknown): AdditionalCostItem[] {
  if (!Array.isArray(raw)) return [];
  const normalized: AdditionalCostItem[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const title = String((item as Record<string, unknown>).title ?? '').trim();
    const rawPrice = Number((item as Record<string, unknown>).price ?? 0);
    const price = Number.isFinite(rawPrice) && rawPrice >= 0 ? rawPrice : 0;
    if (!title && price === 0) continue;
    normalized.push({ title: title || 'Additional Cost', price });
  }
  return normalized;
}

export function calculateStructureTotalFee(fs?: FeeStructureLike | null): number {
  if (!fs) return 0;
  const hasYearlyFees = Array.isArray(fs.yearlyFees) && fs.yearlyFees.length > 0;
  const additionalCosts = normalizeAdditionalCosts(fs.additionalCosts);
  if (hasYearlyFees || additionalCosts.length > 0) {
    const yearlySum = hasYearlyFees
      ? fs.yearlyFees!.reduce((sum, val) => sum + Math.max(0, Number(val) || 0), 0)
      : 0;
    const additionalSum = additionalCosts.reduce((sum, item) => sum + item.price, 0);
    return yearlySum + additionalSum;
  }
  return Math.max(0, Number(fs.totalFee || 0));
}

export function pickMatchingFeeStructure<T extends FeeStructureLike>(
  structures: T[],
  collegeName?: string | null,
  courseName?: string | null,
  academicYear?: string | null,
): T | null {
  const targetCollege = normalizeLabel(collegeName);
  const targetCourse = normalizeLabel(courseName);
  if (!targetCollege || !targetCourse) return null;

  const matches = structures.filter(
    (fs) =>
      normalizeLabel(fs.college?.name) === targetCollege &&
      normalizeLabel(fs.course?.name) === targetCourse,
  );
  if (matches.length === 0) return null;

  const targetYear = normalizeLabel(academicYear);
  if (targetYear) {
    const exactYearMatch = matches.find(
      (fs) => normalizeLabel(fs.academicYear) === targetYear,
    );
    if (exactYearMatch) return exactYearMatch;
  }

  return [...matches].sort((a, b) =>
    (b.academicYear ?? '').localeCompare(a.academicYear ?? ''),
  )[0];
}

export interface FeeLedgerPaymentRecord {
  id: string;
  amount: number;
  paymentMethod?: string | null;
  paymentFrom?: string | null;
  paymentTo?: string | null;
  paymentReference?: string | null;
  paymentDate?: Date | string | null;
  paymentStatus?: string | null;
  remarks?: string | null;
}

export interface FeeLedgerStudentInput {
  id: string;
  studentId: string;
  name: string;
  phone?: string | null;
  branch?: string | null;
  collegePreferred?: string | null;
  courseSelected?: string | null;
  academicYear?: string | null;
  originalFee?: number | null;
  discountAmount?: number | null;
  totalFee?: number | null;
  feePaid?: number | null;
  feeBalance?: number | null;
  feeStatus?: string | null;
  payments: FeeLedgerPaymentRecord[];
}

export interface FeeLedgerFilters {
  branch?: string;
  college?: string;
  student?: string;
  course?: string;
  academicYear?: string;
  paymentFrom?: string | string[];
  paymentTo?: string | string[];
  paymentStatus?: string;
}

function parsePartyFilters(raw?: string | string[]): Set<string> {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(',')
    : [];
  return new Set(
    list
      .map((item) => item.trim().toUpperCase())
      .filter((item) => item.length > 0 && item !== 'ALL'),
  );
}

export function computeFeeLedger<T extends FeeStructureLike>(
  students: FeeLedgerStudentInput[],
  feeStructures: T[],
  filters: FeeLedgerFilters = {},
) {
  const branchFilter = normalizeLabel(filters.branch);
  const collegeFilter = normalizeLabel(filters.college);
  const studentFilter = normalizeLabel(filters.student);
  const courseFilter = normalizeLabel(filters.course);
  const yearFilter = normalizeLabel(filters.academicYear);
  const fromFilterSet = parsePartyFilters(filters.paymentFrom);
  const toFilterSet = parsePartyFilters(filters.paymentTo);
  const statusFilter = (filters.paymentStatus ?? '').trim().toUpperCase();
  const hasDirectionFilter = fromFilterSet.size > 0 || toFilterSet.size > 0;

  const records: Array<{
    id: string;
    studentId: string;
    name: string;
    branch: string | null;
    collegePreferred: string | null;
    courseSelected: string | null;
    academicYear: string | null;
    courseTotalFee: number;
    grossTotalFee: number;
    discountAmount: number;
    finalPayable: number;
    totalFee: number;
    totalPaid: number;
    balanceDue: number;
    paymentStatus: PaymentStatus;
    filteredPaymentAmount: number;
    matchingPaymentCount: number;
  }> = [];

  const transactions: Array<{
    id: string;
    studentRecordId: string;
    studentId: string;
    studentName: string;
    branch: string | null;
    collegePreferred: string | null;
    courseSelected: string | null;
    academicYear: string | null;
    paymentStatus: PaymentStatus;
    paymentFrom: string;
    paymentTo: string;
    amount: number;
    paymentMethod: string | null;
    paymentReference: string | null;
    paymentDate: Date | string | null;
    remarks: string | null;
  }> = [];

  let sumGrossTotalFee = 0;
  let sumDiscountsApplied = 0;
  let sumTotalFee = 0;
  let sumTotalPaid = 0;
  let sumBalanceDue = 0;
  let sumFilteredPaymentAmount = 0;

  for (const st of students) {
    if (branchFilter && branchFilter !== 'all' && normalizeLabel(st.branch) !== branchFilter) {
      continue;
    }
    if (collegeFilter && normalizeLabel(st.collegePreferred) !== collegeFilter) {
      continue;
    }
    if (courseFilter && normalizeLabel(st.courseSelected) !== courseFilter) {
      continue;
    }
    if (yearFilter && normalizeLabel(st.academicYear) !== yearFilter) {
      continue;
    }
    if (studentFilter) {
      const idMatch = normalizeLabel(st.id) === studentFilter;
      const codeMatch = normalizeLabel(st.studentId).includes(studentFilter);
      const nameMatch = normalizeLabel(st.name).includes(studentFilter);
      const phoneMatch = normalizeLabel(st.phone).includes(studentFilter);
      if (!idMatch && !codeMatch && !nameMatch && !phoneMatch) {
        continue;
      }
    }

    const matchedStructure = pickMatchingFeeStructure(
      feeStructures,
      st.collegePreferred,
      st.courseSelected,
      st.academicYear,
    );
    const structureCourseTotal = calculateStructureTotalFee(matchedStructure);
    const discountAmount = Math.max(0, Number(st.discountAmount || 0));
    const grossTotalFee = matchedStructure
      ? structureCourseTotal
      : Number(st.originalFee || 0) > 0
      ? Number(st.originalFee || 0)
      : Math.max(0, Number(st.totalFee || 0)) + discountAmount;
    const finalPayable = Math.max(0, grossTotalFee - discountAmount);

    const { feePaid, feeBalance, feeStatus } = calculateStudentFeeTotals(
      st.payments || [],
      finalPayable,
    );

    if (statusFilter && feeStatus !== statusFilter) {
      continue;
    }

    const paidPayments = (st.payments || []).filter(
      (p) => !p.paymentStatus || p.paymentStatus === PaymentStatus.PAID,
    );

    const matchingPayments = paidPayments.filter((p) => {
      const pFrom = (p.paymentFrom ?? PaymentParty.STUDENT).toUpperCase();
      const pTo = (p.paymentTo ?? PaymentParty.AMIGO).toUpperCase();
      if (fromFilterSet.size > 0 && !fromFilterSet.has(pFrom)) return false;
      if (toFilterSet.size > 0 && !toFilterSet.has(pTo)) return false;
      return true;
    });

    if (hasDirectionFilter && matchingPayments.length === 0) {
      continue;
    }

    const filteredPaymentAmount = matchingPayments.reduce(
      (sum, p) => sum + Math.max(0, Number(p.amount || 0)),
      0,
    );

    records.push({
      id: st.id,
      studentId: st.studentId,
      name: st.name,
      branch: st.branch ?? null,
      collegePreferred: st.collegePreferred ?? null,
      courseSelected: st.courseSelected ?? null,
      academicYear: st.academicYear ?? null,
      courseTotalFee: grossTotalFee,
      grossTotalFee,
      discountAmount,
      finalPayable,
      totalFee: finalPayable,
      totalPaid: feePaid,
      balanceDue: feeBalance,
      paymentStatus: feeStatus,
      filteredPaymentAmount,
      matchingPaymentCount: matchingPayments.length,
    });

    sumGrossTotalFee += grossTotalFee;
    sumDiscountsApplied += discountAmount;
    sumTotalFee += finalPayable;
    sumTotalPaid += feePaid;
    sumBalanceDue += feeBalance;
    sumFilteredPaymentAmount += filteredPaymentAmount;

    for (const p of matchingPayments) {
      transactions.push({
        id: p.id,
        studentRecordId: st.id,
        studentId: st.studentId,
        studentName: st.name,
        branch: st.branch ?? null,
        collegePreferred: st.collegePreferred ?? null,
        courseSelected: st.courseSelected ?? null,
        academicYear: st.academicYear ?? null,
        paymentStatus: feeStatus,
        paymentFrom: (p.paymentFrom ?? PaymentParty.STUDENT).toUpperCase(),
        paymentTo: (p.paymentTo ?? PaymentParty.AMIGO).toUpperCase(),
        amount: Math.max(0, Number(p.amount || 0)),
        paymentMethod: p.paymentMethod ?? null,
        paymentReference: p.paymentReference ?? null,
        paymentDate: p.paymentDate ?? null,
        remarks: p.remarks ?? null,
      });
    }
  }

  return {
    records,
    transactions,
    summary: {
      totalStudents: records.length,
      totalRecords: records.length,
      totalTransactions: transactions.length,
      totalFees: sumGrossTotalFee,
      totalDiscountsApplied: sumDiscountsApplied,
      totalFee: sumTotalFee,
      totalPaid: sumTotalPaid,
      totalPending: sumBalanceDue,
      balanceDue: sumBalanceDue,
      filteredPaymentAmount: sumFilteredPaymentAmount,
    },
  };
}

export function calculateStudentFeeTotals(
  payments: StudentPaymentLike[],
  totalFee: number,
): { feePaid: number; feeBalance: number; feeStatus: PaymentStatus } {
  const effectiveTotalFee = Math.max(0, Number(totalFee || 0));
  const paidPayments = payments.filter(
    (p) => !p.paymentStatus || p.paymentStatus === PaymentStatus.PAID,
  );

  let paidTowardsFee = 0;
  let refundedToStudent = 0;

  for (const payment of paidPayments) {
    const amount = Math.max(0, Number(payment.amount || 0));
    const from = (payment.paymentFrom ?? PaymentParty.STUDENT) as PaymentParty;
    const to = (payment.paymentTo ?? PaymentParty.AMIGO) as PaymentParty;

    // Self-transfers (Student -> Student, College -> College) do not inflate or reduce net fees paid
    if (from === to) continue;

    if (from === PaymentParty.STUDENT) {
      paidTowardsFee += amount;
    } else if (to === PaymentParty.STUDENT) {
      refundedToStudent += amount;
    }
  }

  const feePaid = Math.max(0, paidTowardsFee - refundedToStudent);
  const feeBalance = Math.max(0, effectiveTotalFee - feePaid);

  let feeStatus: PaymentStatus = PaymentStatus.PENDING;
  if (feePaid >= effectiveTotalFee && effectiveTotalFee > 0) {
    feeStatus = PaymentStatus.PAID;
  } else if (feePaid > 0) {
    feeStatus = PaymentStatus.PARTIALLY_PAID;
  }

  return { feePaid, feeBalance, feeStatus };
}
