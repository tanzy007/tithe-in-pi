import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

/** Testnet app key. Used only when PI_VALIDATION_KEY is unset. */
const TESTNET_VALIDATION_KEY =
  "b06e7218e1a01124400bdafc6dfe2eb03595af0ee8ffd776c64c5976d023d2465ea1f3ccc1dd5211a91943e06d36b7e23db5721a69019712d9b51db6721ee49a"

export async function GET() {
  const configured = process.env.PI_VALIDATION_KEY?.trim()
  const key = configured || TESTNET_VALIDATION_KEY
  return new NextResponse(`${key}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  })
}
