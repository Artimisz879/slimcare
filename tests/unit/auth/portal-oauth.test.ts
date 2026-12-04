import { describe, expect, it } from "vitest";
import {
  openOAuthState,
  openRegistrationClaim,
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
