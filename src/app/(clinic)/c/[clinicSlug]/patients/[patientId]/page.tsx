import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Permission } from "@/generated/prisma/enums";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageSkeleton } from "@/components/dashboard/page-skeleton";
import { TenantAccessError } from "@/components/dashboard/tenant-access-error";
import { ArchivePatientForm } from "@/components/patients/archive-patient-form";
import {
  AddAllergyForm,
  AddMedicalHistoryForm,
  AddMedicationForm,
  ArchiveMedicalRecordButton,
} from "@/components/patients/medical-history-editor";
import {
  PersonalInfoForm,
  type PersonalInfoDefaults,
} from "@/components/patients/personal-info-form";
import { NotFoundError } from "@/lib/auth/errors";
import { hasPermission } from "@/lib/auth/guards";
import { loadTenantContext } from "@/lib/auth/page-context";
import { patientIdSchema } from "@/modules/patients/schemas";
import {
  canArchivePatient,
  canEditMedicalHistory,
  canEditPersonalInfo,
  getPatientProfile,
  listPatientActivity,
  type PatientProfile,
} from "@/modules/patients/service";

export const metadata: Metadata = { title: "Patient profile" };

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "personal", label: "Personal Information" },
  { key: "medical", label: "Medical History" },
  { key: "questionnaires", label: "Questionnaires" },
  { key: "consultations", label: "Consultations" },
  { key: "progress", label: "Progress" },
  { key: "documents", label: "Documents" },
  { key: "activity", label: "Activity History" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  DRAFT: { label: "Draft", className: "bg-slate-100 text-slate-600" },
  SUBMITTED: { label: "Submitted", className: "bg-brand-50 text-brand-700" },
  UNDER_REVIEW: { label: "Under review", className: "bg-amber-50 text-amber-700" },
  REVIEWED: { label: "Reviewed", className: "bg-emerald-50 text-emerald-700" },
  REQUIRES_INFO: { label: "Needs information", className: "bg-rose-50 text-rose-700" },
  FINALISED: { label: "Finalised", className: "bg-emerald-50 text-emerald-700" },
  AMENDED: { label: "Amended", className: "bg-amber-50 text-amber-700" },
};

const CATEGORY_LABELS: Record<string, string> = {
  CONDITION: "Condition",
  SURGERY: "Surgery",
  FAMILY_HISTORY: "Family history",
  TREATMENT_HISTORY: "Treatment history",
  OTHER: "Other",
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function tabFrom(value: string | undefined): TabKey {
  return TABS.some((tab) => tab.key === value) ? (value as TabKey) : "overview";
}

function formatDate(date: Date | null, timezone: string): string {
  if (!date) {
    return "—";
  }
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeZone: timezone,
  }).format(date);
}

function formatDateTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(date);
}

function dateInputValue(date: Date | null): string {
  return date ? date.toISOString().slice(0, 10) : "";
}

function idTypeValue(value: string | null): string {
  switch (value) {
    case "NRIC":
      return "nric";
    case "PASSPORT":
      return "passport";
    case "OTHER":
      return "other";
    default:
      return "";
  }
}

function genderValue(value: string | null): string {
  switch (value) {
    case "MALE":
      return "male";
    case "FEMALE":
      return "female";
    case "OTHER":
      return "other";
    case "UNDISCLOSED":
      return "undisclosed";
    default:
      return "";
  }
}

function idTypeLabel(value: string | null): string {
  switch (value) {
    case "NRIC":
      return "NRIC";
    case "PASSPORT":
      return "Passport";
    case "OTHER":
      return "Other";
    default:
      return "—";
  }
}

function genderLabel(value: string | null): string {
  switch (value) {
    case "MALE":
      return "Male";
    case "FEMALE":
      return "Female";
    case "OTHER":
      return "Other";
    case "UNDISCLOSED":
      return "Prefer not to say";
    default:
      return "—";
  }
}

function personalDefaults(profile: PatientProfile): PersonalInfoDefaults {
  return {
    fullName: profile.fullName,
    idType: idTypeValue(profile.idType),
    idNumber: profile.idNumber ?? "",
    dateOfBirth: dateInputValue(profile.dateOfBirth),
    gender: genderValue(profile.gender),
    phone: profile.phone ?? "",
    email: profile.email ?? "",
    addressLine1: profile.addressLine1 ?? "",
    addressLine2: profile.addressLine2 ?? "",
    city: profile.city ?? "",
    state: profile.state ?? "",
    postcode: profile.postcode ?? "",
    preferredLanguage: profile.preferredLanguage ?? "",
  };
}

function StatusBadge({ status }: { status: string }) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.DRAFT;
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${style.className}`}
    >
      {style.label}
    </span>
  );
}

function EmptyPhase({
  title,
  description,
  phase,
}: {
  title: string;
  description: string;
  phase: string;
}) {
  return (
    <section className="card p-8 text-center">
      <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">
        {phase}
      </p>
      <h2 className="mt-2 text-sm font-semibold text-slate-900">{title}</h2>
      <p className="mx-auto mt-1 max-w-lg text-xs leading-5 text-slate-500">
        {description}
      </p>
    </section>
  );
}

function OverviewTab({
  profile,
  ctx,
  canArchive,
  canReadSubmissions,
}: {
  profile: PatientProfile;
  ctx: { clinicSlug: string; clinicTimezone: string; clinicName: string };
  canArchive: boolean;
  canReadSubmissions: boolean;
}) {
  const measurement = profile.latestMeasurements;
  const measurementSource =
    measurement.source === "progress"
      ? "Recorded by clinic staff"
      : measurement.source === "submission"
        ? "Latest submitted questionnaire"
        : null;

  return (
    <div className="grid gap-5 xl:grid-cols-3">
      <section className="card p-6 xl:col-span-2">
        <h2 className="text-sm font-semibold text-slate-900">At a glance</h2>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">Patient code</dt>
            <dd className="mt-0.5 font-mono text-slate-900">{profile.patientCode}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Registration status</dt>
            <dd className="mt-1">
              <StatusBadge status={profile.registrationStatus} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Date of birth</dt>
            <dd className="mt-0.5 text-slate-900">
              {formatDate(profile.dateOfBirth, ctx.clinicTimezone)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Gender</dt>
            <dd className="mt-0.5 text-slate-900">{genderLabel(profile.gender)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Phone</dt>
            <dd className="mt-0.5 text-slate-900">{profile.phone ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Email</dt>
            <dd className="mt-0.5 break-all text-slate-900">{profile.email ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Registered</dt>
            <dd className="mt-0.5 text-slate-900">
              {formatDateTime(profile.createdAt, ctx.clinicTimezone)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Source</dt>
            <dd className="mt-0.5 text-slate-900">
              {profile.registrationSource === "staff_created"
                ? "Staff-created"
                : profile.registrationSource === "patient_link"
                  ? "Patient registration link"
                  : (profile.registrationSource ?? "—")}
            </dd>
          </div>
        </dl>
      </section>

      <section className="card p-6">
        <h2 className="text-sm font-semibold text-slate-900">Latest measurements</h2>
        {measurement.source ? (
          <>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Weight</dt>
                <dd className="font-medium text-slate-900">
                  {measurement.weightKg ? `${measurement.weightKg} kg` : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Height</dt>
                <dd className="font-medium text-slate-900">
                  {measurement.heightCm ? `${measurement.heightCm} cm` : "—"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Waist</dt>
                <dd className="font-medium text-slate-900">
                  {measurement.waistCm ? `${measurement.waistCm} cm` : "—"}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-xs leading-5 text-slate-500">
              {measurementSource} · {formatDate(measurement.measuredAt, ctx.clinicTimezone)}.
              Descriptive patient-reported data only.
            </p>
          </>
        ) : (
          <p className="mt-3 text-xs leading-5 text-slate-500">
            No measurements recorded yet. Progress monitoring arrives in Phase 6.
          </p>
        )}
      </section>

      <section className="card p-6 xl:col-span-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Recent submissions</h2>
          <Link
            href={`/c/${ctx.clinicSlug}/patients/${profile.id}?tab=questionnaires`}
            className="text-xs font-semibold text-brand-700 hover:text-brand-800"
          >
            View all
          </Link>
        </div>
        {profile.submissions.length === 0 ? (
          <p className="mt-3 text-xs leading-5 text-slate-500">
            No questionnaire submissions are linked to this patient.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {profile.submissions.slice(0, 3).map((submission) => (
              <li
                key={submission.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {submission.formName}{" "}
                    <span className="text-xs font-normal text-slate-500">
                      v{submission.versionNo}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDateTime(
                      submission.submittedAt ?? submission.createdAt,
                      ctx.clinicTimezone,
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={submission.status} />
                  {canReadSubmissions ? (
                    <Link
                      href={`/c/${ctx.clinicSlug}/registration/${submission.id}`}
                      className="text-xs font-semibold text-brand-700 hover:text-brand-800"
                    >
                      Open
                    </Link>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card p-6">
        <h2 className="text-sm font-semibold text-slate-900">Flags</h2>
        <ul className="mt-4 space-y-2 text-sm">
          <li className="flex items-center justify-between gap-3">
            <span className="text-slate-500">Record</span>
            <span className="font-medium text-slate-900">
              {profile.archivedAt ? "Archived" : "Active"}
            </span>
          </li>
          <li className="flex items-center justify-between gap-3">
            <span className="text-slate-500">Medical history items</span>
            <span className="font-medium text-slate-900">
              {profile.medicalHistory.length}
            </span>
          </li>
          <li className="flex items-center justify-between gap-3">
            <span className="text-slate-500">Active allergies</span>
            <span className="font-medium text-slate-900">
              {profile.allergies.filter((allergy) => allergy.isActive).length}
            </span>
          </li>
          <li className="flex items-center justify-between gap-3">
            <span className="text-slate-500">Current medications</span>
            <span className="font-medium text-slate-900">
              {profile.medications.filter((medication) => medication.isCurrent).length}
            </span>
          </li>
        </ul>
        {profile.duplicateOf ? (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
            Linked as a possible duplicate of{" "}
            <Link
              href={`/c/${ctx.clinicSlug}/patients/${profile.duplicateOf.id}?tab=overview`}
              className="font-semibold underline"
            >
              {profile.duplicateOf.patientCode} · {profile.duplicateOf.fullName}
            </Link>
            . No automatic merge was performed.
          </p>
        ) : null}
      </section>

      <section className="card p-6 xl:col-span-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Recent consultations
          </h2>
          <Link
            href={`/c/${ctx.clinicSlug}/patients/${profile.id}?tab=consultations`}
            className="text-xs font-semibold text-brand-700 hover:text-brand-800"
          >
            Consultation tab
          </Link>
        </div>
        {profile.consultations.length === 0 ? (
          <p className="mt-3 text-xs leading-5 text-slate-500">
            No consultations recorded. The consultation workspace is built in Phase 5.
          </p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {profile.consultations.slice(0, 3).map((consultation) => (
              <li
                key={consultation.id}
                className="rounded-lg border border-slate-200 bg-slate-50/50 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">
                    {formatDate(consultation.consultationDate, ctx.clinicTimezone)}
                  </p>
                  <StatusBadge status={consultation.status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">{consultation.doctorName}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {canArchive && !profile.archivedAt ? (
        <section className="card p-6 xl:col-span-3">
          <h2 className="text-sm font-semibold text-slate-900">Record management</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Soft archive with a reason. Archived patients disappear from the
            default directory and remain available through the archived filter.
          </p>
          <div className="mt-4 max-w-xl">
            <ArchivePatientForm clinicSlug={ctx.clinicSlug} patientId={profile.id} />
          </div>
        </section>
      ) : null}
    </div>
  );
}

function PersonalTab({
  profile,
  ctx,
  canEdit,
}: {
  profile: PatientProfile;
  ctx: { clinicSlug: string };
  canEdit: boolean;
}) {
  if (!canEdit) {
    return (
      <section className="card p-6">
        <h2 className="text-sm font-semibold text-slate-900">Personal information</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Your role has read-only access. Personal information can be edited by
          administrators, doctors and nurses (intake assistance only).
        </p>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-slate-500">Full name</dt>
            <dd className="mt-0.5 font-medium text-slate-900">{profile.fullName}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Phone</dt>
            <dd className="mt-0.5 text-slate-900">{profile.phone ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Email</dt>
            <dd className="mt-0.5 break-all text-slate-900">{profile.email ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Identification</dt>
            <dd className="mt-0.5 text-slate-900">
              {idTypeLabel(profile.idType)} · {profile.idNumber ?? "—"}
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-slate-500">Address</dt>
            <dd className="mt-0.5 text-slate-900">
              {[profile.addressLine1, profile.addressLine2, profile.city, profile.state, profile.postcode]
                .filter(Boolean)
                .join(", ") || "—"}
            </dd>
          </div>
        </dl>
      </section>
    );
  }

  return (
    <PersonalInfoForm
      clinicSlug={ctx.clinicSlug}
      patientId={profile.id}
      defaults={personalDefaults(profile)}
    />
  );
}

function MedicalTab({
  profile,
  ctx,
  canEdit,
}: {
  profile: PatientProfile;
  ctx: { clinicSlug: string; clinicTimezone: string };
  canEdit: boolean;
}) {
  const recordCount =
    profile.medicalHistory.length + profile.allergies.length + profile.medications.length;

  return (
    <div className="space-y-5">
      <section className="card p-5">
        <h2 className="text-sm font-semibold text-slate-900">Medical history</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Structured patient-reported and staff-recorded information. This
          platform organises records; it does not diagnose or recommend treatment.
          {canEdit ? " Every add or removal is audited." : " Your role has read-only access."}
        </p>
        {recordCount === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
            No conditions, allergies or medications are recorded yet.
          </p>
        ) : null}
      </section>

      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Conditions and history</h2>
          <span className="text-xs text-slate-500">
            {profile.medicalHistory.length} item
            {profile.medicalHistory.length === 1 ? "" : "s"}
          </span>
        </div>
        {profile.medicalHistory.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">No items recorded.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {profile.medicalHistory.map((record) => (
              <li key={record.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-slate-900">{record.title}</p>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 uppercase">
                      {CATEGORY_LABELS[record.category] ?? record.category}
                    </span>
                    {record.isCurrent ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 uppercase">
                        Current
                      </span>
                    ) : null}
                  </div>
                  {record.details ? (
                    <p className="mt-1 text-xs leading-5 text-slate-600">{record.details}</p>
                  ) : null}
                  <p className="mt-1 text-xs text-slate-400">
                    {record.onsetDate
                      ? `Onset ${formatDate(record.onsetDate, ctx.clinicTimezone)} · `
                      : ""}
                    Recorded by {record.recordedByName} ·{" "}
                    {formatDate(record.recordedAt, ctx.clinicTimezone)}
                  </p>
                </div>
                {canEdit ? (
                  <ArchiveMedicalRecordButton
                    clinicSlug={ctx.clinicSlug}
                    patientId={profile.id}
                    recordId={record.id}
                    kind="medical"
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canEdit ? (
          <AddMedicalHistoryForm clinicSlug={ctx.clinicSlug} patientId={profile.id} />
        ) : null}
      </section>

      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Allergies</h2>
          <span className="text-xs text-slate-500">
            {profile.allergies.length} item
            {profile.allergies.length === 1 ? "" : "s"}
          </span>
        </div>
        {profile.allergies.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">No allergies recorded.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {profile.allergies.map((allergy) => (
              <li key={allergy.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-slate-900">{allergy.allergen}</p>
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 uppercase">
                      {allergy.severity}
                    </span>
                  </div>
                  {allergy.reaction ? (
                    <p className="mt-1 text-xs text-slate-600">{allergy.reaction}</p>
                  ) : null}
                  {allergy.notes ? (
                    <p className="mt-1 text-xs text-slate-500">{allergy.notes}</p>
                  ) : null}
                </div>
                {canEdit ? (
                  <ArchiveMedicalRecordButton
                    clinicSlug={ctx.clinicSlug}
                    patientId={profile.id}
                    recordId={allergy.id}
                    kind="allergy"
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canEdit ? (
          <AddAllergyForm clinicSlug={ctx.clinicSlug} patientId={profile.id} />
        ) : null}
      </section>

      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Medications</h2>
          <span className="text-xs text-slate-500">
            {profile.medications.length} item
            {profile.medications.length === 1 ? "" : "s"}
          </span>
        </div>
        {profile.medications.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">No medications recorded.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100">
            {profile.medications.map((medication) => (
              <li key={medication.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-slate-900">{medication.name}</p>
                    {medication.isCurrent ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 uppercase">
                        Current
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {[medication.dosage, medication.frequency, medication.route]
                      .filter(Boolean)
                      .join(" · ") || "No dosage details"}
                  </p>
                  {medication.notes ? (
                    <p className="mt-1 text-xs text-slate-500">{medication.notes}</p>
                  ) : null}
                </div>
                {canEdit ? (
                  <ArchiveMedicalRecordButton
                    clinicSlug={ctx.clinicSlug}
                    patientId={profile.id}
                    recordId={medication.id}
                    kind="medication"
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {canEdit ? (
          <AddMedicationForm clinicSlug={ctx.clinicSlug} patientId={profile.id} />
        ) : null}
      </section>
    </div>
  );
}

function QuestionnairesTab({
  profile,
  ctx,
  canReadSubmissions,
}: {
  profile: PatientProfile;
  ctx: { clinicSlug: string; clinicTimezone: string };
  canReadSubmissions: boolean;
}) {
  return (
    <section className="card overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="text-sm font-semibold text-slate-900">Questionnaire submissions</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Every submission stays pinned to the form version used at the time. The
          answer view is read-only and renders the pinned field labels and options.
        </p>
      </div>
      {profile.submissions.length === 0 ? (
        <div className="px-5 py-12 text-center text-xs text-slate-500">
          No questionnaire submissions are linked to this patient.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {profile.submissions.map((submission) => (
            <li
              key={submission.id}
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    {submission.formName}
                  </p>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                    v{submission.versionNo}
                  </span>
                  <StatusBadge status={submission.status} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {formatDateTime(
                    submission.submittedAt ?? submission.createdAt,
                    ctx.clinicTimezone,
                  )}
                </p>
              </div>
              {canReadSubmissions ? (
                <Link
                  href={`/c/${ctx.clinicSlug}/registration/${submission.id}`}
                  className="btn-secondary !px-3 !py-2 text-xs"
                >
                  Read answers
                </Link>
              ) : (
                <span className="text-xs text-slate-400">
                  Answer view requires intake review access
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ActivityTab({
  rows,
  timezone,
}: {
  rows: Awaited<ReturnType<typeof listPatientActivity>>;
  timezone: string;
}) {
  function changedFieldSummary(changes: unknown): string | null {
    if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
      return null;
    }
    const record = changes as Record<string, unknown>;
    if (Array.isArray(record.changedFields)) {
      return `Changed fields: ${record.changedFields.filter((value) => typeof value === "string").join(", ")}`;
    }
    if (typeof record.reason === "string") {
      return `Reason: ${record.reason}`;
    }
    return null;
  }

  return (
    <section className="card overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="text-sm font-semibold text-slate-900">Activity history</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Append-only audit rows for this patient, newest first. Audit rows are
          read-only.
        </p>
      </div>
      {rows.length === 0 ? (
        <div className="px-5 py-12 text-center text-xs text-slate-500">
          No activity has been recorded for this patient yet.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {rows.map((row) => {
            const fields = changedFieldSummary(row.changes);
            return (
              <li key={row.id} className="px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900">
                    {row.summary ?? row.action}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatDateTime(row.createdAt, timezone)}
                  </p>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {row.actorName ? `${row.actorName} · ` : ""}
                  <span className="font-mono">{row.action}</span>
                </p>
                {fields ? (
                  <p className="mt-1 text-xs text-slate-600">{fields}</p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

async function Content({
  params,
  searchParams,
}: {
  params: Promise<{ clinicSlug: string; patientId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { clinicSlug, patientId } = await params;
  const raw = await searchParams;
  const tab = tabFrom(first(raw.tab));

  if (!patientIdSchema.safeParse(patientId).success) {
    notFound();
  }

  const result = await loadTenantContext(clinicSlug);
  if (!result.ok) {
    return <TenantAccessError error={result.error} />;
  }

  const { ctx } = result;
  let profile: PatientProfile;
  try {
    profile = await getPatientProfile(ctx, patientId);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  const activity =
    tab === "activity" ? await listPatientActivity(ctx, patientId) : [];

  const canReadSubmissions = hasPermission(ctx, Permission.INTAKE_SUBMISSION_READ);
  const canEditPersonal = canEditPersonalInfo(ctx);
  const canEditMedical = canEditMedicalHistory(ctx);
  const canArchive = canArchivePatient(ctx);

  return (
    <>
      <PageHeader
        eyebrow={profile.patientCode}
        title={profile.fullName}
        description={`${ctx.clinicName} · registered ${formatDateTime(
          profile.createdAt,
          ctx.clinicTimezone,
        )} · ${profile.registrationSource === "staff_created" ? "staff-created" : "patient record"}`}
        actions={
          <Link href={`/c/${ctx.clinicSlug}/patients`} className="btn-secondary">
            Back to directory
          </Link>
        }
      />

      {profile.archivedAt ? (
        <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="font-semibold">This patient is archived.</span>{" "}
          Archived {formatDateTime(profile.archivedAt, ctx.clinicTimezone)}
          {profile.archivedByName ? ` by ${profile.archivedByName}` : ""}. Reason:{" "}
          {profile.archivedReason ?? "not recorded"}. The record is retained and
          readable; it is hidden from the default directory.
        </div>
      ) : null}

      <nav
        className="mt-6 flex gap-1 overflow-x-auto border-b border-slate-200"
        aria-label="Patient profile tabs"
      >
        {TABS.map((item) => {
          const active = item.key === tab;
          return (
            <Link
              key={item.key}
              href={`/c/${ctx.clinicSlug}/patients/${profile.id}?tab=${item.key}`}
              aria-current={active ? "page" : undefined}
              className={`shrink-0 border-b-2 px-3 py-2.5 text-xs font-semibold whitespace-nowrap transition ${
                active
                  ? "border-brand-600 text-brand-700"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-5">
        {tab === "overview" ? (
          <OverviewTab
            profile={profile}
            ctx={ctx}
            canArchive={canArchive}
            canReadSubmissions={canReadSubmissions}
          />
        ) : null}
        {tab === "personal" ? (
          <PersonalTab profile={profile} ctx={ctx} canEdit={canEditPersonal} />
        ) : null}
        {tab === "medical" ? (
          <MedicalTab profile={profile} ctx={ctx} canEdit={canEditMedical} />
        ) : null}
        {tab === "questionnaires" ? (
          <QuestionnairesTab
            profile={profile}
            ctx={ctx}
            canReadSubmissions={canReadSubmissions}
          />
        ) : null}
        {tab === "consultations" ? (
          <EmptyPhase
            phase="Phase 5"
            title="Consultation workspace not built yet"
            description="Consultation notes, assessments, treatment plans and amendment history arrive in Phase 5. Any consultation recorded in the database is still visible in the Overview tab."
          />
        ) : null}
        {tab === "progress" ? (
          <EmptyPhase
            phase="Phase 6"
            title="Progress monitoring not built yet"
            description="Historical measurements, BMI calculations and charts arrive in Phase 6. Measurements already collected through intake appear in the Overview summary."
          />
        ) : null}
        {tab === "documents" ? (
          <EmptyPhase
            phase="Phase 6"
            title="Document management not built yet"
            description="Private uploads, malware-scan status, access control and download auditing arrive in Phase 6. No documents are shown until the storage module is enabled."
          />
        ) : null}
        {tab === "activity" ? (
          <ActivityTab rows={activity} timezone={ctx.clinicTimezone} />
        ) : null}
      </div>
    </>
  );
}

export default function PatientProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ clinicSlug: string; patientId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}
