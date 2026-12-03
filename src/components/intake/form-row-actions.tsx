"use client";

import Link from "next/link";
import {
  disableIntakeFormAction,
  duplicateIntakeFormAction,
  setDefaultIntakeFormAction,
} from "@/modules/intake/builder-actions";

export function FormRowActions({
  clinicSlug,
  formId,
  canManage,
  canPreview,
  canDisable,
  canMakeDefault,
}: {
  clinicSlug: string;
  formId: string;
  canManage: boolean;
  canPreview: boolean;
  canDisable: boolean;
  canMakeDefault: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href={`/c/${clinicSlug}/forms/${formId}`}
        className="btn-secondary !px-3 !py-2 text-xs"
      >
        {canManage ? "Edit builder" : "View"}
      </Link>

      {canPreview ? (
        <Link
          href={`/c/${clinicSlug}/forms/${formId}/preview`}
          className="btn-secondary !px-3 !py-2 text-xs"
        >
          Preview
        </Link>
      ) : null}

      {canManage ? (
        <form action={duplicateIntakeFormAction}>
          <input type="hidden" name="clinicSlug" value={clinicSlug} />
          <input type="hidden" name="formId" value={formId} />
          <button type="submit" className="btn-secondary !px-3 !py-2 text-xs">
            Duplicate
          </button>
        </form>
      ) : null}

      {canManage && canMakeDefault ? (
        <form action={setDefaultIntakeFormAction}>
          <input type="hidden" name="clinicSlug" value={clinicSlug} />
          <input type="hidden" name="formId" value={formId} />
          <button type="submit" className="btn-secondary !px-3 !py-2 text-xs">
            Use for registration
          </button>
        </form>
      ) : null}

      {canManage && canDisable ? (
        <form
          action={disableIntakeFormAction}
          onSubmit={(event) => {
            if (
              !window.confirm(
                "Disable this form? Public registration using this form will show an unavailable state. Published versions and existing submissions are kept.",
              )
            ) {
              event.preventDefault();
            }
          }}
        >
          <input type="hidden" name="clinicSlug" value={clinicSlug} />
          <input type="hidden" name="formId" value={formId} />
          <button
            type="submit"
            className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50"
          >
            Disable
          </button>
        </form>
      ) : null}
    </div>
  );
}
