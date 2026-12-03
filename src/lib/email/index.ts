/**
 * Email driver abstraction (ARCHITECTURE §8.2).
 *
 * Phase 1B implements the `console` driver only. It logs recipient (masked),
 * template name and optional clinic id — never links, tokens or clinical
 * content. Configuring SMTP is a documented deployment task; password reset
 * tokens are therefore not delivered in local development.
 */

export interface SendEmailInput {
  to: string;
  template: string;
  data?: Record<string, unknown>;
  clinicId?: string | null;
}

export interface SendEmailResult {
  delivered: boolean;
  driver: string;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) {
    return "***";
  }
  const visible = local.slice(0, 1);
  return `${visible}***@${domain}`;
}

export async function sendEmail(
  input: SendEmailInput,
): Promise<SendEmailResult> {
  const driver = process.env.EMAIL_DRIVER ?? "console";

  if (driver !== "console") {
    throw new Error(
      `Email driver "${driver}" is not implemented yet. Use EMAIL_DRIVER=console or add an SMTP driver.`,
    );
  }

  console.info(
    `[email:console] template=${input.template} to=${maskEmail(input.to)} clinicId=${input.clinicId ?? "-"}`,
  );

  return { delivered: true, driver };
}
