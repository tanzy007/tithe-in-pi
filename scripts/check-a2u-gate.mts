import assert from "node:assert/strict"
import { isA2uEnabled, welcomeGiftAmount } from "../lib/a2u-gate.ts"

const previous = {
  enabled: process.env.A2U_ENABLED,
  network: process.env.PI_NETWORK,
  amount: process.env.A2U_AMOUNT,
}

function restore() {
  process.env.A2U_ENABLED = previous.enabled
  process.env.PI_NETWORK = previous.network
  process.env.A2U_AMOUNT = previous.amount
}

try {
  delete process.env.A2U_ENABLED
  delete process.env.PI_NETWORK
  assert.equal(isA2uEnabled(), false)

  process.env.A2U_ENABLED = "true"
  process.env.PI_NETWORK = "mainnet"
  assert.equal(isA2uEnabled(), false)

  process.env.PI_NETWORK = "testnet"
  process.env.A2U_ENABLED = "false"
  assert.equal(isA2uEnabled(), false)

  process.env.A2U_ENABLED = "true"
  process.env.PI_NETWORK = "testnet"
  assert.equal(isA2uEnabled(), true)

  delete process.env.A2U_AMOUNT
  assert.equal(welcomeGiftAmount(), 0.01)
  process.env.A2U_AMOUNT = "0.05"
  assert.equal(welcomeGiftAmount(), 0.05)
  process.env.A2U_AMOUNT = "10"
  assert.equal(welcomeGiftAmount(), 0.01)
  process.env.A2U_AMOUNT = "nope"
  assert.equal(welcomeGiftAmount(), 0.01)
} finally {
  restore()
}

console.log("a2u gate ok")
