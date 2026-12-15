import crypto from "crypto"
import { NextRequest, NextResponse } from "next/server"

const COOKIE = "tithe_admin"
const TTL_MS = 12 * 60 * 60 * 1000

function adminSecret(): string | null {
  const secret = process.env.ADMIN_SECRET
  if (!secret || secret.length < 12) return null
  return secret
}

export function adminPasswordMatches(password: string): boolean {
  const secret = adminSecret()
  if (!secret) return false
  const provided = Buffer.from(password)
  const expected = Buffer.from(secret)
  if (provided.length !== expected.length) {
    crypto.timingSafeEqual(expected, expected)
    return false
  }
  return crypto.timingSafeEqual(provided, expected)
}

export function issueAdminToken(): string {
  const secret = adminSecret()
  if (!secret) {
    throw new Error("ADMIN_SECRET is not configured")
  }
  const payload = Buffer.from(
    JSON.stringify({ role: "admin", exp: Date.now() + TTL_MS })
  ).toString("base64url")
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url")
  return `${payload}.${signature}`
}

export function verifyAdminToken(token: string): boolean {
  const secret = adminSecret()
  if (!secret) return false
  const [payload, signature] = token.split(".")
  if (!payload || !signature || token.split(".").length !== 2) return false
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("base64url")
  const actualBuffer = Buffer.from(signature)
  const expectedBuffer = Buffer.from(expected)
  if (actualBuffer.length !== expectedBuffer.length) return false
  if (!crypto.timingSafeEqual(actualBuffer, expectedBuffer)) return false
  try {
    const body = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      role?: string
      exp?: number
    }
    if (body.role !== "admin" || typeof body.exp !== "number") return false
    if (body.exp <= Date.now()) return false
    if (body.exp > Date.now() + TTL_MS + 5 * 60 * 1000) return false
    return true
  } catch {
    return false
  }
}

export function requireAdmin(request: NextRequest): NextResponse | null {
  const token = request.cookies.get(COOKIE)?.value
  if (!token || !verifyAdminToken(token)) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 })
  }
  return null
}

export function setAdminCookie(response: NextResponse, token: string) {
  response.cookies.set({
    name: COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(TTL_MS / 1000),
  })
}

export function clearAdminCookie(response: NextResponse) {
  response.cookies.set({
    name: COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  })
}

export function adminBucket(ip: string): string {
  const secret = adminSecret() || "unconfigured"
  return crypto.createHmac("sha256", secret).update(`admin-ip:${ip}`).digest("hex")
}
