import PiNetworkModule from "pi-backend"
import { getServiceSupabase } from "@/lib/supabase-admin"
import { HttpError } from "@/lib/http"
import { WELCOME_GIFT_MEMO, WELCOME_GIFT_TYPE, welcomeGiftAmount } from "@/lib/a2u-gate"

const STALE_MS = 10 * 60 * 1000

type GiftStatus = "pending" | "submitted" | "completed" | "cancelled" | "failed"

type GiftRow = {
  id: string
  uid: string
  payment_id: string | null
  txid: string | null
  status: GiftStatus
  updated_at: string
}

type A2UPayment = {
  identifier: string
  user_uid: string
  amount: number
  memo: string
  metadata: { type?: string } | null
  created_at: string
  network: "Pi Network" | "Pi Testnet"
  status?: { developer_completed?: boolean }
  transaction: { txid?: string } | null
}

type PiClient = {
  createPayment: (payment: { amount: number; memo: string; metadata: object; uid: string }) => Promise<string>
  submitPayment: (paymentId: string) => Promise<string>
  completePayment: (paymentId: string, txid: string) => Promise<A2UPayment>
  getPayment: (paymentId: string) => Promise<A2UPayment>
  cancelPayment: (paymentId: string) => Promise<A2UPayment>
  getIncompleteServerPayments: () => Promise<A2UPayment[] | { incomplete_server_payments?: A2UPayment[] }>
}

type PiCtor = new (apiKey: string, walletPrivateSeed: string) => PiClient

function piConstructor(): PiCtor {
  const loaded = PiNetworkModule as unknown as PiCtor | { default?: PiCtor }
  if (typeof loaded === "function") return loaded
  if (loaded.default) return loaded.default
  throw new Error("pi-backend did not load")
}

function logA2uFailure(error: unknown) {
  const status =
    typeof error === "object" && error !== null && "response" in error
      ? (error as { response?: { status?: number } }).response?.status
      : undefined
  console.error("A2U welcome gift failed", status ?? "error")
}

function piClient(): PiClient {
  const apiKey = process.env.PI_API_KEY
  const seed = process.env.PI_WALLET_PRIVATE_SEED
  if (!apiKey || !seed) {
    throw new HttpError(500, "Welcome gifts are not configured.")
  }
  try {
    return new (piConstructor())(apiKey, seed)
  } catch {
    logA2uFailure(undefined)
    throw new HttpError(500, "Welcome gifts are not configured.")
  }
}

export async function verifyPiSession(accessToken: string): Promise<{ uid: string }> {
  const response = await fetch("https://api.minepi.com/v2/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  })
  if (!response.ok) {
    throw new HttpError(401, "Sign in with Pi again.")
  }
  const user = (await response.json()) as { uid?: unknown }
  if (typeof user.uid !== "string" || user.uid.length < 8 || user.uid.length > 80) {
    throw new HttpError(401, "Sign in with Pi again.")
  }
  return { uid: user.uid }
}

export function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") || ""
  const match = /^Bearer\s+(\S+)$/i.exec(header)
  if (!match) throw new HttpError(401, "Sign in with Pi again.")
  return match[1]
}

function isStale(iso: string | null | undefined): boolean {
  if (!iso) return true
  const time = Date.parse(iso)
  return Number.isNaN(time) || Date.now() - time > STALE_MS
}

function isWelcome(payment: A2UPayment): boolean {
  return payment.metadata?.type === WELCOME_GIFT_TYPE
}

function incompletePayments(value: Awaited<ReturnType<PiClient["getIncompleteServerPayments"]>>): A2UPayment[] {
  if (Array.isArray(value)) return value
  return value?.incomplete_server_payments ?? []
}

function linkedTxid(error: unknown): string | null {
  const message = error instanceof Error ? error.message : ""
  try {
    const parsed = JSON.parse(message) as { txid?: unknown }
    return typeof parsed.txid === "string" ? parsed.txid : null
  } catch {
    return null
  }
}

async function findOpenGift(uid: string): Promise<GiftRow | null> {
  const { data, error } = await getServiceSupabase()
    .from("a2u_payments")
    .select("id, uid, payment_id, txid, status, updated_at")
    .eq("uid", uid)
    .in("status", ["pending", "submitted", "completed"])
    .maybeSingle()
  if (error) {
    console.error("A2U lookup failed", error.code)
    throw new HttpError(503, "Welcome gifts are not ready.")
  }
  return (data as GiftRow | null) ?? null
}

async function insertPending(uid: string): Promise<GiftRow> {
  const { data, error } = await getServiceSupabase()
    .from("a2u_payments")
    .insert({
      uid,
      amount: welcomeGiftAmount(),
      memo: WELCOME_GIFT_MEMO,
      status: "pending",
    })
    .select("id, uid, payment_id, txid, status, updated_at")
    .single()
  if (error) {
    console.error("A2U insert failed", error.code)
    if (error.code === "23505") return (await findOpenGift(uid)) ?? Promise.reject(new HttpError(409, "A gift is already being sent."))
    throw new HttpError(503, "Welcome gifts are not ready.")
  }
  return data as GiftRow
}

async function markGift(id: string, values: Partial<Pick<GiftRow, "payment_id" | "txid" | "status">>) {
  const { error } = await getServiceSupabase()
    .from("a2u_payments")
    .update({ ...values, updated_at: new Date().toISOString() })
    .eq("id", id)
  if (error) {
    console.error("A2U update failed", error.code)
    throw new HttpError(503, "Welcome gifts are not ready.")
  }
}

async function rememberCompletion(uid: string, paymentId: string, txid: string) {
  const open = await findOpenGift(uid)
  if (open) {
    await markGift(open.id, { payment_id: paymentId, txid, status: "completed" })
    return
  }
  const { error } = await getServiceSupabase().from("a2u_payments").insert({
    uid,
    payment_id: paymentId,
    txid,
    amount: welcomeGiftAmount(),
    memo: WELCOME_GIFT_MEMO,
    status: "completed",
  })
  if (error && error.code !== "23505") {
    console.error("A2U completion insert failed", error.code)
  }
}

type Settle =
  | { kind: "completed"; paymentId: string; txid: string }
  | { kind: "busy" }
  | { kind: "clear" }

async function settleIncomplete(pi: PiClient, uid: string): Promise<Settle> {
  let payments: A2UPayment[]
  try {
    payments = incompletePayments(await pi.getIncompleteServerPayments())
  } catch (error) {
    logSafe(error)
    throw new HttpError(502, "The welcome gift could not be sent. Try again.")
  }

  let result: Settle = { kind: "clear" }
  for (const payment of payments) {
    const txid = payment.transaction?.txid
    if (payment.network !== "Pi Testnet") {
      if (!txid) {
        await pi.cancelPayment(payment.identifier).catch((error) => logSafe(error))
      }
      continue
    }
    if (txid) {
      await pi.completePayment(payment.identifier, txid)
      if (payment.user_uid === uid && isWelcome(payment)) {
        await rememberCompletion(uid, payment.identifier, txid)
        result = { kind: "completed", paymentId: payment.identifier, txid }
      }
      continue
    }
    if (payment.user_uid === uid && isWelcome(payment)) {
      const submitted = await submitAndComplete(pi, payment.identifier)
      await rememberCompletion(uid, payment.identifier, submitted)
      result = { kind: "completed", paymentId: payment.identifier, txid: submitted }
      continue
    }
    if (isStale(payment.created_at)) {
      await pi.cancelPayment(payment.identifier)
      continue
    }
    if (result.kind !== "completed") result = { kind: "busy" }
  }
  return result
}

async function submitAndComplete(pi: PiClient, paymentId: string): Promise<string> {
  const payment = await pi.getPayment(paymentId)
  if (payment.network !== "Pi Testnet") {
    await pi.cancelPayment(paymentId).catch((error) => logSafe(error))
    throw new HttpError(502, "The welcome gift could not be sent.")
  }
  let txid = payment.transaction?.txid
  if (!txid) {
    try {
      txid = await pi.submitPayment(paymentId)
    } catch (error) {
      const recovered = linkedTxid(error)
      if (!recovered) throw error
      txid = recovered
    }
  }
  try {
    await pi.completePayment(paymentId, txid)
  } catch (error) {
    const current = await pi.getPayment(paymentId).catch(() => null)
    if (!current?.status?.developer_completed) throw error
  }
  return txid
}

function logSafe(error: unknown) {
  const status =
    typeof error === "object" && error !== null && "response" in error
      ? (error as { response?: { status?: number } }).response?.status
      : undefined
  console.error("A2U welcome gift failed", status ?? "error")
}

async function createTestnetPayment(pi: PiClient, uid: string): Promise<string> {
  const paymentId = await pi.createPayment({
    amount: welcomeGiftAmount(),
    memo: WELCOME_GIFT_MEMO,
    metadata: { type: WELCOME_GIFT_TYPE },
    uid,
  })
  const payment = await pi.getPayment(paymentId)
  if (payment.network !== "Pi Testnet") {
    await pi.cancelPayment(paymentId).catch((error) => logSafe(error))
    console.error("A2U refused a non-testnet payment")
    throw new HttpError(502, "The welcome gift could not be sent.")
  }
  return paymentId
}

export async function welcomeGiftStatus(accessToken: string) {
  const { uid } = await verifyPiSession(accessToken)
  const open = await findOpenGift(uid)
  if (open?.status === "completed" && open.txid) {
    return { enabled: true, claimed: true, txid: open.txid }
  }
  return { enabled: true, claimed: false, txid: null }
}

export async function sendWelcomeGift(accessToken: string) {
  const { uid } = await verifyPiSession(accessToken)
  const existing = await findOpenGift(uid)
  if (existing?.status === "completed" && existing.txid) {
    return { ok: true, txid: existing.txid, alreadyClaimed: true }
  }

  const pi = piClient()
  const settled = await settleIncomplete(pi, uid)
  if (settled.kind === "completed") {
    return { ok: true, txid: settled.txid, alreadyClaimed: true }
  }
  if (settled.kind === "busy") {
    throw new HttpError(409, "A gift is already being sent. Try again in a few minutes.")
  }

  let gift = await findOpenGift(uid)
  if (gift?.status === "completed" && gift.txid) {
    return { ok: true, txid: gift.txid, alreadyClaimed: true }
  }
  if (gift?.status === "pending" && !gift.payment_id && isStale(gift.updated_at)) {
    await markGift(gift.id, { status: "failed" })
    gift = null
  }
  if (!gift) gift = await insertPending(uid)
  if (gift.status === "completed" && gift.txid) {
    return { ok: true, txid: gift.txid, alreadyClaimed: true }
  }

  let paymentId = gift.payment_id
  try {
    if (!paymentId) {
      try {
        paymentId = await createTestnetPayment(pi, uid)
      } catch (error) {
        if (error instanceof HttpError) throw error
        await settleIncomplete(pi, uid)
        const after = await findOpenGift(uid)
        if (after?.status === "completed" && after.txid) {
          return { ok: true, txid: after.txid, alreadyClaimed: true }
        }
        paymentId = await createTestnetPayment(pi, uid)
      }
      await markGift(gift.id, { payment_id: paymentId, status: "submitted" })
    }

    const txid = await submitAndComplete(pi, paymentId)
    await markGift(gift.id, { payment_id: paymentId, txid, status: "completed" })
    return { ok: true, txid, alreadyClaimed: false }
  } catch (error) {
    if (!(error instanceof HttpError)) {
      await markGift(gift.id, { status: paymentId ? "submitted" : "failed" }).catch(() => undefined)
      logSafe(error)
      throw new HttpError(502, "The welcome gift could not be sent. Try again.")
    }
    if (!paymentId) {
      await markGift(gift.id, { status: "failed" }).catch(() => undefined)
    }
    throw error
  }
}
