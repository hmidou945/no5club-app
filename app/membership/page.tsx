"use client";
import { useEffect, useState } from "react";
import { ConsentBlock } from "../components/ConsentBlock";
import { emptyConsent } from "../lib/privacy";
export default function MembershipPage() {
  const [token, setToken] = useState("");
  const [form, setForm] = useState("");
  const [version, setVersion] = useState("");
  const [consent, setConsent] = useState(emptyConsent);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    const value =
      new URLSearchParams(window.location.hash.slice(1)).get("token") || "";
    setToken(value);
    if (!value) return;
    fetch("/api/member", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: value, action: "preview" }),
    })
      .then((response) => response.json())
      .then((result) => {
        if (result.error) setMessage(result.error);
        else {
          setForm(result.form);
          setVersion(result.policyVersion);
        }
      })
      .catch(() => setMessage("The service is unavailable. Please try again."));
  }, []);
  async function act(action: string) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/member", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          action,
          consent,
          policyVersion: version,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Could not save your choice.");
      setDone(true);
      history.replaceState(null, "", location.pathname);
      setMessage(
        action === "confirm"
          ? "Your membership and privacy choices have been confirmed."
          : "Your consent has been withdrawn. Any external-list removal will be handled by the N°5 CLUB team.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="privacy-page" lang="en">
      <a href="/">
        <img
          src="/n5club-wordmark.png"
          alt="N°5 CLUB"
          width="228"
          height="52"
        />
      </a>
      <h1>Your membership and privacy</h1>
      {!token && !done && (
        <p>
          For a copy, correction or deletion of your data, or a new membership
          review link, email{" "}
          <a href="mailto:contact@n5club.ae">contact@n5club.ae</a>.
        </p>
      )}
      {form && !done && (
        <>
          <ConsentBlock
            value={consent}
            onChange={setConsent}
            creator={form === "creator"}
            disabled={busy}
          />
          <div className="member-tools">
            <div className="member-tool-actions">
              <button
                type="button"
                disabled={
                  busy ||
                  !consent.privacy ||
                  (form === "creator" && !consent.adult)
                }
                onClick={() => act("confirm")}
              >
                Confirm my choices
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => act("withdraw_contact")}
              >
                Withdraw contact consent
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => act("withdraw_privacy")}
              >
                Withdraw privacy consent
              </button>
            </div>
          </div>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </main>
  );
}
