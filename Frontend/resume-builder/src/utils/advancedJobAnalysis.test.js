import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeDetailedJobDescription,
  mergeJobAnalysisSection,
} from "./advancedJobAnalysis.js";
import { createJobAnalysisPdf } from "./jobAnalysisReport.js";

const makeAnalysis = (requirements = [], overrides = {}) => ({
  jobProfile: {
    title: "Software Engineer",
    roleType: "Software engineering",
    seniority: "Entry level",
    fresherEligibility: "Fresh graduates may apply",
    experienceRequirement: "No prior professional experience required",
    responsibilities: ["Build and test software"],
  },
  requirements,
  softSkills: [],
  educationRequirements: [],
  eligibilityRequirements: [],
  eligibilityConditions: [],
  technicalAnalysis: { explanation: "", importantGaps: [], improvementSuggestions: [] },
  experienceAnalysis: {
    requiredExperience: "None stated",
    candidateProfessionalExperience: "",
    internshipRelevance: [],
    transferableSkills: [],
    experienceGaps: [],
    fresherEligible: true,
    eligibilityExplanation: "",
    practicalExposureRecommendations: [],
  },
  projectAnalyses: [],
  portfolioProjects: [],
  educationAnalysis: {
    matchedRequirements: [],
    missingRequirements: [],
    mandatoryGaps: [],
    explanation: "",
  },
  recommendations: [],
  roadmap: {
    immediateImprovements: [],
    learningSequence: [],
    implementationTasks: [],
    existingProjectImprovements: [],
    portfolioProjects: [],
    estimatedPreparationDuration: "Estimate: 2 weeks",
    interviewTopics: [],
  },
  ...overrides,
});

const requirement = (name, classification = "required", category = "Programming language", extra = {}) => ({
  name,
  category,
  classification,
  exactRequirement: `${name} is requested by the role.`,
  resumeEvidence: "",
  matchExplanation: "Use documented resume evidence only.",
  improvementRecommendation: `Build an actual ${name} example.`,
  priority: classification === "required" ? "High" : "Medium",
  ...extra,
});

const analyze = (resume, requirements, overrides = {}, jd = "Required skills: Java") =>
  analyzeDetailedJobDescription(resume, jd, makeAnalysis(requirements, overrides), "Software Engineer");

test("keeps successful sections and verified evidence when a later section must be retried", () => {
  const requirements = mergeJobAnalysisSection({}, "REQUIREMENTS", {
    jobProfile: { title: "Software Engineer Intern" },
    requirements: [requirement("Java")],
  });
  const partial = mergeJobAnalysisSection(requirements, "SKILL_EVIDENCE", {
    skillEvidence: [{
      name: "Java",
      resumeEvidence: "Built a Java API.",
      matchExplanation: "The project explicitly names Java.",
    }],
  });
  assert.deepEqual(partial.completedSections, ["REQUIREMENTS", "SKILL_EVIDENCE"]);
  assert.equal(partial.requirements[0].resumeEvidence, "Built a Java API.");
  assert.equal(partial.requirements[0].matchExplanation, "The project explicitly names Java.");
});

test("tracks saved stage metadata without mixing it into analyzer section data", () => {
  const restored = mergeJobAnalysisSection({}, "REQUIREMENTS", {
    jobProfile: { title: "Software Engineer" },
    requirements: [requirement("Java")],
    _cache: {
      cached: true,
      generatedAt: "2026-01-02T03:04:05Z",
      cacheKey: "cache-key",
      regenerationId: "regeneration-id",
      completedSections: ["REQUIREMENTS"],
    },
  });

  assert.equal(restored.analysisCache.generatedAt, "2026-01-02T03:04:05Z");
  assert.equal(restored.analysisCache.cacheKey, "cache-key");
  assert.equal(restored.analysisCache.regenerationId, "regeneration-id");
  assert.deepEqual(restored.analysisCache.cachedSections, ["REQUIREMENTS"]);
  assert.equal(restored._cache, undefined);
  assert.deepEqual(restored.completedSections, ["REQUIREMENTS"]);
});

test("does not confuse Java with JavaScript", () => {
  const result = analyze(
    { skills: [{ name: "JavaScript" }] },
    [requirement("Java"), requirement("JavaScript")]
  );
  assert.equal(result.requirements[0].status, "Missing");
  assert.equal(result.requirements[1].status, "Matched");
  assert.equal(result.sections.technicalSkills.score, 50);
});

test("matches the JS alias to JavaScript without broad substring matching", () => {
  const result = analyze(
    { skills: [{ name: "JS" }] },
    [requirement("JavaScript"), requirement("Java")]
  );
  assert.equal(result.requirements[0].status, "Matched");
  assert.equal(result.requirements[1].status, "Missing");
});

test("matches unfamiliar technologies dynamically from actual project evidence", () => {
  const result = analyze(
    { projects: [{ title: "Stream Monitor", description: "Built a data pipeline with Apache Flink." }] },
    [requirement("Apache Flink", "required", "Stream processing framework")]
  );
  assert.equal(result.requirements[0].status, "Matched");
  assert.equal(result.requirements[0].evidence[0].section, "Projects");
  assert.equal(result.sections.technicalSkills.score, 100);
});

test("uses a verified resume quotation for partial rather than full skill evidence", () => {
  const quote = "Deployed containerized services to a cluster.";
  const result = analyze(
    { projects: [{ title: "Deployment Lab", description: quote }] },
    [requirement("Kubernetes", "required", "Container platform", {
      resumeEvidence: quote,
      matchExplanation: "The cluster deployment is related, but the platform is not named.",
    })]
  );
  assert.equal(result.requirements[0].status, "Partial Match");
  assert.equal(result.sections.technicalSkills.score, 50);
});

test("does not penalize freshers when the posting has no professional experience requirement", () => {
  const result = analyze(
    { skills: [{ name: "Java" }], projects: [{ title: "API", description: "Built a Java API." }] },
    [requirement("Java")]
  );
  assert.equal(result.sections.workExperience.score, null);
  assert.equal(result.sections.workExperience.eligibilityGap, false);
  assert.doesNotMatch(result.eligibilityStatus, /Mandatory requirement gap/);
});

test("separates a mandatory work-experience failure from compatibility scoring", () => {
  const result = analyze(
    { skills: [{ name: "Java" }], projects: [{ title: "API", description: "Built a Java API." }] },
    [requirement("Java")],
    {
      jobProfile: {
        title: "Senior Java Engineer",
        roleType: "Backend",
        seniority: "Experienced",
        fresherEligibility: "Not eligible",
        experienceRequirement: "3 years of professional experience required",
        responsibilities: [],
      },
    },
    "Required: 3 years of professional experience."
  );
  assert.equal(result.sections.workExperience.score, 0);
  assert.equal(result.eligibilityStatus, "Not eligible based on stated requirements");
  assert.match(result.rejectionReasons[0], /professional experience/);
});

const eligibility = (type, extra = {}) => ({
  requirement: `${type} condition`,
  exactRequirement: `The JD explicitly requires ${type.toLowerCase()}.`,
  type,
  mandatory: true,
  degreeLevels: [],
  eligibleBranches: [],
  eligibleGraduationStatuses: [],
  minimumScore: "",
  scoreScale: "UNKNOWN",
  gradingMaximum: "",
  graduationYearFrom: "",
  graduationYearTo: "",
  maximumBacklogs: "",
  minimumExperienceMonths: "",
  maximumExperienceMonths: "",
  freshersAccepted: "NOT_STATED",
  ...extra,
});

const assess = (resume, eligibilityRequirements, jobProfile = {}) => analyzeDetailedJobDescription(
  resume,
  "Job qualifications explicitly provided.",
  makeAnalysis([], {
    eligibilityRequirements,
    jobProfile: {
      title: "Analyst",
      roleType: "Technology",
      seniority: "Entry level",
      fresherEligibility: "Not stated",
      experienceRequirement: "No professional experience required",
      responsibilities: [],
      ...jobProfile,
    },
  }),
  "Analyst"
);

test("matches degree, branch, score, graduation batch, and backlog requirements without conversions", () => {
  const result = assess({
    education: [{
      degree: "Bachelor of Technology",
      specialization: "Computer Science",
      institution: "Example University",
      graduationYear: "2025",
      graduationStatus: "COMPLETED",
      academicScore: "8.2",
      gradingScale: "CGPA_10",
      activeBacklogs: "0",
    }],
  }, [
    eligibility("DEGREE", { degreeLevels: ["Bachelor of Technology"] }),
    eligibility("BRANCH", { eligibleBranches: ["Computer Science"] }),
    eligibility("MINIMUM_SCORE", {
      minimumScore: "7.0", scoreScale: "CGPA", gradingMaximum: "10",
    }),
    eligibility("GRADUATION_BATCH", { graduationYearFrom: "2023", graduationYearTo: "2026" }),
    eligibility("BACKLOGS", { maximumBacklogs: "0" }),
  ]);
  assert.equal(result.eligibilityStatus, "Eligible based on stated requirements");
  assert.ok(result.eligibilityAssessment.requirements.every((item) => item.status === "Matched"));
});

test("flags a candidate below a minimum CGPA as not eligible based on the stated requirement", () => {
  const result = assess({
    education: [{ academicScore: "6.5", gradingScale: "CGPA_10" }],
  }, [eligibility("MINIMUM_SCORE", {
    minimumScore: "7.0", scoreScale: "CGPA", gradingMaximum: "10",
  })]);
  assert.equal(result.eligibilityAssessment.requirements[0].status, "Not matched");
  assert.equal(result.eligibilityStatus, "Not eligible based on stated requirements");
});

test("treats missing or incomparable academic scores as insufficient information", () => {
  const missing = assess({ education: [{ degree: "B.Tech" }] }, [
    eligibility("MINIMUM_SCORE", {
      minimumScore: "70", scoreScale: "PERCENTAGE", gradingMaximum: "",
    }),
  ]);
  const incomparable = assess({
    education: [{ academicScore: "3.6", gradingScale: "CGPA_4" }],
  }, [eligibility("MINIMUM_SCORE", {
    minimumScore: "8", scoreScale: "CGPA", gradingMaximum: "10",
  })]);
  assert.equal(missing.eligibilityStatus, "Insufficient information");
  assert.equal(missing.eligibilityAssessment.requirements[0].status, "Insufficient information");
  assert.equal(incomparable.eligibilityAssessment.requirements[0].status, "Insufficient information");
});

test("detects graduation batch and branch mismatches", () => {
  const result = assess({
    education: [{ specialization: "Mechanical Engineering", graduationYear: "2020" }],
  }, [
    eligibility("BRANCH", { eligibleBranches: ["Computer Science", "Information Technology"] }),
    eligibility("GRADUATION_BATCH", { graduationYearFrom: "2023", graduationYearTo: "2026" }),
  ]);
  assert.ok(result.eligibilityAssessment.requirements.every((item) => item.status === "Not matched"));
  assert.equal(result.eligibilityStatus, "Not eligible based on stated requirements");
});

test("accepts freshers when explicitly allowed and keeps internship duration separate", () => {
  const result = assess({
    workExperience: [{
      company: "Example",
      role: "Software Intern",
      employmentType: "INTERNSHIP",
      startDate: "2023-01",
      endDate: "2024-12",
    }],
  }, [eligibility("FRESHER", { freshersAccepted: "YES" })]);
  assert.equal(result.eligibilityStatus, "Eligible based on stated requirements");
  assert.equal(result.eligibilityAssessment.candidateExperience, "Internship experience");
  assert.equal(result.eligibilityAssessment.fullTimeExperienceMonths, 0);
  assert.equal(result.eligibilityAssessment.internshipExperienceMonths, 24);
});

test("does not count internships or projects as required full-time experience", () => {
  const req = eligibility("EXPERIENCE", { minimumExperienceMonths: "12" });
  const internship = assess({
    workExperience: [{
      role: "Intern", employmentType: "INTERNSHIP", startDate: "2022-01", endDate: "2024-01",
    }],
    projects: [{ title: "Work project", description: "Three years of independent software projects." }],
  }, [req]);
  const fullTime = assess({
    workExperience: [{
      role: "Developer", employmentType: "FULL_TIME", startDate: "2023-01", endDate: "2024-06",
    }],
  }, [req]);
  assert.equal(internship.eligibilityAssessment.requirements[0].status, "Partially matched");
  assert.equal(internship.eligibilityStatus, "Potentially eligible — confirmation required");
  assert.equal(fullTime.eligibilityAssessment.requirements[0].status, "Matched");
  assert.equal(fullTime.eligibilityAssessment.fullTimeExperienceMonths, 18);
});

test("missing backlog data is insufficient and an unrestricted JD does not penalize education", () => {
  const missingBacklogs = assess({
    education: [{ degree: "B.Tech" }],
  }, [eligibility("BACKLOGS", { maximumBacklogs: "0" })]);
  const unrestricted = assess({}, []);
  assert.equal(missingBacklogs.eligibilityStatus, "Insufficient information");
  assert.equal(missingBacklogs.eligibilityAssessment.requirements[0].status, "Insufficient information");
  assert.equal(unrestricted.eligibilityStatus, "Eligible based on stated requirements");
});

test("supports historical reports and generates a compatibility PDF with eligibility details", () => {
  const report = assess({
    education: [{ degree: "B.Tech", specialization: "Computer Science" }],
  }, [eligibility("BRANCH", { eligibleBranches: ["Computer Science"] })]);
  const pdf = createJobAnalysisPdf({
    companyName: "Example",
    jobTitle: "Analyst",
    analysis: report,
    generatedAt: "2025-01-01T00:00:00Z",
  });
  assert.equal(typeof pdf.output(), "string");
  assert.ok(pdf.output().includes("Education and eligibility"));
});

test("does not mistake preferred experience for a mandatory fresher eligibility gap", () => {
  const result = analyze(
    { skills: [{ name: "Python" }] },
    [requirement("Python")],
    {
      jobProfile: {
        title: "Machine Learning Engineer",
        roleType: "Machine learning",
        seniority: "Early career",
        fresherEligibility: "Applications from freshers are accepted",
        experienceRequirement: "3 years of professional experience preferred",
        responsibilities: [],
      },
    },
    "Machine Learning Engineer. 3 years of professional experience preferred."
  );
  assert.equal(result.sections.workExperience.eligibilityGap, false);
  assert.equal(result.sections.workExperience.score, null);
});

test("keeps education unscored when no education evidence was provided", () => {
  const result = analyze(
    { skills: [{ name: "Java" }] },
    [requirement("Java")],
    {
      educationRequirements: [{
        requirement: "Bachelor's degree in Computer Science",
        mandatory: true,
        candidateEvidence: "",
        assessment: "Insufficient evidence",
      }],
    }
  );
  assert.equal(result.sections.education.score, null);
  assert.match(result.sections.education.explanation, /No degree or education entries/);
});

test("recognizes a non-technical role without inventing technical requirements", () => {
  const result = analyze(
    { education: [], skills: [] },
    [requirement("Clear communication", "required", "Soft skills")],
    {},
    "Customer Support Associate: clear communication and empathy."
  );
  assert.equal(result.sections.technicalSkills.score, null);
  assert.equal(result.sections.projects.score, null);
  assert.equal(result.sections.technicalSkills.matched.length, 0);
  assert.equal(result.requirements[0].isTechnical, false);
});

test("weights required skill evidence more than preferred evidence", () => {
  const result = analyze(
    { skills: [{ name: "Java" }] },
    [
      requirement("Java", "required"),
      requirement("Docker", "preferred", "Container tool"),
    ]
  );
  assert.equal(result.sections.technicalSkills.score, 75);
  assert.equal(result.sections.technicalSkills.requiredCoverage.score, 100);
  assert.equal(result.sections.technicalSkills.preferredCoverage.score, 0);
});

test("treats a list of alternative languages as one required skill group", () => {
  const analysis = makeAnalysis([
    requirement("Python", "required", "Programming language", {
      alternativeGroup: "one-primary-language",
    }),
    requirement("JavaScript", "required", "Programming language", {
      alternativeGroup: "one-primary-language",
    }),
    requirement("Java", "required", "Programming language", {
      alternativeGroup: "one-primary-language",
    }),
  ], {
    completedSections: ["REQUIREMENTS"],
  });
  const result = analyzeDetailedJobDescription(
    { skills: [{ name: "JavaScript" }] },
    "Proficiency in at least one of Python, JavaScript, or Java.",
    analysis,
    "Software Engineer Intern"
  );
  assert.equal(result.sections.technicalSkills.score, 100);
  assert.equal(result.requirements.find((item) => item.name === "JavaScript").status, "Matched");
  assert.ok(result.requirements.filter((item) => item.name !== "JavaScript")
    .every((item) => item.status === "Missing"));
  assert.ok(result.recommendations.every((item) => item.skillName !== "Python" && item.skillName !== "Java"));
});

test("marks an empty resume as insufficient evidence and excludes its categories", () => {
  const result = analyze(
    {},
    [requirement("Kotlin")],
    {},
    "Required skills: Kotlin. Bachelor's degree preferred."
  );
  assert.equal(result.requirements[0].status, "Insufficient Evidence");
  assert.equal(result.sections.technicalSkills.score, null);
  assert.equal(result.sections.projects.score, null);
  assert.equal(result.sections.workExperience.score, null);
  assert.equal(result.overallScore, null);
  assert.match(result.sections.technicalSkills.explanation, /Add genuine evidence/);
});

test("reports per-project relevance and recommendation detail without inventing project evidence", () => {
  const result = analyze(
    { projects: [{ title: "Portfolio API", description: "Built a Java REST API with unit tests." }] },
    [
      requirement("Java"),
      requirement("Spring Boot", "required", "Framework"),
    ],
    {
      projectAnalyses: [{
        projectName: "Portfolio API",
        relevantTechnologies: ["Java", "Spring Boot"],
        relevantFeatures: ["REST endpoints"],
        evidence: ["Built a Java REST API with unit tests."],
        missingCapabilities: ["Spring Boot is not documented"],
        strengths: ["Includes automated tests"],
        weaknesses: [],
        suggestedFeatures: ["Add request validation"],
        descriptionImprovements: ["State the tested endpoint behavior"],
      }],
      recommendations: [{
        skillName: "Spring Boot",
        priority: "High",
        whyRelevant: "The JD requires it.",
        resumeEvidence: "fabricated quote",
        subtopics: ["Dependency injection"],
        tools: ["Maven"],
        practicalTask: "Create a controller.",
        projectIdea: "Add Spring endpoints to this API.",
        estimatedDuration: "Estimate: one week",
        expectedOutcome: "A tested API.",
      }],
    }
  );
  assert.equal(result.sections.projects.items[0].relevance, 50);
  assert.deepEqual(result.sections.projects.items[0].relevantTechnologies, ["Java"]);
  assert.deepEqual(result.sections.projects.items[0].evidence, ["Built a Java REST API with unit tests."]);
  assert.equal(result.recommendations[0].resumeEvidence, "");
  assert.equal(result.recommendations[0].estimatedDuration, "Estimate: one week");
});

test("leaves a project unscored when its description is too sparse", () => {
  const result = analyze(
    { projects: [{ title: "Demo", description: "" }] },
    [requirement("Java")]
  );
  assert.equal(result.sections.projects.items[0].relevance, null);
  assert.match(result.sections.projects.items[0].explanation, /too little descriptive information/);
});

test("uses the current fixed-vocabulary analyzer as an explicit fallback", () => {
  const result = analyzeDetailedJobDescription(
    { skills: [{ name: "React" }] },
    "Required skills:\nReact\nPreferred skills:\nDocker",
    null,
    "Full Stack Developer Intern"
  );
  assert.equal(result.source, "Rule-based fallback");
  assert.equal(result.jobProfile.fresherEligibility, "Likely eligible");
  assert.equal(result.requirements.find((item) => item.name === "React").status, "Matched");
  assert.ok(result.recommendations.some((item) => item.skillName === "Docker"));
});

test("supports dynamic requirements across backend, full-stack, ML, and DevOps roles", () => {
  const roleRequirements = [
    requirement("Spring Boot", "required", "Framework"),
    requirement("React", "required", "Frontend library"),
    requirement("TensorFlow", "preferred", "Machine learning library"),
    requirement("Argo CD", "required", "Continuous deployment tool"),
  ];
  const result = analyze(
    {
      skills: [{ name: "React" }, { name: "TensorFlow" }],
      projects: [{
        title: "Deployment Dashboard",
        description: "Built a React dashboard and deployed it with Argo CD.",
      }],
    },
    roleRequirements
  );
  assert.equal(result.requirements.find((item) => item.name === "React").status, "Matched");
  assert.equal(result.requirements.find((item) => item.name === "TensorFlow").status, "Matched");
  assert.equal(result.requirements.find((item) => item.name === "Argo CD").status, "Matched");
  assert.equal(result.requirements.find((item) => item.name === "Spring Boot").status, "Missing");
  assert.equal(result.sections.technicalSkills.preferredCoverage.score, 100);
});
