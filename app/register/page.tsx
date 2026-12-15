"use client"

import type React from "react"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Navigation } from "@/components/navigation"
import { ArrowLeft, CheckCircle2 } from "lucide-react"
import Link from "next/link"

export default function RegisterPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [emailSent, setEmailSent] = useState(true)
  const [error, setError] = useState("")
  const [formData, setFormData] = useState({
    name: "",
    denomination: "",
    city: "",
    country: "",
    website: "",
    email: "",
    description: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      const response = await fetch("/api/churches/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          name: formData.name.trim(),
          city: formData.city.trim(),
          country: formData.country.trim(),
          email: formData.email.trim(),
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(payload.error || "Failed to register church")
      }

      setEmailSent(payload.emailSent !== false)
      setSuccess(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to register church")
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }))
  }

  if (success) {
    return (
      <>
        <div className="min-h-screen bg-background flex items-center justify-center px-4 pb-20">
          <div className="text-center max-w-md px-4">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-accent/20 mb-4">
              <CheckCircle2 className="w-8 h-8 text-accent" />
            </div>
            <h2 className="text-2xl font-bold mb-3">Registration Successful!</h2>
            <p className="text-muted-foreground mb-4 leading-relaxed">
              Your church has been listed in the directory.
            </p>
            <div className="bg-card border border-border rounded-xl p-5 text-left mb-6">
              <p className="text-sm font-semibold mb-2">📬 Check your email</p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {emailSent
                  ? <>We sent a verification link to <strong>{formData.email}</strong>. Open it to confirm the address. We will then give you an onboarding PIN. Check your inbox and spam folder. The link expires in 48 hours.</>
                  : <>Your listing was saved, but the verification email could not be sent to <strong>{formData.email}</strong>. On the onboarding page, use “Email me a new PIN” with that address to request the link again.</>}
              </p>
            </div>
            <Link href="/onboard" className="inline-flex items-center justify-center w-full h-12 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition-opacity">
              Go to Onboarding
            </Link>
          </div>
        </div>
        <Navigation />
      </>
    )
  }

  return (
    <>
      <div className="min-h-screen bg-background pb-20">
        <main className="container mx-auto px-4 py-6 max-w-lg">
          <div className="mb-6">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-4"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </Link>
            <h1 className="text-2xl font-bold mb-2">Register Your Church</h1>
            <p className="text-muted-foreground text-sm">Join the Pi-ready ministry directory</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="name">Church Name *</Label>
              <Input
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
                placeholder="First Baptist Church"
              />
            </div>

            <div>
              <Label htmlFor="denomination">Denomination</Label>
              <Input
                id="denomination"
                name="denomination"
                value={formData.denomination}
                onChange={handleChange}
                placeholder="Baptist, Catholic, Non-denominational..."
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="city">City *</Label>
                <Input
                  id="city"
                  name="city"
                  value={formData.city}
                  onChange={handleChange}
                  required
                  placeholder="Dallas"
                />
              </div>
              <div>
                <Label htmlFor="country">Country *</Label>
                <Input
                  id="country"
                  name="country"
                  value={formData.country}
                  onChange={handleChange}
                  required
                  placeholder="USA"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="email">Email *</Label>
              <Input
                id="email"
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                required
                placeholder="contact@church.org"
              />
            </div>

            <div>
              <Label htmlFor="website">Website</Label>
              <Input
                id="website"
                name="website"
                type="url"
                value={formData.website}
                onChange={handleChange}
                placeholder="https://church.org"
              />
            </div>

            <div>
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                name="description"
                value={formData.description}
                onChange={handleChange}
                placeholder="Tell us about your ministry..."
                rows={4}
              />
            </div>

            {error && (
              <div className="p-3 bg-destructive/10 border border-destructive/20 rounded-lg text-sm text-destructive">
                {error}
              </div>
            )}

            <Button type="submit" className="w-full h-12" disabled={loading}>
              {loading ? "Registering..." : "Register Church"}
            </Button>
          </form>
        </main>
      </div>
      <Navigation />
    </>
  )
}
