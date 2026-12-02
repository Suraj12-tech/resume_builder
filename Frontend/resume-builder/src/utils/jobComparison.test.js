import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCombinedSkillGaps,
  compareJobs,
  getComparisonLimitations,
  getJobComparisonRanking,
  isAvailableJobAnalysis,
  isSameComparisonGroup,
} from "./jobComparison.js";
import { createJobComparisonPdf } from "./jobComparisonReport.js";

const job = (id, eligibilityStatus, overallScore, overrides = {}) => ({
  id,
  companyName: `Company ${id}`,
  jobTitle: `Role ${id}`,
  resumeId: "resume-1",
  resumeContentFingerprint: "fingerprint-1",
  analyzerSchemaVersion: "3",
  eligibilityStatus,
  overallScore,
  createdAt: "2026-01-01T00:00:00Z",
  analysis: { sections: { technicalSkills: { score: 50, matched: [], partial: [], missing: [] } } },
  ...overrides,
});

test("ranks confirmed eligibility before potential and insufficient, then sorts by score", () => {
  const ranked = getJobComparisonRanking([
    job("not-eligible", "Not eligible based on stated requirements", 99),
    job("eligible-low", "Eligible based on stated requirements", 60),
    job("eligible-high", "Eligible based on stated requirements", 80),
    job("unknown", "Insufficient information", 95),
    job("potential", "Potentially eligible — confirmation required", 40),
  ]);
  assert.deepEqual(ranked.map((record) => record.id), [
    "eligible-high", "eligible-low", "potential", "unknown", "not-eligible",
  ]);
  assert.match(ranked.at(-1).rankingReason, /eligibility mismatch/);
});

test("keeps historical confirmed eligibility gaps separate from uncertain legacy reports", () => {
  const ranked = getJobComparisonRanking([
    job("legacy-gap", "Mandatory requirement gap identified", 99),
    job("legacy-review", "Review required — evidence is incomplete", 80),
  ]);
  assert.deepEqual(ranked.map((record) => record.id), ["legacy-review", "legacy-gap"]);
});

test("ranks two and five entries without turning unavailable scores into zero", () => {
  const two = [job("one", "Eligible based on stated requirements", null), job("two", "Eligible based on stated requirements", 40)];
  assert.deepEqual(getJobComparisonRanking(two).map((record) => record.id), ["two", "one"]);
  const five = Array.from({ length: 5 }, (_, index) =>
    job(String(index), "Eligible based on stated requirements", index)
  );
  assert.equal(getJobComparisonRanking(five).length, 5);
  assert.equal(compareJobs([job("n/a", "Insufficient information", null)]).rankedJobs[0].overallScore, null);
});

test("combines common, job-specific, required, preferred, and alias-normalized skills", () => {
  const records = [
    job("a", "Eligible based on stated requirements", 70, {
      analysis: {
        sections: { technicalSkills: {
          matched: [{ name: "JavaScript" }],
          partial: [{ name: "Docker" }],
          missing: [
            { name: "JS", classification: "required" },
            { name: "React", classification: "preferred" },
          ],
        } },
        recommendations: [{ skillName: "JavaScript", practicalTask: "Build a project" }],
      },
    }),
    job("b", "Eligible based on stated requirements", 65, {
      analysis: {
        sections: { technicalSkills: {
          matched: [{ name: "JS" }],
          partial: [],
          missing: [
            { name: "JavaScript", classification: "required" },
            { name: "Kubernetes", classification: "required" },
          ],
        } },
      },
    }),
  ];
  const gaps = buildCombinedSkillGaps(records);
  assert.equal(gaps.commonMissingSkills[0].skill, "JS");
  assert.equal(gaps.commonMissingSkills[0].requiredCount, 2);
  assert.equal(gaps.jobSpecificMissingSkills[0].skill, "Kubernetes");
  assert.equal(gaps.recommendations[0].priority, "High");
  assert.equal(gaps.prioritySkills.find((item) => item.skill === "React").requiredCount, 0);
  assert.equal(gaps.crossJobStrengths[0].skill, "JavaScript");
});

test("reports different resume and analyzer versions as comparison limitations", () => {
  const first = job("a", "Insufficient information", 30);
  const second = job("b", "Insufficient information", 20, { resumeContentFingerprint: "fingerprint-2" });
  assert.match(getComparisonLimitations([first, second])[0], /resume-content versions/);
  second.analyzerSchemaVersion = "2";
  assert.equal(getComparisonLimitations([first, second]).length, 2);
  second.resumeId = "resume-2";
  assert.match(getComparisonLimitations([first, second])[0], /different resumes/);
});

test("keeps the default selection group version-consistent and rejects unavailable history records", () => {
  const first = job("a", "Insufficient information", 30);
  assert.equal(isSameComparisonGroup(first, job("b", "Eligible based on stated requirements", 40)), true);
  assert.equal(isSameComparisonGroup(first, {
    ...job("c", "Eligible based on stated requirements", 40),
    resumeContentFingerprint: "different",
  }), false);
  assert.equal(isSameComparisonGroup(first, {
    ...job("d", "Eligible based on stated requirements", 40),
    analyzerSchemaVersion: "2",
  }), false);
  assert.equal(isAvailableJobAnalysis(first), true);
  assert.equal(isAvailableJobAnalysis({ id: "deleted" }), false);
  assert.equal(isAvailableJobAnalysis(null), false);
});

test("generates a downloadable comparison PDF without requiring an analysis call", () => {
  const records = [
    job("a", "Eligible based on stated requirements", 72),
    job("b", "Potentially eligible — confirmation required", null),
  ];
  const pdf = createJobComparisonPdf(records);
  const output = pdf.output("arraybuffer");
  assert.ok(output.byteLength > 1000);
  assert.equal(pdf.internal.getNumberOfPages() >= 1, true);
});
