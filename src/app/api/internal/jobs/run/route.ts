import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { runDueJobs } from "@/modules/jobs/service";

/**
 * Internal job tick. Called by the host's scheduler (cron/systemd timer), never
 * by browsers. Protected by a shared secret so a public URL cannot drain jobs.
 *
 * Configure: INTERNAL_JOB_SECRET in the app env, then call
 *   curl -fsS -X POST -H "Authorization: Bearer $SECRET" https://<host>/api/internal/jobs/run
 * every few minutes. Without the secret the endpoint answers 503 and never runs.
 */

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) {
    return false;
  }
  return timingSafeEqual(left, right);
}

function authorised(request: Request): boolean {
  const secret = process.env.INTERNAL_JOB_SECRET;
  if (!secret) {
    return false;
  }
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return token.length > 0 && safeEqual(token, secret);
}

export async function POST(request: Request) {
  if (!process.env.INTERNAL_JOB_SECRET) {
    return NextResponse.json(
      { error: "Job runner is not configured (INTERNAL_JOB_SECRET is missing)." },
      { status: 503 },
    );
  }
  if (!authorised(request)) {
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  }
  const summary = await runDueJobs({ workerId: `http-${Date.now()}` });
  return NextResponse.json(summary, { headers: { "cache-control": "no-store" } });
}
