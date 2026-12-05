"use client";

import { useEffect, useState } from "react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/**
 * "Add to home screen" affordance plus service-worker registration.
 *
 * Chrome/Edge and Android fire `beforeinstallprompt`, so the button triggers the
 * native install sheet. iOS has no such event, so Safari users get the manual
 * Share → Add to Home Screen instruction instead of a dead button.
 */
export function InstallApp({ tone = "default" }: { tone?: "default" | "journal" }) {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [iosHint, setIosHint] = useState(false);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          /* offline support is optional; never block the journal */
        });
    }

    if (isStandalone()) {
      // Deferred so the effect never calls setState synchronously (cascading
      // render); the component renders nothing once this lands.
      queueMicrotask(() => setInstalled(true));
      return;
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setStatus("SlimCare is installed.");
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    queueMicrotask(() => setIosHint(isIos() && !isStandalone()));

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) return null;

  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    setStatus(choice.outcome === "accepted" ? "Installing SlimCare…" : "");
    setPrompt(null);
  };

  return (
    <section className={tone === "journal" ? "pj-card" : "card p-5"}>
      <h2 className={tone === "journal" ? undefined : "text-sm font-semibold text-slate-900"}>
        Open your journal in one tap
      </h2>
      <p className={tone === "journal" ? "pj-muted" : "mt-1.5 text-sm leading-6 text-slate-600"}>
        Add SlimCare to your phone&apos;s home screen. It opens like an app — no
        link to remember and no typing your address again.
      </p>

      {prompt ? (
        <button
          type="button"
          onClick={install}
          className={tone === "journal" ? "pj-primary" : "btn-primary mt-4 !w-auto"}
          style={tone === "journal" ? { marginTop: 14 } : undefined}
        >
          Install app
        </button>
      ) : null}

      {iosHint && !prompt ? (
        <p className={tone === "journal" ? "pj-muted" : "mt-3 text-xs leading-5 text-slate-500"}>
          On iPhone: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
        </p>
      ) : null}

      {!prompt && !iosHint ? (
        <p className={tone === "journal" ? "pj-muted" : "mt-3 text-xs leading-5 text-slate-500"}>
          In Chrome or Edge: open the browser menu and choose{" "}
          <strong>Install app</strong> (or “Add to Home screen”).
        </p>
      ) : null}

      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>
    </section>
  );
}
