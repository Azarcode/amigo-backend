export enum PaymentParty {
  STUDENT = 'STUDENT',
  AGENT = 'AGENT',
  COLLEGE = 'COLLEGE',
  AMIGO = 'AMIGO',
  OTHER = 'OTHER',
}

export const PAYMENT_PARTY_LABELS: Record<PaymentParty, string> = {
  [PaymentParty.STUDENT]: 'Student',
  [PaymentParty.AGENT]: 'Agent',
  [PaymentParty.COLLEGE]: 'College',
  [PaymentParty.AMIGO]: 'AMIGO',
  [PaymentParty.OTHER]: 'Other',
};

export function formatPaymentPartyLabel(
  party: PaymentParty,
  customName?: string | null,
): string {
  if (party === PaymentParty.OTHER) {
    const trimmed = customName?.trim();
    return trimmed ? `${trimmed} (Other)` : PAYMENT_PARTY_LABELS[PaymentParty.OTHER];
  }
  return PAYMENT_PARTY_LABELS[party];
}

export function getPaymentDirectionValidationError(
  from: PaymentParty,
  to: PaymentParty,
): string | null {
  if (from === to && from !== PaymentParty.OTHER) {
    return `Same-party transfer (${PAYMENT_PARTY_LABELS[from]} → ${PAYMENT_PARTY_LABELS[to]}) is not valid in a student payment ledger.`;
  }

  if (from === PaymentParty.COLLEGE && to === PaymentParty.AGENT) {
    return 'Invalid transaction combination: Direct College to Agent transfers cannot be recorded in a student payment ledger.';
  }

  return null;
}

export function getCustomPartyNameValidationError(
  from: PaymentParty,
  to: PaymentParty,
  fromName?: string | null,
  toName?: string | null,
): string | null {
  const cleanFrom = fromName?.trim() || '';
  const cleanTo = toName?.trim() || '';

  if (from === PaymentParty.OTHER && !cleanFrom) {
    return 'Please enter the person name for From (Other).';
  }
  if (to === PaymentParty.OTHER && !cleanTo) {
    return 'Please enter the person name for To (Other).';
  }
  if (
    from === PaymentParty.OTHER &&
    to === PaymentParty.OTHER &&
    cleanFrom.toLowerCase() === cleanTo.toLowerCase()
  ) {
    return 'From and To person names must be different when both are set to Other.';
  }
  return null;
}
