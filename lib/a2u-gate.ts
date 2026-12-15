/** Testnet-only switch. Mainnet stays closed unless both values are set exactly. */
export function isA2uEnabled(): boolean {
  return process.env.A2U_ENABLED === "true" && process.env.PI_NETWORK === "testnet"
}

const DEFAULT_AMOUNT = 0.01
const MAX_AMOUNT = 1

export function welcomeGiftAmount(): number {
  const raw = process.env.A2U_AMOUNT
  if (!raw) return DEFAULT_AMOUNT
  const amount = Number(raw)
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) return DEFAULT_AMOUNT
  return amount
}

export const WELCOME_GIFT_MEMO = "Testnet welcome gift"
export const WELCOME_GIFT_TYPE = "welcome_gift"
