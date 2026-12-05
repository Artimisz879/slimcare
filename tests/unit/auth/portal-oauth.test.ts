import { describe, expect, it } from "vitest";
import {
  openClinicChoice,
  openOAuthState,
  openRegistrationClaim,
  sealClinicChoice,
  sealOAuthState,
  sealRegistrationClaim,
} from "@/modules/authentication/portal-oauth";

describe("oauth state cookie", () => {
  it("round-trips mode, nonce and PKCE verifier", async () => {
    const sealed = await sealOAuthState({
      state: "state-1",
      nonce: "nonce-1",
      verifier: "verifier-1",
      mode: "register",
      patientId: "p-1",
      clinicId: "c-1",
    });
    const opened = await openOAuthState(sealed);
    expect(opened).toMatchObject({
      state: "state-1",
      nonce: "nonce-1",
      verifier: "verifier-1",
      mode: "register",
      patientId: "p-1",
      clinicId: "c-1",
    });
  });

  it("rejects a tampered or foreign cookie", async () => {
    const sealed = await sealOAuthState({
      state: "s",
      nonce: "n",
      verifier: "v",
      mode: "signin",
    });
    expect(await openOAuthState(sealed.slice(0, -4) + "AAAA")).toBeNull();
    expect(await openOAuthState(undefined)).toBeNull();
    expect(await openOAuthState("not-a-jwt")).toBeNull();
  });

  it("never exposes the verifier to the browser unencrypted", async () => {
    const sealed = await sealOAuthState({
      state: "state-1",
      nonce: "nonce-1",
      verifier: "super-secret-verifier",
      mode: "signin",
    });
    expect(sealed).not.toContain("super-secret-verifier");
    // JWE: five dot-separated parts, encrypted payload.
    expect(sealed.split(".")).toHaveLength(5);
  });
});

describe("registration claim cookie", () => {
  it("round-trips clinic and patient", async () => {
    const sealed = await sealRegistrationClaim({ clinicId: "c-1", patientId: "p-1" });
    expect(await openRegistrationClaim(sealed)).toEqual({ clinicId: "c-1", patientId: "p-1" });
  });

  it("rejects garbage", async () => {
    expect(await openRegistrationClaim("nope")).toBeNull();
    expect(await openRegistrationClaim(undefined)).toBeNull();
  });
});

describe("clinic choice token", () => {
  it("round-trips the clinic list without patient data", async () => {
    const sealed = await sealClinicChoice({
      kind: "choose",
      clinics: [
        { id: "c-1", name: "Huda Clinic" },
        { id: "c-2", name: "Klinik B" },
      ],
    });
    const opened = await openClinicChoice(sealed);
    expect(opened).toEqual({
      kind: "choose",
      clinics: [
        { id: "c-1", name: "Huda Clinic" },
        { id: "c-2", name: "Klinik B" },
      ],
      pendingClinic: undefined,
    });
  });

  it("keeps the registration notice shape", async () => {
    const sealed = await sealClinicChoice({
      kind: "registered_elsewhere",
      clinics: [{ id: "c-1", name: "Huda Clinic" }],
      pendingClinic: { id: "c-2", name: "Klinik B" },
    });
    expect(await openClinicChoice(sealed)).toEqual({
      kind: "registered_elsewhere",
      clinics: [{ id: "c-1", name: "Huda Clinic" }],
      pendingClinic: { id: "c-2", name: "Klinik B" },
    });
  });

  it("rejects a missing or tampered token", async () => {
    expect(await openClinicChoice(undefined)).toBeNull();
    expect(await openClinicChoice("not-a-token")).toBeNull();
  });
});
