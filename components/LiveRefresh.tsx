"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-reads the page's real data every so often, only while someone is looking at it. */
export function LiveRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
