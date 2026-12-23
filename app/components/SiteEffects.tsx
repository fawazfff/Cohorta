"use client";

import { useEffect, useState } from "react";

export function SiteEffects() {
  const [toast, setToast] = useState("");

  useEffect(() => {
    let timeout: number | undefined;

    const onToast = (event: Event) => {
      const message = (event as CustomEvent<string>).detail;
      if (typeof message !== "string" || !message) return;

      if (timeout) window.clearTimeout(timeout);
      setToast(message);
      timeout = window.setTimeout(() => setToast(""), 2400);
    };

    window.addEventListener("cohorta:toast", onToast);
    return () => {
      window.removeEventListener("cohorta:toast", onToast);
      if (timeout) window.clearTimeout(timeout);
    };
  }, []);

  return toast ? <div className="delight-toast" role="status">{toast}</div> : null;
}
