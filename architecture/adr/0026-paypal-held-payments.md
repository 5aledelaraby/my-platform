# ADR 0026: Following PayPal payments until they are settled

Date: 2026-12-25. Status: accepted with the owner's merge of #85 (2026-12-24).

## Context

PayPal may answer a capture with "PENDING": an eCheck, a review, a setting on the account. Hours or days later it takes
the money or declines it. Until now the API told the owner once and stored nothing, so the order stayed "not paid"
forever unless he looked in PayPal himself. The same happened when the customer's page lost PayPal's answer. A payment
declined after a hold also blocked her from paying again.

## Decision

- Two ways to learn what became of a payment, each enough alone: PayPal's webhook (`POST /paypal/webhook`,
  `src/webhook.ts`) within seconds, and the hourly cron (`reconcilePayments`, `src/payments.ts`), which reads every
  unsettled PayPal order again, 15 a run on the live site and 5 on staging (Workers Free allows 50 outside requests).
- Neither trusts a message about a payment. The webhook's signature is checked with PayPal's
  `verify-webhook-signature`, on the exact bytes received, and then the payment itself is read from PayPal and must be
  this order's, in dollars, for the recorded amount. The one exception is a reversal (dispute), for which PayPal's
  payment has no status: there the verified message decides.
- `orders.paypal_status` (migration 0009) keeps the last state: PENDING, COMPLETED, DECLINED, ABANDONED,
  PARTIALLY_REFUNDED, REFUNDED, REVERSED. A payment only moves forward (`RANK`), in one conditional UPDATE. So repeated,
  late and out-of-order messages change nothing, no table of seen events is needed, and only the caller whose UPDATE
  changed the row sends the Telegram message.
- When PayPal's own records are behind its message, or PayPal or D1 fails, the webhook answers 503 and PayPal sends the
  message again (up to 25 times over 3 days).
- ABANDONED: three days after the order with no payment taken. The owner is told once.
- This code never captures, refunds or sends money, and never changes an order's status or its stock. An unpaid order
  still keeps its belts until the owner cancels it (ADR 0014); the messages now say so. Money that arrives for a
  cancelled order is recorded, and the owner is told to refund it or call the customer.
- Money that arrives through a PayPal order that is not the one recorded is reported to the owner, not recorded.

## Consequences

- Migration 0009 must be applied to both databases before this code is deployed. It only adds two empty columns, so it
  can be applied any time before.
- The webhook needs one step in PayPal's developer site and one variable in Cloudflare per site. Without them the
  webhook answers 503 and the hourly check does the work.
- A refund or a dispute on a paid order is noticed only by the webhook: the hourly check reads unsettled orders only.
