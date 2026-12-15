import { NextResponse } from "next/server"

export class HttpError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "HttpError"
    this.status = status
  }
}

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

export function handleRouteError(error: unknown) {
  if (error instanceof HttpError) {
    return jsonError(error.message, error.status)
  }
  console.error("Request failed", error instanceof Error ? error.message : "unknown")
  return jsonError("Something went wrong. Please try again.", 500)
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    throw new HttpError(400, "Invalid request.")
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "Invalid request.")
  }
  return body as Record<string, unknown>
}

export function readString(body: Record<string, unknown>, key: string): string {
  const value = body[key]
  return typeof value === "string" ? value.trim() : ""
}

export function requireText(
  value: string,
  label: string,
  max: number,
  options?: { min?: number }
) {
  const min = options?.min ?? 1
  if (value.length < min) {
    throw new HttpError(400, `${label} is required.`)
  }
  if (value.length > max || value.includes("\u0000")) {
    throw new HttpError(400, `${label} is too long.`)
  }
  return value
}

export function optionalText(value: string, label: string, max: number): string | null {
  if (!value) return null
  if (value.length > max || value.includes("\u0000")) {
    throw new HttpError(400, `${label} is too long.`)
  }
  return value
}

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i

export function normalizeEmail(value: string): string {
  const email = value.trim().toLowerCase()
  if (!EMAIL_RE.test(email) || email.length > 320) {
    throw new HttpError(400, "Enter a valid email address.")
  }
  return email
}

export function optionalEmail(value: string): string | null {
  if (!value) return null
  return normalizeEmail(value)
}

export function optionalHttpUrl(value: string, label: string): string | null {
  if (!value) return null
  if (value.length > 500) {
    throw new HttpError(400, `${label} is too long.`)
  }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new HttpError(400, `${label} must be a link.`)
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new HttpError(400, `${label} must start with http:// or https://.`)
  }
  return url.toString()
}

export function requestIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  const raw = forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown"
  return raw.slice(0, 80)
}
