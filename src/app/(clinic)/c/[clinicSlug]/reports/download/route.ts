import { isAuthError } from "@/lib/auth/errors";
import { requireTenant, type TenantContext } from "@/lib/auth/guards";
import { patientIdSchema } from "@/modules/progress/schemas";
import { defaultReportRange, reportRangeSchema } from "@/modules/reporting/schemas";
import {
  generateClinicActivityPdf,
  generatePatientProgressPdf,
} from "@/modules/reporting/service";

/**
 * Streamed PDF download route.
 *
 * Authorization happens through `requireTenant` (session + active clinic
 * membership) and then the reporting service (REPORT_READ + REPORT_EXPORT).
 * Files are generated in memory and returned with a no-store response; no PDF
 * is written to a public directory or served without authentication.
 */
export interface ReportRouteDeps {
  resolveTenant?: (clinicSlug: string) => Promise<TenantContext>;
}

function errorResponse(status: number, message: string): Response {
  return new Response(message, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function pdfResponse(bytes: Uint8Array, filename: string): Response {
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename.replace(/"/g, "")}"`,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function handleReportGet(
  request: Request,
  clinicSlug: string,
  deps: ReportRouteDeps = {},
): Promise<Response> {
  const resolveTenant = deps.resolveTenant ?? requireTenant;
  let ctx: TenantContext;
  try {
    ctx = await resolveTenant(clinicSlug);
  } catch (error) {
    if (isAuthError(error)) {
      return errorResponse(error.status, error.message);
    }
    console.error("Report authentication failed", error);
    return errorResponse(500, "Unable to generate the report.");
  }

  const url = new URL(request.url);
  const type = url.searchParams.get("type");

  try {
    if (type === "patient") {
      const patientId = url.searchParams.get("patientId") ?? "";
      if (!patientIdSchema.safeParse(patientId).success) {
        return errorResponse(400, "A valid patient is required.");
      }
      const report = await generatePatientProgressPdf(ctx, patientId);
      return pdfResponse(report.bytes, report.filename);
    }

    if (type === "activity") {
      const defaults = defaultReportRange();
      const range = reportRangeSchema.safeParse({
        from: url.searchParams.get("from") ?? defaults.from,
        to: url.searchParams.get("to") ?? defaults.to,
      });
      if (!range.success) {
        return errorResponse(400, "Choose a valid date range.");
      }
      const report = await generateClinicActivityPdf(
        ctx,
        range.data.from,
        range.data.to,
      );
      return pdfResponse(report.bytes, report.filename);
    }

    return errorResponse(400, "Unknown report type.");
  } catch (error) {
    if (isAuthError(error)) {
      return errorResponse(error.status, error.message);
    }
    console.error("Report generation failed", error);
    return errorResponse(500, "Unable to generate the report.");
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ clinicSlug: string }> },
): Promise<Response> {
  const { clinicSlug } = await context.params;
  return handleReportGet(request, clinicSlug);
}
