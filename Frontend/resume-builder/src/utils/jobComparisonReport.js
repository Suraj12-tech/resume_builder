import { jsPDF } from "jspdf";
import { compareJobs } from "./jobComparison.js";

const value = (score) => (typeof score === "number" ? `${score}%` : "Not scored");
const clean = (text) => String(text || "Not provided");

export const createJobComparisonPdf = (records) => {
  const { rankedJobs, skillGaps, limitations } = compareJobs(records);
  const pdf = new jsPDF("p", "mm", "a4");
  const margin = 16;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const height = pdf.internal.pageSize.getHeight();
  let y = 20;

  const ensureSpace = (size = 8) => {
    if (y + size > height - margin) {
      pdf.addPage();
      y = margin;
    }
  };
  const addText = (content, options = {}) => {
    const lineHeight = options.lineHeight || 5;
    pdf.setFont("helvetica", options.bold ? "bold" : "normal");
    pdf.setFontSize(options.fontSize || 10);
    pdf.setTextColor(...(options.color || [55, 65, 81]));
    pdf.splitTextToSize(clean(content), width).forEach((line) => {
      ensureSpace(lineHeight);
      pdf.text(line, margin, y);
      y += lineHeight;
    });
    y += options.after === undefined ? 2 : options.after;
  };
  const heading = (content) => {
    ensureSpace(12);
    y += 2;
    addText(content, { fontSize: 13, bold: true, color: [91, 33, 182], after: 3 });
  };

  pdf.setFillColor(91, 33, 182);
  pdf.rect(0, 0, pdf.internal.pageSize.getWidth(), 10, "F");
  addText("Job Compatibility Comparison", { fontSize: 19, bold: true, color: [55, 33, 100], after: 5 });
  addText(`Generated ${new Date().toLocaleString()}`, { fontSize: 9 });
  addText("Advisory comparison of saved reports; compatibility scores are not hiring probabilities or guarantees.", { fontSize: 9 });

  if (limitations.length) {
    heading("Comparison limitations");
    limitations.forEach((limitation) => addText(`- ${limitation}`));
  }
  heading("Recommended application priority");
  rankedJobs.forEach((record) => {
    addText(`${record.rank}. ${record.jobTitle || "Untitled role"} · ${record.companyName || "Company not provided"}`, { bold: true });
    addText(`Compatibility: ${value(record.overallScore)} · Eligibility: ${record.eligibilityStatus || "Insufficient information"}`);
    addText(`Why ranked here: ${record.rankingReason}`);
    addText(`Resume: ${record.resumeTitle || "Resume"} · Analysis: ${record.createdAt ? new Date(record.createdAt).toLocaleString() : "Date unavailable"}`);
  });

  heading("Compatibility comparison");
  [
    ["Overall compatibility", (record) => record.overallScore],
    ["Technical skills", (record) => record.technicalSkillsScore ?? record.analysis?.sections?.technicalSkills?.score],
    ["Project relevance", (record) => record.projectRelevanceScore ?? record.analysis?.sections?.projects?.score],
    ["Work experience", (record) => record.workExperienceScore ?? record.analysis?.sections?.workExperience?.score],
    ["Education compatibility", (record) => record.educationCompatibilityScore ?? record.analysis?.sections?.education?.score],
  ].forEach(([label, getter]) => {
    addText(`${label}: ${rankedJobs.map((record) =>
      `${record.companyName || record.jobTitle || "Job"} — ${value(getter(record))}`
    ).join(" | ")}`, { fontSize: 9 });
  });
  rankedJobs.forEach((record) => {
    addText(`${record.jobTitle || "Untitled role"} · ${record.companyName || "Company"}`, { bold: true });
    const eligibility = record.analysis?.eligibilityAssessment;
    addText(`Eligibility: ${record.eligibilityStatus || eligibility?.status || "Insufficient information"}`);
    (eligibility?.requirements || []).forEach((item) =>
      addText(`${item.requirement}: ${item.status}${item.mandatory ? " (required)" : ""}`, { fontSize: 9 })
    );
    const skills = record.analysis?.sections?.technicalSkills || {};
    [
      ["Matched skills", skills.matched],
      ["Partially matched skills", skills.partial],
      ["Missing required skills", (skills.missing || []).filter((item) => /^(required|mandatory)$/i.test(item.classification || ""))],
      ["Missing preferred skills", (skills.missing || []).filter((item) => /preferred|nice|bonus|desired/i.test(item.classification || ""))],
    ].forEach(([label, items]) => {
      if (items?.length) addText(`${label}: ${items.map((item) => item.name).join(", ")}`, { fontSize: 9 });
    });
  });

  heading("Combined skill gaps");
  addText("Common missing skills across jobs", { bold: true });
  (skillGaps.commonMissingSkills.length ? skillGaps.commonMissingSkills : [{ skill: "No shared missing skills identified." }])
    .forEach((item) => addText(`- ${item.skill}${item.companies ? ` · ${item.companies.join(", ")}` : ""}${item.requiredCount ? ` · required by ${item.requiredCount} job(s)` : ""}`));
  addText("Preparation priorities (required skills first)", { bold: true });
  (skillGaps.prioritySkills.length ? skillGaps.prioritySkills : [{ skill: "No missing technical skills identified." }])
    .forEach((item, index) => addText(`${index + 1}. ${item.skill} — ${item.priority || (item.requiredCount ? "High" : "Medium")} priority; needed for ${item.companies?.join(", ") || "selected job"}`));
  if (skillGaps.jobSpecificMissingSkills.length) {
    addText(`Job-specific gaps: ${skillGaps.jobSpecificMissingSkills.map((item) => `${item.skill} (${item.companies.join(", ")})`).join("; ")}`, { fontSize: 9 });
  }
  if (skillGaps.crossJobStrengths.length) {
    addText(`Existing skills useful across roles: ${skillGaps.crossJobStrengths.map((item) => `${item.skill} (${item.jobCount})`).join(", ")}`);
  }
  rankedJobs.forEach((record) => {
    const recommendations = (record.analysis?.recommendations || []).map((item) => item.skillName).filter(Boolean);
    if (recommendations.length) addText(`${record.companyName || record.jobTitle} recommendations: ${recommendations.join(", ")}`, { fontSize: 9 });
  });

  const pageCount = pdf.internal.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(107, 114, 128);
    pdf.text(`Advisory estimate · Page ${page} of ${pageCount}`, margin, height - 8);
  }
  return pdf;
};

export const downloadJobComparisonReport = (records) => {
  createJobComparisonPdf(records).save("job-compatibility-comparison.pdf");
};
