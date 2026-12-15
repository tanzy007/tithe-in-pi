export const SUPPORT_AMOUNT = 1
export const SUPPORT_MEMO = "Support Tithe in Pi"
export const SUPPORT_METADATA_TYPE = "platform_support"

export const SUPPORT_PAYMENT = {
  amount: SUPPORT_AMOUNT,
  memo: SUPPORT_MEMO,
  metadata: { type: SUPPORT_METADATA_TYPE },
} as const

export type PiPaymentStatus = {
  developer_approved?: boolean
  transaction_verified?: boolean
  developer_completed?: boolean
  cancelled?: boolean
  user_cancelled?: boolean
}

export type PiPayment = {
  identifier?: string
  amount?: number | string
  memo?: string
  metadata?: Record<string, unknown> | string | null
  direction?: string
  network?: string
  status?: PiPaymentStatus
  transaction?: { txid?: string; verified?: boolean } | null
}

const ALLOWED_NETWORKS = new Set(["Pi Network", "Pi Testnet"])

function metadataType(metadata: PiPayment["metadata"]): string | null {
  let value: unknown = metadata
  if (typeof value === "string") {
    try {
      value = JSON.parse(value)
    } catch {
      return null
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const type = (value as { type?: unknown }).type
  return typeof type === "string" ? type : null
}

/** Why this Pi payment is not the 1 Pi support donation, or null when it is. */
export function supportPaymentRejection(payment: PiPayment): string | null {
  if (payment.direction && payment.direction !== "user_to_app") {
    return "direction"
  }
  if (payment.network && !ALLOWED_NETWORKS.has(payment.network)) {
    return "network"
  }
  const amount = typeof payment.amount === "number" ? payment.amount : Number(payment.amount)
  if (!Number.isFinite(amount) || Math.abs(amount - SUPPORT_AMOUNT) > 1e-8) {
    return "amount"
  }
  if ((payment.memo || "").trim() !== SUPPORT_MEMO) {
    return "memo"
  }
  if (metadataType(payment.metadata) !== SUPPORT_METADATA_TYPE) {
    return "metadata"
  }
  if (payment.status?.cancelled || payment.status?.user_cancelled) {
    return "cancelled"
  }
  return null
}

export function isPaymentId(value: string): boolean {
  return /^[A-Za-z0-9_-]{8,128}$/.test(value)
}

export function isTxid(value: string): boolean {
  return /^[0-9a-fA-F]{64}$/.test(value)
}
