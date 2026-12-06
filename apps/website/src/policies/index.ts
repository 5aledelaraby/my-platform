// The store's policy pages: English (owner, 2026-10-20), and shipping and returns in Arabic too (2026-12-06, ADR 0023).
import { cookiesEn } from "./cookies.ts";
import { privacyEn } from "./privacy.ts";
import { returnsAr, returnsEn } from "./returns.ts";
import { shippingAr, shippingEn } from "./shipping.ts";
import { termsEn } from "./terms.ts";
import type { PolicyDoc, PolicyId } from "./shared.ts";
import type { Lang } from "../site.ts";

export { ARABIC_POLICIES, POLICY_IDS, formatPolicyDate, policyPath } from "./shared.ts";
export type { PolicyDoc, PolicyId } from "./shared.ts";

const DOCS: Record<PolicyId, PolicyDoc> = {
  shipping: shippingEn,
  returns: returnsEn,
  terms: termsEn,
  privacy: privacyEn,
  cookies: cookiesEn,
};

const DOCS_AR: Partial<Record<PolicyId, PolicyDoc>> = { shipping: shippingAr, returns: returnsAr };

/** The page in that language when it has one (shipping and returns in Arabic), else the English page. */
export function getPolicy(id: PolicyId, lang: Lang = "en"): PolicyDoc {
  return (lang === "ar" ? DOCS_AR[id] : undefined) ?? DOCS[id];
}
