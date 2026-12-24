// Delivery and returns as the belts' structured data states them, the same on a belt's own page and on the pages that
// list belts. Standard delivery only: Google needs a delivery time for every rate, and the express date is agreed with
// each customer (owner, 2026-11-10), so express has no fixed time to state.
import { PIASTERS_PER_EGP, SHIPPING } from "@platform/commerce";
import { site } from "../site.ts";

export const offerTerms = {
  shipping: [{ rate: SHIPPING.standard / PIASTERS_PER_EGP, country: "EG", handlingDays: site.handlingDays, transitDays: site.transitDays }],
  returnPolicy: { country: "EG", days: site.returnDays, freeReturn: true },
};
