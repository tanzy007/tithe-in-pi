"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { usePiAuth } from "@/contexts/pi-auth-context"

type GiftState = {
  claimed: boolean
  txid: string | null
}

export function WelcomeGiftCard() {
  const { isAuthenticated, piAccessToken } = usePiAuth()
  const [visible, setVisible] = useState(false)
  const [gift, setGift] = useState<GiftState>({ claimed: false, txid: null })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isAuthenticated || !piAccessToken) return
    let cancelled = false
    const token = piAccessToken
    async function load() {
      const response = await fetch("/api/a2u/welcome", {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (cancelled || response.status === 404) return
      if (!response.ok) return
      const body = (await response.json()) as { claimed?: boolean; txid?: string | null }
      if (cancelled) return
      setGift({ claimed: Boolean(body.claimed), txid: body.txid ?? null })
      setVisible(true)
    }
    load().catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [isAuthenticated, piAccessToken])

  if (!visible || !piAccessToken) return null

  async function claim() {
    if (!piAccessToken) return
    setLoading(true)
    setError(null)
    try {
      const response = await fetch("/api/a2u/welcome", {
        method: "POST",
        headers: { Authorization: `Bearer ${piAccessToken}` },
      })
      const body = (await response.json().catch(() => ({}))) as {
        error?: string
        txid?: string
        alreadyClaimed?: boolean
      }
      if (!response.ok) {
        setError(body.error || "The welcome gift could not be sent.")
        return
      }
      setGift({ claimed: true, txid: body.txid ?? null })
    } catch {
      setError("The welcome gift could not be sent.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="mt-4 p-4 bg-card border border-border rounded-xl text-center">
      <p className="text-sm font-medium mb-1">Testnet welcome gift</p>
      <p className="text-xs text-muted-foreground mb-3">
        Once per Pioneer. This is Test-π from the app, not a gift to a church.
      </p>
      {gift.claimed ? (
        <div className="space-y-1">
          <p className="text-sm">Gift sent.</p>
          {gift.txid && <p className="text-xs font-mono break-all text-muted-foreground">{gift.txid}</p>}
        </div>
      ) : (
        <Button onClick={claim} disabled={loading} size="sm">
          {loading ? "Sending…" : "Get a Testnet welcome gift"}
        </Button>
      )}
      {error && <p className="text-xs text-destructive mt-2">{error}</p>}
    </div>
  )
}
