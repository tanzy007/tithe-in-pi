"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { usePiAuth } from "@/contexts/pi-auth-context";
import { SUPPORT_PAYMENT } from "@/lib/support-payment";
import { Heart } from "lucide-react";

export function SupportButton() {
  const { isAuthenticated } = usePiAuth();
  const [status, setStatus] = useState<string | null>(null);

  const handleDonate = () => {
    if (typeof window === "undefined" || !window.Pi) {
      setStatus("Open this page in Pi Browser to donate.");
      return;
    }

    setStatus("Waiting for Pi…");

    try {
      window.Pi.createPayment(
        {
          amount: SUPPORT_PAYMENT.amount,
          memo: SUPPORT_PAYMENT.memo,
          metadata: { type: SUPPORT_PAYMENT.metadata.type },
        },
        {
          onReadyForServerApproval: async (paymentId: string) => {
            setStatus("Approving your 1 Pi gift…");
            const response = await fetch("/api/payments/approve", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ paymentId }),
            });
            if (!response.ok) {
              setStatus("Payment could not be approved.");
            }
          },
          onReadyForServerCompletion: async (paymentId: string, txid: string) => {
            setStatus("Confirming your gift…");
            const response = await fetch("/api/payments/complete", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ paymentId, txid }),
            });
            setStatus(response.ok ? "Thank you for supporting Tithe in Pi." : "Payment could not be completed.");
          },
          onCancel: () => {
            setStatus("Payment cancelled.");
          },
          onError: () => {
            setStatus("Payment could not be started.");
          },
        }
      );
    } catch {
      setStatus("Payment could not be started.");
    }
  };

  if (!isAuthenticated) return null;

  return (
    <div className="space-y-2">
      <Button onClick={handleDonate} variant="outline" size="sm" className="gap-2">
        <Heart className="w-4 h-4" />
        Donate Pi
      </Button>
      {status && <p className="text-xs text-muted-foreground">{status}</p>}
    </div>
  );
}