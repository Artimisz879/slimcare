import type { ConsultationPatientContext } from "@/modules/consultations/service";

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

export function PatientContextPanel({
  context,
  timezone,
}: {
  context: ConsultationPatientContext;
  timezone: string;
}) {
  const { patient, questionnaire, measurements } = context;

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-brand-100 bg-brand-50/50 px-4 py-3">
        <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">
          Patient context
        </p>
        <p className="mt-1 text-xs leading-5 text-slate-600">
          Read-only source information for this consultation. The consultation
          form stores documentation; it does not diagnose or recommend treatment.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              {patient.fullName}
            </h3>
            <span className="font-mono text-xs text-slate-500">
              {patient.patientCode}
            </span>
          </div>
          <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Date of birth</dt>
              <dd className="mt-0.5 text-slate-900">
                {formatDate(patient.dateOfBirth, timezone)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Gender</dt>
              <dd className="mt-0.5 text-slate-900">
                {genderLabel(patient.gender)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Phone</dt>
              <dd className="mt-0.5 text-slate-900">{patient.phone ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Email</dt>
              <dd className="mt-0.5 break-all text-slate-900">
                {patient.email ?? "—"}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Allergies</h3>
            <span className="text-[10px] font-semibold text-slate-400 uppercase">
              Active
            </span>
          </div>
          {context.allergies.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No active allergies recorded.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {context.allergies.map((allergy) => (
                <li key={allergy.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-900">{allergy.allergen}</span>
                  <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 uppercase">
                    {allergy.severity}
                  </span>
                  {allergy.reaction ? (
                    <span className="text-slate-500">{allergy.reaction}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Current medications
            </h3>
            <span className="text-[10px] font-semibold text-slate-400 uppercase">
              Current
            </span>
          </div>
          {context.medications.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No current medications recorded.
            </p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {context.medications.map((medication) => (
                <li key={medication.id}>
                  <span className="font-medium text-slate-900">
                    {medication.name}
                  </span>
                  <span className="text-slate-500">
                    {" "}
                    ·{" "}
                    {[medication.dosage, medication.frequency, medication.route]
                      .filter(Boolean)
                      .join(" · ") || "No dosage details"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-900">Conditions</h3>
          {context.conditions.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No current conditions recorded.
            </p>
          ) : (
            <ul className="mt-3 space-y-1.5 text-xs">
              {context.conditions.map((condition) => (
                <li key={condition.id} className="text-slate-700">
                  <span className="font-medium text-slate-900">
                    {condition.title}
                  </span>
                  {condition.details ? (
                    <span className="text-slate-500"> · {condition.details}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            Latest questionnaire
          </h3>
          <span className="text-[10px] font-semibold text-slate-400 uppercase">
            Read-only
          </span>
        </div>
        {questionnaire ? (
          <>
            <p className="mt-1 text-xs text-slate-500">
              {questionnaire.formName} · v{questionnaire.versionNo} · submitted{" "}
              {formatDateTime(questionnaire.submittedAt, timezone)}
            </p>
            <dl className="mt-3 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 xl:grid-cols-3">
              {questionnaire.answers.map((answer, index) => (
                <div key={`${answer.label}-${index}`}>
                  <dt className="text-slate-500">{answer.label}</dt>
                  <dd className="mt-0.5 break-words text-slate-900">
                    {answer.displayValue}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <p className="mt-3 text-xs text-slate-500">
            No submitted questionnaire is linked to this patient.
          </p>
        )}
      </section>

      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Historical measurements
          </h3>
          <span className="text-[10px] font-semibold text-slate-400 uppercase">
            Latest {measurements.length}
          </span>
        </div>
        {measurements.length === 0 ? (
          <p className="px-4 pb-4 text-xs text-slate-500">
            No progress measurements recorded yet. Phase 6 adds charts and
            measurement capture.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-xs">
              <thead className="bg-slate-50 text-left text-[10px] font-semibold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-2">Measured</th>
                  <th className="px-4 py-2">Weight</th>
                  <th className="px-4 py-2">Height</th>
                  <th className="px-4 py-2">BMI</th>
                  <th className="px-4 py-2">Waist</th>
                  <th className="px-4 py-2">BP</th>
                  <th className="px-4 py-2">Pulse</th>
                  <th className="px-4 py-2">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {measurements.map((measurement) => (
                  <tr key={measurement.id}>
                    <td className="px-4 py-2 whitespace-nowrap text-slate-700">
                      {formatDate(measurement.measuredAt, timezone)}
                    </td>
                    <td className="px-4 py-2 text-slate-900">
                      {measurement.weightKg ? `${measurement.weightKg} kg` : "—"}
                    </td>
                    <td className="px-4 py-2 text-slate-900">
                      {measurement.heightCm ? `${measurement.heightCm} cm` : "—"}
                    </td>
                    <td className="px-4 py-2 text-slate-900">
                      {measurement.bmi ?? "—"}
                    </td>
                    <td className="px-4 py-2 text-slate-900">
                      {measurement.waistCm ? `${measurement.waistCm} cm` : "—"}
                    </td>
                    <td className="px-4 py-2 text-slate-900">
                      {measurement.systolic && measurement.diastolic
                        ? `${measurement.systolic}/${measurement.diastolic}`
                        : "—"}
                    </td>
                    <td className="px-4 py-2 text-slate-900">
                      {measurement.heartRate ?? "—"}
                    </td>
                    <td className="px-4 py-2 text-slate-500">
                      {measurement.source === "patient_reported"
                        ? "Patient-reported"
                        : "Staff-measured"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
