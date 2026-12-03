/**
 * Capa de aportes de D' UNA.
 * Bre-B DIRECTO es hoy el canal real y verificado (Jose, 2026-11-26):
 * la llave @LEN379 es la cuenta NU verificada y recibe los aportes
 * por transferencia manual desde el banco de quien apoya. D' UNA no
 * ve ni confirma esa transferencia: no hay verificación automática.
 * Wompi sigue en preparación (falta el RUT para la cuenta de comercio)
 * y cuando se conecte sustituirá/ampliará esta capa con su flujo
 * oficial. Todo lo demás (referencias, "tokens", verificaciones)
 * sigue siendo EJEMPLO LOCAL: no cobra ni confirma nada.
 */

export type PaymentGatewayType = 'nequi' | 'daviplata' | 'breb' | 'pse' | 'wompi';
export type PaymentPurpose = 'app_subscription' | 'card_topup' | 'transmipass_plan';
export type PaymentStatus = 'initiated' | 'pending_verification' | 'verifying' | 'approved' | 'rejected';

export interface PaymentTransaction {
  id: string;
  gateway: PaymentGatewayType;
  purpose: PaymentPurpose;
  amountCop: number;
  formattedAmount: string;
  payerPhoneNumber?: string;
  payerDocument?: string;
  payerName?: string;
  cardSerial?: string;
  brebKey?: string;
  referenceCode: string;
  approvalReceiptNumber?: string;
  status: PaymentStatus;
  createdAtMs: number;
  verifiedAtMs?: number;
  verificationToken?: string;
  notes?: string;
}

export interface ContributionPassStatus {
  isActive: boolean;
  isFreeAccessPass: boolean;
  token?: string;
  expiresAtMs?: number;
  daysRemaining?: number;
  receiptNumber?: string;
  gateway?: PaymentGatewayType;
}

const STORAGE_KEY_TRANSACTIONS = 'atiempo_payment_transactions_v1';
const STORAGE_KEY_TOKEN = 'atiempo_active_contribution_token_v2';

// Canal REAL y verificado (Jose, 2026-11-26): Bre-B directo a la
// cuenta NU verificada. Los demás canales siguen sin valor real:
// Nequi y Daviplata no tienen número verificado y Wompi está en
// preparación (falta el RUT). Ningún valor de pago debe publicarse
// sin verificación de Jose.
export const BREB_DIRECT_KEY = '@LEN379';
export const WOMPI_STATUS = 'coming_soon' as const;
export const PAYMENTS_ENABLED = false;
export const OFFICIAL_PAYMENT_CHANNELS = {
  nequiPhone: '',
  daviplataPhone: '',
  brebKey: BREB_DIRECT_KEY,
  brebKeyPhone: '',
  receiverName: '',
  nit: '',
};

/**
 * Genera una referencia local de ejemplo (no es una referencia bancaria).
 */
export function generateReferenceCode(gateway: PaymentGatewayType): string {
  const randomDigits = Math.floor(1000000 + Math.random() * 9000000);
  switch (gateway) {
    case 'nequi':
      return `M${randomDigits}`;
    case 'daviplata':
      return `D${randomDigits}`;
    case 'breb':
      return `BREB-${randomDigits.toString().slice(0, 6)}`;
    case 'pse':
      return `CUS-${randomDigits}`;
    default:
      return `REF-${randomDigits}`;
  }
}

/**
 * Genera un marcador local de ejemplo (base64, NO es una firma real).
 */
export function generateSignedPassToken(receiptNum: string, days: number = 30): { token: string; expiresAtMs: number } {
  const expiresAtMs = Date.now() + 1000 * 60 * 60 * 24 * days;
  const rawSignature = `${receiptNum}_EXP_${expiresAtMs}_AT_${Date.now()}`;
  const encodedSignature = btoa(rawSignature);
  return {
    token: `AT-APORTE-${encodedSignature.slice(0, 24)}`,
    expiresAtMs,
  };
}

/**
 * Load stored transactions
 */
export function getStoredPaymentTransactions(): PaymentTransaction[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_TRANSACTIONS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Save transaction list
 */
function saveStoredPaymentTransactions(txs: PaymentTransaction[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_TRANSACTIONS, JSON.stringify(txs));
  } catch {
    // ignore
  }
}

/**
 * Initiate a new payment
 */
export function initiatePayment(params: {
  gateway: PaymentGatewayType;
  purpose: PaymentPurpose;
  amountCop: number;
  payerPhoneNumber?: string;
  payerDocument?: string;
  payerName?: string;
  cardSerial?: string;
  brebKey?: string;
  notes?: string;
}): PaymentTransaction {
  const referenceCode = generateReferenceCode(params.gateway);
  const transactionId = `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  const newTx: PaymentTransaction = {
    id: transactionId,
    gateway: params.gateway,
    purpose: params.purpose,
    amountCop: params.amountCop,
    formattedAmount: `$${params.amountCop.toLocaleString('es-CO')} COP`,
    payerPhoneNumber: params.payerPhoneNumber,
    payerDocument: params.payerDocument,
    payerName: params.payerName,
    cardSerial: params.cardSerial,
    brebKey: params.brebKey,
    referenceCode,
    status: 'pending_verification',
    createdAtMs: Date.now(),
    notes: params.notes,
  };

  const current = getStoredPaymentTransactions();
  saveStoredPaymentTransactions([newTx, ...current.slice(0, 30)]);

  return newTx;
}

/**
 * Verificación de ejemplo: NO aprueba pagos reales.
 * Como no hay pasarela conectada, siempre devuelve success:false y deja
 * la transacción en 'pending_verification'. No activa ninguna suscripción.
 */
export async function verifyPaymentTransaction(
  transactionId: string,
  userProvidedReference?: string
): Promise<{ success: boolean; transaction: PaymentTransaction; message: string }> {
  const current = getStoredPaymentTransactions();
  const txIndex = current.findIndex((t) => t.id === transactionId);

  if (txIndex === -1) {
    throw new Error('Transacción no encontrada.');
  }

  const tx = { ...current[txIndex] };

  // Simula la espera de red (1,2 s) y luego RECHAZA la verificación:
  // no hay pasarela real que pueda confirmar ningún cobro.
  await new Promise((resolve) => setTimeout(resolve, 1200));

  if (userProvidedReference && userProvidedReference.trim().length > 0) {
    tx.referenceCode = userProvidedReference.trim().toUpperCase();
  }

  // La transacción queda pendiente: nunca se marca 'approved' en ejemplo.
  tx.status = 'pending_verification';
  current[txIndex] = tx;
  saveStoredPaymentTransactions(current);

  return {
    success: false,
    transaction: tx,
    message:
      "Los pagos reales no están habilitados en esta versión de ejemplo de D' UNA. No se cobró nada y no se activó ninguna suscripción.",
  };
}

/**
 * Check active contribution status
 */
export function checkActiveContributionStatus(isFreeAccessCard: boolean = false): ContributionPassStatus {
  if (typeof window === 'undefined') {
    return { isActive: false, isFreeAccessPass: false };
  }

  if (isFreeAccessCard) {
    return {
      isActive: true,
      isFreeAccessPass: true,
      daysRemaining: 365,
    };
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY_TOKEN);
    if (!raw) {
      // Sin marcador de aporte no hay nada activo: ningún pago otorga funciones.
      return { isActive: false, isFreeAccessPass: false, daysRemaining: 0 };
    }

    const parsed = JSON.parse(raw);
    const now = Date.now();
    const expiresAt = parsed.expiresAtMs || now + 1000 * 60 * 60 * 24 * 30;

    if (now >= expiresAt) {
      localStorage.removeItem(STORAGE_KEY_TOKEN);
      return { isActive: false, isFreeAccessPass: false, daysRemaining: 0 };
    }

    const daysRemaining = Math.max(1, Math.ceil((expiresAt - now) / (1000 * 60 * 60 * 24)));

    return {
      isActive: true,
      isFreeAccessPass: false,
      token: parsed.token,
      expiresAtMs: expiresAt,
      daysRemaining,
      receiptNumber: parsed.receiptNumber,
      gateway: parsed.gateway,
    };
  } catch {
    return { isActive: false, isFreeAccessPass: false };
  }
}
