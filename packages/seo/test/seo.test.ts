import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  articleJsonLd,
  buildSitemapXml,
  canonicalUrl,
  faqPageJsonLd,
  organizationJsonLd,
  parseDeployEnvironment,
  productGroupJsonLd,
  productJsonLd,
  productListJsonLd,
  robotsDirective,
  serializeJsonLd,
  serviceJsonLd,
  storeJsonLd,
  EVERY_DAY,
  videoJsonLd,
  websiteJsonLd,
  withoutListed,
} from "../src/index.ts";

describe("robotsDirective", () => {
  it("indexes production only", () => {
    assert.equal(robotsDirective("production"), "index,follow");
    assert.equal(robotsDirective("staging"), "noindex,nofollow");
    assert.equal(robotsDirective("preview"), "noindex,nofollow");
  });

  it("keeps a noindex page out of search but lets crawlers follow its links, on production only", () => {
    const cases = [
      ["production", true, "noindex,follow"],
      ["production", false, "index,follow"],
      ["staging", true, "noindex,nofollow"],
      ["staging", false, "noindex,nofollow"],
      ["preview", true, "noindex,nofollow"],
    ] as const;
    for (const [env, noindex, want] of cases) assert.equal(robotsDirective(env, { noindex }), want, `${env} noindex=${noindex}`);
  });
});

describe("parseDeployEnvironment", () => {
  it("accepts the three known environments", () => {
    assert.equal(parseDeployEnvironment("production"), "production");
    assert.equal(parseDeployEnvironment("staging"), "staging");
    assert.equal(parseDeployEnvironment("preview"), "preview");
  });

  it("never guesses: missing, empty or misspelt values throw", () => {
    for (const value of [undefined, "", "Production", "prod", " staging", null, 1]) {
      assert.throws(() => parseDeployEnvironment(value), /DEPLOY_ENV must be one of/, String(value));
    }
  });
});

describe("canonicalUrl", () => {
  const site = "https://vicuna-eg.com";
  it("normalizes slashes and strips query and hash", () => {
    assert.equal(canonicalUrl(site, "/lace?utm_source=x#top"), "https://vicuna-eg.com/lace/");
    assert.equal(canonicalUrl(site, "lace/"), "https://vicuna-eg.com/lace/");
    assert.equal(canonicalUrl(site, "/"), "https://vicuna-eg.com/");
  });
  it("does not add a trailing slash to file paths", () => {
    assert.equal(canonicalUrl(site, "/sitemap.xml"), "https://vicuna-eg.com/sitemap.xml");
  });
  it("ignores any path on the site URL itself", () => {
    assert.equal(canonicalUrl("https://vicuna-eg.com/ignored", "/a"), "https://vicuna-eg.com/a/");
  });
});

describe("buildSitemapXml", () => {
  it("escapes XML-special characters", () => {
    const xml = buildSitemapXml([{ loc: "https://x.com/a?b=1&c=2", lastmod: "2026-10-01" }]);
    assert.match(xml, /<loc>https:\/\/x\.com\/a\?b=1&amp;c=2<\/loc>/);
    assert.match(xml, /<lastmod>2026-10-01<\/lastmod>/);
  });

  it("lists each page's photos (once each) on the page's own line, with the image namespace only when needed", () => {
    const xml = buildSitemapXml([
      { loc: "https://x.com/p/", lastmod: "2026-10-01", images: ["https://x.com/a.webp", "https://x.com/b.webp", "https://x.com/a.webp"] },
      { loc: "https://x.com/q/" },
    ]);
    assert.match(xml, /xmlns:image="http:\/\/www\.google\.com\/schemas\/sitemap-image\/1\.1"/);
    const line = xml.split("\n").find((l) => l.includes("https://x.com/p/")) ?? "";
    assert.equal(line, "  <url><loc>https://x.com/p/</loc><lastmod>2026-10-01</lastmod><image:image><image:loc>https://x.com/a.webp</image:loc></image:image><image:image><image:loc>https://x.com/b.webp</image:loc></image:image></url>");
    assert.doesNotMatch(buildSitemapXml([{ loc: "https://x.com/q/" }]), /xmlns:image/);
  });
});

describe("videoJsonLd and serviceJsonLd", () => {
  it("describes a short film with its poster, file, date and length", () => {
    const v = videoJsonLd({ name: "Belt film", description: "d", thumbnailUrl: "https://x.com/f.webp", contentUrl: "https://x.com/f.mp4", uploadDate: "2026-10-20", seconds: 5.03 });
    assert.equal(v["@type"], "VideoObject");
    assert.deepEqual(v["thumbnailUrl"], ["https://x.com/f.webp"]);
    assert.equal(v["duration"], "PT5S");
    assert.equal(v["uploadDate"], "2026-10-20");
  });
  it("describes an in-person service with its provider and cities, and no price", () => {
    const s = serviceJsonLd({ name: "n", description: "d", url: "https://x.com/s/", serviceType: "t", provider: { name: "Vicuna", url: "https://x.com/" }, areaServed: ["Cairo", "Giza"] });
    assert.equal(s["@type"], "Service");
    assert.deepEqual(s["areaServed"], [{ "@type": "City", name: "Cairo" }, { "@type": "City", name: "Giza" }]);
    assert.equal((s["provider"] as Record<string, unknown>)["name"], "Vicuna");
    assert.equal(s["offers"], undefined);
    assert.equal(serviceJsonLd({ name: "n", description: "d", url: "u", serviceType: "t", provider: { name: "V", url: "u" } })["areaServed"], undefined);
  });
});

describe("productJsonLd", () => {
  const base = {
    name: "Belt",
    description: "d",
    url: "https://vicuna-eg.com/p/",
    images: ["https://vicuna-eg.com/i.jpg"],
    sku: "lace-white",
    brand: "Vicuna",
    price: 300,
    currency: "EGP",
    inStock: true,
  };
  it("builds a valid offer and never includes ratings", () => {
    const data = productJsonLd(base);
    const offers = data["offers"] as Record<string, unknown>;
    assert.equal(offers["price"], "300.00");
    assert.equal(offers["priceCurrency"], "EGP");
    assert.equal(offers["availability"], "https://schema.org/InStock");
    assert.equal("aggregateRating" in data, false);
    assert.equal("review" in data, false);
    assert.equal("shippingDetails" in offers, false, "nothing added when not given");
    assert.equal("hasMerchantReturnPolicy" in offers, false);
  });

  it("states OutOfStock for a sold-out product", () => {
    const offers = productJsonLd({ ...base, inStock: false })["offers"] as Record<string, unknown>;
    assert.equal(offers["availability"], "https://schema.org/OutOfStock");
  });

  it("adds shipping rates, their delivery time (required by Google) and the return policy only from the values given", () => {
    const offers = productJsonLd({
      ...base,
      shipping: [{ rate: 80, country: "EG", handlingDays: [0, 1], transitDays: [1, 2] }],
      returnPolicy: { country: "EG", days: 14, freeReturn: true },
    })["offers"] as Record<string, unknown>;
    const q = (minValue: number, maxValue: number) => ({ "@type": "QuantitativeValue", minValue, maxValue, unitCode: "DAY" });
    assert.deepEqual(offers["shippingDetails"], [
      {
        "@type": "OfferShippingDetails",
        shippingRate: { "@type": "MonetaryAmount", value: "80.00", currency: "EGP" },
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "EG" },
        deliveryTime: { "@type": "ShippingDeliveryTime", handlingTime: q(0, 1), transitTime: q(1, 2) },
      },
    ]);
    assert.deepEqual(offers["hasMerchantReturnPolicy"], {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "EG",
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: 14,
      returnFees: "https://schema.org/FreeReturn",
    });
  });
});

describe("productListJsonLd / withoutListed", () => {
  const p = (id: string, price: number) => ({ name: id, description: `Belt ${id}`, url: `https://vicuna-eg.com/c/${id}/`, image: `https://vicuna-eg.com/i/${id}.webp`, brand: "Vicuna", price, currency: "EGP" });
  const list = productListJsonLd([p("a", 200), p("b", 120), p("c", 700)]);

  it("lists every product in page order, each a Product with an in-stock offer, and no ratings", () => {
    const els = list["itemListElement"] as Array<Record<string, unknown>>;
    assert.equal(list["@type"], "ItemList");
    assert.deepEqual(els.map((e) => e["position"]), [1, 2, 3]);
    assert.deepEqual(els[1], {
      "@type": "ListItem",
      position: 2,
      item: {
        "@type": "Product",
        name: "b",
        description: "Belt b",
        url: "https://vicuna-eg.com/c/b/",
        image: ["https://vicuna-eg.com/i/b.webp"],
        brand: { "@type": "Brand", name: "Vicuna" },
        offers: { "@type": "Offer", url: "https://vicuna-eg.com/c/b/", price: "120.00", priceCurrency: "EGP", availability: "https://schema.org/InStock" },
      },
    });
    assert.doesNotMatch(JSON.stringify(list), /aggregateRating|review/);
  });

  it("says how every product is delivered and returned when the page gives it", () => {
    const terms = { shipping: [{ rate: 80, country: "EG", handlingDays: [0, 1] as const, transitDays: [1, 2] as const }], returnPolicy: { country: "EG", days: 14, freeReturn: true } };
    const els = productListJsonLd([p("a", 200), p("b", 120)], terms)["itemListElement"] as Array<{ item: { offers: Record<string, unknown> } }>;
    for (const { item } of els) {
      const [ship] = item.offers["shippingDetails"] as Array<Record<string, unknown>>;
      assert.deepEqual(ship?.["shippingRate"], { "@type": "MonetaryAmount", value: "80.00", currency: "EGP" });
      assert.equal((item.offers["hasMerchantReturnPolicy"] as Record<string, unknown>)["merchantReturnDays"], 14);
    }
  });

  it("drops the products asked for and numbers the rest again; other data passes unchanged", () => {
    const cases: Array<[string[], string[]]> = [
      [[], ["a", "b", "c"]],
      [["b"], ["a", "c"]],
      [["a", "c"], ["b"]],
      [["a", "b", "c"], []],
    ];
    for (const [drop, keep] of cases) {
      const out = withoutListed(list, (url) => drop.some((id) => url.endsWith(`/${id}/`)));
      const els = out["itemListElement"] as Array<{ position: number; item: { name: string } }>;
      assert.deepEqual(els.map((e) => e.item.name), keep, drop.join(","));
      assert.deepEqual(els.map((e) => e.position), keep.map((_, i) => i + 1));
    }
    const crumbs = { "@type": "BreadcrumbList", itemListElement: [] };
    assert.equal(withoutListed(crumbs, () => true), crumbs);
  });
});

describe("productJsonLd: product details", () => {
  const base = { name: "Belt", description: "d", url: "https://vicuna-eg.com/p/", images: ["i"], sku: "s", brand: "Vicuna", price: 200, currency: "EGP", inStock: true };
  it("adds colour, material, condition, measurements and the variant group only when given", () => {
    const plain = productJsonLd(base);
    for (const k of ["color", "material", "additionalProperty", "inProductGroupWithID"]) assert.equal(k in plain, false, k);
    assert.equal("itemCondition" in (plain["offers"] as Record<string, unknown>), false);
    const data = productJsonLd({
      ...base,
      color: "White",
      material: "Vegan leather",
      isNew: true,
      groupId: "wide-tie",
      measurements: [{ name: "Width", value: 14, unitCode: "CMT" }],
    });
    assert.equal(data["color"], "White");
    assert.equal(data["material"], "Vegan leather");
    assert.equal(data["inProductGroupWithID"], "wide-tie");
    assert.deepEqual(data["additionalProperty"], [{ "@type": "PropertyValue", name: "Width", value: 14, unitCode: "CMT" }]);
    assert.equal((data["offers"] as Record<string, unknown>)["itemCondition"], "https://schema.org/NewCondition");
  });

  it("adds the warranty to the offer only when given", () => {
    assert.equal("warranty" in (productJsonLd(base)["offers"] as Record<string, unknown>), false);
    const offers = productJsonLd({ ...base, warrantyMonths: 12 })["offers"] as Record<string, unknown>;
    assert.deepEqual(offers["warranty"], { "@type": "WarrantyPromise", durationOfWarranty: { "@type": "QuantitativeValue", value: 12, unitCode: "MON" } });
  });

  it("adds the MPN and the GTIN only when given", () => {
    const plain = productJsonLd(base);
    assert.equal("mpn" in plain || "gtin" in plain, false);
    const data = productJsonLd({ ...base, mpn: "VCN-S", gtin: "6221234567890" });
    assert.equal(data["mpn"], "VCN-S");
    assert.equal(data["gtin"], "6221234567890");
  });

  it("adds the audience and the category only when given", () => {
    assert.equal("audience" in productJsonLd(base), false);
    const data = productJsonLd({ ...base, audience: { gender: "female", adult: true }, category: "Clothing & Accessories > Accessories > Belts" });
    assert.deepEqual(data["audience"], { "@type": "PeopleAudience", suggestedGender: "female", suggestedAge: { "@type": "QuantitativeValue", minValue: 13, unitCode: "ANN" } });
    assert.equal(data["category"], "Clothing & Accessories > Accessories > Belts");
  });
});

describe("faqPageJsonLd", () => {
  it("lists each question with its answer", () => {
    assert.deepEqual(faqPageJsonLd([{ question: "Q?", answer: "A." }], "https://vicuna-eg.com/faq/"), {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      url: "https://vicuna-eg.com/faq/",
      mainEntity: [{ "@type": "Question", name: "Q?", acceptedAnswer: { "@type": "Answer", text: "A." } }],
    });
  });
});

describe("storeJsonLd", () => {
  const address = { streetAddress: "21 Abbas El Akkad street", addressLocality: "Nasr City", addressCountry: "EG" };
  it("gives the shop's address and its regular hours, every day as one entry", () => {
    const data = storeJsonLd({
      type: "ClothingStore",
      name: "Vicuna",
      url: "https://vicuna-eg.com/cairo/",
      telephone: "+201221988192",
      address,
      hours: [{ days: EVERY_DAY, opens: "09:00", closes: "22:00" }],
      parent: { name: "Vicuna", url: "https://vicuna-eg.com/" },
    });
    assert.equal(data["@type"], "ClothingStore");
    assert.deepEqual(data["address"], { "@type": "PostalAddress", ...address });
    assert.deepEqual(data["openingHoursSpecification"], [
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], opens: "09:00", closes: "22:00" },
    ]);
    assert.deepEqual(data["parentOrganization"], { "@type": "Organization", name: "Vicuna", url: "https://vicuna-eg.com/" });
    assert.equal("aggregateRating" in data, false);
  });
  it("refuses hours that are not 24-hour HH:MM, or no day", () => {
    assert.throws(() => storeJsonLd({ name: "V", url: "u", address, hours: [{ days: EVERY_DAY, opens: "9 am", closes: "22:00" }] }));
    assert.throws(() => storeJsonLd({ name: "V", url: "u", address, hours: [{ days: EVERY_DAY, opens: "09:00", closes: "24:00" }] }));
    assert.throws(() => storeJsonLd({ name: "V", url: "u", address, hours: [{ days: [], opens: "09:00", closes: "22:00" }] }));
    assert.equal(storeJsonLd({ name: "V", url: "u", address, hours: [] })["@type"], "Store");
  });
});

describe("organizationJsonLd", () => {
  it("adds the description and the countries served when given", () => {
    const data = organizationJsonLd({ name: "Vicuna", url: "https://vicuna-eg.com", logo: "l", description: "A waist belt brand.", areaServed: ["EG"] });
    assert.equal(data["description"], "A waist belt brand.");
    assert.deepEqual(data["areaServed"], [{ "@type": "Country", name: "EG" }]);
    assert.equal("description" in organizationJsonLd({ name: "V", url: "u", logo: "l" }), false);
    const withPolicy = organizationJsonLd({ name: "V", url: "u", logo: "l", returnPolicy: { country: "EG", days: 14, freeReturn: true } });
    assert.equal((withPolicy["hasMerchantReturnPolicy"] as Record<string, unknown>)["merchantReturnDays"], 14);
    assert.equal("hasMerchantReturnPolicy" in organizationJsonLd({ name: "V", url: "u", logo: "l" }), false);
  });
  it("includes the legal name and address when given, and no sameAs unless given", () => {
    const data = organizationJsonLd({
      name: "فيكونا",
      legalName: "Vicuna for General Trading & Designs",
      url: "https://vicuna-eg.com",
      logo: "https://vicuna-eg.com/brand/vicuna-logo.png",
      address: { streetAddress: "21 Abbas El Akkad street", addressLocality: "Nasr City", addressRegion: "Cairo", postalCode: "11371", addressCountry: "EG" },
    });
    assert.equal(data["legalName"], "Vicuna for General Trading & Designs");
    assert.deepEqual(data["address"], { "@type": "PostalAddress", streetAddress: "21 Abbas El Akkad street", addressLocality: "Nasr City", addressRegion: "Cairo", postalCode: "11371", addressCountry: "EG" });
    assert.equal("sameAs" in data, false);
  });
});

describe("serializeJsonLd", () => {
  it("cannot break out of a script tag", () => {
    const out = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    assert.equal(out.includes("</script>"), false);
    assert.equal(out.includes("<"), false);
    assert.deepEqual(JSON.parse(out), { name: "</script><script>alert(1)</script>" });
  });
});

describe("websiteJsonLd", () => {
  it("describes the site without a search action", () => {
    const data = websiteJsonLd({ name: "Vicuna", url: "https://vicuna-eg.com", language: "ar" });
    assert.equal(data["@type"], "WebSite");
    assert.equal(data["inLanguage"], "ar");
    assert.equal("potentialAction" in data, false);
  });
});

describe("articleJsonLd", () => {
  const base = {
    headline: "عنوان",
    description: "وصف",
    url: "https://vicuna-eg.com/blog/x/",
    images: ["https://vicuna-eg.com/img/a.webp"],
    datePublished: "2026-01-02",
    authorName: "فيكونا",
    publisherName: "فيكونا",
    publisherLogo: "https://vicuna-eg.com/brand/logo.svg",
  };

  it("defaults the author to a Person and dateModified to datePublished", () => {
    const ld = articleJsonLd(base);
    assert.deepEqual(ld["author"], { "@type": "Person", name: "فيكونا" });
    assert.equal(ld["dateModified"], "2026-01-02");
  });

  it("lets a brand be the author as an Organization", () => {
    const ld = articleJsonLd({ ...base, authorType: "Organization" });
    assert.deepEqual(ld["author"], { "@type": "Organization", name: "فيكونا" });
  });
});

describe("organizationJsonLd: online store and shipping policy", () => {
  it("is an Organization unless the type is given", () => {
    assert.equal(organizationJsonLd({ name: "V", url: "u", logo: "l" })["@type"], "Organization");
    assert.equal(organizationJsonLd({ name: "V", url: "u", logo: "l", type: "OnlineStore" })["@type"], "OnlineStore");
  });

  it("states the standard delivery as Google's ShippingService: the rate below the free threshold, free from it, with handling and transit days", () => {
    assert.equal("hasShippingService" in organizationJsonLd({ name: "V", url: "u", logo: "l" }), false, "nothing added when not given");
    const data = organizationJsonLd({
      name: "V",
      url: "u",
      logo: "l",
      type: "OnlineStore",
      shipping: { name: "Standard delivery", country: "EG", currency: "EGP", rate: 80, freeFrom: 1500, handlingDays: [0, 1], transitDays: [1, 2] },
    });
    const q = (minValue: number, maxValue: number) => ({ "@type": "QuantitativeValue", minValue, maxValue, unitCode: "DAY" });
    const condition = (orderValue: Record<string, number>, value: number) => ({
      "@type": "ShippingConditions",
      shippingDestination: { "@type": "DefinedRegion", addressCountry: "EG" },
      orderValue: { "@type": "MonetaryAmount", ...orderValue, currency: "EGP" },
      shippingRate: { "@type": "MonetaryAmount", value, currency: "EGP" },
      transitTime: { "@type": "ServicePeriod", duration: q(1, 2) },
    });
    assert.deepEqual(data["hasShippingService"], {
      "@type": "ShippingService",
      name: "Standard delivery",
      fulfillmentType: "https://schema.org/FulfillmentTypeDelivery",
      handlingTime: { "@type": "ServicePeriod", duration: q(0, 1) },
      shippingConditions: [condition({ minValue: 0, maxValue: 1499.99 }, 80), condition({ minValue: 1500 }, 0)],
    });
  });

  it("gives one condition for every order value when nothing is ever free", () => {
    const service = organizationJsonLd({
      name: "V", url: "u", logo: "l",
      shipping: { name: "S", country: "EG", currency: "EGP", rate: 80, handlingDays: [0, 1], transitDays: [1, 2] },
    })["hasShippingService"] as Record<string, unknown>;
    const conditions = service["shippingConditions"] as Record<string, unknown>[];
    assert.equal(conditions.length, 1);
    assert.deepEqual(conditions[0]!["orderValue"], { "@type": "MonetaryAmount", minValue: 0, currency: "EGP" });
  });
});

describe("productGroupJsonLd", () => {
  const variant = {
    name: "Wide Tie Black",
    description: "Wide Tie Black: a wide belt.",
    url: "https://vicuna-eg.com/c/wide-tie-black/",
    images: ["https://vicuna-eg.com/i/wide-tie-black.webp"],
    sku: "wide-tie-black",
    brand: "Vicuna",
    price: 200,
    currency: "EGP",
    inStock: true,
    color: "Black",
    material: "Vegan leather",
    groupId: "wide-tie",
    audience: { gender: "female" as const, adult: true },
    category: "Clothing & Accessories > Accessories > Belts",
  };
  const group = productGroupJsonLd({
    name: "Wide Tie waist belt",
    description: "A wide belt with wide ties.",
    groupId: "wide-tie",
    brand: "Vicuna",
    variesBy: ["color"],
    material: "Vegan leather",
    audience: { gender: "female", adult: true },
    category: "Clothing & Accessories > Accessories > Belts",
    variant,
    otherVariantUrls: ["https://vicuna-eg.com/c/wide-tie-white/", "https://vicuna-eg.com/c/wide-tie-green/"],
  });

  it("is one ProductGroup with its id, what varies, and the shared brand, material, audience and category, and no url of its own", () => {
    assert.equal(group["@type"], "ProductGroup");
    assert.equal(group["productGroupID"], "wide-tie");
    assert.deepEqual(group["variesBy"], ["https://schema.org/color"]);
    assert.deepEqual(group["brand"], { "@type": "Brand", name: "Vicuna" });
    assert.equal(group["material"], "Vegan leather");
    assert.equal((group["audience"] as Record<string, unknown>)["suggestedGender"], "female");
    assert.equal(group["category"], "Clothing & Accessories > Accessories > Belts");
    assert.equal("url" in group, false, "multi-page sites: no url on the ProductGroup");
    assert.equal("aggregateRating" in group || "review" in group, false);
  });

  it("describes this page's variant in full, without what the group already states, then the other variants by address only", () => {
    const [own, ...others] = group["hasVariant"] as Record<string, unknown>[];
    assert.equal(own!["@type"], "Product");
    assert.equal(own!["sku"], "wide-tie-black");
    assert.equal(own!["color"], "Black");
    assert.equal((own!["offers"] as Record<string, unknown>)["url"], "https://vicuna-eg.com/c/wide-tie-black/");
    for (const k of ["@context", "brand", "material", "audience", "category", "inProductGroupWithID"]) assert.equal(k in own!, false, k);
    assert.deepEqual(others, [{ url: "https://vicuna-eg.com/c/wide-tie-white/" }, { url: "https://vicuna-eg.com/c/wide-tie-green/" }]);
  });

  it("adds the variant's pattern only when given", () => {
    const own = (g: Record<string, unknown>) => (g["hasVariant"] as Record<string, unknown>[])[0]!;
    assert.equal("pattern" in own(group), false);
    const croc = productGroupJsonLd({ name: "T", description: "d", groupId: "thin-tie", brand: "Vicuna", variesBy: ["color", "pattern"], variant: { ...variant, pattern: "Croc print" }, otherVariantUrls: [] });
    assert.equal(own(croc)["pattern"], "Croc print");
    assert.deepEqual(croc["variesBy"], ["https://schema.org/color", "https://schema.org/pattern"]);
  });
});
