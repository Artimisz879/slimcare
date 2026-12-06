import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-6 py-12">
      <div className="card p-7 text-center">
        <p className="text-xs font-semibold tracking-[0.18em] text-brand-700 uppercase">
          404
        </p>
        <h1 className="mt-2 text-lg font-semibold text-slate-900">
          We could not find that page
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          The link may have expired, or the page belongs to a clinic you are not
          signed in to.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link href="/portal" className="btn-primary">
            My journal
          </Link>
          <Link href="/login" className="btn-secondary">
            Clinic sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
