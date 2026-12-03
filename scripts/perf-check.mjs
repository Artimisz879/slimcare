/**
 * Production performance check.
 *
 * Usage:
 *   npm run build && npm run start -- -p 3100
 *   node scripts/perf-check.mjs
 *
 * It creates one short-lived staff session and (when a demo patient account
 * exists) one short-lived patient session directly in PostgreSQL, then measures
 * time-to-first-byte (headers received) for the routes that matter, three runs
 * each. It never prints or stores session tokens.
 *
 * No extra dependency: `pg`, `dotenv` and Node's fetch/crypto are already part
 * of the project.
 */
import "dotenv/config";
import { createHash, randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import pg from "pg";

const BASE_URL = process.env.PERF_BASE_URL ?? "http://localhost:3100";
const CLINIC_SLUG = process.env.PERF_CLINIC_SLUG ?? "halo-wellness";
const RUNS = Number(process.env.PERF_RUNS ?? 3);

const ROUTES = [
  { path: "/login", auth: "none" },
  { path: `/c/${CLINIC_SLUG}`, auth: "staff" },
  { path: `/c/${CLINIC_SLUG}/daily`, auth: "staff" },
  { path: `/c/${CLINIC_SLUG}/patients`, auth: "staff" },
  { path: "/portal", auth: "patient" },
  { path: "/portal/login", auth: "none" },
];

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

async function createSessions(client) {
  const clinic = await client.query(
    `SELECT id FROM clinics WHERE slug = $1 AND deleted_at IS NULL LIMIT 1`,
    [CLINIC_SLUG],
  );
  if (clinic.rowCount === 0) {
    return { staffCookie: null, patientCookie: null, cleanup: async () => {} };
  }
  const clinicId = clinic.rows[0].id;

  const membership = await client.query(
    `SELECT user_id FROM clinic_memberships
      WHERE clinic_id = $1 AND status = 'active' AND deleted_at IS NULL
      ORDER BY created_at ASC LIMIT 1`,
    [clinicId],
  );

  const created = [];
  let staffCookie = null;
  if (membership.rowCount > 0) {
    const token = randomUUID();
    const id = randomUUID();
    await client.query(
      `INSERT INTO user_sessions
         (id, user_id, clinic_id, token_hash, expires_at, created_at)
       VALUES ($1, $2, $3, $4, now() + interval '2 hours', now())`,
      [id, membership.rows[0].user_id, clinicId, sha256(token)],
    );
    created.push(["user_sessions", id]);
    staffCookie = `slimcare_session=${token}`;
  }

  let patientCookie = null;
  const account = await client.query(
    `SELECT id FROM patient_login_accounts
      WHERE clinic_id = $1 AND status = 'active'
      ORDER BY created_at ASC LIMIT 1`,
    [clinicId],
  );
  if (account.rowCount > 0) {
    const token = randomUUID();
    const id = randomUUID();
    await client.query(
      `INSERT INTO patient_sessions
         (id, account_id, token_hash, expires_at, created_at)
       VALUES ($1, $2, $3, now() + interval '2 hours', now())`,
      [id, account.rows[0].id, sha256(token)],
    );
    created.push(["patient_sessions", id]);
    patientCookie = `slimcare_patient_session=${token}`;
  }

  return {
    staffCookie,
    patientCookie,
    cleanup: async () => {
      for (const [table, id] of created) {
        await client.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
      }
    },
  };
}

async function measure(url, cookie) {
  const started = performance.now();
  const response = await fetch(url, {
    redirect: "manual",
    headers: cookie ? { cookie } : undefined,
    cache: "no-store",
  });
  const ttfb = performance.now() - started;
  const body = await response.arrayBuffer();
  const ttlb = performance.now() - started;
  return { ttfb, ttlb, bytes: body.byteLength, status: response.status };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

async function main() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  const sessions = await createSessions(client);

  if (!sessions.staffCookie) {
    console.warn(
      `[perf] no active staff membership for clinic "${CLINIC_SLUG}"; staff routes will redirect.`,
    );
  }
  if (!sessions.patientCookie) {
    console.warn(
      `[perf] no patient account for clinic "${CLINIC_SLUG}"; /portal will redirect.`,
    );
  }

  const rows = [];
  try {
    for (const route of ROUTES) {
      const cookie =
        route.auth === "staff"
          ? sessions.staffCookie
          : route.auth === "patient"
            ? sessions.patientCookie
            : null;
      const url = `${BASE_URL}${route.path}`;
      const samples = [];
      const bodySamples = [];
      let status = 0;
      // One untimed warm-up keeps DNS/TCP setup out of the first sample.
      await measure(url, cookie);
      for (let run = 0; run < RUNS; run += 1) {
        const result = await measure(url, cookie);
        samples.push(result.ttfb);
        bodySamples.push(result.ttlb);
        status = result.status;
      }
      rows.push({
        route: route.path,
        status,
        samples,
        bodySamples,
        median: median(samples),
        max: Math.max(...samples),
        bodyMax: Math.max(...bodySamples),
      });
    }
  } finally {
    await sessions.cleanup();
    await client.end();
  }

  console.log(`\nProduction TTFB (ms) - ${BASE_URL}, ${RUNS} runs each\n`);
  console.log(
    "route".padEnd(34),
    "status".padEnd(7),
    "run1".padStart(7),
    "run2".padStart(7),
    "run3".padStart(7),
    "ttfb-med".padStart(9),
    "ttfb-max".padStart(9),
    "body-max".padStart(9),
  );
  console.log("-".repeat(95));
  for (const row of rows) {
    const runCells = [0, 1, 2].map((index) =>
      (row.samples[index] === undefined ? "-" : row.samples[index].toFixed(0)).padStart(7),
    );
    console.log(
      row.route.padEnd(34),
      String(row.status).padEnd(7),
      ...runCells,
      row.median.toFixed(0).padStart(9),
      row.max.toFixed(0).padStart(9),
      row.bodyMax.toFixed(0).padStart(9),
    );
  }

  const over = rows.filter((row) => row.status >= 400 || row.max >= 400);
  console.log("");
  if (over.length > 0) {
    console.log(
      `Budget miss: ${over.map((row) => `${row.route} (${row.max.toFixed(0)}ms/status ${row.status})`).join(", ")}`,
    );
  } else {
    console.log("All measured routes < 400ms p-max.");
  }
}

main().catch((error) => {
  console.error("[perf] failed:", error);
  process.exitCode = 1;
});
