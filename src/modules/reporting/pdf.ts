import { promises as fs } from "node:fs";
import path from "node:path";
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
  type RGB,
} from "pdf-lib";
import type {
  ClinicActivityReportData,
  PatientProgressReportData,
  ReportClinic,
} from "./service";

/**
 * Server-side PDF rendering with pdf-lib.
 *
 * pdf-lib was chosen over @react-pdf/renderer because it is a small pure-JS
 * dependency with no React reconciler or extra bundler configuration, and it
 * gives explicit control over A4 layout and pagination inside a Route Handler.
 * The PDF is generated in memory and streamed; nothing is written to a public
 * folder.
 */

const A4 = { width: 595.28, height: 841.89 } as const;
const MARGIN = 48;
const CONTENT_WIDTH = A4.width - MARGIN * 2;
const FOOTER_HEIGHT = 40;

const INK = rgb(0.11, 0.16, 0.23);
const MUTED = rgb(0.39, 0.45, 0.53);
const LINE = rgb(0.86, 0.89, 0.92);
const HEADER_FILL = rgb(0.97, 0.98, 0.98);

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
}

function safeText(value: string | null | undefined): string {
  if (!value) {
    return "";
  }
  return value
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

function formatDate(date: Date | null | undefined, timezone: string): string {
  if (!date) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeZone: timezone,
  }).format(date);
}

function formatDateTime(date: Date | null | undefined, timezone: string): string {
  if (!date) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timezone,
  }).format(date);
}

function parseBrandColor(value: string): RGB {
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!match) {
    return rgb(0.05, 0.58, 0.53);
  }
  const hex = match[1];
  return rgb(
    Number.parseInt(hex.slice(0, 2), 16) / 255,
    Number.parseInt(hex.slice(2, 4), 16) / 255,
    Number.parseInt(hex.slice(4, 6), 16) / 255,
  );
}

function truncate(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string {
  const clean = safeText(text);
  if (font.widthOfTextAtSize(clean, size) <= maxWidth) {
    return clean;
  }
  let result = clean;
  while (
    result.length > 0 &&
    font.widthOfTextAtSize(`${result}...`, size) > maxWidth
  ) {
    result = result.slice(0, -1);
  }
  return `${result}...`;
}

function text(
  page: PDFPage,
  value: string,
  x: number,
  y: number,
  options: {
    font: PDFFont;
    size?: number;
    color?: RGB;
    maxWidth?: number;
  },
): void {
  const size = options.size ?? 9;
  const clean = options.maxWidth
    ? truncate(value, options.font, size, options.maxWidth)
    : safeText(value);
  page.drawText(clean, {
    x,
    y,
    size,
    font: options.font,
    color: options.color ?? INK,
  });
}

function rule(page: PDFPage, y: number, color: RGB = LINE): void {
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: A4.width - MARGIN, y },
    thickness: 0.7,
    color,
  });
}

interface LogoAsset {
  bytes: Uint8Array;
  type: "png" | "jpg";
}

async function loadClinicLogo(logoKey: string | null): Promise<LogoAsset | null> {
  if (!logoKey) {
    return null;
  }
  const key = logoKey.replace(/^[/\\]+/, "");
  const roots = [
    path.resolve(process.cwd(), "storage"),
    path.resolve(process.cwd(), "public"),
  ];
  for (const root of roots) {
    const candidate = path.resolve(root, key);
    const prefix = `${root}${path.sep}`;
    if (!candidate.startsWith(prefix)) {
      continue;
    }
    try {
      const bytes = await fs.readFile(/*turbopackIgnore: true*/ candidate);
      const extension = path.extname(candidate).toLowerCase();
      if (extension === ".png") {
        return { bytes, type: "png" };
      }
      if (extension === ".jpg" || extension === ".jpeg") {
        return { bytes, type: "jpg" };
      }
    } catch {
      // Missing/broken logo must never block a report.
    }
  }
  return null;
}

async function drawBrandHeader(
  doc: PDFDocument,
  page: PDFPage,
  fonts: Fonts,
  clinic: ReportClinic,
  title: string,
  subtitle: string,
): Promise<number> {
  const brand = parseBrandColor(clinic.brandColor);
  page.drawRectangle({
    x: 0,
    y: A4.height - 104,
    width: A4.width,
    height: 104,
    color: brand,
  });

  let textX = MARGIN;
  const logo = await loadClinicLogo(clinic.logoKey);
  if (logo) {
    try {
      const image =
        logo.type === "png"
          ? await doc.embedPng(logo.bytes)
          : await doc.embedJpg(logo.bytes);
      const scale = Math.min(58 / image.width, 58 / image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      page.drawImage(image, {
        x: MARGIN,
        y: A4.height - 52 - height / 2,
        width,
        height,
      });
      textX = MARGIN + 70;
    } catch {
      // Unsupported/corrupt image: continue with text-only header.
    }
  }

  text(page, clinic.name, textX, A4.height - 38, {
    font: fonts.bold,
    size: 17,
    color: rgb(1, 1, 1),
    maxWidth: A4.width - textX - MARGIN,
  });
  const contact = [
    clinic.legalName,
    clinic.registrationNo ? `Reg. ${clinic.registrationNo}` : null,
    clinic.phone,
    clinic.email,
  ]
    .filter(Boolean)
    .join("  ·  ");
  text(page, contact || clinic.country, textX, A4.height - 55, {
    font: fonts.regular,
    size: 8,
    color: rgb(0.93, 0.96, 0.96),
    maxWidth: A4.width - textX - MARGIN,
  });
  text(page, title, textX, A4.height - 78, {
    font: fonts.bold,
    size: 12,
    color: rgb(1, 1, 1),
    maxWidth: A4.width - textX - MARGIN,
  });
  text(page, subtitle, textX, A4.height - 92, {
    font: fonts.regular,
    size: 8,
    color: rgb(0.93, 0.96, 0.96),
    maxWidth: A4.width - textX - MARGIN,
  });

  return A4.height - 126;
}

function drawFooter(
  page: PDFPage,
  fonts: Fonts,
  clinic: ReportClinic,
  generatedAt: Date,
  pageNumber: number,
  pageCount: number,
): void {
  const y = 28;
  page.drawLine({
    start: { x: MARGIN, y: y + 12 },
    end: { x: A4.width - MARGIN, y: y + 12 },
    thickness: 0.5,
    color: LINE,
  });
  text(
    page,
    `${clinic.name} · generated ${formatDateTime(generatedAt, clinic.timezone)}`,
    MARGIN,
    y,
    { font: fonts.regular, size: 7, color: MUTED, maxWidth: CONTENT_WIDTH - 90 },
  );
  text(page, `Page ${pageNumber} of ${pageCount}`, A4.width - MARGIN - 60, y, {
    font: fonts.regular,
    size: 7,
    color: MUTED,
  });
  text(
    page,
    "BMI is a calculated display value, not a diagnosis or treatment eligibility criterion.",
    MARGIN,
    y - 10,
    { font: fonts.regular, size: 6, color: MUTED, maxWidth: CONTENT_WIDTH },
  );
}

function newPage(
  doc: PDFDocument,
  fonts: Fonts,
  clinic: ReportClinic,
  title: string,
): { page: PDFPage; y: number } {
  const page = doc.addPage([A4.width, A4.height]);
  page.drawRectangle({
    x: 0,
    y: A4.height - 46,
    width: A4.width,
    height: 46,
    color: parseBrandColor(clinic.brandColor),
  });
  text(page, clinic.name, MARGIN, A4.height - 22, {
    font: fonts.bold,
    size: 10,
    color: rgb(1, 1, 1),
    maxWidth: CONTENT_WIDTH,
  });
  text(page, title, MARGIN, A4.height - 36, {
    font: fonts.regular,
    size: 8,
    color: rgb(0.93, 0.96, 0.96),
    maxWidth: CONTENT_WIDTH,
  });
  return { page, y: A4.height - 70 };
}

function ensureSpace(
  doc: PDFDocument,
  page: PDFPage,
  y: number,
  needed: number,
  fonts: Fonts,
  clinic: ReportClinic,
  title: string,
): { page: PDFPage; y: number } {
  if (y - needed >= FOOTER_HEIGHT + 12) {
    return { page, y };
  }
  const next = newPage(doc, fonts, clinic, title);
  return next;
}

// ---------------------------------------------------------------------------
// Patient progress report
// ---------------------------------------------------------------------------

const PATIENT_COLUMNS = [
  { key: "date", label: "Date", width: 62 },
  { key: "weight", label: "Weight", width: 45 },
  { key: "height", label: "Height", width: 45 },
  { key: "waist", label: "Waist", width: 45 },
  { key: "bp", label: "BP", width: 54 },
  { key: "bmi", label: "BMI", width: 38 },
  { key: "staff", label: "Recorded by", width: 88 },
  { key: "note", label: "Note", width: 118 },
] as const;

function drawTableHeader(page: PDFPage, fonts: Fonts, y: number): number {
  page.drawRectangle({
    x: MARGIN,
    y: y - 4,
    width: CONTENT_WIDTH,
    height: 16,
    color: HEADER_FILL,
  });
  let x = MARGIN;
  for (const column of PATIENT_COLUMNS) {
    text(page, column.label, x + 2, y, {
      font: fonts.bold,
      size: 7,
      color: MUTED,
    });
    x += column.width;
  }
  return y - 18;
}

function measurementRow(page: PDFPage, fonts: Fonts, y: number, row: PatientProgressReportData["measurements"][number], timezone: string): number {
  const values = [
    formatDate(row.measuredAt, timezone),
    row.weightKg === null ? "-" : `${row.weightKg.toFixed(1)} kg`,
    row.heightCm === null ? "-" : `${row.heightCm.toFixed(1)} cm`,
    row.waistCm === null ? "-" : `${row.waistCm.toFixed(1)} cm`,
    row.systolic === null || row.diastolic === null
      ? "-"
      : `${row.systolic}/${row.diastolic}`,
    row.bmiDisplay === null ? "-" : row.bmiDisplay.toFixed(2),
    row.recordedByName,
    row.note ?? "",
  ];
  let x = MARGIN;
  values.forEach((value, index) => {
    text(page, value, x + 2, y, {
      font: fonts.regular,
      size: 7,
      color: INK,
      maxWidth: PATIENT_COLUMNS[index].width - 5,
    });
    x += PATIENT_COLUMNS[index].width;
  });
  rule(page, y - 5);
  return y - 17;
}

function drawBmiChart(
  page: PDFPage,
  fonts: Fonts,
  clinic: ReportClinic,
  rows: PatientProgressReportData["measurements"],
  topY: number,
): number {
  const points = rows
    .filter((row) => row.bmiDisplay !== null)
    .map((row) => ({ date: row.measuredAt, value: row.bmiDisplay as number }));
  text(page, "BMI trend", MARGIN, topY, {
    font: fonts.bold,
    size: 10,
    color: INK,
  });
  text(
    page,
    "Calculated BMI (kg/m²) over recorded visits",
    MARGIN,
    topY - 12,
    { font: fonts.regular, size: 7, color: MUTED },
  );

  const chart = {
    x: MARGIN,
    y: topY - 180,
    width: CONTENT_WIDTH,
    height: 140,
  };
  page.drawRectangle({
    x: chart.x,
    y: chart.y,
    width: chart.width,
    height: chart.height,
    borderColor: LINE,
    borderWidth: 0.7,
    color: rgb(1, 1, 1),
  });

  if (points.length < 2) {
    text(
      page,
      "At least two measurements with weight and height are needed to plot a BMI trend.",
      chart.x + 12,
      chart.y + chart.height / 2,
      { font: fonts.regular, size: 8, color: MUTED, maxWidth: chart.width - 24 },
    );
    return chart.y - 14;
  }

  const values = points.map((point) => point.value);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const padding = Math.max(0.5, (maxValue - minValue) * 0.2);
  const low = minValue - padding;
  const high = maxValue + padding;
  const plot = {
    x: chart.x + 34,
    y: chart.y + 22,
    width: chart.width - 54,
    height: chart.height - 38,
  };

  page.drawLine({
    start: { x: plot.x, y: plot.y },
    end: { x: plot.x, y: plot.y + plot.height },
    thickness: 0.6,
    color: MUTED,
  });
  page.drawLine({
    start: { x: plot.x, y: plot.y },
    end: { x: plot.x + plot.width, y: plot.y },
    thickness: 0.6,
    color: MUTED,
  });

  for (const [index, label] of [low, high].entries()) {
    text(page, label.toFixed(1), chart.x + 2, plot.y + (index === 0 ? 0 : plot.height - 3), {
      font: fonts.regular,
      size: 6,
      color: MUTED,
      maxWidth: 30,
    });
  }

  const brand = parseBrandColor(clinic.brandColor);
  const coordinates = points.map((point, index) => ({
    x: plot.x + (index / (points.length - 1)) * plot.width,
    y: plot.y + ((point.value - low) / (high - low)) * plot.height,
  }));
  for (let index = 1; index < coordinates.length; index += 1) {
    page.drawLine({
      start: coordinates[index - 1],
      end: coordinates[index],
      thickness: 1.5,
      color: brand,
    });
  }
  for (const coordinate of coordinates) {
    page.drawCircle({
      x: coordinate.x,
      y: coordinate.y,
      size: 2.4,
      color: brand,
    });
  }

  text(
    page,
    formatDate(points[0].date, clinic.timezone),
    plot.x,
    chart.y + 6,
    { font: fonts.regular, size: 6, color: MUTED },
  );
  const lastLabel = formatDate(points[points.length - 1].date, clinic.timezone);
  text(page, lastLabel, plot.x + plot.width - 52, chart.y + 6, {
    font: fonts.regular,
    size: 6,
    color: MUTED,
  });

  return chart.y - 12;
}

export async function renderPatientProgressPdf(
  data: PatientProgressReportData,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  const clinic = data.clinic;
  const title = "Patient progress report";
  let page = doc.addPage([A4.width, A4.height]);
  let y = await drawBrandHeader(
    doc,
    page,
    fonts,
    clinic,
    "Patient Progress Report",
    `Generated ${formatDateTime(data.generatedAt, clinic.timezone)}`,
  );

  text(page, "Patient", MARGIN, y, { font: fonts.bold, size: 10 });
  y -= 16;
  const details: Array<[string, string]> = [
    ["Patient code", data.patient.patientCode],
    ["Full name", data.patient.fullName],
    ["Date of birth", formatDate(data.patient.dateOfBirth, clinic.timezone)],
    ["Gender", data.patient.gender ?? "-"],
    ["Phone", data.patient.phone ?? "-"],
    ["Email", data.patient.email ?? "-"],
    ["Registered", formatDateTime(data.patient.createdAt, clinic.timezone)],
    ["Record status", data.patient.registrationStatus],
  ];
  for (const [label, value] of details) {
    text(page, label, MARGIN, y, { font: fonts.regular, size: 8, color: MUTED });
    text(page, value, MARGIN + 110, y, {
      font: fonts.regular,
      size: 8,
      color: INK,
      maxWidth: CONTENT_WIDTH - 110,
    });
    y -= 14;
  }

  y -= 8;
  text(page, "Measurement history", MARGIN, y, {
    font: fonts.bold,
    size: 10,
    color: INK,
  });
  y -= 6;
  text(
    page,
    "Append-only visit records, oldest first. Earlier rows are never overwritten.",
    MARGIN,
    y,
    { font: fonts.regular, size: 7, color: MUTED },
  );
  y -= 18;

  ({ page, y } = ensureSpace(doc, page, y, 40, fonts, clinic, title));
  y = drawTableHeader(page, fonts, y);
  if (data.measurements.length === 0) {
    text(page, "No progress measurements recorded.", MARGIN + 2, y, {
      font: fonts.regular,
      size: 8,
      color: MUTED,
    });
    y -= 18;
  } else {
    for (const row of data.measurements) {
      ({ page, y } = ensureSpace(doc, page, y, 24, fonts, clinic, title));
      y = measurementRow(page, fonts, y, row, clinic.timezone);
    }
  }

  ({ page, y } = ensureSpace(doc, page, y, 230, fonts, clinic, title));
  y = drawBmiChart(page, fonts, clinic, data.measurements, y - 14);
  y -= 6;
  text(
    page,
    "BMI is derived as weight (kg) divided by height squared (m²). It is shown for tracking only; it is not a diagnosis, risk alert or treatment eligibility decision.",
    MARGIN,
    y,
    { font: fonts.regular, size: 7, color: MUTED, maxWidth: CONTENT_WIDTH },
  );

  if (data.consultationsAvailable && data.consultations.length > 0) {
    ({ page, y } = ensureSpace(doc, page, y, 60, fonts, clinic, title));
    y -= 18;
    text(page, "Consultation history", MARGIN, y, {
      font: fonts.bold,
      size: 10,
      color: INK,
    });
    y -= 16;
    for (const consultation of data.consultations) {
      ({ page, y } = ensureSpace(doc, page, y, 18, fonts, clinic, title));
      text(
        page,
        `${formatDate(consultation.consultationDate, clinic.timezone)}  ·  ${consultation.doctorName}  ·  ${consultation.status}`,
        MARGIN,
        y,
        { font: fonts.regular, size: 8, color: INK, maxWidth: CONTENT_WIDTH },
      );
      y -= 14;
    }
  }

  const pages = doc.getPages();
  pages.forEach((item, index) =>
    drawFooter(item, fonts, clinic, data.generatedAt, index + 1, pages.length),
  );
  return doc.save();
}

// ---------------------------------------------------------------------------
// Clinic activity report
// ---------------------------------------------------------------------------

const ACTIVITY_COLUMNS = [
  { key: "date", label: "Registered", width: 110 },
  { key: "code", label: "Patient code", width: 90 },
  { key: "name", label: "Patient name", width: 205 },
  { key: "status", label: "Status", width: 90 },
] as const;

export async function renderClinicActivityPdf(
  data: ClinicActivityReportData,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts: Fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
  };
  const clinic = data.clinic;
  const title = "Clinic activity report";
  let page = doc.addPage([A4.width, A4.height]);
  let y = await drawBrandHeader(
    doc,
    page,
    fonts,
    clinic,
    "Clinic Activity Report",
    `${data.from} to ${data.to}`,
  );

  text(page, "Summary", MARGIN, y, { font: fonts.bold, size: 10 });
  y -= 18;
  text(page, "Report period", MARGIN, y, {
    font: fonts.regular,
    size: 8,
    color: MUTED,
  });
  text(page, `${data.from} to ${data.to}`, MARGIN + 110, y, {
    font: fonts.regular,
    size: 8,
  });
  y -= 14;
  text(page, "New registrations", MARGIN, y, {
    font: fonts.regular,
    size: 8,
    color: MUTED,
  });
  text(page, String(data.totalRegistrations), MARGIN + 110, y, {
    font: fonts.bold,
    size: 10,
  });
  y -= 14;
  text(page, "Generated", MARGIN, y, {
    font: fonts.regular,
    size: 8,
    color: MUTED,
  });
  text(page, formatDateTime(data.generatedAt, clinic.timezone), MARGIN + 110, y, {
    font: fonts.regular,
    size: 8,
  });

  y -= 26;
  text(page, "Patient registrations", MARGIN, y, {
    font: fonts.bold,
    size: 10,
  });
  y -= 6;
  text(
    page,
    "Patients whose record was created inside the selected date range.",
    MARGIN,
    y,
    { font: fonts.regular, size: 7, color: MUTED },
  );
  y -= 18;

  const drawHeader = (target: PDFPage, at: number): number => {
    target.drawRectangle({
      x: MARGIN,
      y: at - 4,
      width: CONTENT_WIDTH,
      height: 16,
      color: HEADER_FILL,
    });
    let x = MARGIN;
    for (const column of ACTIVITY_COLUMNS) {
      text(target, column.label, x + 2, at, {
        font: fonts.bold,
        size: 7,
        color: MUTED,
      });
      x += column.width;
    }
    return at - 18;
  };

  y = drawHeader(page, y);
  if (data.registrations.length === 0) {
    text(page, "No registrations in this date range.", MARGIN + 2, y, {
      font: fonts.regular,
      size: 8,
      color: MUTED,
    });
  } else {
    for (const row of data.registrations) {
      ({ page, y } = ensureSpace(doc, page, y, 24, fonts, clinic, title));
      const values = [
        formatDateTime(row.createdAt, clinic.timezone),
        row.patientCode,
        row.fullName,
        row.registrationStatus,
      ];
      let x = MARGIN;
      values.forEach((value, index) => {
        text(page, value, x + 2, y, {
          font: fonts.regular,
          size: 8,
          color: INK,
          maxWidth: ACTIVITY_COLUMNS[index].width - 5,
        });
        x += ACTIVITY_COLUMNS[index].width;
      });
      rule(page, y - 5);
      y -= 17;
    }
  }

  const pages = doc.getPages();
  pages.forEach((item, index) =>
    drawFooter(item, fonts, clinic, data.generatedAt, index + 1, pages.length),
  );
  return doc.save();
}
