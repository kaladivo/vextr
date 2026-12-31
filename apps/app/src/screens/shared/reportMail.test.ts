import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslate } from "@/i18n/translate";
import { mailLink, reportMail } from "./reportMail";

const t = createTranslate("en");
const PHOTO = `https://media.example/${"a1".repeat(32)}.bin`;

test("a mail about an offer has its words, the start of its text and where its photos are", () => {
  const { subject, body } = reportMail(t, "goods", { type: "offer", title: "Bike · Free", text: "x y ".repeat(300), photos: [PHOTO] });
  assert.equal(subject, "Report: forbidden goods");
  assert.match(body, /^What happened:\n\n\nOffer: Bike · Free\nx y /);
  assert.ok(body.endsWith(`\nPhotos: ${PHOTO}`));
  assert.ok(body.length < 700);
});

test("a key that somebody wrote never gets into the mail", () => {
  const keys = [`nsec1${"q".repeat(58)}`, `vextr1${"q".repeat(32)}`, `https://web.vextr.app/club#${"Aa0_-".repeat(30)}`];
  // One of them stands where the text is cut.
  const text = `${"word ".repeat(95)}${keys.join(" ")}`;
  for (const type of ["offer", "message"] as const) {
    const { body } = reportMail(t, "scam", { type, title: keys[0] ?? "", text, photos: [] });
    assert.doesNotMatch(body, /q{10}|Aa0_-/);
  }
});

test("an emoji where the text is cut does not break the link", () => {
  const mail = reportMail(t, "scam", { type: "message", text: `x${"😀".repeat(300)}`, photos: [] });
  assert.match(mailLink("info@vextr.app", mail), /%F0%9F%98%80$/);
});

test("a mail link keeps lines, letters and signs", () => {
  const link = new URL(mailLink("info@vextr.app", { subject: "Report: a&b", body: "Co se stalo?\nčtvrtek" }));
  assert.equal(link.pathname, "info@vextr.app");
  assert.deepEqual([...link.searchParams], [["subject", "Report: a&b"], ["body", "Co se stalo?\r\nčtvrtek"]]);
  assert.equal(mailLink("info@vextr.app"), "mailto:info@vextr.app");
});
