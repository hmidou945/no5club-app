"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import { adminAction } from "./AdminPrivacyTools";

export const MemberAccessContext = createContext("");
export function MemberFileButton({
  memberId,
  path,
  children,
}: {
  memberId: string;
  path: string;
  children: ReactNode;
}) {
  const token = useContext(MemberAccessContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  async function open() {
    const popup = window.open("about:blank", "_blank");
    if (popup) popup.opener = null;
    setBusy(true);
    setError("");
    try {
      const response = await adminAction(token, {
        action: "file_url",
        form: "creator",
        id: memberId,
        path,
      });
      const { url } = await response.json();
      if (popup && !popup.closed) popup.location.href = url;
      else setLink(url);
    } catch (failure) {
      popup?.close();
      setError(
        failure instanceof Error
          ? failure.message
          : "The file could not be opened.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <span>
      <button
        className="text-left font-semibold underline disabled:opacity-50"
        type="button"
        disabled={busy}
        onClick={open}
      >
        {children}
      </button>
      {link && (
        <a
          className="ml-2 underline"
          href={link}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open file
        </a>
      )}
      {error && (
        <span className="block text-sm text-red-700" role="alert">
          {error}
        </span>
      )}
    </span>
  );
}
