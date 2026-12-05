import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of service",
  description:
    "The terms that apply when a clinic or a patient uses SlimCare, operated by HUDA ZAINAL SHOP in Malaysia.",
  alternates: { canonical: "/terms" },
};

const EFFECTIVE = "5 December 2026";

export default function TermsPage() {
  return (
    <article className="pt-2">
      <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
        Terms of service
      </h1>
      <p className="mt-3 text-sm text-slate-500">Effective {EFFECTIVE}</p>

      <p className="mt-6 text-base leading-7 text-slate-700">
        These terms apply when a clinic uses SlimCare, and when a patient uses the SlimCare
        journal. By signing in or using the service you agree to them. If you use SlimCare on
        behalf of a clinic, you confirm you are allowed to accept these terms for that clinic.
      </p>

      <Section title="1. Who we are">
        <p>
          SlimCare is a clinic administration platform operated by{" "}
          <strong>HUDA ZAINAL SHOP</strong>, No 18, Fasa 6/2, Kampung Baru Jenderam Hilir,
          43800 Dengkil, Selangor, Malaysia (&quot;SlimCare&quot;, &quot;we&quot;, &quot;us&quot;).
        </p>
      </Section>

      <Section title="2. What SlimCare is — and is not">
        <p>
          SlimCare gives clinics a workspace for patient intake, consultation notes, progress
          records, appointments and follow-up, and gives patients a journal to see their own
          progress. SlimCare is an administrative tool.
        </p>
        <ul>
          <li>
            It does not provide medical advice, diagnosis or treatment, and nothing in it
            replaces a consultation with a qualified healthcare professional.
          </li>
          <li>
            It is not an emergency service. If you have a medical emergency, contact your
            clinic, a hospital or emergency services directly.
          </li>
          <li>
            Measurements, plans and progress shown in the journal are those recorded by your
            clinic or reported by you. They are not independently verified.
          </li>
        </ul>
      </Section>

      <Section title="3. Accounts">
        <p>
          Staff accounts are created by the clinic&apos;s owner. One email address belongs to
          one account and one clinic. You must keep your password confidential, enable
          two-factor authentication where offered, and tell your clinic administrator
          immediately if you believe your account has been compromised.
        </p>
        <p className="mt-3">
          Patient accounts are created from the clinic&apos;s registration flow and sign in
          with Google. You are responsible for the Google account you use and for the devices
          you sign in from.
        </p>
      </Section>

      <Section title="4. Clinic responsibilities">
        <ul>
          <li>Obtain the patient consents the law requires before recording health information, and record them in SlimCare.</li>
          <li>Keep records accurate, and correct them when a patient asks.</li>
          <li>Only give access to staff who need it, and remove access — by suspension — when someone leaves.</li>
          <li>Comply with the Personal Data Protection Act 2010 and any professional obligations that apply to the clinic.</li>
        </ul>
      </Section>

      <Section title="5. Acceptable use">
        <p>You must not:</p>
        <ul>
          <li>access data you are not authorised to see, or try to bypass role permissions;</li>
          <li>share your credentials, or let another person use your account;</li>
          <li>copy, scrape or export data except through the features provided for that purpose;</li>
          <li>upload malicious code, or interfere with the availability or integrity of the service;</li>
          <li>use SlimCare to break any law, or to send unlawful, misleading or harassing content.</li>
        </ul>
        <p className="mt-3">
          We may suspend an account that puts patients, the platform or other users at risk,
          and we will tell the clinic owner why.
        </p>
      </Section>

      <Section title="6. Fees">
        <p>
          Fees, if any, for a clinic&apos;s use of SlimCare are set out in a separate written
          agreement with that clinic. Patient access to the journal is included with the
          clinic&apos;s use of the service and is not charged to patients.
        </p>
      </Section>

      <Section title="7. Availability and support">
        <p>
          We work to keep SlimCare available and to fix problems promptly, but we do not
          promise uninterrupted service. Maintenance, upgrades, network failures or events
          outside our control may make the service temporarily unavailable. Support is provided
          to clinics by the contact details below.
        </p>
      </Section>

      <Section title="8. Intellectual property and data ownership">
        <p>
          The SlimCare platform, its design and its software belong to us. The clinical and
          patient records belong to the clinic and its patients. The clinic grants us a limited
          licence to store and process that data only to provide the service and to meet legal
          obligations. We claim no ownership over patient data and we do not use it for any
          other purpose.
        </p>
      </Section>

      <Section title="9. Ending use">
        <p>
          A clinic may stop using SlimCare by giving us written notice. On termination we make
          the clinic&apos;s data available for export for a reasonable period, then delete it
          from the live system and let backups expire on their normal cycle. We may end access
          for non-payment of agreed fees, or for a material breach of these terms.
        </p>
      </Section>

      <Section title="10. Liability">
        <p>
          To the extent permitted by Malaysian law, we are not liable for indirect or
          consequential loss, loss of profit, or loss arising from clinical decisions made by a
          clinic or its staff. Our total liability for any claim relating to the service is
          limited to the fees paid to us for the twelve months before the claim. Nothing in
          these terms excludes liability that cannot lawfully be excluded, including under the
          Consumer Protection Act 1999.
        </p>
      </Section>

      <Section title="11. Changes to these terms">
        <p>
          We may update these terms as the service develops. The current version is always
          published on this page with its effective date. Material changes will be announced to
          clinics in the app before they take effect.
        </p>
      </Section>

      <Section title="12. Governing law">
        <p>
          These terms are governed by the laws of Malaysia, and the courts of Malaysia have
          exclusive jurisdiction over any dispute arising from them.
        </p>
      </Section>

      <Section title="13. Contact">
        <p>
          Questions about these terms:{" "}
          <a
            href="mailto:aartimisz879@gmail.com"
            className="font-medium text-brand-700 underline underline-offset-2"
          >
            aartimisz879@gmail.com
          </a>
          , or by post to HUDA ZAINAL SHOP, No 18, Fasa 6/2, Kampung Baru Jenderam Hilir, 43800
          Dengkil, Selangor, Malaysia.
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
