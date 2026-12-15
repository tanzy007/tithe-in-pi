import { HttpError } from "@/lib/http"
import {
  isPaymentId,
  isTxid,
  supportPaymentRejection,
  type PiPayment,
} from "@/lib/support-payment"

const PI_API = "https://api.minepi.com/v2"

async function piRequest(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: PiPayment | null }> {
  const key = process.env.PI_API_KEY
  if (!key) {
    throw new HttpError(500, "Payments are not configured.")
  }
  const response = await fetch(`${PI_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Key ${key}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
    },
    cache: "no-store",
  })
  const data = (await response.json().catch(() => null)) as PiPayment | null
  return { ok: response.ok, status: response.status, data }
}

async function piFetch(path: string): Promise<PiPayment> {
  const result = await piRequest(path)
  if (!result.ok || !result.data) {
    console.error("Pi payment lookup failed", result.status)
    throw new HttpError(502, "Pi could not process that payment.")
  }
  return result.data
}

async function piSend(path: string, init?: RequestInit): Promise<void> {
  const result = await piRequest(path, init)
  if (!result.ok) {
    console.error("Pi payment update failed", result.status)
    throw new HttpError(502, "Pi could not process that payment.")
  }
}

export async function getPiPayment(paymentId: string): Promise<PiPayment> {
  if (!isPaymentId(paymentId)) {
    throw new HttpError(400, "Unknown payment.")
  }
  return piFetch(`/payments/${encodeURIComponent(paymentId)}`)
}

function assertSupportDonation(payment: PiPayment, paymentId: string) {
  const reason = supportPaymentRejection(payment)
  if (reason) {
    console.error("Rejected support payment", paymentId, reason)
    throw new HttpError(400, "This payment does not match the 1 Pi support donation.")
  }
}

export async function approveSupportPayment(paymentId: string) {
  const payment = await getPiPayment(paymentId)
  assertSupportDonation(payment, paymentId)
  if (payment.status?.developer_completed) {
    throw new HttpError(409, "This payment is already complete.")
  }
  if (payment.status?.developer_approved) {
    return { ok: true, alreadyApproved: true }
  }
  await piSend(`/payments/${encodeURIComponent(paymentId)}/approve`, { method: "POST" })
  return { ok: true }
}

export async function completeSupportPayment(paymentId: string, txid: string) {
  if (!isTxid(txid)) {
    throw new HttpError(400, "Unknown transaction.")
  }
  const payment = await getPiPayment(paymentId)
  assertSupportDonation(payment, paymentId)
  if (payment.transaction?.txid && payment.transaction.txid !== txid) {
    throw new HttpError(400, "This payment does not match the 1 Pi support donation.")
  }
  if (payment.transaction && payment.transaction.verified === false) {
    throw new HttpError(400, "Pi has not verified this transaction.")
  }
  if (payment.status?.developer_completed) {
    return { ok: true, alreadyCompleted: true }
  }
  if (!payment.status?.developer_approved) {
    await approveSupportPayment(paymentId)
  }
  await piSend(`/payments/${encodeURIComponent(paymentId)}/complete`, {
    method: "POST",
    body: JSON.stringify({ txid }),
  })
  return { ok: true }
}
