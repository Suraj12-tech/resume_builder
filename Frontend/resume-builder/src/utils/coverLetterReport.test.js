import test from "node:test";
import assert from "node:assert/strict";
import { createCoverLetterPdf } from "./coverLetterReport.js";

test("creates a multipage cover letter PDF with the complete body", () => {
  const letter = {
    subject: "Application for Software Engineer",
    body: `${"A tailored paragraph using saved resume facts. ".repeat(700)}\n\nSincerely`,
    jobTitle: "Software Engineer",
    companyName: "Example Co",
  };
  const pdf = createCoverLetterPdf(letter);
  assert.ok(pdf.output("arraybuffer").byteLength > 1000);
  assert.ok(pdf.internal.getNumberOfPages() > 1);
});
