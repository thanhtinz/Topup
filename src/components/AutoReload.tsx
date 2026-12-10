"use client";
import { useEffect } from "react";

export default function AutoReload({ seconds = 20 }: { seconds?: number }) {
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") window.location.reload();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [seconds]);
  return null;
}
