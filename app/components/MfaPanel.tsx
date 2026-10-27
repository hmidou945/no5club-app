"use client";
import { useState, useEffect } from "react";

export type PortalSession = {
  access_token: string;
  refresh_token?: string;
  user: {
    id?: string;
    email?: string;
    factors?: { id: string; status: string; factor_type: string }[];
  };
};

export function MfaPanel({
  accessToken,
  onVerified,
  required = false,
}: {
  accessToken: string;
  onVerified: (session: PortalSession) => void;
  required?: boolean;
}) {
  const [factors, setFactors] = useState<{ id: string; status: string }[]>([]);
  const [factorId, setFactorId] = useState("");
  const [setup, setSetup] = useState<{
    qr_code: string;
    secret: string;
  } | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/member-admin/mfa", {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((response) => response.json())
      .then((result) => {
        if (!active) return;
        setFactors(result.factors || []);
        const verified = (result.factors || []).find(
          (item: { status: string }) => item.status === "verified",
        );
        if (verified) setFactorId(verified.id);
        if (result.error) setMessage(result.error);
      })
      .catch(() => {
        if (active) setMessage("Could not load authenticator settings.");
      });
    return () => {
      active = false;
    };
  }, [accessToken]);
  async function action(enroll: boolean) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/member-admin/mfa", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          enroll ? { action: "enroll" } : { action: "verify", factorId, code },
        ),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Verification failed.");
      if (enroll) {
        setFactorId(result.id);
        setSetup(result.totp);
      } else {
        setSetup(null);
        setCode("");
        setMessage("Two-factor verification completed.");
        onVerified(result);
      }
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Verification failed.",
      );
    } finally {
      setBusy(false);
    }
  }
  const enabled = factors.some((item) => item.status === "verified");
  return (
    <section className="member-tools" aria-label="Two-factor authentication">
      <h2>Two-factor authentication</h2>
      {!required && !setup && (
        <p>
          {enabled
            ? "Authenticator enabled."
            : "Authenticator not yet enabled."}
        </p>
      )}
      {!enabled && !setup && (
        <button type="button" disabled={busy} onClick={() => action(true)}>
          Set up authenticator
        </button>
      )}
      {setup && (
        <>
          <img
            src={setup.qr_code}
            alt="Authenticator setup QR code"
            width="220"
            height="220"
          />
          <p>
            Add this account to your authenticator app:{" "}
            <code>{setup.secret}</code>
          </p>
        </>
      )}
      {(required || setup) && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void action(false);
          }}
        >
          <label className="edit-field">
            Authenticator code
            <input
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, ""))
              }
              required
            />
          </label>
          <button disabled={busy || code.length !== 6} type="submit">
            Verify
          </button>
        </form>
      )}
      {message && (
        <p className="message" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
