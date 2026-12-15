"use client"

import { useState } from "react"
import { Globe } from "lucide-react"

function httpUrl(value: string): string | null {
  try {
    const url = new URL(value)
    if (url.protocol !== "http:" && url.protocol !== "https:") return null
    return url.href
  } catch {
    return null
  }
}

export function ChurchWebsiteLink({ url }: { url: string }) {
  const [confirmed, setConfirmed] = useState(false)
  const href = httpUrl(url)
  if (!href) return null

  return (
    <div className="flex items-start gap-2.5 text-sm">
      <Globe className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" />
      <div>
        {confirmed ? (
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground leading-relaxed">
              This leaves Pi Browser and opens the church&apos;s own website.
            </p>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary font-medium hover:underline"
            >
              Continue to church website
            </a>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmed(true)}
            className="text-primary hover:underline text-left"
          >
            Open church website
          </button>
        )}
      </div>
    </div>
  )
}
