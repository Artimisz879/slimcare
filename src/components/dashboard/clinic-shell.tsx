"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import {
  Activity,
  BarChart3,
  CalendarDays,
  ClipboardList,
  CreditCard,
  FolderOpen,
  LayoutDashboard,
  QrCode,
  Settings,
  Stethoscope,
  TrendingUp,
  UserCog,
  Users,
} from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { logoutAction } from "@/modules/authentication/actions";

interface NavItem {
  label: string;
  segment: string;
  icon: ReactNode;
  permission?: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", segment: "", icon: <LayoutDashboard className="h-4 w-4" /> },
  {
    label: "Daily reports",
    segment: "daily",
    icon: <Activity className="h-4 w-4" />,
  },
  { label: "Patients", segment: "patients", icon: <Users className="h-4 w-4" /> },
  {
    label: "Patient Registration",
    segment: "registration",
    icon: <QrCode className="h-4 w-4" />,
  },
  { label: "Intake Forms", segment: "forms", icon: <ClipboardList className="h-4 w-4" /> },
  {
    label: "Consultations",
    segment: "consultations",
    icon: <Stethoscope className="h-4 w-4" />,
  },
  {
    label: "Progress Monitoring",
    segment: "progress",
    icon: <TrendingUp className="h-4 w-4" />,
  },
  {
    label: "Appointments",
    segment: "appointments",
    icon: <CalendarDays className="h-4 w-4" />,
  },
  {
    label: "Documents",
    segment: "documents",
    icon: <FolderOpen className="h-4 w-4" />,
  },
  { label: "Reports", segment: "reports", icon: <BarChart3 className="h-4 w-4" /> },
  {
    label: "Staff",
    segment: "staff",
    icon: <UserCog className="h-4 w-4" />,
    permission: "clinic:staff:read",
  },
  {
    label: "Settings",
    segment: "settings",
    icon: <Settings className="h-4 w-4" />,
    permission: "clinic:read",
  },
  {
    label: "Subscription",
    segment: "subscription",
    icon: <CreditCard className="h-4 w-4" />,
  },
];

export interface ClinicShellProps {
  clinicSlug: string;
  clinicName: string;
  userName: string;
  roleLabel: string;
  permissions: readonly string[];
  children: ReactNode;
}

export function ClinicShell({
  clinicSlug,
  clinicName,
  userName,
  roleLabel,
  permissions,
  children,
}: ClinicShellProps) {
  const pathname = usePathname();
  const base = `/c/${clinicSlug}`;
  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.permission || permissions.includes(item.permission),
  );

  function hrefFor(segment: string) {
    return segment ? `${base}/${segment}` : base;
  }

  function isActive(segment: string) {
    return segment
      ? pathname === `${base}/${segment}` ||
          pathname.startsWith(`${base}/${segment}/`)
      : pathname === base;
  }

  const navLinks = visibleItems.map((item) => (
    <Link
      key={item.segment || "overview"}
      href={hrefFor(item.segment)}
      aria-current={isActive(item.segment) ? "page" : undefined}
      className={`flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${
        isActive(item.segment)
          ? "bg-brand-50 text-brand-800"
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      }`}
    >
      <span
        className={
          isActive(item.segment) ? "text-brand-700" : "text-slate-400"
        }
      >
        {item.icon}
      </span>
      {item.label}
    </Link>
  ));

  return (
    <div className="min-h-screen bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-72 flex-col border-r border-slate-200/80 bg-white lg:flex">
        <div className="flex h-16 items-center border-b border-slate-100 px-5">
          <BrandMark />
        </div>
        <div className="border-b border-slate-100 px-5 py-4">
          <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">
            Clinic workspace
          </p>
          <p className="mt-1 truncate text-sm font-semibold text-slate-900">
            {clinicName}
          </p>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Clinic">
          {navLinks}
        </nav>
        <div className="border-t border-slate-100 p-4">
          <p className="truncate text-sm font-medium text-slate-900">{userName}</p>
          <p className="text-xs text-slate-500">{roleLabel}</p>
          <div className="mt-3 flex items-center gap-3 text-xs">
            <Link
              href="/account/security"
              className="font-medium text-brand-700 hover:text-brand-800"
            >
              Security
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                className="font-medium text-slate-500 hover:text-slate-800"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </aside>

      <div className="lg:pl-72">
        <header className="sticky top-0 z-10 border-b border-slate-200/80 bg-white/90 backdrop-blur">
          <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <div className="lg:hidden">
              <BrandMark />
            </div>
            <div className="hidden min-w-0 lg:block">
              <p className="truncate text-sm font-semibold text-slate-900">
                {clinicName}
              </p>
              <p className="text-xs text-slate-500">
                {roleLabel} · {userName}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link
                href="/account/security"
                className="hidden text-sm font-medium text-brand-700 hover:text-brand-800 sm:block lg:hidden"
              >
                Security
              </Link>
              <form action={logoutAction} className="lg:hidden">
                <button type="submit" className="btn-secondary !px-3 !py-2 text-xs">
                  Sign out
                </button>
              </form>
            </div>
          </div>
          <nav
            className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 lg:hidden"
            aria-label="Clinic mobile"
          >
            {navLinks}
          </nav>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
