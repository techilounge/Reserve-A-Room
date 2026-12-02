"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

export function ActionToast({ message, param, tone = "success" }: {
  message: string;
  param: string;
  tone?: "success" | "info" | "warning" | "error";
}) {
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    const url = new URL(window.location.href);
    toast[tone](message, {
      id: `${url.pathname}:${param}`,
      duration: tone === "error" || tone === "warning" ? 7500 : 5500,
    });
    url.searchParams.delete(param);
    url.searchParams.delete("noticeId");
    window.history.replaceState(null, "", url);
  }, [message, param, tone]);

  return <noscript><p className="rounded-lg border bg-card p-3 text-sm">{message}</p></noscript>;
}
