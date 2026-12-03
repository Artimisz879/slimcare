import "dotenv/config";
import prisma from "../src/lib/database";
import { hashPassword } from "../src/lib/auth/password";
import { createSession, findValidSession } from "../src/lib/auth/session";
import { resolveTenantContext, type TenantContext } from "../src/lib/auth/guards";
import { createClinic, createStaff } from "../src/modules/clinics/service";
import { submitRegistration } from "../src/modules/intake/service";
import {
  addAllergy,
  addMedicalHistory,
  addMedication,
  createPatient,
} from "../src/modules/patients/service";
import type { CreatePatientInput } from "../src/modules/patients/schemas";
import { createConsultation } from "../src/modules/consultations/service";
import { recordMeasurement } from "../src/modules/progress/service";
import {
  provisionPatientAccount,
  recordPatientDailyUpdate,
  type PortalContext,
} from "../src/modules/portal/service";

/**
 * SYNTHETIC demo data ONLY (REQUIREMENTS §9 — no real patient data, ever).
 * Two isolated clinics, known demo passwords, plus one live QR-submission
 * patient so the registration queue has a pending item.
 *
 * Run: npx tsx scripts/seed-demo.ts
 * Refuses to run twice (checks demo slugs first).
 */

const PW = "Slimcare2026!";

async function ctxFor(email: string, slug: string, clinicId: string): Promise<TenantContext> {
  const user = await prisma.user.findFirstOrThrow({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  const created = await createSession({ userId: user.id, clinicId, ttlHours: 2 });
  const auth = await findValidSession(created.token);
  if (!auth) throw new Error(`session failed for ${email}`);
  return resolveTenantContext(auth, slug);
}

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
}

function tokenFromUrl(url: string): string {
  return url.split("/register/")[1] ?? "";
}

function portalCtx(input: {
  accountId: string;
  patientId: string;
  patientName: string;
  patientCode: string;
  phone: string;
  clinicId: string;
  clinicName: string;
  clinicSlug: string;
}): PortalContext {
  return {
    ...input,
    clinicTimezone: "Asia/Kuala_Lumpur",
  };
}

function daysAgoDate(n: number): Date {
  return new Date(Date.now() - n * 86_400_000);
}

const patient = (o: {
  fullName: string; idNumber: string; dob: string; gender: "male" | "female";
  phone: string; email?: string; city: string;
}): CreatePatientInput => ({
  fullName: o.fullName, idType: "nric", idNumber: o.idNumber, dateOfBirth: o.dob,
  gender: o.gender, phone: o.phone, email: o.email,
  addressLine1: "12 Jalan Mawar", addressLine2: "Taman Melur", city: o.city,
  state: "Selangor", postcode: "40000", preferredLanguage: "Bahasa Melayu",
});

async function main() {
  const existing = await prisma.clinic.findFirst({
    where: { slug: { in: ["halo-wellness", "fitcare-clinic"] } },
    select: { slug: true },
  });
  if (existing) {
    console.error("Demo clinics already exist - seed aborted.");
    process.exitCode = 1;
    return;
  }

  // Platform admin
  const platformAdmin = await prisma.platformUser.upsert({
    where: { email: "admin@slimcare.local" },
    update: {},
    create: {
      email: "admin@slimcare.local",
      fullName: "SlimCare Platform Admin",
      passwordHash: await hashPassword(PW),
      status: "ACTIVE",
    },
  });
  const actor = { platformUserId: platformAdmin.id };

  // ---- Clinic A -----------------------------------------------------------
  const a = await createClinic(
    {
      name: "Halo Wellness Clinic",
      slug: "halo-wellness",
      timezone: "Asia/Kuala_Lumpur",
      ownerFullName: "Dr. Aina Rahman",
      ownerEmail: "owner@halo.test",
      ownerPassword: PW,
    },
    actor,
  );
  if (!a.ok) throw new Error(`clinic A: ${a.code} ${a.message}`);

  for (const s of [
    { fullName: "Nurul Hidayah", email: "admin@halo.test", role: "CLINIC_ADMIN" as const, jobTitle: "Clinic administrator" },
    { fullName: "Dr. Kareem Lim", email: "doctor@halo.test", role: "DOCTOR" as const, jobTitle: "Doctor" },
    { fullName: "Sister Mei Ling", email: "nurse@halo.test", role: "NURSE" as const, jobTitle: "Nurse" },
  ]) {
    const owner = await ctxFor("owner@halo.test", "halo-wellness", a.clinic.id);
    const r = await createStaff(owner, { ...s, password: PW });
    if (!r.ok) throw new Error(`staff ${s.email}: ${r.code} ${"message" in r ? r.message : ""}`);
  }
  const aAdmin = await ctxFor("admin@halo.test", "halo-wellness", a.clinic.id);
  const aDoctor = await ctxFor("doctor@halo.test", "halo-wellness", a.clinic.id);

  const pA1 = await createPatient(aAdmin, patient({
    fullName: "Ahmad Zaki bin Ismail", idNumber: "880512-10-5521", dob: "1988-05-12",
    gender: "male", phone: "0123456701", email: "zaki@example.test", city: "Shah Alam",
  }));
  const pA2 = await createPatient(aAdmin, patient({
    fullName: "Siti Farah binti Yusof", idNumber: "920725-14-6632", dob: "1992-07-25",
    gender: "female", phone: "0123456702", city: "Petaling Jaya",
  }));

  await addMedicalHistory(aDoctor, pA1.id, {
    category: "CONDITION", title: "Type 2 diabetes",
    details: "Diet-controlled", onsetDate: daysAgo(400), isCurrent: true,
  });
  await addAllergy(aDoctor, pA1.id, {
    allergen: "Penicillin", reaction: "Rash", severity: "MODERATE", isActive: true,
  });
  await addMedication(aDoctor, pA1.id, {
    name: "Metformin 500mg", dosage: "1 tablet", frequency: "twice daily",
    isCurrent: true, startedAt: daysAgo(200),
  });
  await addAllergy(aDoctor, pA2.id, {
    allergen: "Shellfish", reaction: "Swelling", severity: "SEVERE", isActive: true,
  });

  // Progress history (5 points for A1 with waist/BP trend, 3 points for A2)
  const seriesA1 = [98.4, 96.9, 95.2, 94.1, 92.6];
  for (let i = 0; i < seriesA1.length; i++) {
    await recordMeasurement(aDoctor, pA1.id, {
      measuredAt: daysAgo(56 - i * 14),
      weight: seriesA1[i], weightUnit: "kg",
      height: i === 0 ? 172 : undefined, heightUnit: "cm",
      waistCm: i === 0 ? 108 : undefined,
      systolic: 130 - i * 2, diastolic: 85 - i,
      note: i === 0 ? "Baseline measurement" : undefined,
    } as never);
  }
  const seriesA2 = [81.5, 79.8, 78.2];
  for (let i = 0; i < seriesA2.length; i++) {
    await recordMeasurement(aDoctor, pA2.id, {
      measuredAt: daysAgo(42 - i * 21),
      weight: seriesA2[i], weightUnit: "kg",
      height: i === 0 ? 160 : undefined, heightUnit: "cm",
    } as never);
  }

  // Consultation for A1
  await createConsultation(aDoctor, {
    patientId: pA1.id,
    consultationDate: daysAgo(14),
    clinicalNotes:
      "Patient reports good adherence to the dietary plan. Weight trending down across five visits. No side effects reported.",
    observations: [
      { observationType: "OTHER", description: "Energy levels improved per patient report", severity: "MILD" },
    ],
    assessment: "Documented for clinic records. Positive response to the 6-week programme.",
    plan: "Continue current plan. Encourage 150 minutes of weekly activity.",
    followUpRecommendation: "Review in 4 weeks.",
    followUpAt: daysAgo(-14),
  });

  // ---- Patient portal accounts + daily self-service history ----------------
  const accA1 = await provisionPatientAccount({
    clinicId: a.clinic.id,
    patientId: pA1.id,
    phone: "0123456701",
    password: PW,
  });
  if (!accA1.ok) throw new Error(`account pA1: ${accA1.message}`);
  const accA2 = await provisionPatientAccount({
    clinicId: a.clinic.id,
    patientId: pA2.id,
    phone: "0123456702",
    password: PW,
  });
  if (!accA2.ok) throw new Error(`account pA2: ${accA2.message}`);
  // Demo journey goals so the portal shows the bar and badge progress.
  await prisma.patientLoginAccount.update({
    where: { id: accA1.accountId },
    data: { goalWeightKg: 88 },
  });
  await prisma.patientLoginAccount.update({
    where: { id: accA2.accountId },
    data: { goalWeightKg: 72 },
  });

  const ctxA1 = portalCtx({
    accountId: accA1.accountId,
    patientId: pA1.id,
    patientName: "Ahmad Zaki bin Ismail",
    patientCode: pA1.patientCode,
    phone: "0123456701",
    clinicId: a.clinic.id,
    clinicName: "Halo Wellness Clinic",
    clinicSlug: "halo-wellness",
  });
  const ctxA2 = portalCtx({
    accountId: accA2.accountId,
    patientId: pA2.id,
    patientName: "Siti Farah binti Yusof",
    patientCode: pA2.patientCode,
    phone: "0123456702",
    clinicId: a.clinic.id,
    clinicName: "Halo Wellness Clinic",
    clinicSlug: "halo-wellness",
  });

  // Ten days of patient-reported weights, trending down, skipping "today"
  // (today is already covered by the final staff visit above).
  for (let day = 10; day >= 1; day--) {
    const index = 10 - day;
    await recordPatientDailyUpdate(
      ctxA1,
      {
        weight: Math.round((94.2 - index * 0.18) * 100) / 100,
        waistCm: Math.round((106 - index * 0.2) * 100) / 100,
        note: index % 3 === 0 ? "Felt good after walking" : undefined,
      },
      { now: daysAgoDate(day) },
    );
    await recordPatientDailyUpdate(
      ctxA2,
      {
        weight: Math.round((80.6 - index * 0.16) * 100) / 100,
        note: index % 4 === 0 ? "Craving sweets today" : undefined,
      },
      { now: daysAgoDate(day) },
    );
  }

  // One live QR-submission through the REAL public pipeline
  const rawToken = tokenFromUrl(a.registrationLink.registrationUrl);
  const form = await prisma.intakeForm.findFirst({
    where: { clinicId: a.clinic.id, deletedAt: null },
    include: { publishedVersion: { include: { fields: true } } },
  });
  const suffix = Date.now();
  const values: Record<string, unknown> = {
    full_name: "Rajesh a/l Sundaram",
    id_type: "nric",
    id_number: "830420-10-5543",
    date_of_birth: "1983-04-20",
    gender: "male",
    phone: "0123456703",
    email: `rajesh-${suffix}@example.test`,
    address_line1: "8 Jalan Kenanga", address_line2: "Bandar Baru",
    city: "Kuala Lumpur", state: "Wilayah Persekutuan", postcode: "50450",
    height_cm: 170, weight_kg: 95.5, waist_cm: 104,
    medical_conditions: "High cholesterol", allergies: "None reported",
    medications: "None", family_history: "Father has hypertension",
    previous_history: "None", previous_treatment: "None",
    pregnancy_status: "not_applicable",
    goals: "Lose 10 kg before year end",
    previous_attempts: "Gym membership, stopped after 2 months",
    other_notes: "Found the clinic QR at the counter",
    privacy_consent: true,
  };
  const answers = (form?.publishedVersion?.fields ?? [])
    .filter((f) => Object.prototype.hasOwnProperty.call(values, f.fieldKey))
    .map((f) => ({ fieldId: f.id, value: values[f.fieldKey] }));
  const subm = await submitRegistration(rawToken, answers);
  if (!subm || !subm.submissionId) throw new Error("qr submit returned no submission");

  const rajeshSubmission = await prisma.formSubmission.findUniqueOrThrow({
    where: { id: subm.submissionId },
    select: {
      patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
    },
  });
  if (!rajeshSubmission.patient) throw new Error("Rajesh patient was not created");
  const rajesh = rajeshSubmission.patient;
  const accRajesh = await provisionPatientAccount({
    clinicId: a.clinic.id,
    patientId: rajesh.id,
    phone: "0123456703",
    password: PW,
  });
  if (!accRajesh.ok) throw new Error(`account Rajesh: ${accRajesh.message}`);
  const ctxRajesh = portalCtx({
    accountId: accRajesh.accountId,
    patientId: rajesh.id,
    patientName: rajesh.fullName,
    patientCode: rajesh.patientCode,
    phone: rajesh.phone ?? "0123456703",
    clinicId: a.clinic.id,
    clinicName: "Halo Wellness Clinic",
    clinicSlug: "halo-wellness",
  });
  // Deliberately 4 days stale so he appears in the "quiet 3+ days" list.
  await recordPatientDailyUpdate(
    ctxRajesh,
    { weight: 95.5, waistCm: 104, note: "First portal update" },
    { now: daysAgoDate(4) },
  );

  // ---- Clinic B (isolated) --------------------------------------------------
  const b = await createClinic(
    {
      name: "FitCare Clinic",
      slug: "fitcare-clinic",
      timezone: "Asia/Kuala_Lumpur",
      ownerFullName: "Dr. Ravi Kumar",
      ownerEmail: "owner@fitcare.test",
      ownerPassword: PW,
    },
    actor,
  );
  if (!b.ok) throw new Error(`clinic B: ${b.code} ${b.message}`);
  const bOwner = await ctxFor("owner@fitcare.test", "fitcare-clinic", b.clinic.id);
  await createStaff(bOwner, {
    fullName: "Kavitha Menon", email: "admin@fitcare.test",
    role: "CLINIC_ADMIN", password: PW, jobTitle: "Clinic administrator",
  });
  const bAdmin = await ctxFor("admin@fitcare.test", "fitcare-clinic", b.clinic.id);
  await createPatient(bAdmin, patient({
    fullName: "Lim Wei Shun", idNumber: "850303-07-5511", dob: "1985-03-03",
    gender: "male", phone: "0169876501", city: "Seremban",
  }));

  console.log("=== DEMO DATA READY (synthetic only) ===");
  console.log(`Platform admin : admin@slimcare.local / ${PW}  ->  /platform/login`);
  console.log(`Clinic A (Halo Wellness, slug halo-wellness):`);
  console.log(`  owner@halo.test | admin@halo.test | doctor@halo.test | nurse@halo.test   PW: ${PW}`);
  console.log(`Clinic B (FitCare, slug fitcare-clinic): owner@fitcare.test | admin@fitcare.test   PW: ${PW}`);
  console.log(`Login: http://localhost:3000/login`);
  console.log(`Clinic A QR link: ${a.registrationLink.registrationUrl}`);
  console.log(`Clinic B QR link: ${b.registrationLink.registrationUrl}`);
  console.log(`Patient portal (Clinic A):`);
  console.log(`  0123456701 (Ahmad) | 0123456702 (Siti) | 0123456703 (Rajesh)   PW: ${PW}`);
  console.log(`  Login: http://localhost:3000/portal/login`);
}

main()
  .catch((e) => { console.error("SEED FAILED:", e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
