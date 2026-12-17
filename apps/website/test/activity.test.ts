// Visit and action notices (lib/activity.ts): what a posted body may contain, robots, devices, sources, the message.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ACTIVITY_STAGING_TAG, activityMessage, deviceOf, isRobot, parseActivity, sourceOf, visitSign } from "../src/lib/activity.ts";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const facts = { staging: false, city: "Cairo", country: "EG", network: "Telecom Egypt", device: "iPhone, Safari", time: "10:15:00" };

describe("parseActivity", () => {
  it("accepts a page view and an action, cleaned and cut to length", () => {
    assert.deepEqual(parseActivity({ t: "view", path: "/collections/vicuna-belts/", title: "Belts", first: true, src: "Google", sid: "ab12cd" }), {
      t: "view", path: "/collections/vicuna-belts/", title: "Belts", first: true, src: "Google", sid: "ab12cd",
    });
    const a = parseActivity({ t: "act", path: "/", title: "x", what: "ضغط على واتساب\n\u0000" + "z".repeat(500), sid: "a<b>" });
    assert.ok(a && a.t === "act");
    assert.equal(a.what.length, 140);
    assert.ok(!/[\u0000\n]/.test(a.what));
    assert.equal(a.sid, "ab");
  });
  it("refuses anything else", () => {
    for (const b of [null, "x", 3, {}, { t: "view", path: "no-slash" }, { t: "act", path: "/", what: "  " }, { t: "other", path: "/" }])
      assert.equal(parseActivity(b), null);
  });
});

describe("isRobot and deviceOf", () => {
  it("skips robots, keeps people", () => {
    for (const ua of ["", "Googlebot/2.1", "facebookexternalhit/1.1", "WhatsApp/2.23", "Mozilla/5.0 Chrome-Lighthouse", "curl/8.0", "Mozilla/5.0 (Linux; Android 6.0.1) Chrome/120 Mobile Safari/537.36 (compatible; Google-InspectionTool/1.0;)"]) assert.equal(isRobot(ua), true, ua);
    assert.equal(isRobot(IPHONE), false);
  });
  it("names the device and browser", () => {
    assert.equal(deviceOf(IPHONE), "iPhone, Safari");
    assert.equal(deviceOf("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36 [FBAN/EMA;FBAV/400]"), "Android, Facebook app");
    assert.equal(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36 Edg/130"), "Windows, Edge");
  });
});

describe("sourceOf", () => {
  it("reads ads from the landing address", () => {
    assert.match(sourceOf("?fbclid=abc&utm_campaign=lace", ""), /فيسبوك.*حملة: lace/);
    assert.match(sourceOf("?gclid=1", ""), /إعلان جوجل/);
    assert.match(sourceOf("?ttclid=1", ""), /تيك توك/);
    assert.match(sourceOf("?utm_source=ig", ""), /فيسبوك/);
    assert.match(sourceOf("?utm_source=fb_ads", ""), /فيسبوك/);
  });
  it("does not take a word that only contains ig or fb for Facebook", () => {
    assert.equal(sourceOf("?utm_source=whatsapp&utm_campaign=cart-link", ""), "واتساب (حملة: cart-link)", "a cart link sent in a chat");
    assert.equal(sourceOf("?utm_source=digital_newsletter", ""), "digital_newsletter");
    assert.equal(sourceOf("?utm_source=bigdeal", ""), "bigdeal");
  });
  it("reads the referring site, or says the visit was direct", () => {
    assert.equal(sourceOf("", "https://www.google.com/"), "بحث جوجل");
    assert.match(sourceOf("", "https://l.instagram.com/"), /إنستجرام/);
    assert.equal(sourceOf("", "https://example.org/x"), "لينك من example.org");
    assert.match(sourceOf("", ""), /^مباشر/);
    assert.match(sourceOf("", "not a url"), /^مباشر/);
  });
});

describe("activityMessage", () => {
  it("a visit's first page gives the full picture: where from, which page, device, rough place in Arabic, time", () => {
    const m = activityMessage({ t: "view", path: "/", title: "فيكونا", first: true, src: "بحث جوجل", sid: "ab12cd" }, facts);
    const lines = m.split("\n");
    assert.equal(lines[0], `${visitSign("ab12cd")} زائر جديد`);
    assert.equal(lines[1], "جاي من: بحث جوجل");
    assert.equal(lines[2], "فتح: فيكونا");
    assert.match(m, /📍 Cairo، مصر \(تقريبًا\) · Telecom Egypt/);
    assert.ok(!m.includes("ab12cd"), "no random visit code");
  });
  it("later pages and actions are one or two lines under the same sign, named by the page title; staging is marked", () => {
    const v = activityMessage({ t: "view", path: "/faq/", title: "الأسئلة الشائعة", first: false, src: "", sid: "ab12cd" }, facts);
    assert.equal(v, `${visitSign("ab12cd")} فتح: الأسئلة الشائعة`);
    const a = activityMessage({ t: "act", path: "/", title: "فيكونا", what: "ضغط على واتساب", sid: "ab12cd" }, { ...facts, staging: true });
    assert.deepEqual(a.split("\n"), [ACTIVITY_STAGING_TAG, `${visitSign("ab12cd")} ضغط على واتساب`, "في صفحة: فيكونا"]);
  });
  it("gives each visit a steady sign", () => {
    assert.equal(visitSign("ab12cd"), visitSign("ab12cd"));
    assert.equal(visitSign(""), "👤");
  });
});

describe("staging sends no notices (owner, 2026-12-18)", () => {
  it("treats every address but vicuna-eg.com as staging", async () => {
    const { isStagingHost } = await import("../src/worker.ts");
    assert.equal(isStagingHost("vicuna-eg.com"), false);
    assert.equal(isStagingHost("www.vicuna-eg.com"), false);
    assert.equal(isStagingHost("staging.vicuna-eg.com"), true);
    assert.equal(isStagingHost("localhost"), true);
  });
});
