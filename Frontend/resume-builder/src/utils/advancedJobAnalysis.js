import { analyzeJobDescription } from "./resumeInsights.js";

const isText = (value) => typeof value === "string" && value.trim().length > 0;
const asArray = (value) => (Array.isArray(value) ? value : []);
const safeText = (value, fallback = "") =>
  typeof value === "string" ? value.trim() : fallback;
const list = (value, limit = 8) =>
  asArray(value).filter(isText).map((item) => item.trim()).slice(0, limit);
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const normalize = (value) => safeText(value).toLowerCase().replace(/\s+/g, " ");
const containsPhrase = (text, phrase) => {
  if (!isText(text) || !isText(phrase)) return false;
  const pattern = escapeRegex(phrase.trim()).replace(/\s+/g, "\\s+");
  return new RegExp(`(^|[^a-z0-9])${pattern}($|[^a-z0-9])`, "i").test(text);
};
const isAnalysisStageComplete = (aiData, section) =>
  !Array.isArray(aiData?.completedSections) || aiData.completedSections.includes(section);

export const mergeJobAnalysisSection = (current = {}, section, result = {}) => {
  const { _cache: cacheMetadata, ...sectionResult } = result;
  let merged = { ...current };
  if (section === "REQUIREMENTS") {
    merged = {
      ...merged,
      ...sectionResult,
      requirements: asArray(sectionResult.requirements).map((item) => ({
        ...item,
        resumeEvidence: "",
        matchExplanation: "Resume evidence is being analyzed.",
        improvementRecommendation: `If you have used ${item.name}, include a truthful example; otherwise make it a learning goal.`,
      })),
    };
  } else if (section === "SKILL_EVIDENCE") {
    const evidence = new Map(
      asArray(sectionResult.skillEvidence).map((item) => [normalize(item.name), item])
    );
    merged = {
      ...merged,
      skillEvidence: sectionResult.skillEvidence || [],
      requirements: asArray(merged.requirements).map((item) => {
        const match = evidence.get(normalize(item.name));
        return match
          ? {
              ...item,
              resumeEvidence: safeText(match.resumeEvidence),
              matchExplanation: safeText(match.matchExplanation, item.matchExplanation),
            }
          : item;
      }),
    };
  } else {
    merged = { ...merged, ...sectionResult };
  }
  merged.completedSections = [
    ...new Set([...(current.completedSections || []), section]),
  ];
  if (cacheMetadata) {
    merged.analysisCache = {
      generatedAt: cacheMetadata.generatedAt || current.analysisCache?.generatedAt || "",
      cacheKey: cacheMetadata.cacheKey || current.analysisCache?.cacheKey || "",
      regenerationId: cacheMetadata.regenerationId || current.analysisCache?.regenerationId || "",
      cachedSections: [
        ...new Set([
          ...(current.analysisCache?.cachedSections || []),
          ...(cacheMetadata.cached ? [section] : []),
        ]),
      ],
    };
  }
  return merged;
};

const skillAliases = {
  javascript: ["javascript", "java script", "ecmascript", "js"],
  js: ["javascript", "java script", "ecmascript", "js"],
  react: ["react", "react.js", "reactjs"],
  "node.js": ["node.js", "nodejs", "node js"],
  java: ["java"],
  python: ["python", "python 3"],
  postgres: ["postgres", "postgresql"],
  postgresql: ["postgres", "postgresql"],
  "c#": ["c#", "c sharp"],
  "c++": ["c++", "cpp"],
  kubernetes: ["kubernetes", "k8s"],
  "google cloud": ["google cloud", "gcp"],
  aws: ["aws", "amazon web services"],
  "ci/cd": ["ci/cd", "continuous integration", "continuous delivery", "continuous deployment"],
};

const getEvidenceEntries = (resume = {}) => {
  const entries = [];
  const add = (section, label, values) => {
    const text = asArray(values).filter(isText);
    if (text.length) entries.push({ section, label, text: text.join(" ").trim() });
  };
  const profile = resume.profileInfo || {};
  add("Profile", "Professional summary", [profile.designation, profile.summary]);
  asArray(resume.skills).forEach((skill) => add("Technical skills", safeText(skill?.name), [skill?.name]));
  asArray(resume.projects).forEach((project, index) =>
    add("Projects", safeText(project?.title, `Project ${index + 1}`), [
      project?.title,
      project?.description,
      ...(Array.isArray(project?.technologies) ? project.technologies : []),
    ])
  );
  asArray(resume.workExperience).forEach((experience, index) =>
    add("Work experience", safeText(experience?.role, `Experience ${index + 1}`), [
      experience?.role,
      experience?.company,
      experience?.description,
    ])
  );
  asArray(resume.education).forEach((education, index) =>
    add("Education", safeText(education?.degree, `Education ${index + 1}`), [
      education?.degree,
      education?.institution,
      education?.startDate,
      education?.endDate,
      education?.graduationYear,
      education?.year,
      education?.cgpa,
      education?.GPA,
    ])
  );
  asArray(resume.certifications).forEach((certification) =>
    add("Certifications", safeText(certification?.title, "Certification"), [
      certification?.title,
      certification?.issuer,
      certification?.year,
    ])
  );
  return entries;
};

const getAliases = (skill) => {
  const key = normalize(skill);
  return skillAliases[key] || [safeText(skill)];
};
export const normalizeSkillName = (skill) => {
  const key = normalize(skill).replace(/[^\w+#./-]+/g, " ").trim();
  const canonical = Object.entries(skillAliases).find(([name, aliases]) =>
    normalize(name) === key || aliases.some((alias) =>
      normalize(alias).replace(/[^\w+#./-]+/g, " ").trim() === key
    )
  );
  return canonical ? normalize(canonical[0]) : key;
};
const findEvidence = (skill, entries) =>
  entries.filter((entry) => getAliases(skill).some((alias) => containsPhrase(entry.text, alias)));
const hasVerifiedQuote = (quote, entries) =>
  isText(quote) &&
  entries.some((entry) => entry.text.toLowerCase().includes(quote.trim().toLowerCase()));
const hasTechnicalEvidence = (resume = {}) =>
  asArray(resume.skills).some((skill) => isText(skill?.name)) ||
  [...asArray(resume.projects), ...asArray(resume.workExperience)].some(
    (item) => (isText(item?.description) && item.description.trim().length >= 12)
      || asArray(item?.technologies).some((technology) => isText(technology))
  ) ||
  asArray(resume.certifications).some((item) => isText(item?.title));

const technicalCategory = (category) =>
  !/(soft|communication|interpersonal|education|degree|experience|eligibility)/i.test(category);
const isPreferred = (classification) => /preferred|nice|bonus|desired/i.test(classification);
const statusWeight = (status) =>
  status === "Matched" ? 1 : status === "Partial Match" ? 0.5 : status === "Missing" ? 0 : null;
const scoreRequirements = (requirements) => {
  const grouped = new Map();
  requirements.forEach((item, index) => {
    const key = isText(item.alternativeGroup)
      ? `alternative:${normalize(item.alternativeGroup)}`
      : `requirement:${index}`;
    const weight = statusWeight(item.status);
    if (weight === null) return;
    grouped.set(key, Math.max(grouped.get(key) ?? 0, weight));
  });
  const assessed = [...grouped.values()];
  if (!assessed.length) return null;
  return Math.round((assessed.reduce((total, weight) => total + weight, 0) / assessed.length) * 100);
};
const weightedTechnicalScore = (requirements) => {
  const weights = { required: 3, preferred: 1, unclassified: 2 };
  const units = new Map();
  requirements.forEach((item, index) => {
    const status = statusWeight(item.status);
    if (status === null) return;
    const group = isText(item.alternativeGroup)
      ? `alternative:${normalize(item.alternativeGroup)}`
      : `requirement:${index}`;
    const weight = weights[item.classification] || weights.unclassified;
    const current = units.get(group);
    if (!current) {
      units.set(group, { weight, status });
      return;
    }
    current.weight = Math.max(current.weight, weight);
    current.status = Math.max(current.status, status);
  });
  const assessed = [...units.values()];
  const denominator = assessed.reduce((total, unit) => total + unit.weight, 0);
  if (!denominator) return null;
  const points = assessed.reduce((total, unit) => total + unit.status * unit.weight, 0);
  return Math.round((points / denominator) * 100);
};
const requirementCoverage = (requirements) => {
  const calculate = (items) => ({
    score: scoreRequirements(items),
    matched: items.filter((item) => item.status === "Matched").length,
    partial: items.filter((item) => item.status === "Partial Match").length,
    missing: items.filter((item) => item.status === "Missing").length,
    insufficient: items.filter((item) => item.status === "Insufficient Evidence").length,
    total: items.length,
  });
  return {
    required: calculate(requirements.filter((item) => item.classification === "required")),
    preferred: calculate(requirements.filter((item) => item.classification === "preferred")),
    unclassified: calculate(requirements.filter((item) => item.classification === "unclassified")),
  };
};

const getAiRequirementStatus = (requirement, entries, resumeHasEvidence) => {
  const exact = findEvidence(requirement.name, entries);
  if (exact.length) return { status: "Matched", evidence: exact };
  if (hasVerifiedQuote(requirement.resumeEvidence, entries)) {
    const quoteEntry = entries.find((entry) =>
      entry.text.toLowerCase().includes(requirement.resumeEvidence.trim().toLowerCase())
    );
    return { status: "Partial Match", evidence: quoteEntry ? [quoteEntry] : [] };
  }
  return { status: resumeHasEvidence ? "Missing" : "Insufficient Evidence", evidence: [] };
};

const fallbackRequirements = (resume, jobDescription) => {
  const base = analyzeJobDescription(resume, jobDescription);
  const groups = [
    ["required", base.skills.required.skills],
    ["preferred", base.skills.preferred.skills],
    ["unclassified", base.skills.unclassified.skills],
  ];
  return groups.flatMap(([classification, skills]) =>
    skills.map((name) => ({
      name,
      category: "Technical skill",
      classification,
      exactRequirement: `${name} is mentioned in the job description.`,
      resumeEvidence: "",
      matchExplanation: "Matched only when the resume explicitly names this skill.",
      improvementRecommendation: `If you have used ${name}, add a truthful example; otherwise make it a learning goal.`,
      priority: classification === "required" ? "High" : "Medium",
    }))
  );
};

const inferRoleProfile = (jobTitle, jobDescription, aiData) => {
  const supplied = aiData?.jobProfile || {};
  const description = `${jobTitle} ${jobDescription}`;
  const hasYears = [...description.matchAll(/\b[1-9]\+?\s*(?:years?|yrs?)\b/gi)].some((match) => {
    const context = description
      .slice(Math.max(0, match.index - 80), match.index + match[0].length + 80)
      .toLowerCase();
    return (
      !/\b(preferred|preferable|nice to have|optional|bonus)\b/.test(context) &&
      /\b(?:required|mandatory|minimum|at least|must have|professional|industry|work)\b/.test(context)
    );
  });
  const extractedExperience = safeText(supplied.experienceRequirement);
  const extractedYearsRequired =
    /\b[1-9]\+?\s*(?:years?|yrs?)\b/i.test(extractedExperience) &&
    !/\b(preferred|nice to have|optional)\b/i.test(extractedExperience);
  const fresherTerms = /\b(fresher|fresh graduate|entry.level|intern(ship)?|new graduate|recent graduate)\b/i.test(
    `${safeText(supplied.seniority)} ${safeText(supplied.fresherEligibility)} ${description}`
  );
  const noExperience = /\b(no|zero)\s+(?:prior\s+)?experience\s+(?:required|needed)\b/i.test(description);
  return {
    title: safeText(supplied.title, safeText(jobTitle, "Role not specified")),
    roleType: safeText(supplied.roleType, "Role type is inferred from the job description."),
    seniority: safeText(supplied.seniority, fresherTerms ? "Entry-level / fresher" : "Not clearly stated"),
    fresherEligibility: safeText(
      supplied.fresherEligibility,
      fresherTerms || noExperience ? "Likely eligible" : "Not stated"
    ),
    experienceRequirement: safeText(
      supplied.experienceRequirement,
      noExperience ? "No prior professional experience required" : hasYears || extractedYearsRequired ? "Professional experience is required" : "No mandatory years stated"
    ),
    responsibilities: list(supplied.responsibilities, 8),
    requiresProfessionalExperience: (hasYears || extractedYearsRequired) && !noExperience,
  };
};

const fallbackRecommendations = (requirements, entries) =>
  requirements
    .filter((item) => {
      if (!isText(item.alternativeGroup)) return true;
      const alternatives = requirements.filter(
        (candidate) => normalize(candidate.alternativeGroup) === normalize(item.alternativeGroup)
      );
      return !alternatives.some((candidate) => candidate.status === "Matched");
    })
    .filter((item) => item.status === "Missing" || item.status === "Partial Match")
    .slice(0, 6)
    .map((item) => ({
      skillName: item.name,
      priority: item.priority,
      whyRelevant: item.exactRequirement,
      resumeEvidence: item.evidence.map((entry) => entry.text).join("; "),
      subtopics: [`Core concepts for ${item.name}`, `Practical use of ${item.name}`],
      tools: [item.name],
      practicalTask: `Build a small, testable feature that uses ${item.name}.`,
      projectIdea: `Add a focused ${item.name} capability to an existing project or create a small demonstrator.`,
      estimatedDuration: "Estimate: 1–2 weeks; adjust to your starting level.",
      expectedOutcome: `Demonstrate a working, explainable example of ${item.name}.`,
    }))
    .filter((recommendation) => entries.length || recommendation.priority === "High");

const matchProjectAnalysis = (project, index, projectAnalyses) => {
  const title = normalize(project?.title);
  return projectAnalyses.find((item) => normalize(item?.projectName) === title) || projectAnalyses[index] || {};
};

const buildProjectResults = (resume, requirements, aiData) => {
  const projects = asArray(resume.projects);
  const technicalRequirements = requirements.filter((item) => item.isTechnical);
  if (!technicalRequirements.length) {
    return {
      score: null,
      explanation: "This job description did not yield assessable technical project requirements. Add clearer responsibilities or project expectations to assess project relevance.",
      items: [],
      portfolioProjects: asArray(aiData?.portfolioProjects).slice(0, 3).map((project) => ({
        objective: safeText(project?.objective),
        technologyStack: list(project?.technologyStack, 8),
        importantFeatures: list(project?.importantFeatures, 6),
        requirementsDemonstrated: list(project?.requirementsDemonstrated, 6),
      })),
    };
  }
  const requirementGroups = new Map();
  technicalRequirements.forEach((requirement, index) => {
    const key = isText(requirement.alternativeGroup)
      ? `alternative:${normalize(requirement.alternativeGroup)}`
      : `requirement:${index}`;
    if (!requirementGroups.has(key)) requirementGroups.set(key, []);
    requirementGroups.get(key).push(requirement);
  });
  const analyses = isAnalysisStageComplete(aiData, "CANDIDATE_ANALYSIS")
    ? asArray(aiData?.projectAnalyses)
    : [];
  const items = projects.map((project, index) => {
    const text = `${safeText(project?.title)} ${safeText(project?.description)} ${asArray(project?.technologies).map((technology) => safeText(technology)).join(" ")}`;
    const aiProject = matchProjectAnalysis(project, index, analyses);
    const matchedGroups = [...requirementGroups.values()].filter((alternatives) =>
      alternatives.some((requirement) => {
        if (findEvidence(requirement.name, [{ section: "Projects", text }]).length) return true;
        return asArray(aiProject.evidence).some(
          (quote) =>
            isText(quote) &&
            text.toLowerCase().includes(quote.trim().toLowerCase()) &&
            containsPhrase(quote, requirement.name)
        );
      })
    );
    const percent = text.trim().length < 12
      ? null
      : Math.round((matchedGroups.length / requirementGroups.size) * 100);
    const validQuotes = list(aiProject.evidence, 6).filter((quote) =>
      text.toLowerCase().includes(quote.toLowerCase())
    );
    const relevantTechnologies = list(aiProject.relevantTechnologies, 8).filter((technology) =>
      containsPhrase(text, technology)
    );
    return {
      name: safeText(project?.title, `Project ${index + 1}`),
      relevance: percent,
      relevantTechnologies,
      relevantFeatures: list(aiProject.relevantFeatures, 6),
      evidence: validQuotes,
      missingCapabilities: list(aiProject.missingCapabilities, 6),
      strengths: list(aiProject.strengths, 5),
      weaknesses: list(aiProject.weaknesses, 5),
      suggestedFeatures: list(aiProject.suggestedFeatures, 6),
      descriptionImprovements: list(aiProject.descriptionImprovements, 4),
      explanation: percent === null
        ? "This project has too little descriptive information to assess. Add its actual technologies, implemented features, and your contribution."
        : `${matchedGroups.length} of ${requirementGroups.size} technical JD requirement groups are explicitly reflected in this project's text.`,
    };
  });
  const scoredProjects = items.filter((item) => typeof item.relevance === "number");
  const score = scoredProjects.length
    ? Math.round(scoredProjects.reduce((total, item) => total + item.relevance, 0) / scoredProjects.length)
    : null;
  return {
    score,
    explanation: items.length
      ? "Project relevance is based on explicit overlap between JD technical requirements and each project description. AI project suggestions are advisory; verify them against your actual implementation."
      : "Project relevance is not assessable because no projects are listed. Add a real project with its technologies, implemented features, and your contribution; the missing section is not treated as an invented score.",
    items,
    portfolioProjects: asArray(aiData?.portfolioProjects).slice(0, 3).map((project) => ({
      objective: safeText(project?.objective),
      technologyStack: list(project?.technologyStack, 8),
      importantFeatures: list(project?.importantFeatures, 6),
      requirementsDemonstrated: list(project?.requirementsDemonstrated, 6),
    })),
  };
};

const verifiedRequirementRows = (requirements, entries) =>
  requirements.map((item) => {
    const quote = safeText(item?.candidateEvidence);
    const evidenceIsReal = hasVerifiedQuote(quote, entries);
    let status = "Insufficient Evidence";
    if (evidenceIsReal && /^met$/i.test(safeText(item?.assessment))) status = "Matched";
    else if (evidenceIsReal && /^not met$/i.test(safeText(item?.assessment))) status = "Missing";
    return {
      requirement: safeText(item?.requirement, safeText(item?.condition)),
      mandatory: Boolean(item?.mandatory),
      status,
      evidence: evidenceIsReal ? quote : "",
    };
  });

const buildExperienceAnalysis = (resume, aiData, roleProfile, requirements) => {
  const records = asArray(resume.workExperience).filter(
    (item) => isText(item?.role) || isText(item?.company) || isText(item?.description)
  );
  const actualProfessional = records.filter(
    (item) => item.employmentType
      ? safeText(item.employmentType).toUpperCase() === "FULL_TIME"
      : !/\b(intern(ship)?|trainee)\b/i.test(`${item?.role || ""} ${item?.company || ""}`)
  );
  const internships = records.filter((item) =>
    safeText(item.employmentType).toUpperCase() === "INTERNSHIP" ||
    (!item.employmentType && /\b(intern(ship)?|trainee)\b/i.test(`${item?.role || ""} ${item?.company || ""}`))
  );
  const evidence = safeText(aiData?.eligibilityExplanation);
  const requiresExperience = roleProfile.requiresProfessionalExperience;
  if (!requiresExperience) {
    return {
      score: null,
      applicable: false,
      explanation: "The JD does not clearly require professional years of experience. A fresher is not penalized for having no employment history.",
      eligibilityGap: false,
      requiredExperience: roleProfile.experienceRequirement,
      candidateProfessionalExperience: `${actualProfessional.length} full-time entries; ${internships.length} internship entries. Projects are counted separately.`,
      experienceDurationMonths: candidateExperience(resume).fullTimeMonths,
      candidateExperienceLevel: candidateExperience(resume).level,
      internships: list(aiData?.internshipRelevance, 6),
      transferableSkills: list(aiData?.transferableSkills, 6),
      experienceGaps: list(aiData?.experienceGaps, 5),
      fresherEligible: aiData?.fresherEligible !== false,
      eligibilityExplanation: safeText(aiData?.eligibilityExplanation, "No mandatory professional-experience threshold was identified."),
      practicalExposureRecommendations: list(aiData?.practicalExposureRecommendations, 6),
    };
  }
  if (!actualProfessional.length) {
    const acceptsFresher = asArray(aiData?.eligibilityRequirements).some(
      (item) => item.type === "FRESHER" && item.freshersAccepted === "YES"
    );
    return {
      score: acceptsFresher ? null : 0,
      applicable: !acceptsFresher,
      explanation: "The JD states a professional experience requirement, but no professional employment entry is listed. Personal projects and internships are reported separately and do not count as professional employment here.",
      eligibilityGap: !acceptsFresher,
      requiredExperience: roleProfile.experienceRequirement,
      candidateProfessionalExperience: `${candidateExperience(resume).fullTimeMonths} full-time months; ${candidateExperience(resume).internshipMonths} internship months.`,
      experienceDurationMonths: 0,
      candidateExperienceLevel: candidateExperience(resume).level,
      internships: list(aiData?.internshipRelevance, 6),
      transferableSkills: list(aiData?.transferableSkills, 6),
      experienceGaps: list(aiData?.experienceGaps, 5),
      fresherEligible: false,
      eligibilityExplanation: evidence,
      practicalExposureRecommendations: list(aiData?.practicalExposureRecommendations, 6),
    };
  }
  const skillRequirements = requirements.filter((item) => item.isTechnical);
  const relevantRequirements = skillRequirements.filter((requirement) =>
    actualProfessional.some((record) =>
      findEvidence(requirement.name, [{
        section: "Work experience",
        text: `${record.role || ""} ${record.company || ""} ${record.description || ""}`,
      }]).length
    )
  );
  const score = skillRequirements.length
    ? Math.round((relevantRequirements.length / skillRequirements.length) * 100)
    : null;
  return {
    score,
    applicable: true,
    explanation: score === null
      ? "Professional work is listed, but the JD does not provide specific technical requirements that can be compared reliably. Add role-specific responsibilities to the JD or analyze a more detailed posting."
      : `${relevantRequirements.length} of ${skillRequirements.length} technical requirements are explicitly mentioned in professional work entries.`,
    eligibilityGap: false,
    requiredExperience: roleProfile.experienceRequirement,
    candidateProfessionalExperience: `${candidateExperience(resume).fullTimeMonths} full-time months; ${candidateExperience(resume).internshipMonths} internship months.`,
    experienceDurationMonths: candidateExperience(resume).fullTimeMonths,
    candidateExperienceLevel: candidateExperience(resume).level,
    internships: list(aiData?.internshipRelevance, 6),
    transferableSkills: list(aiData?.transferableSkills, 6),
    experienceGaps: list(aiData?.experienceGaps, 5),
    fresherEligible: false,
    eligibilityExplanation: evidence,
    practicalExposureRecommendations: list(aiData?.practicalExposureRecommendations, 6),
  };
};

const buildEducationAnalysis = (resume, aiData, entries, jobDescription) => {
  let requirements = isAnalysisStageComplete(aiData, "CANDIDATE_ANALYSIS")
    ? verifiedRequirementRows(asArray(aiData?.educationRequirements), entries)
    : [];
  const educationIsPresent = asArray(resume.education).some(
    (item) => isText(item?.degree) || isText(item?.institution) || isText(item?.specialization)
  );
  if (!requirements.length && !isAnalysisStageComplete(aiData, "CANDIDATE_ANALYSIS")) {
    const patterns = [
      ["PhD / doctorate", /\b(?:ph\.?d\.?|doctorate|doctoral degree)\b/i],
      ["Master's degree", /\b(?:master(?:'s)?(?: degree)?|m\.?s\.?|m\.?sc\.?|mba)\b/i],
      ["Bachelor's degree", /\b(?:bachelor(?:'s)?(?: degree)?|b\.?s\.?|b\.?sc\.?|b\.?tech|b\.?e\.?)\b/i],
      ["Computer Science", /\bcomputer science\b/i],
      ["Software Engineering", /\bsoftware engineering\b/i],
      ["Information Technology", /\binformation technology\b/i],
    ].filter(([, pattern]) => pattern.test(jobDescription));
    const educationText = asArray(resume.education)
      .map((item) => [item?.degree, item?.specialization, item?.institution, item?.startDate,
        item?.endDate, item?.graduationYear, item?.academicScore]
        .filter(isText).join(" "))
      .join(" ");
    requirements = patterns.map(([requirement, pattern]) => {
      const matched = pattern.test(educationText);
      return {
        requirement,
        mandatory: true,
        status: !educationIsPresent ? "Insufficient Evidence" : matched ? "Matched" : "Missing",
        evidence: matched ? educationText : "",
      };
    });
  }
  if (!requirements.length) {
    return {
      score: null,
      explanation: "No specific degree or field-of-study requirement was identified in the JD; education is excluded from the overall score.",
      requirements,
      matchedRequirements: list(aiData?.educationAnalysis?.matchedRequirements),
      missingRequirements: list(aiData?.educationAnalysis?.missingRequirements),
      mandatoryGaps: [],
    };
  }
  if (!educationIsPresent) {
    requirements.forEach((item) => {
      item.status = "Insufficient Evidence";
    });
  }
  const score = scoreRequirements(requirements.map((item) => ({
    status: item.status === "Matched" ? "Matched" : item.status === "Missing" ? "Missing" : "Insufficient Evidence",
  })));
  return {
    score,
    explanation: educationIsPresent
      ? safeText(aiData?.educationAnalysis?.explanation, "Education status is based on the stated JD requirements and verifiable resume education evidence.")
      : "No degree or education entries are present in this resume. Add your actual degree, specialization, institution, graduation year, and CGPA if the JD requires them; no qualifications are assumed.",
    requirements,
    matchedRequirements: requirements.filter((item) => item.status === "Matched").map((item) => item.requirement),
    missingRequirements: requirements.filter((item) => item.status === "Missing").map((item) => item.requirement),
    mandatoryGaps: requirements
      .filter((item) => item.mandatory && item.status === "Missing")
      .map((item) => item.requirement),
  };
};

const yearMonth = (value) => {
  if (!isText(value)) return null;
  const match = value.trim().match(/^(\d{4})(?:-(\d{1,2}))?/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2] || 1);
  return year >= 1900 && month >= 1 && month <= 12 ? year * 12 + month - 1 : null;
};

const candidateExperience = (resume) => {
  const entries = asArray(resume.workExperience).filter((item) =>
    isText(item?.role) || isText(item?.company) || isText(item?.startDate)
  );
  const internships = [];
  const fullTime = [];
  let datesComplete = true;
  const now = new Date();
  const currentMonth = now.getFullYear() * 12 + now.getMonth();
  entries.forEach((item) => {
    const type = safeText(item.employmentType).toUpperCase();
    const isInternship = type === "INTERNSHIP" ||
      (!type && /\b(intern(ship)?|trainee)\b/i.test(`${item.role || ""} ${item.company || ""}`));
    const start = yearMonth(item.startDate);
    const end = /^(present|current|now)$/i.test(safeText(item.endDate))
      ? currentMonth
      : yearMonth(item.endDate);
    if (start === null || end === null || end < start) {
      datesComplete = false;
      return;
    }
    (isInternship ? internships : fullTime).push([start, end]);
  });
  const totalMonths = (ranges) => {
    const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
    let months = 0;
    let start = null;
    let end = null;
    sorted.forEach(([nextStart, nextEnd]) => {
      if (start === null) {
        start = nextStart;
        end = nextEnd;
      } else if (nextStart <= end + 1) {
        end = Math.max(end, nextEnd);
      } else {
        months += end - start + 1;
        start = nextStart;
        end = nextEnd;
      }
    });
    return start === null ? 0 : months + end - start + 1;
  };
  return {
    fullTimeMonths: totalMonths(fullTime),
    internshipMonths: totalMonths(internships),
    datesComplete,
    level: totalMonths(fullTime) > 0
      ? "Full-time experience"
      : totalMonths(internships) > 0 ? "Internship experience" : "Fresher",
  };
};

const getEducationValue = (resume, field) => {
  const education = asArray(resume.education);
  for (const item of education) {
    if (isText(item?.[field])) return safeText(item[field]);
  }
  return "";
};
const optionalNumber = (value) => {
  if (!isText(String(value ?? ""))) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const assessEligibilityRequirement = (requirement, resume, experience) => {
  const type = safeText(requirement.type).toUpperCase();
  const education = asArray(resume.education);
  const years = education.map((item) => Number(item?.graduationYear))
    .filter((year) => Number.isInteger(year) && year >= 1900);
  let actual = "";
  let status = "Insufficient information";
  let explanation = "The resume does not provide enough information to verify this stated requirement.";
  let missingInformation = "";
  let recommendation = "Add accurate details to the education or work-experience section, or confirm the requirement with the employer.";
  const degree = getEducationValue(resume, "degree");
  const branch = getEducationValue(resume, "specialization");

  if (type === "DEGREE") {
    actual = degree || "No degree recorded";
    if (!degree) missingInformation = "Degree or qualification";
    else if (!asArray(requirement.degreeLevels).length) {
      status = "Insufficient information";
      missingInformation = "The JD's exact eligible degree";
    } else if (asArray(requirement.degreeLevels).some((value) => containsPhrase(degree, value))) {
      status = "Matched";
      explanation = "The recorded degree matches an explicitly listed eligible qualification.";
      missingInformation = "";
      recommendation = "Keep the degree title accurate and confirm any employer-specific equivalency.";
    } else {
      status = "Not matched";
      explanation = "The recorded degree does not match the explicitly listed eligible qualifications.";
      missingInformation = "";
      recommendation = "Confirm whether the employer accepts equivalent qualifications.";
    }
  } else if (type === "BRANCH") {
    actual = branch || "No specialization / branch recorded";
    if (!branch) missingInformation = "Specialization or branch";
    else if (!asArray(requirement.eligibleBranches).length) {
      status = "Insufficient information";
      missingInformation = "The JD's eligible branches";
    } else if (asArray(requirement.eligibleBranches).some((value) => containsPhrase(branch, value))) {
      status = "Matched";
      explanation = "The recorded branch matches one of the eligible branches stated in the JD.";
      missingInformation = "";
      recommendation = "No action needed; verify the exact branch wording if the application form uses a fixed list.";
    } else {
      status = "Not matched";
      explanation = "The recorded branch is not among the eligible branches explicitly stated in the JD.";
      missingInformation = "";
      recommendation = "Ask the employer whether related branches are accepted.";
    }
  } else if (type === "MINIMUM_SCORE") {
    const rawScore = getEducationValue(resume, "academicScore");
    const score = optionalNumber(rawScore);
    const scale = getEducationValue(resume, "gradingScale");
    const expectedScale = safeText(requirement.scoreScale).toUpperCase();
    const expectedMaximum = optionalNumber(requirement.gradingMaximum);
    const candidateScale = scale.startsWith("CGPA") ? "CGPA" : scale === "PERCENTAGE" ? "PERCENTAGE" : "";
    const candidateMaximum = scale === "CGPA_4" ? 4 : scale === "CGPA_10" ? 10 : scale === "PERCENTAGE" ? 100 : null;
    actual = Number.isFinite(score) && scale
      ? `${score} ${scale === "PERCENTAGE" ? "%" : scale.replace("_", " ")}`
      : "No academic score recorded";
    if (!rawScore || !Number.isFinite(score) || !scale) missingInformation = "Academic score and grading scale";
    else if (optionalNumber(requirement.minimumScore) === null || expectedScale === "UNKNOWN" ||
      expectedScale !== candidateScale ||
      (expectedScale === "CGPA" && (!expectedMaximum || expectedMaximum !== candidateMaximum))) {
      missingInformation = "A directly comparable grading scale; no score conversion is assumed";
    } else if (score >= optionalNumber(requirement.minimumScore)) {
      status = "Matched";
      explanation = "The recorded score meets the stated minimum on the same grading scale.";
      missingInformation = "";
      recommendation = "Use the same grading scale when entering academic results in the application.";
    } else {
      status = "Not matched";
      explanation = "The recorded score is below the stated minimum on the same grading scale.";
      missingInformation = "";
      recommendation = "Check whether the employer allows rounding or an equivalent grading-scale evaluation.";
    }
  } else if (type === "GRADUATION_BATCH") {
    actual = years.length ? years.join(", ") : "No graduation year recorded";
    if (!years.length) missingInformation = "Graduation year";
    else {
      const from = optionalNumber(requirement.graduationYearFrom);
      const to = optionalNumber(requirement.graduationYearTo);
      if (from === null && to === null) {
        missingInformation = "The eligible graduation batch";
        return {
          requirement: safeText(requirement.exactRequirement, requirement.requirement),
          mandatory: Boolean(requirement.mandatory),
          status: "Insufficient information",
          candidateQualification: actual,
          explanation: "The extracted batch requirement has no valid year range to compare.",
          missingInformation,
          recommendation,
        };
      }
      if (years.some((year) => (!Number.isFinite(from) || year >= from) &&
          (!Number.isFinite(to) || year <= to))) {
        status = "Matched";
        explanation = "A recorded graduation year falls within the eligible batch stated in the JD.";
        missingInformation = "";
        recommendation = "Confirm the eligible batch dates with the employer if the posting is ambiguous.";
      } else {
        status = "Not matched";
        explanation = "The recorded graduation year falls outside the eligible batch stated in the JD.";
        missingInformation = "";
        recommendation = "Ask whether the employer can consider applicants from other graduation batches.";
      }
    }
  } else if (type === "GRADUATION_STATUS") {
    const graduationStatus = getEducationValue(resume, "graduationStatus").toUpperCase();
    actual = graduationStatus || "Graduation status not recorded";
    if (!graduationStatus) missingInformation = "Expected or completed graduation status";
    else if (asArray(requirement.eligibleGraduationStatuses).includes(graduationStatus)) {
      status = "Matched";
      explanation = "The recorded graduation status is allowed by the JD.";
      missingInformation = "";
      recommendation = "Keep the expected or completed status current.";
    } else {
      status = "Not matched";
      explanation = "The recorded graduation status is not among the statuses explicitly accepted in the JD.";
      missingInformation = "";
      recommendation = "Confirm whether the employer can accept your graduation status.";
    }
  } else if (type === "BACKLOGS") {
    const rawBacklogs = getEducationValue(resume, "activeBacklogs");
    const backlogs = Number(rawBacklogs);
    actual = rawBacklogs && Number.isInteger(backlogs) && backlogs >= 0 ? String(backlogs) : "Not provided";
    if (!rawBacklogs || !Number.isInteger(backlogs) || backlogs < 0) missingInformation = "Active backlog count";
    else if (optionalNumber(requirement.maximumBacklogs) === null) {
      missingInformation = "The JD's maximum allowed backlog count";
    } else if (backlogs <= optionalNumber(requirement.maximumBacklogs)) {
      status = "Matched";
      explanation = "The recorded active backlog count is within the stated limit.";
      missingInformation = "";
      recommendation = "Provide accurate backlog information if requested by the employer.";
    } else {
      status = "Not matched";
      explanation = "The recorded active backlog count exceeds the stated limit.";
      missingInformation = "";
      recommendation = "Confirm the employer's current backlog policy before applying.";
    }
  } else if (type === "EXPERIENCE") {
    actual = `${experience.fullTimeMonths} full-time months; ${experience.internshipMonths} internship months`;
    if (!experience.datesComplete) missingInformation = "Complete, valid work-experience dates";
    else {
      const minimum = optionalNumber(requirement.minimumExperienceMonths);
      const maximum = optionalNumber(requirement.maximumExperienceMonths);
      const below = minimum !== null && experience.fullTimeMonths < minimum;
      const above = maximum !== null && experience.fullTimeMonths > maximum;
      if (below || above) {
        status = below && experience.internshipMonths > 0
          ? "Partially matched"
          : "Not matched";
        explanation = below
          ? "Documented full-time experience is below the stated minimum. Internship experience is shown separately and may require employer confirmation."
          : "Documented full-time experience exceeds the stated experience range.";
        recommendation = "Confirm whether equivalent or internship experience can be considered.";
      } else if (minimum !== null || maximum !== null) {
        status = "Matched";
        explanation = "Calculated full-time work duration is within the stated experience range.";
        missingInformation = "";
        recommendation = "Keep employment dates complete so the duration can be verified.";
      } else {
        missingInformation = "A numeric experience range in the JD";
      }
    }
  } else if (type === "FRESHER") {
    actual = experience.level;
    if (experience.fullTimeMonths > 0) {
      status = "Not applicable";
      explanation = "A fresher-only condition does not apply because full-time employment is recorded.";
      missingInformation = "";
    } else if (requirement.freshersAccepted === "YES") {
      status = "Matched";
      explanation = "The JD explicitly accepts freshers and no full-time employment is recorded.";
      missingInformation = "";
      recommendation = "Highlight relevant education, projects, and internships separately.";
    } else if (requirement.freshersAccepted === "NO") {
      status = "Not matched";
      explanation = "The JD explicitly excludes freshers and no full-time employment is recorded.";
      recommendation = "Confirm whether internships or equivalent experience meet the employer's requirement.";
    } else {
      missingInformation = "Whether freshers are accepted by the employer";
    }
  } else {
    actual = "Requires employer clarification";
    missingInformation = "Specific information needed to assess this requirement";
    recommendation = "Review the exact posting language and confirm this requirement with the employer.";
  }
  return {
    requirement: safeText(requirement.exactRequirement, requirement.requirement),
    mandatory: Boolean(requirement.mandatory),
    status,
    candidateQualification: actual,
    explanation,
    missingInformation,
    recommendation,
  };
};

const buildEligibilityAssessment = (resume, aiData, experience, experienceAnalysis) => {
  const stated = asArray(aiData?.eligibilityRequirements).map((item) =>
    assessEligibilityRequirement(item, resume, experience)
  );
  const general = verifiedRequirementRows(asArray(aiData?.eligibilityConditions), getEvidenceEntries(resume))
    .map((item) => ({
      requirement: item.requirement,
      mandatory: item.mandatory,
      status: item.status === "Matched" ? "Matched"
        : item.status === "Missing" ? "Not matched"
          : "Insufficient information",
      candidateQualification: item.evidence || "Not recorded",
      explanation: item.status === "Matched"
        ? "The resume includes evidence for this condition."
        : "The available resume evidence cannot confirm this condition.",
      missingInformation: item.status === "Insufficient Evidence" ? "Evidence relevant to this condition" : "",
      recommendation: "Verify the stated condition with the employer if the resume does not document it.",
    }));
  if (experienceAnalysis?.eligibilityGap &&
      !stated.some((item) => item.requirement && /experience/i.test(item.requirement))) {
    general.push({
      requirement: experienceAnalysis.requiredExperience,
      mandatory: true,
      status: "Not matched",
      candidateQualification: `${experience.fullTimeMonths} full-time months`,
      explanation: "The JD requires professional experience that is not documented; internships and projects are not full-time employment.",
      missingInformation: "",
      recommendation: "Confirm whether the employer accepts equivalent experience or internships.",
    });
  }
  const rows = [...stated, ...general];
  const required = rows.filter((item) => item.mandatory);
  const status = required.some((item) => item.status === "Not matched")
    ? "Not eligible based on stated requirements"
    : required.some((item) => item.status === "Insufficient information")
      ? "Insufficient information"
      : required.some((item) => item.status === "Partially matched")
        ? "Potentially eligible — confirmation required"
        : "Eligible based on stated requirements";
  const explanation = rows.length
    ? "Eligibility is assessed only against requirements explicitly stated in the job description. Missing optional information does not make a candidate ineligible."
    : Array.isArray(aiData?.eligibilityRequirements)
      ? "No academic or experience restrictions were explicitly identified in the job description."
      : "Eligibility requirements have not been fully extracted; review the posting before relying on this assessment.";
  return {
    status: Array.isArray(aiData?.eligibilityRequirements) ? status : "Insufficient information",
    explanation,
    candidateExperience: experience.level,
    fullTimeExperienceMonths: experience.fullTimeMonths,
    internshipExperienceMonths: experience.internshipMonths,
    requirements: rows,
  };
};

const computeOverall = (sections) => {
  const weights = { technicalSkills: 45, projects: 25, workExperience: 20, education: 10 };
  const assessed = Object.entries(weights).filter(
    ([key]) => typeof sections[key]?.score === "number"
  );
  const totalWeight = assessed.reduce((total, [, weight]) => total + weight, 0);
  if (!totalWeight) return null;
  return Math.round(
    assessed.reduce((total, [key, weight]) => total + sections[key].score * weight, 0) /
      totalWeight
  );
};

export const analyzeDetailedJobDescription = (
  resume = {},
  jobDescription = "",
  aiData = null,
  jobTitle = ""
) => {
  const description = safeText(jobDescription);
  const entries = getEvidenceEntries(resume);
  const resumeHasEvidence = hasTechnicalEvidence(resume);
  const isAiEnhanced =
    aiData &&
    typeof aiData === "object" &&
    Array.isArray(aiData.requirements) &&
    aiData.jobProfile;
  const sourceRequirements = isAiEnhanced
    ? aiData.requirements
    : fallbackRequirements(resume, description);
  const requirements = sourceRequirements
    .filter((item) => isText(item?.name))
    .slice(0, 35)
    .map((item) => {
      const name = safeText(item.name);
      const category = safeText(item.category, "Technical skill");
      const classification = isPreferred(item.classification)
        ? "preferred"
        : /required|mandatory/i.test(safeText(item.classification))
          ? "required"
          : "unclassified";
      const evidenceResult = isAiEnhanced && isAnalysisStageComplete(aiData, "SKILL_EVIDENCE")
        ? getAiRequirementStatus(item, entries, resumeHasEvidence)
        : (() => {
            const evidence = findEvidence(name, entries);
            return {
              status: evidence.length ? "Matched" : resumeHasEvidence ? "Missing" : "Insufficient Evidence",
              evidence,
            };
          })();
      const priority = /^(high|medium|low)$/i.test(safeText(item.priority))
        ? safeText(item.priority)
        : classification === "required"
          ? "High"
          : classification === "preferred"
            ? "Medium"
            : "Low";
      return {
        name,
        category,
        classification,
        alternativeGroup: safeText(item.alternativeGroup),
        exactRequirement: safeText(item.exactRequirement, `${name} is listed in the job description.`),
        status: evidenceResult.status,
        evidence: evidenceResult.evidence.map((entry) => ({
          section: entry.section,
          label: entry.label,
          text: entry.text,
        })),
        explanation: safeText(
          item.matchExplanation,
          evidenceResult.status === "Matched"
            ? "This requirement is explicitly named in the resume."
            : evidenceResult.status === "Insufficient Evidence"
              ? "The resume has no technical evidence to compare. Add actual skills, projects, work or certification details."
              : evidenceResult.status === "Missing"
                ? "This requirement was not found in the supplied resume sections."
                : "Related resume evidence was found, but it does not explicitly establish this skill."
        ),
        recommendation: safeText(
          item.improvementRecommendation,
          `If you have used ${name}, add a truthful example; otherwise plan a learning project before listing it as a skill.`
        ),
        priority,
        isTechnical: technicalCategory(category),
      };
    });

  const technicalRequirements = requirements.filter((item) => item.isTechnical);
  const coverage = requirementCoverage(
    technicalRequirements.filter((item) => item.classification === "required" ||
      item.classification === "preferred" || item.classification === "unclassified")
  );
  let technicalScore = null;
  let technicalExplanation = "";
  if (!technicalRequirements.length) {
    technicalExplanation = "No technical requirements were identified. Add a detailed technical requirements section if this role has one; technical skills are excluded from the overall score.";
  } else if (!resumeHasEvidence) {
    technicalExplanation = "Technical requirements were identified, but the resume contains no technical skills, project descriptions, work descriptions, or certifications to compare. Add genuine evidence to enable a score; requirements are marked Insufficient Evidence rather than assumed missing.";
  } else {
    technicalScore = weightedTechnicalScore(technicalRequirements);
    technicalExplanation = `${coverage.required.matched} required, ${coverage.preferred.matched} preferred, and ${coverage.unclassified.matched} unclassified skills are matched. Required requirements receive 3x weight; preferred 1x; unclassified 2x. Partial matches earn half credit. Skills in an explicit alternative group count as one requirement; any evidenced option satisfies that group.`;
  }

  const roleProfile = inferRoleProfile(jobTitle, description, isAiEnhanced ? aiData : null);
  const experienceSummary = candidateExperience(resume);
  const projectResults = buildProjectResults(resume, requirements, isAiEnhanced ? aiData : null);
  const experience = buildExperienceAnalysis(
    resume,
    isAiEnhanced && isAnalysisStageComplete(aiData, "CANDIDATE_ANALYSIS")
      ? aiData.experienceAnalysis
      : null,
    roleProfile,
    requirements
  );
  const education = buildEducationAnalysis(
    resume,
    isAiEnhanced && isAnalysisStageComplete(aiData, "CANDIDATE_ANALYSIS") ? aiData : null,
    entries,
    description
  );
  const eligibilityAssessment = buildEligibilityAssessment(
    resume,
    isAiEnhanced && isAnalysisStageComplete(aiData, "REQUIREMENTS") ? aiData : null,
    experienceSummary,
    experience
  );
  const sections = {
    technicalSkills: {
      score: technicalScore,
      explanation: technicalExplanation,
      requiredCoverage: coverage.required,
      preferredCoverage: coverage.preferred,
      unclassifiedCoverage: coverage.unclassified,
      matched: technicalRequirements.filter((item) => item.status === "Matched"),
      partial: technicalRequirements.filter((item) => item.status === "Partial Match"),
      missing: technicalRequirements.filter((item) => item.status === "Missing"),
      insufficient: technicalRequirements.filter((item) => item.status === "Insufficient Evidence"),
      importantGaps: list(aiData?.technicalAnalysis?.importantGaps, 8),
      improvementSuggestions: list(aiData?.technicalAnalysis?.improvementSuggestions, 8),
    },
    projects: projectResults,
    workExperience: experience,
    education,
  };
  const overallScore = computeOverall(sections);
  const mandatoryFailures = [
    ...verifiedRequirementRows(asArray(aiData?.eligibilityConditions), entries)
      .filter((item) => item.mandatory && item.status === "Missing"),
    ...education.requirements.filter((item) => item.mandatory && item.status === "Missing"),
  ];
  if (experience.eligibilityGap) {
    mandatoryFailures.push({
      requirement: roleProfile.experienceRequirement,
      mandatory: true,
      status: "Missing",
    });
  }
  const eligibilityStatus = eligibilityAssessment.status;
  const rejectionReasons = eligibilityAssessment.requirements
    .filter((item) => item.mandatory && item.status === "Not matched")
    .map((item) => `${item.requirement} is not met based on the information recorded in the resume.`);
  const scoredAreas = Object.entries(sections)
    .filter(([, section]) => typeof section.score === "number")
    .sort((a, b) => b[1].score - a[1].score);
  const strongestAreas = scoredAreas.filter(([, section]) => section.score >= 60).map(([name]) => name);
  const biggestGaps = [
    ...sections.technicalSkills.missing.slice(0, 5).map((item) => item.name),
    ...sections.technicalSkills.partial.slice(0, 3).map((item) => `${item.name} (partial evidence)`),
    ...sections.technicalSkills.importantGaps,
    ...projectResults.items.flatMap((item) => item.missingCapabilities.slice(0, 2)),
    ...experience.experienceGaps,
    ...education.missingRequirements,
  ].filter((item, index, items) => isText(item) && items.indexOf(item) === index).slice(0, 8);

  const recommendations = isAiEnhanced && isAnalysisStageComplete(aiData, "RECOMMENDATIONS")
    ? asArray(aiData.recommendations).slice(0, 8).map((item) => ({
        skillName: safeText(item?.skillName, "Role preparation"),
        priority: /^(high|medium|low)$/i.test(safeText(item?.priority))
          ? safeText(item.priority)
          : "Medium",
        whyRelevant: safeText(item?.whyRelevant),
        resumeEvidence: hasVerifiedQuote(item?.resumeEvidence, entries)
          ? safeText(item.resumeEvidence)
          : "",
        subtopics: list(item?.subtopics, 6),
        tools: list(item?.tools, 6),
        practicalTask: safeText(item?.practicalTask),
        projectIdea: safeText(item?.projectIdea),
        estimatedDuration: safeText(item?.estimatedDuration, "Estimate not provided"),
        expectedOutcome: safeText(item?.expectedOutcome),
      }))
    : fallbackRecommendations(requirements, entries);
  const hasAiRecommendations =
    isAiEnhanced && isAnalysisStageComplete(aiData, "RECOMMENDATIONS");
  const roadmap = {
    immediateImprovements: list(aiData?.roadmap?.immediateImprovements, 6),
    learningSequence: list(aiData?.roadmap?.learningSequence, 8),
    implementationTasks: list(aiData?.roadmap?.implementationTasks, 8),
    existingProjectImprovements: list(aiData?.roadmap?.existingProjectImprovements, 6),
    portfolioProjects: list(aiData?.roadmap?.portfolioProjects, 4),
    estimatedPreparationDuration: safeText(
      aiData?.roadmap?.estimatedPreparationDuration,
      recommendations.length ? "Estimate: depends on current skill level and available study time." : "No learning duration estimate is available."
    ),
    interviewTopics: list(aiData?.roadmap?.interviewTopics, 8),
  };
  if (!hasAiRecommendations) {
    roadmap.immediateImprovements = biggestGaps.slice(0, 5).map(
      (gap) => `Add genuine evidence for ${gap} or describe a practical learning task.`
    );
    roadmap.learningSequence = recommendations.map(
      (item) => `${item.skillName}: fundamentals, then a small implementation`
    );
    roadmap.implementationTasks = recommendations.map((item) => item.practicalTask);
    roadmap.estimatedPreparationDuration = recommendations.length
      ? "Estimate unavailable in rule-based fallback; choose a learning duration based on your current level."
      : "No additional technical preparation estimate is available.";
  }
  const readiness = eligibilityStatus === "Not eligible based on stated requirements"
    ? "A stated mandatory eligibility requirement is not met. Confirm the employer's policy before applying."
    : eligibilityStatus === "Insufficient information"
      ? "Eligibility cannot be confirmed because required academic or experience details are missing."
      : eligibilityStatus === "Potentially eligible — confirmation required"
        ? "Potentially eligible, but confirm the partially matched mandatory requirement with the employer."
    : overallScore === null
      ? "Add resume details and a complete job description before judging readiness."
      : requirements.some((item) => item.status === "Insufficient Evidence")
        ? "Readiness is uncertain because some resume sections are missing. Add genuine evidence and reassess."
        : overallScore >= 75
          ? "Good evidence alignment. Tailor the resume to the role and verify every requirement before applying."
          : "Build evidence for the highest-priority gaps, then reassess. This advisory score is not a hiring prediction.";

  return {
    source: isAiEnhanced
      ? isAnalysisStageComplete(aiData, "RECOMMENDATIONS")
        ? "AI-enhanced"
        : "AI analysis in progress — rule-based fallback for unfinished sections"
      : "Rule-based fallback",
    jobProfile: roleProfile,
    requirements,
    softSkills: list(aiData?.softSkills, 12),
    responsibilities: list(aiData?.jobProfile?.responsibilities, 8),
    eligibilityConditions: verifiedRequirementRows(asArray(aiData?.eligibilityConditions), entries),
    sections,
    eligibilityAssessment,
    overallScore,
    eligibilityStatus,
    strongestAreas,
    biggestGaps,
    rejectionReasons,
    readiness,
    recommendations,
    roadmap,
    note: "Compatibility scores are deterministic advisory estimates based on documented evidence; they are not hiring probabilities or employer ATS scores.",
  };
};
