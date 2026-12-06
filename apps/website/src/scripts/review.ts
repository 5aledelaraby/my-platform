// The review form (components/ReviewPage.astro, ADR 0024): fills in the order number from the link the owner sends
// (?order=V-...), or takes a one-time review link (?invite=..., a customer who bought before the site: no order fields),
// sends the review to the order API and says what happened, in the page's language (the form's data-*).
const API = ((import.meta.env.PUBLIC_API_URL as string | undefined) ?? "/api/orders").replace(/\/orders\/?$/, "");
const ORDER_ID = /^[A-Za-z0-9-]{4,40}$/;
const INVITE = /^[a-f0-9]{24}$/;

const form = document.querySelector<HTMLFormElement>("[data-review-form]");
if (form) {
  const msg = form.querySelector<HTMLElement>("[data-review-msg]");
  const done = document.querySelector<HTMLElement>("[data-review-done]");
  const button = form.querySelector<HTMLButtonElement>("button[type=submit]");
  const field = <T extends Element>(name: string) => form.elements.namedItem(name) as T | null;
  const say = (text: string) => {
    if (msg) msg.textContent = text;
  };

  const params = new URLSearchParams(location.search);
  const order = params.get("order") ?? "";
  const orderInput = field<HTMLInputElement>("orderId");
  if (orderInput && ORDER_ID.test(order)) orderInput.value = order.toUpperCase();
  const invite = (params.get("invite") ?? "").toLowerCase();
  const inviteInput = field<HTMLInputElement>("invite");
  if (INVITE.test(invite) && inviteInput) {
    inviteInput.value = invite;
    for (const label of form.querySelectorAll<HTMLElement>("[data-order-field]")) {
      label.hidden = true;
      label.querySelector("input")?.removeAttribute("required");
    }
    const lead = document.querySelector<HTMLElement>("[data-review-lead]");
    if (lead?.dataset["leadInvite"]) lead.textContent = lead.dataset["leadInvite"];
  }
  const product = params.get("product") ?? "";
  const select = field<HTMLSelectElement>("productId");
  if (select && [...select.options].some((o) => o.value === product && product !== "")) select.value = product;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    say("");
    const data = new FormData(form);
    const value = (k: string) => String(data.get(k) ?? "");
    const byLink = value("invite") !== "";
    const body = {
      ...(byLink ? { invite: value("invite") } : { orderId: value("orderId").trim().toUpperCase(), phone: value("phone") }),
      productId: value("productId"),
      rating: Number(value("rating")),
      body: value("body"),
      name: value("name"),
      website: value("website"),
    };
    if (button) button.disabled = true;
    void fetch(`${API}/reviews`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(async (res) => {
        if (res.status === 201) {
          form.hidden = true;
          if (done) {
            done.hidden = false;
            done.focus();
          }
          return;
        }
        const reply = (await res.json().catch(() => ({}))) as { error?: string; errors?: Record<string, string> };
        if (res.status === 409) say(form.dataset["exists"] ?? "");
        else if (res.status === 429) say(form.dataset["busy"] ?? "");
        else if (reply.error === "order_not_found") say(form.dataset["notFound"] ?? "");
        else if (reply.error === "not_in_order") say(form.dataset["notInOrder"] ?? "");
        else if (reply.error === "invite_not_found" || reply.errors?.["invite"]) say(form.dataset["inviteNotFound"] ?? "");
        else if (reply.error === "not_in_invite") say(form.dataset["notInInvite"] ?? "");
        else if (reply.errors?.["phone"]) say(form.dataset["phoneBad"] ?? "");
        else if (reply.errors?.["orderId"]) say(form.dataset["notFound"] ?? "");
        else if (res.status === 422) say(form.dataset["invalid"] ?? "");
        else say(form.dataset["failed"] ?? "");
      })
      .catch(() => say(form.dataset["failed"] ?? ""))
      .finally(() => {
        if (button) button.disabled = false;
      });
  });
}
