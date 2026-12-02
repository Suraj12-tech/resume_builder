import { jsPDF } from "jspdf";

const cleanFilenamePart = (value) =>
  (value || "")
    .trim()
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

export const createJobAnalysisPdf = ({ companyName, jobTitle, analysis, generatedAt }) => {
  const pdf = new jsPDF("p", "mm", "a4");
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 16;
  const contentWidth = pageWidth - margin * 2;
  let y = 20;

  const addPageIfNeeded = (height) => {
    if (y + height > pageHeight - margin) {
      pdf.addPage();
      y = margin;
    }
  };

  const addText = (text, options = {}) => {
    const fontSize = options.fontSize || 10;
    const lineHeight = options.lineHeight || 5;
    pdf.setFont("helvetica", options.bold ? "bold" : "normal");
    pdf.setFontSize(fontSize);
    pdf.setTextColor(...(options.color || [55, 65, 81]));
    const lines = pdf.splitTextToSize(String(text || "Not provided"), contentWidth);
    for (const line of lines) {
      addPageIfNeeded(lineHeight);
      pdf.text(line, margin, y);
      y += lineHeight;
    }
    y += options.after === undefined ? 2 : options.after;
  };

  const addHeading = (text) => {
    addPageIfNeeded(12);
    y += 2;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(12);
    pdf.setTextColor(91, 33, 182);
    pdf.text(text, margin, y);
    y += 7;
  };

  const addList = (label, items) => {
    if (!Array.isArray(items) || !items.length) return;
    addText(label, { bold: true, after: 1 });
    items.forEach((item) => addText(`- ${item}`, { after: 1 }));
  };

  pdf.setFillColor(91, 33, 182);
  pdf.rect(0, 0, pageWidth, 10, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(19);
  pdf.setTextColor(55, 33, 100);
  pdf.text("Detailed Job Compatibility Report", margin, y);
  y += 10;
  const metadata = [
    companyName?.trim() ? `Company: ${companyName.trim()}` : "",
    jobTitle?.trim() ? `Role: ${jobTitle.trim()}` : "",
    `Generated: ${generatedAt ? new Date(generatedAt).toLocaleDateString() : new Date().toLocaleDateString()}`,
    `Analysis source: ${analysis.source || "Rule-based fallback"}`,
  ].filter(Boolean);
  metadata.forEach((detail) => addText(detail, { fontSize: 9, after: 0 }));
  y += 3;

  addHeading("Overall compatibility and readiness");
  addText(
    `Overall compatibility: ${analysis.overallScore === null ? "Not scored" : `${analysis.overallScore}%`}`,
    { fontSize: 12, bold: true, after: 2 }
  );
  addText(`Eligibility: ${analysis.eligibilityStatus}`, { bold: true });
  addText(analysis.readiness);
  addText(analysis.note, { fontSize: 8, lineHeight: 4 });

  addHeading("Role understanding");
  addText(`Title: ${analysis.jobProfile.title}`);
  addText(`Role type: ${analysis.jobProfile.roleType}`);
  addText(`Seniority: ${analysis.jobProfile.seniority}`);
  addText(`Fresher eligibility: ${analysis.jobProfile.fresherEligibility}`);
  addText(`Experience requirement: ${analysis.jobProfile.experienceRequirement}`);
  addList("Responsibilities:", analysis.responsibilities);

  addHeading("Deterministic section scores");
  const sectionRows = [
    ["Technical skills", analysis.sections.technicalSkills],
    ["Project relevance", analysis.sections.projects],
    ["Work experience relevance", analysis.sections.workExperience],
    ["Education requirements", analysis.sections.education],
  ];
  sectionRows.forEach(([label, section]) => {
    addText(`${label}: ${section.score === null ? "Not scored" : `${section.score}%`}`, { bold: true, after: 1 });
    addText(section.explanation, { fontSize: 9, after: 3 });
  });
  addText(
    "Weights: technical skills 45%, projects 25%, work experience 20%, education 10%. Non-applicable or insufficient-evidence sections are excluded and remaining weights normalized. This is an advisory estimate, not hiring probability or an employer ATS score.",
    { fontSize: 8, lineHeight: 4 }
  );

  addHeading("Technical requirements and resume evidence");
  const technicalGroups = [
    ["Matched requirements", analysis.requirements.filter((item) => item.isTechnical && item.status === "Matched")],
    ["Partial matches", analysis.requirements.filter((item) => item.isTechnical && item.status === "Partial Match")],
    ["Missing requirements", analysis.requirements.filter((item) => item.isTechnical && item.status === "Missing")],
    ["Insufficient evidence", analysis.requirements.filter((item) => item.isTechnical && item.status === "Insufficient Evidence")],
    ["Soft skills and other requirements", analysis.requirements.filter((item) => !item.isTechnical)],
  ];
  technicalGroups.forEach(([title, requirements]) => {
    if (!requirements.length) return;
    addText(title, { bold: true, color: [91, 33, 182] });
    requirements.forEach((item) => {
      addText(`${item.name} — ${item.status}; ${item.classification}; ${item.priority} priority`, { bold: true, after: 1 });
      if (item.alternativeGroup) {
        addText(`Alternative group: ${item.alternativeGroup}. Meeting any one option satisfies this group.`, { fontSize: 9 });
      }
      addText(`JD requirement: ${item.exactRequirement}`, { fontSize: 9 });
      addText(`Evidence: ${item.evidence.map((entry) => `${entry.section}: ${entry.text}`).join(" | ") || "No verified resume quote"}`, { fontSize: 9 });
      addText(`Explanation: ${item.explanation}`, { fontSize: 9 });
      addText(`Action: ${item.recommendation}`, { fontSize: 9, after: 3 });
    });
  });
  addList("Highest-priority technical gaps:", analysis.sections.technicalSkills.importantGaps);
  addList("Technical improvement actions:", analysis.sections.technicalSkills.improvementSuggestions);

  addHeading("Project-by-project review");
  if (!analysis.sections.projects.items.length) {
    addText(analysis.sections.projects.explanation);
  }
  analysis.sections.projects.items.forEach((project) => {
    addText(
      `${project.name}: ${typeof project.relevance === "number" ? `${project.relevance}% relevance` : "insufficient evidence to score"}`,
      { bold: true, after: 1 }
    );
    addText(project.explanation, { fontSize: 9 });
    addList("Relevant technologies:", project.relevantTechnologies);
    addList("JD-relevant implemented features:", project.relevantFeatures);
    addList("Verifiable project evidence:", project.evidence);
    addList("Strengths:", project.strengths);
    addList("Gaps / weaknesses:", [...project.weaknesses, ...project.missingCapabilities]);
    addList("Features to add:", project.suggestedFeatures);
    addList("Description improvements (only if accurate):", project.descriptionImprovements);
  });
  analysis.sections.projects.portfolioProjects.forEach((project, index) => {
    addText(`Suggested portfolio project ${index + 1}: ${project.objective}`, { bold: true });
    addList("Technology stack:", project.technologyStack);
    addList("Important features:", project.importantFeatures);
    addList("Requirements demonstrated:", project.requirementsDemonstrated);
  });

  addHeading("Work experience and fresher analysis");
  addText(`Candidate experience: ${analysis.sections.workExperience.candidateProfessionalExperience}`);
  if (analysis.sections.workExperience.candidateExperienceLevel) {
    addText(`Experience level: ${analysis.sections.workExperience.candidateExperienceLevel} (${analysis.sections.workExperience.experienceDurationMonths} full-time months)`);
  }
  addText(`JD requirement: ${analysis.sections.workExperience.requiredExperience}`);
  addText(analysis.sections.workExperience.explanation);
  addText(`Fresher eligibility: ${analysis.sections.workExperience.fresherEligible ? "Likely eligible / not excluded" : "Potential experience barrier; check the mandatory JD language"}`);
  addList("Internship relevance:", analysis.sections.workExperience.internships);
  addList("Transferable skills:", analysis.sections.workExperience.transferableSkills);
  addList("Experience gaps:", analysis.sections.workExperience.experienceGaps);
  addList("Practical exposure actions:", analysis.sections.workExperience.practicalExposureRecommendations);

  addHeading("Education and eligibility");
  addText(analysis.sections.education.explanation);
  if (analysis.eligibilityAssessment) {
    addText(`Overall eligibility: ${analysis.eligibilityAssessment.status}`, { bold: true });
    addText(analysis.eligibilityAssessment.explanation);
    analysis.eligibilityAssessment.requirements.forEach((item) => {
      addText(`${item.requirement}: ${item.status}${item.mandatory ? " (required)" : " (preferred)"}`, { bold: true });
      addText(`Candidate qualification: ${item.candidateQualification}`);
      addText(`Explanation: ${item.explanation}`);
      if (item.missingInformation) addText(`Missing information: ${item.missingInformation}`);
      addText(`Recommendation: ${item.recommendation}`, { after: 3 });
    });
  }
  analysis.sections.education.requirements.forEach((requirement) => {
    addText(`${requirement.requirement}: ${requirement.status}${requirement.mandatory ? " (mandatory)" : ""}`, { bold: true });
    if (requirement.evidence) addText(`Evidence: ${requirement.evidence}`, { fontSize: 9 });
  });
  addList("Confirmed mandatory gaps:", analysis.sections.education.mandatoryGaps);
  addList("Potential rejection reasons:", analysis.rejectionReasons);

  addHeading("Personalized learning recommendations");
  analysis.recommendations.forEach((item) => {
    addText(`${item.skillName} — ${item.priority} priority`, { bold: true, color: [91, 33, 182] });
    addText(`Why relevant: ${item.whyRelevant}`);
    addText(`Current resume evidence: ${item.resumeEvidence || "No exact supporting evidence identified."}`, { fontSize: 9 });
    addList("Subtopics:", item.subtopics);
    addList("Tools:", item.tools);
    addText(`Practical task: ${item.practicalTask}`);
    addText(`Project idea: ${item.projectIdea}`);
    addText(`Learning duration estimate: ${item.estimatedDuration}`);
    addText(`Expected outcome: ${item.expectedOutcome}`, { after: 3 });
  });

  addHeading("Preparation roadmap");
  addText(`Preparation duration estimate: ${analysis.roadmap.estimatedPreparationDuration}`, { bold: true });
  addList("Immediate improvements:", analysis.roadmap.immediateImprovements);
  addList("Learning sequence:", analysis.roadmap.learningSequence);
  addList("Implementation tasks:", analysis.roadmap.implementationTasks);
  addList("Existing project improvements:", analysis.roadmap.existingProjectImprovements);
  addList("Portfolio project plan:", analysis.roadmap.portfolioProjects);
  addList("Interview topics:", analysis.roadmap.interviewTopics);
  addList("Strongest assessed areas:", analysis.strongestAreas);
  addList("Biggest gaps:", analysis.biggestGaps);

  const pageCount = pdf.internal.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(107, 114, 128);
    pdf.text(`Advisory estimate · Page ${page} of ${pageCount}`, margin, pageHeight - 8);
  }
  return pdf;
};

export const downloadJobAnalysisReport = (report) => {
  const pdf = createJobAnalysisPdf(report);
  const filename = [
    cleanFilenamePart(report.companyName),
    cleanFilenamePart(report.jobTitle),
    "job-compatibility-report",
  ]
    .filter(Boolean)
    .join("-")
    .toLowerCase();
  pdf.save(`${filename || "job-compatibility-report"}.pdf`);
};
