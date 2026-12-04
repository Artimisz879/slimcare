import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./portal-journal.css";

export const metadata: Metadata = {
  title: "Patient portal",
  robots: { index: false, follow: false },
};

/**
 * Portal shell. Deliberately free of session lookups so the sign-in screen can
 * be served as complete HTML without JavaScript; the authenticated journal frame
 * lives in the `(journal)` route group.
 */
export default function PatientPortalLayout({ children }: { children: ReactNode }) {
  return <div className="portal-theme min-h-screen bg-canvas">{children}</div>;
}
