"use client";

/**
 * /login — Phone OTP authentication page.
 * Flow: phone input → "Send OTP" → 6-digit code input → "Verify" → redirect
 */

import { Suspense, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";

type Step = "phone" | "code" | "success";

function LoginForm() {
  const { login, verify } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams?.get("next") ?? "/explore";

  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const codeRef = useRef<HTMLInputElement>(null);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await login(phone);
      if (result.dev_code) {
        setDevCode(result.dev_code);
      }
      setStep("code");
      setTimeout(() => codeRef.current?.focus(), 100);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await verify(phone, code);
      setStep("success");
      router.replace(decodeURIComponent(next));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo area */}
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center mx-auto mb-4">
            <span className="material-symbols-outlined text-on-primary text-[24px]">
              directions_car
            </span>
          </div>
          <h1 className="font-display font-extrabold text-headline-lg text-on-surface">
            Tata Concierge
          </h1>
          <p className="text-body-sm text-on-surface-variant mt-1">
            Sign in with your phone number
          </p>
        </div>

        <div className="bg-surface-container border border-outline-variant rounded-2xl p-6 shadow-sm">
          {step === "phone" && (
            <form onSubmit={handleSendOtp} noValidate>
              <div className="mb-4">
                <label
                  htmlFor="phone-input"
                  className="block font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-2"
                >
                  Mobile Number
                </label>
                <input
                  id="phone-input"
                  data-testid="phone-input"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  required
                  autoComplete="tel"
                  className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-3 text-on-surface placeholder-on-surface-variant/50 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-colors"
                />
              </div>

              {error && (
                <p
                  className="text-status-error text-body-sm mb-4"
                  role="alert"
                  data-testid="login-error"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading || !phone.trim()}
                data-testid="send-otp-btn"
                className="w-full py-3 rounded-lg bg-primary text-on-primary font-body font-semibold text-body-md hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
              >
                {loading ? (
                  <span className="w-4 h-4 border-2 border-on-primary border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    Send OTP
                    <span className="material-symbols-outlined text-[16px]">
                      send
                    </span>
                  </>
                )}
              </button>
            </form>
          )}

          {step === "code" && (
            <form onSubmit={handleVerifyOtp} noValidate>
              <p className="text-body-sm text-on-surface-variant mb-4">
                OTP sent to{" "}
                <span className="text-on-surface font-medium">{phone}</span>.{" "}
                <button
                  type="button"
                  className="text-primary underline"
                  onClick={() => {
                    setStep("phone");
                    setCode("");
                    setDevCode(null);
                    setError(null);
                  }}
                >
                  Change
                </button>
              </p>

              {devCode && (
                <div
                  className="mb-4 p-3 bg-surface-container-high rounded-lg border border-outline-variant"
                  data-testid="dev-code-hint"
                >
                  <p className="font-mono text-label-mono text-status-success uppercase tracking-widest text-[10px] mb-1">
                    Dev Mode
                  </p>
                  <p className="text-on-surface text-sm">
                    OTP code:{" "}
                    <span className="font-mono font-bold">{devCode}</span>
                  </p>
                </div>
              )}

              <div className="mb-4">
                <label
                  htmlFor="code-input"
                  className="block font-mono text-label-mono text-on-surface-variant uppercase tracking-widest mb-2"
                >
                  6-Digit OTP
                </label>
                <input
                  id="code-input"
                  ref={codeRef}
                  data-testid="otp-code-input"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={code}
                  onChange={(e) =>
                    setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="123456"
                  required
                  autoComplete="one-time-code"
                  className="w-full bg-surface border border-outline-variant rounded-lg px-4 py-3 text-on-surface placeholder-on-surface-variant/50 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-colors text-center font-mono text-xl tracking-widest"
                />
              </div>

              {error && (
                <p
                  className="text-status-error text-body-sm mb-4"
                  role="alert"
                  data-testid="login-error"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading || code.length !== 6}
                data-testid="verify-otp-btn"
                className="w-full py-3 rounded-lg bg-primary text-on-primary font-body font-semibold text-body-md hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity flex items-center justify-center gap-2"
              >
                {loading ? (
                  <span className="w-4 h-4 border-2 border-on-primary border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    Verify
                    <span className="material-symbols-outlined text-[16px]">
                      verified
                    </span>
                  </>
                )}
              </button>
            </form>
          )}

          {step === "success" && (
            <div className="text-center py-4" data-testid="login-success">
              <span className="material-symbols-outlined text-status-success text-[48px]">
                check_circle
              </span>
              <p className="text-on-surface font-medium mt-2">
                Signed in successfully
              </p>
              <p className="text-on-surface-variant text-body-sm">
                Redirecting...
              </p>
            </div>
          )}
        </div>

        <p className="text-center text-body-sm text-on-surface-variant mt-6">
          By signing in, you agree to our{" "}
          <span className="text-primary">Privacy Policy</span> and data
          processing terms.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-surface flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
