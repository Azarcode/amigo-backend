export enum PaymentParty {
  STUDENT = 'STUDENT',
  AGENT = 'AGENT',
  COLLEGE = 'COLLEGE',
  AMIGO = 'AMIGO',
}

export const PAYMENT_PARTY_LABELS: Record<PaymentParty, string> = {
  [PaymentParty.STUDENT]: 'Student',
  [PaymentParty.AGENT]: 'Agent',
  [PaymentParty.COLLEGE]: 'College',
  [PaymentParty.AMIGO]: 'AMIGO',
};

export function getPaymentDirectionValidationError(
  from: PaymentParty,
  to: PaymentParty,
): string | null {
  if (from === to) {
    return `Invalid payment direction: From (${PAYMENT_PARTY_LABELS[from]}) and To (${PAYMENT_PARTY_LABELS[to]}) cannot be the same category.`;
  }

  if (from === PaymentParty.COLLEGE && to === PaymentParty.AGENT) {
    return 'Invalid transaction combination: Direct College to Agent transfers cannot be recorded in a student payment ledger.';
  }

  return null;
}
