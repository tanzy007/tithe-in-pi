import crypto from "crypto"
import { HttpError } from "@/lib/http"

const PIN_TTL_MS = 7 * 24 * 60 * 60 * 1000
const TOKEN_TTL_MS = 48 * 60 * 60 * 1000

export function pinPepper(): string {
  const value = process.env.PIN_PEPPER
  if (!value || value.length < 16) {
    throw new HttpError(500, "PIN protection is not configured.")
  }
  return value
}

export function hashPin(pin: string): string {
  return crypto.createHmac("sha256", pinPepper()).update(pin).digest("hex")
}

export function hashBucket(kind: string, value: string): string {
  return crypto.createHmac("sha256", pinPepper()).update(`${kind}:${value}`).digest("hex")
}

export function generatePin(): string {
  return String(crypto.randomInt(10_000_000, 100_000_000))
}

export function isValidPin(pin: string): boolean {
  return /^\d{8}$/.test(pin)
}

export function generateVerificationToken(): string {
  return crypto.randomBytes(32).toString("base64url")
}

export function isVerificationToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{20,200}$/.test(token)
}

export function hashVerificationToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex")
}

export function pinExpiryIso(): string {
  return new Date(Date.now() + PIN_TTL_MS).toISOString()
}

export function tokenExpiryIso(): string {
  return new Date(Date.now() + TOKEN_TTL_MS).toISOString()
}

export function isExpired(iso: string | null | undefined): boolean {
  if (!iso) return true
  const time = Date.parse(iso)
  return Number.isNaN(time) || time <= Date.now()
}
