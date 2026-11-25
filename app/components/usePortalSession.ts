"use client";
import { useEffect, useEffectEvent, useState } from "react";
import type { PortalSession } from "./MfaPanel";

export function usePortalSession(panel: string, resume: (session: PortalSession) => Promise<void>) {
  const [remember, setRemember] = useState(false);
  const endpoint = "/api/portal-session/" + panel;
  const onResume = useEffectEvent(resume);
  useEffect(() => {
    let active = true;
    async function restore() {
      const response = await fetch(endpoint, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({restore: true})});
      if (!active || !response.ok) return;
      const {session} = await response.json();
      if (active && session) await onResume(session);
    }
    void restore().catch(() => {});
    return () => { active = false; };
  }, [endpoint]);
  async function save(session: PortalSession) {
    if (!session.refresh_token) return;
    const response = await fetch(endpoint, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({refresh_token: session.refresh_token, remember})});
    if (!response.ok) throw new Error("Could not save the session.");
  }
  async function clear() {
    const response = await fetch(endpoint, {method: "DELETE"});
    if (!response.ok) throw new Error("Sign out failed.");
    window.location.replace(window.location.pathname);
  }
  return {remember, setRemember, save, clear};
}
