import { normalizeSkillName } from "./advancedJobAnalysis.js";

const asArray = (value) => (Array.isArray(value) ? value : []);
const text = (value) => (typeof value === "string" ? value.trim() : "");
const score = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);

const ELIGIBILITY_ORDER = {
  "Eligible based on stated requirements": 0,
  "Potentially eligible — confirmation required": 1,
  "Insufficient information": 2,
  "Not eligible based on stated requirements": 3,
};

const eligibilityRank = (status) => {
  if (/mandatory requirement gap identified/i.test(status || "")) return 3;
  return ELIGIBILITY_ORDER[status] ?? 2;
};

const compareScores = (left, right) => {
  const leftScore = score(left.overallScore);
  const rightScore = score(right.overallScore);
  if (leftScore === null && rightScore !== null) return 1;
  if (leftScore !== null && rightScore === null) return -1;
  return (rightScore ?? 0) - (leftScore ?? 0);
};

export const getJobComparisonRanking = (records) =>
  asArray(records)
    .map((record) => ({ ...record }))
    .sort((left, right) => {
      const eligibilityDifference =
        eligibilityRank(left.eligibilityStatus) -
        eligibilityRank(right.eligibilityStatus);
      return eligibilityDifference || compareScores(left, right) ||
        new Date(right.createdAt || 0).getTime() - new Date(left.createdAt || 0).getTime();
    })
    .map((record, index, ranked) => {
      const category = eligibilityRank(record.eligibilityStatus);
      const prior = ranked[index - 1];
      let reason;
      if (category === 3) {
        reason = "A confirmed stated eligibility mismatch places this job after jobs without a confirmed mismatch.";
      } else if (index === 0) {
        reason = "This job has the strongest eligibility standing; compatibility is used to break ties.";
      } else if (prior && category < eligibilityRank(prior.eligibilityStatus)) {
        reason = "Its eligibility status is more favorable than the jobs ranked below it.";
      } else if (score(record.overallScore) !== null) {
        reason = "Within this eligibility category, its validated compatibility score is higher.";
      } else {
        reason = "Eligibility is comparable, but no compatibility score is available to rank it higher.";
      }
      return { ...record, rank: index + 1, rankingReason: reason };
    });

const getSkills = (record, kind) => {
  const requirements = asArray(record.analysis?.sections?.technicalSkills?.[kind]);
  if (requirements.length) return requirements;
  const status = kind === "matched" ? "Matched"
    : kind === "partial" ? "Partial Match" : "Missing";
  return asArray(record.analysis?.requirements).filter((item) =>
    item.isTechnical && item.status === status
  );
};

const skillName = (item) => text(item.name || item.skillName);
const classificationOf = (item) => {
  const classification = text(item.classification);
  if (/preferred|nice|bonus|desired/i.test(classification)) return "preferred";
  if (/^(required|mandatory)$/i.test(classification)) return "required";
  return "unclassified";
};

export const isAvailableJobAnalysis = (record) =>
  Boolean(record?.id && record.analysis && typeof record.analysis === "object");

export const isSameComparisonGroup = (first, candidate) =>
  Boolean(first && candidate &&
    first.resumeId === candidate.resumeId &&
    (first.resumeContentFingerprint || "unknown") ===
      (candidate.resumeContentFingerprint || "unknown") &&
    (first.analyzerSchemaVersion || "unknown") ===
      (candidate.analyzerSchemaVersion || "unknown"));

export const buildCombinedSkillGaps = (records) => {
  const missing = new Map();
  const matched = new Map();
  const recommendations = new Map();

  asArray(records).forEach((record) => {
    const company = text(record.companyName) || text(record.jobTitle) || "Selected job";
    const jobId = record.id || `${company}:${record.createdAt || ""}`;
    getSkills(record, "missing").forEach((item) => {
      const name = skillName(item);
      const key = normalizeSkillName(name);
      if (!key) return;
      const group = missing.get(key) || {
        key,
        skill: name,
        jobs: new Map(),
        requiredCount: 0,
        preferredCount: 0,
      };
      if (!group.jobs.has(jobId)) {
        const classification = classificationOf(item);
        group.jobs.set(jobId, { company, classification });
        if (classification === "required") group.requiredCount += 1;
        else group.preferredCount += 1;
      }
      missing.set(key, group);
    });
    getSkills(record, "matched").forEach((item) => {
      const name = skillName(item);
      const key = normalizeSkillName(name);
      if (!key) return;
      const group = matched.get(key) || { key, skill: name, jobs: new Map() };
      group.jobs.set(jobId, company);
      matched.set(key, group);
    });
    asArray(record.analysis?.recommendations).forEach((recommendation) => {
      const name = text(recommendation.skillName);
      const key = normalizeSkillName(name);
      const gap = missing.get(key);
      if (!key || !gap?.jobs.has(jobId)) return;
      const current = recommendations.get(key) || [];
      if (!current.some((item) => item.jobId === jobId)) {
        current.push({ ...recommendation, jobId, company });
      }
      recommendations.set(key, current);
    });
  });

  const missingSkills = [...missing.values()]
    .map((item) => ({
      ...item,
      companies: [...new Set([...item.jobs.values()].map((job) => job.company))],
      jobCount: item.jobs.size,
    }))
    .sort((left, right) =>
      right.requiredCount - left.requiredCount ||
      right.jobCount - left.jobCount ||
      right.preferredCount - left.preferredCount ||
      left.skill.localeCompare(right.skill)
    );

  return {
    commonMissingSkills: missingSkills.filter((item) => item.jobCount > 1),
    jobSpecificMissingSkills: missingSkills.filter((item) => item.jobCount === 1),
    prioritySkills: missingSkills,
    crossJobStrengths: [...matched.values()]
      .filter((item) => item.jobs.size > 1)
      .map((item) => ({
        skill: item.skill,
        jobCount: item.jobs.size,
        companies: [...new Set(item.jobs.values())],
      }))
      .sort((left, right) => right.jobCount - left.jobCount || left.skill.localeCompare(right.skill)),
    recommendations: missingSkills.map((item) => ({
      ...item,
      priority: item.requiredCount > 0 ? "High" : "Medium",
      details: recommendations.get(item.key) || [],
    })),
  };
};

export const getComparisonLimitations = (records) => {
  const list = asArray(records);
  if (list.length < 2) return [];
  const limitations = [];
  const resumeVersions = new Set(list.map((record) =>
    `${record.resumeId || ""}:${record.resumeContentFingerprint || "unknown"}`
  ));
  const schemas = new Set(list.map((record) => record.analyzerSchemaVersion || "unknown"));
  if (new Set(list.map((record) => record.resumeId)).size > 1) {
    limitations.push("These reports use different resumes, so candidate evidence is not directly comparable.");
  }
  if (resumeVersions.size > 1 && new Set(list.map((record) => record.resumeId)).size === 1) {
    limitations.push("These reports use different or unknown resume-content versions; scores may reflect changed candidate evidence.");
  }
  if (schemas.size > 1) {
    limitations.push("These reports use different or unknown analyzer schema versions; scoring and extracted requirements may differ.");
  } else if (schemas.has("unknown")) {
    limitations.push("Analyzer schema version is unavailable for these reports, so scoring-version consistency cannot be verified.");
  }
  if (list.some((record) => !record.resumeContentFingerprint)) {
    limitations.push("At least one report has no resume-content fingerprint, so identical resume versions cannot be verified.");
  }
  return limitations;
};

export const compareJobs = (records) => ({
  rankedJobs: getJobComparisonRanking(records),
  skillGaps: buildCombinedSkillGaps(records),
  limitations: getComparisonLimitations(records),
});
