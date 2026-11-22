"use client";

import { useSyncExternalStore } from "react";

const desktopQuery = "(min-width: 961px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

const getSnapshot = () => window.matchMedia(desktopQuery).matches;
const getServerSnapshot = () => false;

export function useDesktopViewport() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
