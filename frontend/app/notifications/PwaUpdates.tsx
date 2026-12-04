"use client";

import { useEffect, useState } from "react";

export default function PwaUpdates() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (!window.isSecureContext || !("serviceWorker" in navigator)) return;
    let active = true;
    let cleanup = () => {};
    const update = () => { void navigator.serviceWorker.getRegistration().then((registration) => registration?.update()).catch(() => undefined); };
    void navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((registration) => {
      if (!active) return;
      const inspect = () => {
        if (active && navigator.serviceWorker.controller && registration.waiting) setWaiting(registration.waiting);
      };
      let installing: ServiceWorker | null = null;
      const changed = () => {
        installing?.removeEventListener("statechange", inspect);
        installing = registration.installing;
        installing?.addEventListener("statechange", inspect);
      };
      inspect();
      changed();
      registration.addEventListener("updatefound", changed);
      cleanup = () => {
        registration.removeEventListener("updatefound", changed);
        installing?.removeEventListener("statechange", inspect);
      };
    }).catch(() => undefined);
    window.addEventListener("focus", update);
    return () => { active = false; cleanup(); window.removeEventListener("focus", update); };
  }, []);

  return waiting && <aside className="content-shell growth-actions" aria-label="bijouxの更新">
    <span>新しいバージョンを利用できます。入力を保存してから更新してください。</span>
    <button type="button" className="text-link" onClick={() => {
      navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
      waiting.postMessage("BIJOUX_ACTIVATE_UPDATE");
    }}>更新する</button>
  </aside>;
}
