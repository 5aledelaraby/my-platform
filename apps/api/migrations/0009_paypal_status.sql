-- What PayPal last said about an order's payment (ADR 0026), so a payment PayPal holds ("PENDING") is followed until it
-- is taken, declined or refunded. paypal_status: NULL (nothing known yet), PENDING, COMPLETED, DECLINED, ABANDONED (the
-- customer never finished paying), PARTIALLY_REFUNDED, REFUNDED or REVERSED (src/payments.ts). paypal_checked_at: when
-- the hourly check last looked at it. It only adds two empty columns: no order changes, and the code before it keeps
-- working. One statement per line, to paste into the D1 console of both databases (vicuna-db and vicuna-db-staging)
-- BEFORE the code that uses them goes out.
ALTER TABLE orders ADD COLUMN paypal_status TEXT;
ALTER TABLE orders ADD COLUMN paypal_checked_at TEXT;
