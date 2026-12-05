import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "How SlimCare collects, uses, stores and protects personal and health data for clinics and their patients in Malaysia.",
  alternates: { canonical: "/privacy" },
};

const EFFECTIVE = "5 December 2026";

export default function PrivacyPage() {
  return (
    <article className="pt-2">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
        Privacy policy
      </h1>
      <p className="mt-3 text-sm text-slate-500">Effective {EFFECTIVE}</p>

      <p className="mt-6 text-base leading-7 text-slate-700">
        SlimCare is a clinic administration platform: a workspace for clinic staff and a
        personal journal for patients. Because a weight-management clinic records health
        information, we treat everything stored in SlimCare as sensitive.
      </p>
      <p className="mt-4 text-base leading-7 text-slate-700">
        This policy explains what we collect, why, who can see it and what you can ask us to
        do with it. It applies to <strong>slimcare.my</strong> and to any SlimCare app
        installed from it.
      </p>

      <Section title="1. Who is responsible for your data">
        <p>
          SlimCare is operated by <strong>HUDA ZAINAL SHOP</strong>, No 18, Fasa 6/2,
          Kampung Baru Jenderam Hilir, 43800 Dengkil, Selangor, Malaysia.
        </p>
        <p className="mt-3">
          Your clinic decides what is recorded about you and why: your clinic is the data
          controller for your clinical record, and SlimCare processes that record on the
          clinic&apos;s instructions. For account, security and audit data that we generate
          ourselves — and for everything on this website — SlimCare is the controller.
        </p>
        <p className="mt-3">
          We process personal data in line with the Personal Data Protection Act 2010
          (Malaysia) and its amendments.
        </p>
      </Section>

      <Section title="2. What we collect">
        <SubHeading>Account and sign-in data</SubHeading>
        <ul>
          <li>
            Clinic staff: name, work email address, optional phone number, a password stored
            only as a one-way hash, optional two-factor authentication secret, sign-in times,
            failed sign-in counts and session records.
          </li>
          <li>
            Patients: name, phone number and — if you choose Google sign-in — the Google
            account identifier and email address that Google returns to us. We never receive
            your Google password.
          </li>
          <li>
            Security and audit data: which account performed which action, and when; IP
            address and browser/device information recorded in access and audit logs; consent
            records showing which version of a consent you accepted and when.
          </li>
        </ul>

        <SubHeading>Patient record data</SubHeading>
        <p>
          Entered by your clinic&apos;s staff, or by you through the intake and journal
          screens:
        </p>
        <ul>
          <li>
            Identity and contact details: full name, identification type and number (for
            example NRIC or passport), date of birth, gender, phone, email, address, preferred
            language, and clinic notes.
          </li>
          <li>
            Health and treatment information: body measurements and progress notes,
            consultation notes, assessments and treatment plans, medical history, medications,
            allergies and their severity, appointments, and clinical documents or scans your
            clinic uploads.
          </li>
          <li>
            Journal activity: check-ins, activity logs, self-reported progress and the
            notifications you receive in the app.
          </li>
        </ul>
        <p className="mt-3">
          We do not ask for, and do not want, information that is not needed for your
          treatment — for example bank details or unrelated family information. Please do not
          type such details into free-text fields.
        </p>
      </Section>

      <Section title="3. Why we use it">
        <ul>
          <li>To give clinic staff the workspace they need to run intake, consultations and follow-up.</li>
          <li>To show you, the patient, your own journal, progress and upcoming appointments.</li>
          <li>To send in-app reminders and notifications about your care.</li>
          <li>To keep the service secure: authenticating users, detecting misuse, and keeping an audit trail of who accessed what.</li>
          <li>To provide support when you or your clinic ask us for help.</li>
          <li>To meet legal, accounting and record-keeping obligations that apply to us.</li>
        </ul>
        <p className="mt-3">
          We do not sell personal data, we do not use health data for advertising, and we do
          not build advertising profiles.
        </p>
      </Section>

      <Section title="4. Our lawful basis">
        <p>
          We rely on your consent (for example when you accept the clinic&apos;s intake
          consents and when you choose to sign in with Google), on the performance of the
          service agreement with your clinic, on compliance with legal obligations, and — for
          security and audit logging — on our legitimate interest in keeping the platform and
          its users safe.
        </p>
      </Section>

      <Section title="5. Who can see it">
        <ul>
          <li>
            <strong>Your clinic.</strong> Staff of the clinic that registered you can see your
            record, limited by their role and permissions. SlimCare staff cannot browse patient
            records as a matter of course; access is restricted and logged.
          </li>
          <li>
            <strong>You.</strong> Your patient account can only see your own record, never
            another patient&apos;s.
          </li>
          <li>
            <strong>Our service providers.</strong> We use a small number of providers to run
            the platform — server and database hosting, and Google for optional patient
            sign-in. They process data only on our instructions.
          </li>
          <li>
            <strong>Authorities.</strong> Where we are legally required to disclose data, we do
            so only to the extent required, and we will tell you unless we are prohibited from
            doing so.
          </li>
        </ul>
        <p className="mt-3">
          Each clinic is a separate tenant. Data belonging to one clinic is not visible to any
          other clinic.
        </p>
      </Section>

      <Section title="6. Where it is stored">
        <p>
          Data is stored on servers that we operate and control, encrypted in transit with
          HTTPS. If any part of the processing takes place outside Malaysia, we will make sure
          it is protected to a standard consistent with the Personal Data Protection Act 2010.
        </p>
      </Section>

      <Section title="7. How long we keep it">
        <ul>
          <li>Clinical records are kept for as long as your clinic&apos;s account is active, and then per your clinic&apos;s retention obligations.</li>
          <li>Audit and security logs are kept for a limited period so that access can be investigated.</li>
          <li>When a record is deleted or a clinic closes its account, we remove the data from the live system and let backups expire on their normal cycle.</li>
        </ul>
      </Section>

      <Section title="8. How we protect it">
        <p>
          Passwords are stored as one-way hashes, never in readable form. Clinic staff can
          enable two-factor authentication. Access is role-based, sessions expire, sensitive
          actions are recorded in an audit trail, and patient sessions are kept strictly
          separate from staff sessions. If a data breach occurs that is likely to cause harm,
          we will notify the affected clinics and the relevant authority as required by law.
        </p>
        <p className="mt-3">
          No system is perfectly secure. Please use a unique password, enable two-factor
          authentication if your clinic offers it, and tell us immediately if you think
          someone else has accessed your account.
        </p>
      </Section>

      <Section title="9. Your rights">
        <p>Under the Personal Data Protection Act 2010 you may ask us to:</p>
        <ul>
          <li>tell you what personal data we hold about you, and give you a copy;</li>
          <li>correct data that is inaccurate, incomplete or out of date;</li>
          <li>stop processing your data for a particular purpose, or withdraw a consent you gave earlier;</li>
          <li>limit how your data is used, where the law allows it.</li>
        </ul>
        <p className="mt-3">
          Requests about your clinical record are best made to your clinic, because the clinic
          decides what that record contains. Requests about your account, this website or our
          security logs can be sent to us directly. We may need to confirm your identity before
          acting, and we will answer within the period set by law.
        </p>
      </Section>

      <Section title="10. Children">
        <p>
          SlimCare is used by adults. Where a patient is under 18, the record is created and
          managed by the clinic together with a parent or guardian, and the guardian exercises
          the rights in section 9 on the patient&apos;s behalf.
        </p>
      </Section>

      <Section title="11. Cookies and sessions">
        <p>
          We use only what the service needs to work: a session cookie that keeps you signed
          in, and local storage used by the installable app. We do not run advertising or
          third-party tracking cookies on this site.
        </p>
      </Section>

      <Section title="12. Changes to this policy">
        <p>
          If we change how we handle personal data, we will update this page and change the
          effective date above. Material changes will also be announced to clinics in the app.
        </p>
      </Section>

      <Section title="13. Contact us">
        <p>
          Questions, requests or complaints about privacy can be sent to{" "}
          <a
            href="mailto:aartimisz879@gmail.com"
            className="font-medium text-brand-700 underline underline-offset-2"
          >
            aartimisz879@gmail.com
          </a>{" "}
          or by post to HUDA ZAINAL SHOP, No 18, Fasa 6/2, Kampung Baru Jenderam Hilir, 43800
          Dengkil, Selangor, Malaysia. If you are not satisfied with our answer you may contact
          the Personal Data Protection Commissioner of Malaysia.
        </p>
      </Section>
    </article>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-9">
      <h2 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">{title}</h2>
      <div className="mt-3 space-y-3 text-[15px] leading-7 text-slate-700 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

function SubHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="!mt-5 text-sm font-semibold text-slate-900">{children}</h3>;
}
