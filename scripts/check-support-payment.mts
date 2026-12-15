import assert from "node:assert/strict"
import { supportPaymentRejection, type PiPayment } from "../lib/support-payment.ts"

const valid: PiPayment = {
  amount: 1,
  memo: "Support Tithe in Pi",
  metadata: { type: "platform_support" },
  direction: "user_to_app",
  network: "Pi Testnet",
  status: { developer_approved: false, cancelled: false, user_cancelled: false },
}

assert.equal(supportPaymentRejection(valid), null)
assert.equal(supportPaymentRejection({ ...valid, network: "Pi Network" }), null)
assert.equal(supportPaymentRejection({ ...valid, network: undefined }), null)
assert.equal(supportPaymentRejection({ ...valid, amount: "1.00" }), null)
assert.equal(supportPaymentRejection({ ...valid, amount: 2 }), "amount")
assert.equal(supportPaymentRejection({ ...valid, memo: "Support Tithe in Pi " }), null)
assert.equal(supportPaymentRejection({ ...valid, memo: "other" }), "memo")
assert.equal(supportPaymentRejection({ ...valid, metadata: { type: "other" } }), "metadata")
assert.equal(supportPaymentRejection({ ...valid, metadata: "{\"type\":\"platform_support\"}" }), null)
assert.equal(supportPaymentRejection({ ...valid, direction: "app_to_user" }), "direction")
assert.equal(supportPaymentRejection({ ...valid, status: { cancelled: true } }), "cancelled")
assert.equal(supportPaymentRejection({ ...valid, network: "Pi Mainnet" }), "network")

console.log("support payment rules ok")
