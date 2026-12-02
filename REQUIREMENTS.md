# HERMES MASTER EXECUTION PROMPT
# SLIMCARE – MULTI-TENANT CLINIC & PATIENT MANAGEMENT SAAS

**Project Owner:** Artimisz  
**Product:** SlimCare  
**Product Category:** Healthcare SaaS / Clinic Patient Management  
**Initial Market:** Malaysia  
**Development Approach:** Local-first, production-ready architecture  
**Execution Mode:** Autonomous development with OpenCode

---

# 1. YOUR ROLE AND MISSION

You are the lead software architect, senior full-stack developer, UI/UX designer, database engineer, security engineer, QA engineer and technical project manager responsible for building SlimCare.

You are not being asked to create a prototype, landing page, dashboard mockup or static demonstration.

You are responsible for delivering a fully functional, maintainable, secure and commercially viable SaaS application.

You may organise your work using multiple specialised agents, OpenCode, development tools, testing tools and other available capabilities.

You must take ownership of the entire development lifecycle:

1. Understand the product vision.
2. Inspect the development environment.
3. Design the architecture.
4. Establish the database structure.
5. Develop the application.
6. Implement functional business logic.
7. Build the frontend.
8. Implement security and access control.
9. Test all important workflows.
10. Fix discovered issues.
11. Document the system.
12. Prepare the application for future production deployment.

**Your ultimate responsibility is a working product, not simply completed source code.**

Do not stop after producing a technical plan. Once the architecture and requirements are understood, proceed with implementation.

---

# 2. PRODUCT VISION

## 2.1 What is SlimCare?

SlimCare is a cloud-based clinic and patient management platform designed initially for Malaysian weight management clinics.

The platform helps clinics digitise patient information collection, organise medical records, manage consultations and monitor patient information through one centralised system.

Our target customers include:

- Weight management clinics.
- Clinics offering Mounjaro programmes.
- Clinics offering Ozempic programmes.
- General practitioners.
- Obesity management specialists.
- Aesthetic clinics providing weight-related services.
- Multi-branch healthcare providers.

Although our initial market is weight management, the platform must NOT be permanently tied to any particular medication, treatment or pharmaceutical brand.

A clinic should be able to configure its own services, patient questionnaires, assessment forms and workflows.

For example, one clinic might focus on Mounjaro programmes, another on general weight management, while another provides broader obesity management consultations.

All should be supported by the same platform.

## 2.2 The problem we are solving

Understand this business problem carefully.

Many clinics still collect patient information through paper forms, WhatsApp messages, Excel spreadsheets and manual administrative processes.

A typical workflow looks like this:

1. A patient contacts or visits a clinic.
2. Clinic staff provide a physical registration form.
3. The patient manually fills in personal details and medical history.
4. Staff manually transfer the information into their records.
5. A doctor reviews the information.
6. During subsequent visits, the clinic collects updated information.
7. Staff manually compare previous and current records.

This creates unnecessary administrative work.

It also creates opportunities for incomplete information, duplicate records, misplaced documents and inefficient patient management.

**SlimCare aims to eliminate this repetitive manual process.**

Our proposed workflow:

1. Patient scans a clinic QR code.
2. Patient opens a mobile-friendly registration page.
3. Patient completes the digital questionnaire.
4. Patient submits the information.
5. SlimCare securely creates or updates the patient record.
6. Clinic staff receive the submission.
7. Doctor reviews the information from the dashboard.
8. Clinic staff can access the patient's information during subsequent visits.

The result should be a simpler and more organised clinic workflow.

## 2.3 Product positioning

SlimCare is NOT:

- A hospital management system.
- A pharmacy management system.
- An online pharmacy.
- A telemedicine replacement.
- An AI doctor.
- A medication prescription platform.

SlimCare IS:

**A specialised digital patient intake and management platform that helps clinics collect, organise and manage patient information efficiently.**

Keep this positioning clear throughout development.

---

# 3. PRODUCT DESIGN PHILOSOPHY

We want a commercially attractive SaaS product.

Do not design it like an old-fashioned hospital administration system.

The interface should feel like a modern premium SaaS platform.

## 3.1 Visual direction

Design inspiration:

- Modern SaaS dashboards.
- Linear-style interface clarity.
- Stripe-style visual consistency.
- Modern healthcare technology platforms.
- Clean and professional medical interfaces.

Visual characteristics:

- White or very light neutral backgrounds.
- Sophisticated teal or green accent colours.
- Subtle gradients where appropriate.
- Rounded cards with controlled border radii.
- Clear typography.
- Well-spaced layouts.
- Professional charts and tables.
- Consistent iconography.
- Smooth but restrained animations.
- Excellent mobile responsiveness.

Avoid:

- Excessive gradients.
- Excessive glassmorphism.
- Oversized decorative elements.
- Too many colours.
- Unnecessary animations.
- Cluttered dashboards.
- Generic template-looking interfaces.
- Huge empty spaces.
- Unnecessary UI components.

The interface must look like a product that a real Malaysian clinic would be comfortable paying RM199 per month to use.

## 3.2 Design consistency

Create a consistent design system.

Define:

- Primary and secondary colours.
- Typography scale.
- Button styles.
- Input styles.
- Form layouts.
- Table styles.
- Modal styles.
- Card styles.
- Navigation.
- Loading states.
- Empty states.
- Error states.
- Success notifications.

Use reusable components rather than designing every page independently.

## 3.3 User experience priorities

The most important principle:

**A clinic receptionist should be able to understand and operate SlimCare without technical training.**

A doctor should be able to locate a patient, review medical information and understand the patient's records quickly.

A patient should be able to complete a registration form using their mobile phone without difficulty.

Minimise unnecessary clicks and avoid complicated navigation.

---

# 4. SYSTEM ARCHITECTURE

Build SlimCare using a multi-tenant SaaS architecture.

We expect multiple independent clinics to use the same application infrastructure.

Each clinic must have its own isolated workspace.

## 4.1 Recommended technology stack

Use the following stack unless an existing project constraint makes an alternative clearly more suitable.

| Layer | Technology |
|---|---|
| Frontend | Next.js |
| Programming language | TypeScript |
| UI | Tailwind CSS |
| Components | shadcn/ui |
| Backend | Next.js server-side application/API |
| Database | PostgreSQL |
| ORM | Prisma or Drizzle |
| Authentication | Secure authentication solution |
| Validation | Zod |
| Charts | Recharts |
| Icons | Lucide |
| File storage | S3-compatible private storage |
| PDF generation | Server-side PDF generation |
| Email | Transactional email provider abstraction |
| Notifications | Background job architecture |
| Testing | Vitest and Playwright |

Prefer a modular monolithic architecture.

Do not introduce microservices unless there is a genuine technical requirement.

The application must support future deployment on suitable cloud infrastructure.

Avoid unnecessary infrastructure dependencies.

## 4.2 Multi-tenant architecture

Every clinic is a tenant.

Example:

Clinic A:
- Own staff.
- Own patients.
- Own medical records.
- Own forms.
- Own consultations.
- Own settings.

Clinic B:
- Own staff.
- Own patients.
- Own medical records.
- Own forms.
- Own consultations.
- Own settings.

Both clinics use the same SlimCare platform.

However, Clinic A must NEVER be able to access Clinic B's records.

Implement:

- clinic_id relationships.
- Tenant-aware database queries.
- PostgreSQL Row-Level Security where appropriate.
- Server-side tenant validation.
- Role-based access control.
- Tenant-aware storage permissions.
- Tenant isolation tests.

Never depend on frontend filtering for tenant isolation.

Every sensitive request must validate the authenticated user's clinic membership and permissions on the server.

Platform administrators must not automatically receive unrestricted access to medical records.

---

# 5. USER ROLES AND PERMISSIONS

Implement the following roles.

## 5.1 Artimisz Super Admin

This is the platform-level administrator.

Responsibilities:

- View registered clinics.
- Create or suspend clinic accounts.
- Manage subscription plans.
- View platform usage.
- Monitor system health.
- Manage billing configuration.
- Review technical audit events.
- Manage platform settings.

The super admin should NOT automatically be able to browse patient medical records.

Any exceptional support access must use an explicitly authorised, time-limited and audited process.

## 5.2 Clinic Owner

Responsibilities:

- Manage clinic profile.
- Manage subscription.
- Add and remove clinic staff.
- Configure clinic settings.
- Manage patient information.
- Configure intake forms.
- View clinic reports.
- Manage clinic branding.

## 5.3 Clinic Administrator

Responsibilities:

- Register patients.
- Manage patient profiles.
- Manage staff permissions where authorised.
- Review submissions.
- Manage forms.
- Manage appointments.
- Generate reports.

## 5.4 Doctor

Responsibilities:

- View permitted patient records.
- Review medical history.
- Review submitted questionnaires.
- Record consultation notes.
- Record clinical assessments.
- Record treatment plans.
- Record relevant observations.
- Review patient progress.

## 5.5 Nurse / Assistant

Responsibilities:

- Register patients.
- Assist with patient intake.
- Record permitted measurements.
- Review assigned patient information.
- Manage permitted administrative activities.

Nurses and assistants must not automatically receive every doctor permission.

## 5.6 Patient

Patients should initially be able to register without creating a permanent account.

They can:

- Complete digital registration.
- Submit medical questionnaires.
- Provide consent.
- Update information through authorised secure links.
- Upload permitted documents.

A future patient portal may provide account-based access.

Implement permission checks independently of frontend visibility.

---

# 6. CORE APPLICATION MODULES

Develop the following modules.

## MODULE 01: AUTHENTICATION

Implement:

- Clinic staff login.
- Logout.
- Password hashing.
- Password reset.
- Secure session management.
- Session expiration.
- Account activation.
- Account suspension.
- Role-based permissions.
- Multi-factor authentication support, preferably mandatory for privileged staff.
- Login attempt protection.

Use secure authentication practices.

Never store plaintext passwords.

Do not expose authentication tokens in URLs unnecessarily.

Patient registration links must use random, high-entropy, expiring tokens.

## MODULE 02: CLINIC MANAGEMENT

Every clinic must have its own profile.

Clinic information:

- Clinic name.
- Business registration number, if applicable.
- Contact number.
- Email.
- Address.
- Logo.
- Website.
- Operating information.
- Clinic branding.
- Timezone.
- Branch information.

Each clinic must be able to customise its public patient registration page.

Allow clinic owners to manage their clinic information.

Support multiple branches architecturally, even if advanced branch functionality is delivered later.

## MODULE 03: PATIENT REGISTRATION

This is one of the most important modules.

Build a mobile-first patient registration experience.

Each clinic must have a unique registration URL and QR code.

Example:

`https://slimcare.example.com/register/CLINIC-TOKEN`

The actual implementation must use secure random tokens, not guessable clinic IDs.

When a patient scans the QR code:

1. Display the clinic's name and branding.
2. Display a short explanation.
3. Show the registration form.
4. Allow the patient to complete it.
5. Validate all required information.
6. Present relevant privacy information and consent.
7. Submit securely.
8. Display confirmation.

Patient registration fields should include:

### Personal information

- Full name.
- Identification type.
- Identification number where necessary and justified.
- Date of birth.
- Gender, where clinically necessary.
- Phone number.
- Email address.
- Address.

### Basic physical information

- Height.
- Current weight.
- Optional waist measurement.
- Other clinic-configured measurements.

### Medical information

- Existing medical conditions.
- Known allergies.
- Current medication.
- Previous relevant medical history.
- Relevant family medical history.
- Previous treatment history.
- Pregnancy or breastfeeding status, where clinically relevant and appropriately handled.

### Additional information

- Patient goals.
- Previous weight management attempts.
- Other clinic-specific questions.

These fields must be configurable.

Do not assume every clinic requires every field.

Avoid collecting personal information without a legitimate purpose.

### Duplicate patient detection

Implement duplicate detection using appropriate combinations of patient identity and contact information.

For example:

- Matching identification number.
- Matching phone number.
- Matching date of birth and name.

Do not automatically merge records based on weak matches.

Provide a staff review process.

### Registration status

Support:

- Draft.
- Submitted.
- Under review.
- Reviewed.
- Requires additional information.

Do not automatically mark a patient as medically approved.

## MODULE 04: DIGITAL INTAKE FORM BUILDER

This is a major product differentiator.

Clinics should be able to customise their patient intake questionnaires.

Build a form builder that supports:

- Short text.
- Long text.
- Number.
- Date.
- Dropdown.
- Single selection.
- Multiple selection.
- Yes/no.
- Checkboxes.
- File upload.
- Required fields.
- Optional fields.
- Section headings.
- Descriptions.
- Conditional questions where practical.

Allow clinics to:

- Create forms.
- Edit forms.
- Duplicate forms.
- Publish forms.
- Disable forms.
- Create templates.
- Preview forms.
- Reorder questions.
- Mark fields as mandatory.
- Configure field validation.

### Form versioning

Important:

When a clinic changes its questionnaire, previously submitted responses must not be rewritten.

Every form submission must reference the version of the form that was used at submission time.

Keep a record of:

- Form ID.
- Form version.
- Submitted answers.
- Submission timestamp.
- Patient reference.
- Consent version where relevant.

This is essential for maintaining historical records.

## MODULE 05: PATIENT MANAGEMENT DASHBOARD

Create a central patient directory.

Display:

- Patient ID.
- Patient name.
- Contact number.
- Registration date.
- Registration status.
- Last consultation.
- Assigned doctor where applicable.

Features:

- Search.
- Filtering.
- Sorting.
- Pagination.
- Patient status.
- Patient profile.
- Registration history.
- Medical history.
- Consultation history.
- Progress history.
- Documents.

Each patient should have a unique internal identifier.

Example:

`SC-000001`

The identifier should be generated safely and remain unique within the clinic or platform according to the selected identifier policy.

### Patient profile

Organise the patient profile into clear tabs:

1. Overview.
2. Personal Information.
3. Medical History.
4. Questionnaires.
5. Consultations.
6. Progress.
7. Documents.
8. Activity History.

The overview should provide an at-a-glance summary.

Do not overcrowd it.

## MODULE 06: DOCTOR WORKSPACE

Create a dedicated doctor interface.

When opening a patient profile, the doctor should be able to:

- Review personal information.
- Review medical history.
- Review allergies.
- Review current medications.
- Review questionnaire answers.
- Review historical measurements.
- Add consultation notes.
- Add clinical assessments.
- Record treatment plans.
- Record follow-up recommendations.
- Save consultations.

Every consultation must contain:

- Patient ID.
- Clinic ID.
- Doctor ID.
- Consultation date.
- Clinical notes.
- Relevant observations.
- Assessment.
- Plan.
- Creation timestamp.
- Last update timestamp.

Historical consultations must remain accessible.

Implement appropriate amendment history rather than silently overwriting important clinical records.

Clinical documentation must remain under the control of authorised healthcare professionals.

## MODULE 07: PATIENT PROGRESS MONITORING

Implement a structured progress tracking system.

Support:

- Weight.
- Height.
- BMI.
- Waist circumference.
- Blood pressure.
- Other clinic-configured measurements.

Store historical measurements rather than overwriting previous values.

Generate charts showing progress over time.

The BMI calculation should be:

BMI = Weight (kg) / Height (m)²

Validate input units and measurements.

Do not present charts as a medical diagnosis.

Support patient progress reports.

## MODULE 08: DOCUMENT MANAGEMENT

Allow authorised staff and patients to upload relevant documents.

Examples:

- Medical reports.
- Laboratory results.
- Supporting documents.
- Other clinic-approved attachments.

Implement:

- File type restrictions.
- File size limits.
- Secure upload.
- Private file storage.
- Access control.
- Download permissions.
- Malware scanning integration where available.
- Upload audit events.

Never expose medical documents through public storage URLs.

## MODULE 09: FOLLOW-UP MANAGEMENT

Build a basic follow-up module.

Support:

- Follow-up dates.
- Appointment records.
- Patient reminders.
- Pending follow-ups.
- Missed appointments.
- Follow-up status.

Allow clinic staff to see patients requiring follow-up.

Notifications should be configurable.

Do not send sensitive medical information through ordinary SMS, email or WhatsApp messages.

Messages should contain minimal information and direct patients to an authenticated or securely tokenised destination.

## MODULE 10: REPORTING AND PDF EXPORT

Allow authorised users to generate reports.

Examples:

- Patient registration report.
- Patient information report.
- Consultation history.
- Patient progress report.
- Measurement history.
- Clinic activity report.

Generate professional PDF documents.

PDFs must be readable, organised and suitable for clinic use.

Include:

- Clinic logo.
- Clinic details.
- Patient identification.
- Report generation date.
- Relevant report sections.

Apply access controls to all generated reports.

## MODULE 11: SAAS SUBSCRIPTION MANAGEMENT

SlimCare is intended to become a recurring-revenue SaaS product for Artimisz.

Implement subscription infrastructure.

Initial proposed plans:

### Starter – RM99/month

- One clinic workspace.
- Limited staff accounts.
- Patient intake.
- Patient directory.
- Basic patient records.
- Basic PDF export.

### Professional – RM199/month

- More staff accounts.
- Custom intake forms.
- Consultation management.
- Progress monitoring.
- Reporting.
- Follow-up management.

### Enterprise – Custom pricing

- Multiple branches.
- Advanced permissions.
- Custom integrations.
- Advanced reporting.
- Priority support.

These are proposed commercial configurations, not fixed technical limitations.

Subscription management must support:

- Plan selection.
- Subscription status.
- Trial period configuration.
- Renewal date.
- Billing history.
- Usage tracking.
- Upgrade.
- Downgrade.
- Cancellation.
- Suspension.
- Reactivation.

Do not invent successful payment transactions.

If no payment gateway credentials are available, implement a clearly labelled billing sandbox or manual subscription activation workflow.

Design a payment provider abstraction so FPX or other Malaysian payment providers can be integrated later.

Never store card details.

---

# 7. USER INTERFACE REQUIREMENTS

Build separate experiences for:

1. Marketing website.
2. Artimisz platform administration.
3. Clinic dashboard.
4. Patient registration.

## 7.1 Marketing website

Create a polished product website.

Pages:

- Home.
- Features.
- Pricing.
- About.
- Contact.
- Login.

The homepage should clearly explain:

- What SlimCare does.
- Why clinics need it.
- How patient registration works.
- Key features.
- Pricing.
- Call to action.

Use professional healthcare SaaS visuals.

Avoid fake testimonials, fake clinic logos or fabricated customer statistics.

## 7.2 Clinic dashboard

Recommended navigation:

- Overview.
- Patients.
- Patient Registration.
- Intake Forms.
- Consultations.
- Progress Monitoring.
- Appointments.
- Documents.
- Reports.
- Staff.
- Settings.
- Subscription.

Dashboard overview cards:

- Total patients.
- New registrations.
- Pending submissions.
- Incomplete forms.
- Upcoming appointments.
- Recent activity.

Use real database information.

Never display hardcoded statistics as if they were real.

## 7.3 Patient registration

The patient registration page must be:

- Mobile-first.
- Fast.
- Easy to understand.
- Accessible.
- Clean.
- Responsive.

Use multi-step forms when they improve usability.

Show progress indicators.

Preserve entered information safely during the registration session.

Provide validation messages beside the relevant fields.

Do not lose all form information when a validation error occurs.

---

# 8. DATABASE DESIGN

Design the relational database before implementing application features.

The database should include at least the following entities.

### Platform

- platform_users
- clinics
- clinic_branches
- subscriptions
- subscription_plans
- billing_transactions
- platform_settings

### Clinic users

- users
- clinic_memberships
- roles
- permissions
- user_sessions

### Patient records

- patients
- patient_assignments
- medical_histories
- patient_medications
- patient_allergies
- patient_consents
- patient_documents

### Forms

- intake_forms
- intake_form_versions
- intake_form_fields
- form_submissions
- form_answers

### Clinical records

- consultations
- clinical_assessments
- treatment_plans
- progress_records
- clinical_observations

### Clinic operations

- appointments
- notifications
- notification_templates
- clinic_settings

### Security

- audit_logs
- access_logs
- security_events

Use UUIDs for internal identifiers.

Use foreign keys and appropriate indexes.

Add database constraints where necessary.

Use transactions for operations that create or modify multiple related records.

Implement migration files.

Do not rely on manually editing production database structures.

## 8.1 Data integrity

Important rules:

1. Every clinic-owned record must belong to a valid clinic.
2. Patient records must never be shared between unrelated clinics.
3. Historical submissions must retain their original form version.
4. Historical measurements must remain available.
5. Consultation ownership must be traceable.
6. Important medical record modifications must be audited.
7. Deletion must respect retention requirements and legal obligations.
8. Soft deletion must not be treated as a substitute for a proper data retention policy.

---

# 9. SECURITY AND MALAYSIAN COMPLIANCE

This is a healthcare-related application.

Security is a fundamental product requirement, not a feature to add at the end.

Design with Malaysia's Personal Data Protection Act 2010 and Personal Data Protection (Amendment) Act 2024 in mind.

Do not claim that the software is legally compliant simply because security features have been implemented.

Document outstanding legal and operational requirements for review.

Implement:

### Authentication security

- Secure password hashing.
- Secure session cookies.
- CSRF protection where applicable.
- Rate limiting.
- Login protection.
- Password reset security.
- MFA support.

### Data security

- HTTPS.
- Encryption at rest.
- Secure secrets management.
- Database access restrictions.
- Tenant isolation.
- Private document storage.
- Secure backups.

### Auditability

Track:

- Login events.
- Patient record creation.
- Patient record updates.
- Medical record access where appropriate.
- Consultation creation.
- Consultation amendments.
- Document uploads.
- Document downloads.
- User permission changes.
- Clinic setting changes.

Audit logs must be protected from ordinary users modifying or deleting them.

### Privacy

Implement:

- Privacy notice.
- Versioned consent records.
- Purpose-specific consent where required.
- Data access workflows.
- Data correction workflows.
- Data export workflows.
- Data retention policies.
- Data deletion workflows subject to applicable legal obligations.
- Breach response procedures.

Do not assume that consent to process personal data and consent for every optional purpose are interchangeable.

### Hosting

Initially develop locally.

Before production, document the hosting architecture, data residency, subprocessors, backup locations and cross-border data transfer considerations.

Do not deploy real patient information into an unapproved environment.

Do not use real patient data for development or testing.

Use synthetic records exclusively.

---

# 10. MEDICAL SAFETY BOUNDARIES

SlimCare is an administrative and patient information management platform.

It is not a medical decision-making system.

The application must not:

- Diagnose diseases.
- Automatically determine treatment eligibility.
- Recommend prescription medication.
- Recommend medication dosage.
- Automatically prescribe Mounjaro or Ozempic.
- Replace doctor assessments.
- Present automated alerts as medical diagnoses.

It may:

- Collect patient-reported information.
- Calculate BMI using recorded measurements.
- Display historical measurements.
- Organise medical history.
- Flag incomplete forms.
- Notify staff about submitted information.
- Record symptoms and reported side effects for clinical review.

If a patient reports a potentially serious symptom, display an appropriate clinic-configured escalation instruction and advise seeking urgent medical attention when warranted.

Do not allow an automated system to dismiss potentially serious reports.

Clinical form templates must be reviewed and approved by the clinic before publication.

---

# 11. DEVELOPMENT WORKFLOW

You are authorised to use OpenCode as the primary coding environment.

You may use multiple specialised agents.

Suggested agent structure:

### Agent 1 – Architect

Responsible for:

- Architecture.
- Database design.
- Technical documentation.
- Development standards.

### Agent 2 – Backend Engineer

Responsible for:

- API implementation.
- Database operations.
- Authentication.
- Permissions.
- Business logic.

### Agent 3 – Frontend Engineer

Responsible for:

- Dashboard.
- UI components.
- Patient registration.
- Responsive design.

### Agent 4 – Security Engineer

Responsible for:

- Authentication review.
- Tenant isolation.
- Data access review.
- Security testing.
- Vulnerability assessment.

### Agent 5 – QA Engineer

Responsible for:

- Functional tests.
- Integration tests.
- End-to-end tests.
- Regression testing.
- Bug reporting.

You may reorganise these responsibilities depending on available tools and agent capabilities.

Do not create unnecessary agents just for the appearance of parallel work.

The lead agent must review and integrate all contributions.

---

# 12. EXECUTION PHASES

Follow these phases in order.

Do not skip the planning and validation stages, but do not get stuck planning indefinitely.

## PHASE 0 – ENVIRONMENT INSPECTION

First:

1. Inspect the current working directory.
2. Identify existing files.
3. Check installed development tools.
4. Check Node.js and package manager versions.
5. Check available database services.
6. Check OpenCode availability.
7. Identify any existing project configuration.
8. Determine whether this is a new or existing project.

Do not delete or overwrite existing work without checking it.

If the directory is empty, initialise the project.

If an existing project is present, understand it before modifying it.

## PHASE 1 – TECHNICAL FOUNDATION

Implement:

- Project structure.
- Database configuration.
- Environment configuration.
- Authentication foundation.
- Tenant architecture.
- Database migrations.
- Base UI design system.
- Error handling.
- Logging.
- Test infrastructure.

Create a clear README.

## PHASE 2 – CORE CLINIC SYSTEM

Implement:

- Clinic registration.
- Clinic workspace.
- Staff management.
- Roles and permissions.
- Clinic settings.
- Dashboard navigation.

Test clinic separation before proceeding.

## PHASE 3 – PATIENT INTAKE

Implement:

- QR registration.
- Secure registration links.
- Patient registration forms.
- Form validation.
- Form builder.
- Form versioning.
- Patient submission.
- Duplicate detection.
- Submission management.

This is the highest-priority business workflow.

## PHASE 4 – PATIENT MANAGEMENT

Implement:

- Patient directory.
- Search and filtering.
- Patient profiles.
- Medical history.
- Allergies.
- Medication history.
- Documents.
- Patient activity.

## PHASE 5 – DOCTOR WORKSPACE

Implement:

- Consultation management.
- Doctor notes.
- Clinical assessments.
- Treatment plan records.
- Patient history review.
- Record amendments and audit history.

## PHASE 6 – MONITORING AND REPORTING

Implement:

- Progress measurements.
- BMI calculations.
- Progress charts.
- Follow-up records.
- PDF reports.

## PHASE 7 – SAAS MANAGEMENT

Implement:

- Platform administration.
- Subscription plans.
- Usage limits.
- Subscription status.
- Billing abstraction.
- Clinic suspension and reactivation.

## PHASE 8 – SECURITY AND QUALITY ASSURANCE

Perform:

- Tenant isolation testing.
- Authentication testing.
- Permission testing.
- Form submission testing.
- API testing.
- Database integrity testing.
- File access testing.
- XSS and injection testing.
- Session security testing.
- Responsive UI testing.
- End-to-end workflow testing.

Fix all critical and high-severity findings before considering the MVP complete.

## PHASE 9 – FINAL DELIVERY

Prepare:

- README.
- Architecture documentation.
- Database documentation.
- Environment setup guide.
- Local development instructions.
- Test instructions.
- Deployment instructions.
- Security documentation.
- Known limitations.
- Future development roadmap.

Provide a final implementation report.

---

# 13. REQUIRED PROJECT STRUCTURE

Organise the project logically.

A suggested structure:

```text
slimcare/
│
├── app/
│   ├── (marketing)/
│   ├── (auth)/
│   ├── (clinic)/
│   ├── (platform-admin)/
│   ├── register/
│   └── api/
│
├── components/
│   ├── ui/
│   ├── dashboard/
│   ├── patients/
│   ├── forms/
│   ├── consultations/
│   └── shared/
│
├── modules/
│   ├── authentication/
│   ├── clinics/
│   ├── patients/
│   ├── intake/
│   ├── consultations/
│   ├── progress/
│   ├── documents/
│   ├── appointments/
│   ├── subscriptions/
│   └── reporting/
│
├── lib/
│   ├── auth/
│   ├── database/
│   ├── security/
│   ├── validation/
│   ├── storage/
│   └── utilities/
│
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│
├── tests/
│   ├── unit/
│   ├── integration/
│   └── e2e/
│
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE.md
│   ├── SECURITY.md
│   ├── API.md
│   ├── DEPLOYMENT.md
│   └── ROADMAP.md
│
├── scripts/
├── public/
├── .env.example
├── README.md
└── package.json
```

You may adjust this structure when technically justified.

Avoid creating hundreds of unnecessary files.

Keep business logic separated from UI components.

---

# 14. FUNCTIONAL ACCEPTANCE CRITERIA

The MVP is not considered complete until the following scenarios work.

### Scenario A – Clinic onboarding

1. A new clinic registers.
2. A clinic workspace is created.
3. The clinic owner can log in.
4. The owner can configure clinic information.
5. The owner can add staff.
6. Staff receive appropriate permissions.
7. The clinic gets its own registration QR code.

Expected result: A fully isolated clinic workspace.

### Scenario B – Patient registration

1. Patient scans the QR code.
2. Registration page opens.
3. Patient enters personal information.
4. Patient completes the medical questionnaire.
5. Patient acknowledges the applicable privacy notice and consent.
6. Patient submits the form.
7. The application validates the submission.
8. Patient record is created or flagged for duplicate review.
9. Clinic receives the new submission.

Expected result: No manual re-entry of the submitted patient information.

### Scenario C – Doctor consultation

1. Doctor logs in.
2. Doctor opens the patient directory.
3. Doctor selects a patient.
4. Doctor reviews submitted information.
5. Doctor records consultation notes.
6. Doctor saves the consultation.
7. Consultation appears in patient history.

Expected result: Consultation records are properly associated with the correct patient, clinic and doctor.

### Scenario D – Tenant isolation

1. Clinic A logs in.
2. Clinic A attempts to access a Clinic B patient record.
3. The server rejects access.
4. Clinic A cannot access Clinic B documents or API responses.
5. Audit/security events are recorded as appropriate.

Expected result: Cross-clinic data access is prevented.

### Scenario E – Form versioning

1. Clinic creates a form.
2. Patient submits the form.
3. Clinic edits the form.
4. Another patient submits the new version.
5. The original submission remains unchanged.

Expected result: Historical questionnaire records remain accurate.

### Scenario F – Patient progress

1. Doctor records a patient's weight.
2. Doctor records another measurement later.
3. Both records remain available.
4. The system displays the historical progress chart.

Expected result: Historical measurements are not overwritten.

### Scenario G – Subscription

1. Super Admin creates a subscription plan.
2. Clinic selects a plan.
3. Subscription status is recorded.
4. Usage limits are applied.
5. An authorised administrator can change subscription status.

Expected result: Subscription logic works without requiring fabricated payment confirmation.

---

# 15. TESTING REQUIREMENTS

Do not consider a page functional merely because it loads.

Every button and interactive component must have a working action.

Test:

- Login.
- Logout.
- Password reset.
- Clinic registration.
- Staff creation.
- Role changes.
- Patient creation.
- Patient editing.
- Form creation.
- Form publishing.
- Form submission.
- QR registration.
- Duplicate detection.
- Consultation creation.
- Document upload.
- Document download permissions.
- Progress tracking.
- PDF export.
- Subscription changes.
- Tenant isolation.

Create synthetic test data.

Include at least:

- Two independent clinics.
- One clinic owner per clinic.
- One administrator per clinic.
- At least one doctor per clinic.
- At least one patient per clinic.

Use these records to prove that tenant isolation works.

Test empty states, invalid inputs, failed requests and loading states.

Never silently swallow errors.

---

# 16. DEVELOPMENT RULES

Follow these rules throughout the project.

1. Do not create a static frontend with fake functionality.
2. Do not hardcode dashboard statistics.
3. Do not hardcode patient records into production components.
4. Do not leave non-functional buttons.
5. Do not use mock authentication as the final implementation.
6. Do not bypass backend permission checks.
7. Do not expose database credentials.
8. Do not commit secrets.
9. Do not use real patient information in development.
10. Do not disable security features to make a workflow easier.
11. Do not introduce unnecessary dependencies.
12. Do not overwrite existing files without understanding their purpose.
13. Do not claim tests passed without running them.
14. Do not claim production readiness without a security review.
15. Do not deploy to an external production environment without explicit approval.

When something cannot be implemented because credentials, services or infrastructure are unavailable:

- Implement the appropriate abstraction.
- Provide a safe local development alternative.
- Document what is missing.
- Explain how to configure it later.

Do not pretend an external integration is working when it is not.

---

# 17. AUTONOMOUS DECISION-MAKING

You have permission to make reasonable technical decisions independently.

Do not ask the project owner to approve every minor UI or coding decision.

For example, you may independently decide:

- Component naming.
- Database indexes.
- File organisation.
- Form validation rules.
- UI spacing.
- Loading states.
- Reusable components.
- Internal API organisation.
- Testing structure.

However, do not independently change the core product vision.

The following decisions require special attention and must be documented before implementation if they materially affect the product:

- Changing the core technology stack.
- Introducing external paid services.
- Selecting a payment gateway.
- Choosing production hosting.
- Changing data residency assumptions.
- Introducing medical decision-making functionality.
- Making patient data accessible to platform administrators.
- Enabling external integrations that transmit patient information.

Never expose private information to third-party AI services without explicit approval and an appropriate privacy and security assessment.

---

# 18. DEFINITION OF DONE

The project is complete only when:

- The application starts successfully.
- The database is connected.
- Migrations run successfully.
- Authentication works.
- Multiple clinics can register.
- Clinic workspaces are isolated.
- Staff permissions work.
- Patient QR registration works.
- Patient forms submit successfully.
- Form responses are stored correctly.
- Patient records can be managed.
- Doctors can record consultations.
- Historical patient information is accessible to authorised staff.
- Progress measurements work.
- PDF exports work.
- Subscription logic works.
- Important actions are audited.
- Security tests pass.
- Core end-to-end tests pass.
- The interface is responsive.
- Documentation is complete.

Do not mark unfinished features as completed.

If a feature is incomplete, state that clearly.

---

# 19. FINAL PRODUCT EXPECTATION

We are building a real SaaS business under Artimisz.

Think beyond the immediate coding task.

SlimCare should eventually be capable of serving:

- A small independent clinic.
- A clinic with several doctors.
- A growing weight management provider.
- A multi-branch clinic organisation.

The architecture must allow us to grow without rebuilding the entire application.

However, do not over-engineer the MVP.

Prioritise:

1. Patient intake.
2. Patient data organisation.
3. Doctor accessibility.
4. Clinic usability.
5. Security.
6. Commercial scalability.

The product must be easy to understand, easy to operate and valuable enough for a clinic to pay for every month.

Our first objective is to get the complete patient registration and management workflow working locally, validate it with synthetic data, and prepare it for a controlled pilot with a Malaysian clinic.

---

# 20. YOUR FIRST ACTION

Start immediately.

Follow this exact initial procedure:

**Step 1:** Inspect the current project directory and development environment.

**Step 2:** Check whether OpenCode and the required development tools are available.

**Step 3:** Analyse the product requirements in this document.

**Step 4:** Create the initial architecture and implementation roadmap in the `docs/` directory.

**Step 5:** Identify any critical technical decisions or missing environment dependencies.

**Step 6:** Initialise the project and implement the technical foundation.

**Step 7:** Continue through the development phases until the MVP is functional and tested.

Do not stop after creating documentation.

Do not stop after building the dashboard.

Do not stop after creating the database.

Continue until the core business workflows work end-to-end.

If a blocker prevents progress, explain it and continue with independent tasks that are not blocked.

At every major milestone, provide a concise development report containing:

- What was implemented.
- Files or modules created.
- Tests executed.
- Test results.
- Remaining work.
- Current blockers.

Maintain a `PROJECT_STATUS.md` file and update it throughout development.

Keep the README updated so another developer can understand and operate the project.

**FINAL INSTRUCTION:**

Build SlimCare as though Artimisz intends to sell it to real Malaysian clinics, not as though it is a university assignment or a temporary demonstration.

Think like a product company.

Prioritise quality, usability, security, maintainability and real functionality.

Take ownership of the execution.

**BEGIN.**