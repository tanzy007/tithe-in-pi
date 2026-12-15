import { getServiceSupabase } from "@/lib/supabase-admin"
import { HttpError, normalizeEmail, optionalEmail, optionalHttpUrl, optionalText, requireText } from "@/lib/http"
import {
  generatePin,
  generateVerificationToken,
  hashBucket,
  hashPin,
  hashVerificationToken,
  isExpired,
  isValidPin,
  pinExpiryIso,
  tokenExpiryIso,
} from "@/lib/pins"
import { consumeRateLimit } from "@/lib/security"
import { pinEmail, sendEmail, verificationEmail, appOrigin } from "@/lib/email"
import type { OnboardingChurch, TrustLevel } from "@/lib/supabase"

const TRUST_LEVELS = new Set<TrustLevel>([
  "listed",
  "pi_ready",
  "pending",
  "verified",
  "highly_verified",
])

const CHURCH_COLUMNS = [
  "id",
  "name",
  "denomination",
  "city",
  "country",
  "website",
  "email",
  "description",
  "wallet_address",
  "trust_level",
  "wallet_confirmed",
  "verification_method",
  "verification_link",
  "leader_name",
  "leader_title",
  "charity_number",
  "physical_address",
  "last_updated",
  "created_at",
  "email_verified",
  "email_verified_at",
  "email_normalized",
  "onboard_pin_hash",
  "onboard_pin_expires_at",
].join(", ")

export type ChurchRow = {
  id: string
  name: string
  denomination: string | null
  city: string
  country: string
  website: string | null
  email: string
  description: string | null
  wallet_address: string | null
  trust_level: string | null
  wallet_confirmed: boolean | null
  verification_method: string | null
  verification_link: string | null
  leader_name: string | null
  leader_title: string | null
  charity_number: string | null
  physical_address: string | null
  last_updated: string | null
  created_at: string
  email_verified: boolean | null
  email_verified_at: string | null
  email_normalized: string | null
  onboard_pin_hash: string | null
  onboard_pin_expires_at: string | null
}

export type AdminChurch = OnboardingChurch & {
  email: string
  email_verified: boolean
  email_verified_at: string | null
  pin_state: "active" | "expired" | "none"
}

function asTrust(value: string | null): TrustLevel {
  if (value && TRUST_LEVELS.has(value as TrustLevel)) return value as TrustLevel
  return "listed"
}

export function toOnboardingChurch(row: ChurchRow): OnboardingChurch {
  return {
    id: row.id,
    name: row.name,
    denomination: row.denomination,
    city: row.city,
    country: row.country,
    website: row.website,
    description: row.description,
    wallet_address: row.wallet_address,
    trust_level: asTrust(row.trust_level),
    wallet_confirmed: Boolean(row.wallet_confirmed),
    leader_name: row.leader_name,
    leader_title: row.leader_title,
    charity_number: row.charity_number,
    physical_address: row.physical_address,
    verification_method: row.verification_method,
    verification_link: row.verification_link,
    last_updated: row.last_updated,
    created_at: row.created_at,
  }
}

export function pinState(row: Pick<ChurchRow, "onboard_pin_hash" | "onboard_pin_expires_at">): AdminChurch["pin_state"] {
  if (!row.onboard_pin_hash) return "none"
  if (isExpired(row.onboard_pin_expires_at)) return "expired"
  return "active"
}

export function toAdminChurch(row: ChurchRow): AdminChurch {
  return {
    ...toOnboardingChurch(row),
    email: row.email,
    email_verified: Boolean(row.email_verified),
    email_verified_at: row.email_verified_at,
    pin_state: pinState(row),
  }
}

function escapeIlike(value: string) {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`)
}

async function loadChurch(id: string): Promise<ChurchRow> {
  const { data, error } = await getServiceSupabase()
    .from("churches")
    .select(CHURCH_COLUMNS)
    .eq("id", id)
    .maybeSingle()
  if (error) {
    console.error("church lookup failed", error.code)
    throw new HttpError(500, "Could not load that church.")
  }
  if (!data) throw new HttpError(404, "Church not found.")
  return data as unknown as ChurchRow
}

export async function findChurchByPin(pin: string): Promise<ChurchRow | null> {
  const { data, error } = await getServiceSupabase()
    .from("churches")
    .select(CHURCH_COLUMNS)
    .eq("onboard_pin_hash", hashPin(pin))
    .maybeSingle()
  if (error) {
    console.error("pin lookup failed", error.code)
    throw new HttpError(500, "Could not check that PIN.")
  }
  return (data as unknown as ChurchRow | null) ?? null
}

export async function guardPinAttempt(ip: string) {
  await consumeRateLimit([
    { action: "pin", bucket: hashBucket("ip", ip), limit: 15, windowMs: 10 * 60 * 1000 },
    { action: "pin", bucket: "global", limit: 80, windowMs: 10 * 60 * 1000 },
  ])
}

export async function requireActivePin(pin: string): Promise<ChurchRow> {
  if (!isValidPin(pin)) {
    throw new HttpError(401, "Invalid or expired PIN.")
  }
  const church = await findChurchByPin(pin)
  if (!church) {
    throw new HttpError(401, "Invalid or expired PIN.")
  }
  if (isExpired(church.onboard_pin_expires_at)) {
    throw new HttpError(401, "This PIN has expired. Email yourself a new one from the onboarding page.")
  }
  return church
}

async function storePin(churchId: string, pin: string) {
  const hash = hashPin(pin)
  const { data: clash, error: clashError } = await getServiceSupabase()
    .from("churches")
    .select("id")
    .eq("onboard_pin_hash", hash)
    .neq("id", churchId)
    .maybeSingle()
  if (clashError) {
    console.error("pin collision check failed", clashError.code)
    throw new HttpError(500, "Could not save that PIN.")
  }
  if (clash) {
    throw new HttpError(409, "That PIN is already in use. Choose another.")
  }

  const { error } = await getServiceSupabase()
    .from("churches")
    .update({
      onboard_pin: null,
      onboard_pin_hash: hash,
      onboard_pin_expires_at: pinExpiryIso(),
      onboard_pin_attempts: 0,
      onboard_pin_locked_until: null,
      last_updated: new Date().toISOString(),
    })
    .eq("id", churchId)

  if (error) {
    console.error("pin save failed", error.code)
    if (error.code === "23505") {
      throw new HttpError(409, "That PIN is already in use. Choose another.")
    }
    throw new HttpError(500, "Could not save that PIN.")
  }
}

async function emailPin(church: Pick<ChurchRow, "name" | "email">, pin: string) {
  const message = pinEmail(church.name, pin)
  return sendEmail(church.email, message.subject, message.text, message.html)
}

/** Save a PIN the caller already knows (admin), then try to email it. */
export async function storeAndEmailPin(church: Pick<ChurchRow, "id" | "name" | "email">, pin: string) {
  if (!isValidPin(pin)) {
    throw new HttpError(400, "PIN must be 8 digits.")
  }
  await storePin(church.id, pin)
  return { emailed: await emailPin(church, pin) }
}

/** Email a new PIN first so a failed send does not wipe the previous one. */
export async function emailAndStorePin(church: Pick<ChurchRow, "id" | "name" | "email">) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const pin = generatePin()
    if (!(await emailPin(church, pin))) return { emailed: false }
    try {
      await storePin(church.id, pin)
      return { emailed: true }
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) continue
      throw error
    }
  }
  return { emailed: false }
}

export type RegistrationInput = {
  name: string
  denomination: string
  city: string
  country: string
  website: string
  email: string
  description: string
}

export async function registerChurch(input: RegistrationInput) {
  const name = requireText(input.name, "Church name", 200)
  const city = requireText(input.city, "City", 120)
  const country = requireText(input.country, "Country", 120)
  const email = normalizeEmail(input.email)
  const denomination = optionalText(input.denomination, "Denomination", 120)
  const description = optionalText(input.description, "Description", 4000)
  const website = optionalHttpUrl(input.website, "Website")

  const { data: existing, error: existingError } = await getServiceSupabase()
    .from("churches")
    .select("id")
    .ilike("name", escapeIlike(name))
    .ilike("city", escapeIlike(city))
    .ilike("country", escapeIlike(country))
    .limit(1)

  if (existingError) {
    console.error("duplicate check failed", existingError.code)
    throw new HttpError(500, "Could not register this church.")
  }
  if (existing && existing.length > 0) {
    throw new HttpError(
      409,
      "A church with this name in this city and country is already registered. If this is your church, use the Onboarding page to access your listing."
    )
  }

  const { data, error } = await getServiceSupabase()
    .from("churches")
    .insert({
      name,
      denomination,
      city,
      country,
      website,
      email,
      email_normalized: email,
      description,
      trust_level: "listed",
      wallet_confirmed: false,
      wallet_address: null,
      email_verified: false,
      email_verified_at: null,
      onboard_pin: null,
      onboard_pin_hash: null,
      onboard_pin_expires_at: null,
      last_updated: new Date().toISOString(),
    })
    .select("id, name, email")
    .single()

  if (error || !data) {
    console.error("church insert failed", error?.code)
    throw new HttpError(500, "Could not register this church.")
  }

  const emailed = await sendVerification(data.id, data.name, data.email)
  return { emailed }
}

export async function sendVerification(churchId: string, name: string, email: string) {
  const token = generateVerificationToken()
  const { error } = await getServiceSupabase()
    .from("churches")
    .update({
      email_verification_token_hash: hashVerificationToken(token),
      email_verification_expires_at: tokenExpiryIso(),
    })
    .eq("id", churchId)

  if (error) {
    console.error("verification token save failed", error.code)
    return false
  }

  const link = `${appOrigin()}/api/verify-email/confirm?token=${encodeURIComponent(token)}`
  const message = verificationEmail(name, link)
  return sendEmail(email, message.subject, message.text, message.html)
}

export async function resendForEmail(email: string) {
  const { data, error } = await getServiceSupabase()
    .from("churches")
    .select("id, name, email, email_verified")
    .eq("email_normalized", email)
    .order("created_at", { ascending: false })
    .limit(1)

  if (error) {
    console.error("email lookup failed", error.code)
    throw new HttpError(500, "Could not send that email.")
  }
  const church = data?.[0]
  if (!church) return

  if (church.email_verified) {
    await emailAndStorePin(church)
    return
  }
  await sendVerification(church.id, church.name, church.email)
}

export async function confirmEmailToken(token: string): Promise<
  | { status: "verified"; churchName: string; pin: string; emailed: boolean }
  | { status: "invalid" | "expired" }
> {
  const { data, error } = await getServiceSupabase()
    .from("churches")
    .select("id, name, email, email_verification_expires_at")
    .eq("email_verification_token_hash", hashVerificationToken(token))
    .maybeSingle()

  if (error) {
    console.error("token lookup failed", error.code)
    throw new HttpError(500, "Could not verify that link.")
  }
  if (!data) return { status: "invalid" }
  if (isExpired(data.email_verification_expires_at)) return { status: "expired" }

  let pin = ""
  let saved = false
  for (let attempt = 0; attempt < 5 && !saved; attempt += 1) {
    pin = generatePin()
    const hash = hashPin(pin)
    const { data: updated, error: updateError } = await getServiceSupabase()
      .from("churches")
      .update({
        email_verified: true,
        email_verified_at: new Date().toISOString(),
        email_verification_token_hash: null,
        email_verification_expires_at: null,
        onboard_pin: null,
        onboard_pin_hash: hash,
        onboard_pin_expires_at: pinExpiryIso(),
        onboard_pin_attempts: 0,
        onboard_pin_locked_until: null,
        last_updated: new Date().toISOString(),
      })
      .eq("id", data.id)
      .eq("email_verification_token_hash", hashVerificationToken(token))
      .select("id")
      .maybeSingle()

    if (updateError?.code === "23505") continue
    if (updateError) {
      console.error("email confirm failed", updateError.code)
      throw new HttpError(500, "Could not verify that link.")
    }
    saved = Boolean(updated)
  }

  if (!saved || !pin) return { status: "invalid" }

  const message = pinEmail(data.name, pin)
  const emailed = await sendEmail(data.email, message.subject, message.text, message.html)
  return { status: "verified", churchName: data.name, pin, emailed }
}

const WALLET_RE = /^G[A-Z2-7]{55}$/

export async function saveWallet(church: ChurchRow, walletAddress: string, confirmed: boolean) {
  if (!confirmed) {
    throw new HttpError(400, "Please confirm the wallet address is correct.")
  }
  const wallet = walletAddress.trim().toUpperCase()
  if (!WALLET_RE.test(wallet)) {
    throw new HttpError(400, "Enter a Pi wallet address (it starts with G).")
  }
  const trust_level = !church.trust_level || church.trust_level === "listed" ? "pi_ready" : church.trust_level
  return updateOwned(church.id, {
    wallet_address: wallet,
    trust_level,
    last_updated: new Date().toISOString(),
  })
}

const VERIFICATION_METHODS = new Set(["website", "facebook", "other"])

export async function saveVerification(church: ChurchRow, method: string, link: string) {
  if (church.trust_level === "verified" || church.trust_level === "highly_verified") {
    throw new HttpError(400, "This church is already verified.")
  }
  if (!VERIFICATION_METHODS.has(method)) {
    throw new HttpError(400, "Please select where you posted your wallet address.")
  }
  const verification_link = optionalHttpUrl(link, "Proof link")
  if (!verification_link) {
    throw new HttpError(400, "Please paste a link to where you posted your wallet address.")
  }
  return updateOwned(church.id, {
    trust_level: "pending",
    verification_method: method,
    verification_link,
    last_updated: new Date().toISOString(),
  })
}

export async function saveProfile(
  church: ChurchRow,
  fields: {
    leaderName: string
    leaderTitle: string
    charityNumber: string
    physicalAddress: string
  }
) {
  return updateOwned(church.id, {
    leader_name: optionalText(fields.leaderName, "Leader name", 120),
    leader_title: optionalText(fields.leaderTitle, "Title", 120),
    charity_number: optionalText(fields.charityNumber, "Charity number", 80),
    physical_address: optionalText(fields.physicalAddress, "Physical address", 300),
    last_updated: new Date().toISOString(),
  })
}

async function updateOwned(id: string, values: Record<string, string | null>) {
  const { error } = await getServiceSupabase().from("churches").update(values).eq("id", id)
  if (error) {
    console.error("church update failed", error.code)
    throw new HttpError(500, "Could not save those changes.")
  }
  return toOnboardingChurch(await loadChurch(id))
}

export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

export async function listAdminChurches(): Promise<AdminChurch[]> {
  const { data, error } = await getServiceSupabase()
    .from("churches")
    .select(CHURCH_COLUMNS)
    .order("created_at", { ascending: false })
  if (error) {
    console.error("admin church list failed", error.code)
    throw new HttpError(500, "Could not load churches.")
  }
  return ((data || []) as unknown as ChurchRow[]).map(toAdminChurch)
}

export async function setAdminPin(id: string, pin: string) {
  if (!isUuid(id)) throw new HttpError(400, "Unknown church.")
  const church = await loadChurch(id)
  return storeAndEmailPin(church, pin)
}

export async function setAdminTrust(id: string, level: string) {
  if (!isUuid(id)) throw new HttpError(400, "Unknown church.")
  if (!TRUST_LEVELS.has(level as TrustLevel)) {
    throw new HttpError(400, "Unknown trust level.")
  }
  const updates: Record<string, string | boolean | null> = {
    trust_level: level,
    last_updated: new Date().toISOString(),
  }
  if (level === "verified" || level === "highly_verified") {
    updates.wallet_confirmed = true
  }
  const { error } = await getServiceSupabase().from("churches").update(updates).eq("id", id)
  if (error) {
    console.error("trust update failed", error.code)
    throw new HttpError(500, "Could not update that church.")
  }
}

export async function removeChurch(id: string) {
  if (!isUuid(id)) throw new HttpError(400, "Unknown church.")
  const { error } = await getServiceSupabase().from("churches").delete().eq("id", id)
  if (error) {
    console.error("church delete failed", error.code)
    throw new HttpError(500, "Could not remove that church. Remove its reports first if it is still referenced.")
  }
}

const REPORT_REASONS = new Set(["fake_listing", "wrong_wallet", "not_a_church", "scam", "other"])

export async function submitReport(input: {
  churchId: string
  reason: string
  details: string
  email: string
}) {
  if (!isUuid(input.churchId)) throw new HttpError(400, "Unknown church.")
  if (!REPORT_REASONS.has(input.reason)) throw new HttpError(400, "Select a reason.")
  const details = optionalText(input.details, "Details", 2000)
  const reporter_email = optionalEmail(input.email)

  const { data: church, error: churchError } = await getServiceSupabase()
    .from("churches")
    .select("id")
    .eq("id", input.churchId)
    .maybeSingle()
  if (churchError || !church) throw new HttpError(404, "Church not found.")

  const { error } = await getServiceSupabase().from("church_reports").insert({
    church_id: input.churchId,
    reason: input.reason,
    details,
    reporter_email,
    created_at: new Date().toISOString(),
  })
  if (error) {
    console.error("report insert failed", error.code)
    throw new HttpError(500, "Could not submit that report.")
  }
}

export async function submitRequest(input: {
  churchName: string
  city: string
  country: string
  website: string
  email: string
}) {
  const church_name = requireText(input.churchName, "Church name", 200)
  const city = requireText(input.city, "City", 120)
  const country = requireText(input.country, "Country", 120)
  const website = optionalHttpUrl(input.website, "Website")
  const requester_email = optionalEmail(input.email)

  const { error } = await getServiceSupabase().from("church_requests").insert({
    church_name,
    city,
    country,
    website,
    requester_email,
    created_at: new Date().toISOString(),
  })
  if (error) {
    console.error("request insert failed", error.code)
    throw new HttpError(500, "Could not submit that request.")
  }
}
