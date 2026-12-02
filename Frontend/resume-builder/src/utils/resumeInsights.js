const technicalSkills = [
  { name: "JavaScript", aliases: ["JavaScript", "Java Script", "JS", "ECMAScript"] },
  { name: "TypeScript", aliases: ["TypeScript", "TS"] },
  { name: "React", aliases: ["React", "React.js", "ReactJS"] },
  { name: "Angular", aliases: ["Angular", "Angular.js", "AngularJS"] },
  { name: "Vue.js", aliases: ["Vue", "Vue.js", "VueJS"] },
  { name: "Next.js", aliases: ["Next.js", "NextJS"] },
  { name: "Node.js", aliases: ["Node.js", "NodeJS", "Node JS"] },
  { name: "Express.js", aliases: ["Express", "Express.js", "ExpressJS"] },
  { name: "Java", aliases: ["Java"] },
  { name: "Spring Boot", aliases: ["Spring Boot", "Spring"] },
  { name: "Python", aliases: ["Python", "Python 3"] },
  { name: "Django", aliases: ["Django"] },
  { name: "Flask", aliases: ["Flask"] },
  { name: "C++", aliases: ["C++", "Cpp"] },
  { name: "C#", aliases: ["C#", "C Sharp"] },
  { name: ".NET", aliases: [".NET", "dotnet", "ASP.NET"] },
  { name: "SQL", aliases: ["SQL"] },
  { name: "MySQL", aliases: ["MySQL"] },
  { name: "PostgreSQL", aliases: ["PostgreSQL", "Postgres", "Postgre"] },
  { name: "Microsoft SQL Server", aliases: ["Microsoft SQL Server", "SQL Server", "MSSQL"] },
  { name: "MongoDB", aliases: ["MongoDB", "Mongo"] },
  { name: "Redis", aliases: ["Redis"] },
  { name: "Oracle", aliases: ["Oracle Database", "Oracle DB"] },
  { name: "AWS", aliases: ["AWS", "Amazon Web Services"] },
  { name: "Azure", aliases: ["Microsoft Azure", "Azure"] },
  { name: "Google Cloud", aliases: ["Google Cloud", "GCP"] },
  { name: "Docker", aliases: ["Docker"] },
  { name: "Kubernetes", aliases: ["Kubernetes", "K8s"] },
  { name: "Git", aliases: ["Git"] },
  { name: "REST API", aliases: ["REST API", "RESTful API", "REST"] },
  { name: "GraphQL", aliases: ["GraphQL"] },
  { name: "HTML", aliases: ["HTML", "HTML5"] },
  { name: "CSS", aliases: ["CSS", "CSS3"] },
  { name: "Tailwind CSS", aliases: ["Tailwind CSS", "Tailwind"] },
  { name: "Sass", aliases: ["Sass", "SCSS"] },
  { name: "PHP", aliases: ["PHP"] },
  { name: "Ruby", aliases: ["Ruby"] },
  { name: "Ruby on Rails", aliases: ["Ruby on Rails", "Rails"] },
  { name: "Go", aliases: ["Golang", "Go"] },
  { name: "Rust", aliases: ["Rust"] },
  { name: "Linux", aliases: ["Linux"] },
  { name: "Machine Learning", aliases: ["Machine Learning", "ML"] },
  { name: "TensorFlow", aliases: ["TensorFlow"] },
  { name: "PyTorch", aliases: ["PyTorch"] },
  { name: "Pandas", aliases: ["Pandas"] },
  { name: "Apache Spark", aliases: ["Apache Spark", "Spark"] },
  { name: "Apache Kafka", aliases: ["Apache Kafka", "Kafka"] },
  { name: "Jenkins", aliases: ["Jenkins"] },
  { name: "GitHub Actions", aliases: ["GitHub Actions"] },
  { name: "Terraform", aliases: ["Terraform"] },
  { name: "Ansible", aliases: ["Ansible"] },
  { name: "CI/CD", aliases: ["CI/CD", "continuous integration"] },
  { name: "Jest", aliases: ["Jest"] },
  { name: "Cypress", aliases: ["Cypress"] },
  { name: "Playwright", aliases: ["Playwright"] },
  { name: "JUnit", aliases: ["JUnit"] },
  { name: "Android", aliases: ["Android"] },
  { name: "Kotlin", aliases: ["Kotlin"] },
  { name: "Swift", aliases: ["Swift"] },
  { name: "React Native", aliases: ["React Native"] },
  { name: "Figma", aliases: ["Figma"] },
];

const hasText = (value) => typeof value === "string" && value.trim().length > 0;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const matchesKeyword = (text, keyword) => {
  if (!text || !keyword) return false;
  const pattern = escapeRegex(keyword).replace(/\s+/g, "\\s+");
  return new RegExp(`(^|[^a-z0-9])${pattern}($|[^a-z0-9])`, "i").test(text);
};

const matchesAlias = (text, alias) => {
  if (alias.toLowerCase() === "js") {
    return /(^|[^a-z0-9.])js($|[^a-z0-9])/i.test(text);
  }
  return matchesKeyword(text, alias);
};

const getObjectText = (value) => {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return "";
  return Object.values(value)
    .filter((item) => typeof item === "string")
    .join(" ");
};

const getResumeText = (resume = {}) => {
  const data = resume && typeof resume === "object" ? resume : {};
  const sections = [
    data.profileInfo,
    ...(Array.isArray(data.workExperience) ? data.workExperience : []),
    ...(Array.isArray(data.education) ? data.education : []),
    ...(Array.isArray(data.skills) ? data.skills : []),
    ...(Array.isArray(data.projects) ? data.projects : []),
    ...(Array.isArray(data.certifications) ? data.certifications : []),
    ...(Array.isArray(data.languages) ? data.languages : []),
  ];
  return sections.map(getObjectText).join(" ");
};

const hasResumeContent = (resume = {}) => {
  const data = resume && typeof resume === "object" ? resume : {};
  const sections = [
    data.profileInfo,
    ...(Array.isArray(data.workExperience) ? data.workExperience : []),
    ...(Array.isArray(data.education) ? data.education : []),
    ...(Array.isArray(data.skills) ? data.skills : []),
    ...(Array.isArray(data.projects) ? data.projects : []),
    ...(Array.isArray(data.certifications) ? data.certifications : []),
    ...(Array.isArray(data.languages) ? data.languages : []),
  ];
  return sections.some((section) => hasText(getObjectText(section)));
};

const findSkills = (text) =>
  technicalSkills
    .filter((skill) => skill.aliases.some((alias) => matchesAlias(text, alias)))
    .map((skill) => skill.name);

const preferredHeading =
  /^(?:preferred(?:\s+(?:skills?|qualifications?|requirements?))?|nice[- ]to[- ]have(?:\s+skills?)?|bonus(?:\s+skills?)?|desired(?:\s+skills?| qualifications?)?|good\s+to\s+have|additional\s+qualifications?)\s*[:\-–—]?$/i;
const requiredHeading =
  /^(?:required(?:\s+(?:skills?|qualifications?|requirements?))?|requirements?|minimum\s+(?:qualifications?|requirements?)|basic\s+qualifications?|must[- ]have(?:\s+skills?)?|what\s+you(?:'|’)ll\s+need|what\s+we(?:'|’)re\s+looking\s+for|qualifications?)\s*[:\-–—]?$/i;
const generalHeading =
  /^(?:about\s+(?:the\s+)?(?:role|job|team|company)|responsibilities|what\s+you(?:'|’)ll\s+do|who\s+you\s+are|the\s+role|job\s+overview|role\s+overview|benefits|company\s+overview)\s*[:\-–—]?$/i;

const splitJobDescription = (description) => {
  const groups = { required: [], preferred: [], unclassified: [] };
  let currentGroup = "unclassified";

  for (const rawLine of description.split(/\r?\n/)) {
    const line = rawLine.trim().replace(/^[\s#*•-]+/, "").trim();
    if (!line) continue;

    if (preferredHeading.test(line)) {
      currentGroup = "preferred";
      continue;
    }
    if (requiredHeading.test(line)) {
      currentGroup = "required";
      continue;
    }
    if (generalHeading.test(line)) {
      currentGroup = "unclassified";
      continue;
    }

    const inlineMatch = line.match(
      /^(required|requirements?|qualifications?|minimum\s+qualifications?|must[- ]have|preferred|nice[- ]to[- ]have|bonus)\s*(?:skills?|qualifications?|requirements?)?\s*(?::|-|–|—)\s*(.+)$/i
    );
    if (inlineMatch) {
      const label = inlineMatch[1].toLowerCase();
      const group = /preferred|nice|bonus/.test(label) ? "preferred" : "required";
      groups[group].push(inlineMatch[2]);
    } else {
      groups[currentGroup].push(line);
    }
  }

  return groups;
};

const getUniqueSkills = (text) => [...new Set(findSkills(text))];

const getSkillAnalysis = (resume, description) => {
  const groups = splitJobDescription(description);
  const allDescriptionSkills = getUniqueSkills(description);
  const requiredSkills = getUniqueSkills(groups.required.join(" "));
  const preferredSkills = getUniqueSkills(groups.preferred.join(" ")).filter(
    (skill) => !requiredSkills.includes(skill)
  );
  const unclassifiedSkills = allDescriptionSkills.filter(
    (skill) => !requiredSkills.includes(skill) && !preferredSkills.includes(skill)
  );
  const resumeText = getResumeText(resume);
  const matched = (skills) =>
    skills.filter((skill) =>
      technicalSkills
        .find((entry) => entry.name === skill)
        ?.aliases.some((alias) => matchesAlias(resumeText, alias))
    );
  const requiredMatched = matched(requiredSkills);
  const preferredMatched = matched(preferredSkills);
  const unclassifiedMatched = matched(unclassifiedSkills);
  const percentage = (items, found) =>
    items.length && hasTechnicalEvidence(resume)
      ? Math.round((found.length / items.length) * 100)
      : null;

  return {
    required: {
      skills: requiredSkills,
      matchedSkills: requiredMatched,
      missingSkills: requiredSkills.filter((skill) => !requiredMatched.includes(skill)),
      matchPercentage: percentage(requiredSkills, requiredMatched),
    },
    preferred: {
      skills: preferredSkills,
      matchedSkills: preferredMatched,
      missingSkills: preferredSkills.filter((skill) => !preferredMatched.includes(skill)),
      matchPercentage: percentage(preferredSkills, preferredMatched),
    },
    unclassified: {
      skills: unclassifiedSkills,
      matchedSkills: unclassifiedMatched,
      missingSkills: unclassifiedSkills.filter((skill) => !unclassifiedMatched.includes(skill)),
      matchPercentage: percentage(unclassifiedSkills, unclassifiedMatched),
    },
  };
};

const getSectionText = (items) =>
  Array.isArray(items) ? items.map(getObjectText).filter(hasText).join(" ") : "";

const getExperienceEvidence = (items) =>
  Array.isArray(items)
    ? items
        .map((item) => item?.description)
        .filter((description) => hasText(description) && description.trim().length >= 20)
        .join(" ")
    : "";

const hasTechnicalEvidence = (resume = {}) => {
  const data = resume && typeof resume === "object" ? resume : {};
  const hasListedSkill =
    Array.isArray(data.skills) && data.skills.some((skill) => hasText(skill?.name));
  const narrativeSections = [
    data.profileInfo?.summary,
    getExperienceEvidence(data.workExperience),
    getExperienceEvidence(data.projects),
    getSectionText(data.certifications),
  ];
  return hasListedSkill || narrativeSections.some((text) => hasText(text) && text.trim().length >= 12);
};

const getSectionMatch = (text, skills) => {
  if (!hasText(text) || text.trim().length < 12 || skills.length === 0) return null;
  const found = skills.filter((skill) =>
    technicalSkills
      .find((entry) => entry.name === skill)
    ?.aliases.some((alias) => matchesAlias(text, alias))
  );
  return Math.round((found.length / skills.length) * 100);
};

const educationRequirementPatterns = [
  {
    name: "Doctorate / PhD",
    pattern: /\b(?:ph\.?d\.?|doctorate|doctoral degree)\b/i,
  },
  {
    name: "Master's degree",
    pattern: /\b(?:master(?:'s)?(?: degree)?|m\.?s\.?|m\.?sc\.?|mba)\b/i,
  },
  {
    name: "Bachelor's degree",
    pattern: /\b(?:bachelor(?:'s)?(?: degree)?|b\.?s\.?|b\.?sc\.?|b\.?tech|b\.?e\.?)\b/i,
  },
  {
    name: "Associate degree",
    pattern: /\bassociate(?:'s)? degree\b/i,
  },
  {
    name: "High school diploma",
    pattern: /\bhigh school diploma\b/i,
  },
  {
    name: "Computer Science",
    pattern: /\bcomputer science\b/i,
  },
  {
    name: "Software Engineering",
    pattern: /\bsoftware engineering\b/i,
  },
  {
    name: "Information Technology",
    pattern: /\binformation technology\b/i,
  },
  {
    name: "Related field",
    pattern: /\brelated field\b/i,
  },
];

const getEducationCompatibility = (resume, description) => {
  const requirements = educationRequirementPatterns.filter(({ pattern }) =>
    pattern.test(description)
  );
  const educationText = getSectionText(resume.education);
  const hasDegreeDetails =
    Array.isArray(resume.education) && resume.education.some((item) => hasText(item?.degree));
  if (requirements.length === 0 || !hasDegreeDetails || !hasText(educationText)) return null;
  const matched = requirements.filter(({ pattern }) => pattern.test(educationText));
  return Math.round((matched.length / requirements.length) * 100);
};

const getRecommendations = (resume, skillAnalysis, sections) => {
  const recommendations = [];
  const allMissingSkills = [
    ...skillAnalysis.required.missingSkills,
    ...skillAnalysis.preferred.missingSkills,
    ...skillAnalysis.unclassified.missingSkills,
  ];

  if (skillAnalysis.required.missingSkills.length) {
    const skills = skillAnalysis.required.missingSkills.slice(0, 4).join(", ");
    recommendations.push(
      `Your resume does not mention these required skills: ${skills}. If you have hands-on experience with them, add accurate examples; otherwise, do not claim them.`
    );
  }
  if (skillAnalysis.preferred.missingSkills.length) {
    recommendations.push(
      `Preferred skills not found: ${skillAnalysis.preferred.missingSkills
        .slice(0, 4)
        .join(", ")}. Include them only if they reflect your real experience.`
    );
  }
  if (skillAnalysis.unclassified.missingSkills.length) {
    recommendations.push(
      `Consider reviewing these other job keywords: ${skillAnalysis.unclassified.missingSkills
        .slice(0, 4)
        .join(", ")}. Add relevant evidence only when it is accurate.`
    );
  }

  const projects = Array.isArray(resume.projects) ? resume.projects : [];
  const experience = Array.isArray(resume.workExperience) ? resume.workExperience : [];
  if (!hasText(getExperienceEvidence(projects))) {
    recommendations.push(
      "Add a relevant project with its tools and outcomes, if you have one that demonstrates the job requirements."
    );
  } else if (sections.projects !== null && sections.projects < 50) {
    recommendations.push(
      "Your projects do not currently mention many job-description skills. Highlight relevant tools and outcomes from projects you actually completed."
    );
  }
  if (!hasText(getExperienceEvidence(experience))) {
    recommendations.push(
      "If you have relevant employment, internship, or volunteer experience, describe your role and specific contributions."
    );
  } else if (sections.workExperience !== null && sections.workExperience < 50) {
    recommendations.push(
      "Connect your existing work experience to the role by describing relevant responsibilities and measurable results."
    );
  }
  if (sections.education !== null && sections.education < 100) {
    recommendations.push(
      "Review the listed education requirements. Include accurate degrees or equivalent qualifications you have earned."
    );
  }
  if (!allMissingSkills.length && recommendations.length === 0) {
    recommendations.push(
      "Your resume mentions the identified job skills. Tailor your summary to this role using only accurate experience."
    );
  }

  return recommendations.slice(0, 6);
};

export const getResumeInsights = (resume = {}) => {
  resume = resume && typeof resume === "object" ? resume : {};
  const profile = resume.profileInfo || {};
  const contact = resume.contactInfo || {};
  const experiences = Array.isArray(resume.workExperience) ? resume.workExperience : [];
  const education = Array.isArray(resume.education) ? resume.education : [];
  const skills = Array.isArray(resume.skills) ? resume.skills : [];
  const projects = Array.isArray(resume.projects) ? resume.projects : [];
  const certifications = Array.isArray(resume.certifications) ? resume.certifications : [];
  const languages = Array.isArray(resume.languages) ? resume.languages : [];
  const interests = Array.isArray(resume.interests) ? resume.interests : [];

  const completionItems = [
    { complete: hasText(profile.fullName) && hasText(profile.designation), suggestion: "Add your full name and professional designation." },
    { complete: hasText(profile.summary), suggestion: "Write a short professional summary." },
    { complete: hasText(contact.email) && hasText(contact.phone) && hasText(contact.location), suggestion: "Add your email, phone number, and location." },
    { complete: experiences.some((item) => hasText(item?.company) && hasText(item?.role) && hasText(item?.description)), suggestion: "Add a work experience entry with a role, company, and description." },
    { complete: education.some((item) => hasText(item?.degree) && hasText(item?.institution)), suggestion: "Add your degree and educational institution." },
    { complete: skills.some((item) => hasText(item?.name)), suggestion: "List at least one technical or professional skill." },
    { complete: projects.some((item) => hasText(item?.title) && hasText(item?.description)), suggestion: "Add a project with a title and description." },
  ];

  const scoreItems = [
    { complete: hasText(profile.fullName), weight: 8, suggestion: "Add your full name." },
    { complete: hasText(profile.designation), weight: 7, suggestion: "Add your target role or designation." },
    { complete: hasText(profile.summary) && profile.summary.trim().length >= 50, weight: 10, suggestion: "Expand your professional summary to at least 50 characters." },
    { complete: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typeof contact.email === "string" ? contact.email.trim() : ""), weight: 8, suggestion: "Add a valid email address." },
    { complete: hasText(contact.phone), weight: 5, suggestion: "Add a phone number." },
    { complete: hasText(contact.location), weight: 5, suggestion: "Add your location." },
    { complete: experiences.some((item) => hasText(item?.company) && hasText(item?.role) && typeof item?.description === "string" && item.description.trim().length >= 40), weight: 15, suggestion: "Describe your work experience with responsibilities or achievements (40+ characters)." },
    { complete: education.some((item) => hasText(item?.degree) && hasText(item?.institution)), weight: 10, suggestion: "Add your degree and educational institution." },
    { complete: skills.some((item) => hasText(item?.name)), weight: 10, suggestion: "List at least one skill." },
    { complete: projects.some((item) => hasText(item?.title) && typeof item?.description === "string" && item.description.trim().length >= 30), weight: 10, suggestion: "Add a project with a detailed description (30+ characters)." },
    { complete: hasText(contact.linkedIn) || hasText(contact.linkedin) || hasText(contact.github) || hasText(contact.website), weight: 5, suggestion: "Add a LinkedIn, GitHub, or portfolio link." },
    { complete: certifications.some((item) => hasText(item?.title)), weight: 3, suggestion: "Add a relevant certification if you have one." },
    { complete: languages.some((item) => hasText(item?.name)) || interests.some((item) => hasText(item)), weight: 4, suggestion: "Add a language or professional interest." },
  ];

  const completionPercentage = Math.round(
    (completionItems.filter((item) => item.complete).length / completionItems.length) * 100
  );
  const score = scoreItems.reduce((total, item) => total + (item.complete ? item.weight : 0), 0);
  const suggestions = [
    ...completionItems.filter((item) => !item.complete).map((item) => item.suggestion),
    ...scoreItems.filter((item) => !item.complete).map((item) => item.suggestion),
  ].filter((suggestion, index, list) => list.indexOf(suggestion) === index);

  if (suggestions.length === 0) {
    suggestions.push("Your resume covers the key sections. Tailor your skills and achievements to each job.");
  }

  return { score, completionPercentage, suggestions: suggestions.slice(0, 6) };
};

export const analyzeJobDescription = (resume = {}, jobDescription = "") => {
  const description = typeof jobDescription === "string" ? jobDescription.trim() : "";
  const emptySkills = {
    required: { skills: [], matchedSkills: [], missingSkills: [], matchPercentage: null },
    preferred: { skills: [], matchedSkills: [], missingSkills: [], matchPercentage: null },
    unclassified: { skills: [], matchedSkills: [], missingSkills: [], matchPercentage: null },
  };

  if (!description) {
    return {
      skills: emptySkills,
      sections: { technicalSkills: null, projects: null, workExperience: null, education: null },
      overallScore: null,
      recommendations: [],
    };
  }

  const skills = getSkillAnalysis(resume, description);
  const resumeHasContent = hasResumeContent(resume);
  const skillCount = skills.required.skills.length +
    skills.preferred.skills.length +
    skills.unclassified.skills.length;
  const hasSkillEvidence = hasTechnicalEvidence(resume);
  const sectionSkills = [
    ...skills.required.skills,
    ...skills.preferred.skills,
    ...skills.unclassified.skills,
  ];
  const uniqueSectionSkills = [...new Set(sectionSkills)];
  const requiredWeight = 3;
  const preferredWeight = 1;
  const unclassifiedWeight = 2;
  const weightedTotal =
    skills.required.skills.length * requiredWeight +
    skills.preferred.skills.length * preferredWeight +
    skills.unclassified.skills.length * unclassifiedWeight;
  const weightedMatched =
    skills.required.matchedSkills.length * requiredWeight +
    skills.preferred.matchedSkills.length * preferredWeight +
    skills.unclassified.matchedSkills.length * unclassifiedWeight;
  const technicalSkillsScore =
    skillCount && hasSkillEvidence ? Math.round((weightedMatched / weightedTotal) * 100) : null;

  const sections = {
    technicalSkills: technicalSkillsScore,
    projects: getSectionMatch(getExperienceEvidence(resume.projects), uniqueSectionSkills),
    workExperience: getSectionMatch(getExperienceEvidence(resume.workExperience), uniqueSectionSkills),
    education: getEducationCompatibility(resume, description),
  };
  const sectionWeights = {
    technicalSkills: 45,
    projects: 20,
    workExperience: 25,
    education: 10,
  };
  const assessableSections = Object.entries(sections).filter(
    ([, score]) => typeof score === "number"
  );
  const availableWeight = assessableSections.reduce(
    (total, [name]) => total + sectionWeights[name],
    0
  );
  const overallScore = availableWeight
    ? Math.round(
        assessableSections.reduce(
          (total, [name, score]) => total + score * sectionWeights[name],
          0
        ) / availableWeight
      )
    : null;

  return {
    skills,
    sections,
    overallScore,
    recommendations: resumeHasContent
      ? getRecommendations(resume, skills, sections)
      : ["Add resume details before assessing job compatibility. Your current resume does not contain enough information to evaluate."],
  };
};

export const matchJobDescription = (resume, jobDescription) => {
  const analysis = analyzeJobDescription(resume, jobDescription);
  const { required, preferred, unclassified } = analysis.skills;
  const allSkills = [...required.skills, ...preferred.skills, ...unclassified.skills];
  const matchedSkills = [
    ...required.matchedSkills,
    ...preferred.matchedSkills,
    ...unclassified.matchedSkills,
  ];
  const missingSkills = [
    ...required.missingSkills,
    ...preferred.missingSkills,
    ...unclassified.missingSkills,
  ];

  return {
    requiredSkills: allSkills,
    matchedSkills,
    missingSkills,
    matchPercentage: analysis.sections.technicalSkills,
    ...analysis.skills,
  };
};
