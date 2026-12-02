import { jsPDF } from "jspdf";

const text = (value, fallback = "Not provided") =>
  typeof value === "string" && value.trim() ? value.trim() : fallback;

const CATEGORY_LABELS = {
  TECHNICAL: "Technical",
  PROJECT_BASED: "Project-based",
  DSA_PROBLEM_SOLVING: "DSA and problem-solving",
  WORK_EXPERIENCE: "Work experience",
  HR_BEHAVIORAL: "HR and behavioral",
  JOB_SPECIFIC: "Job-specific",
  MISSING_SKILL: "Missing skill",
};

export const createInterviewPreparationPdf = (session) => {
  const pdf = new jsPDF("p", "mm", "a4");
  const margin = 16;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const height = pdf.internal.pageSize.getHeight();
  let y = 20;

  const ensureSpace = (amount = 8) => {
    if (y + amount > height - margin) {
      pdf.addPage();
      y = margin;
    }
  };
  const addText = (content, options = {}) => {
    const lineHeight = options.lineHeight || 5;
    pdf.setFont("helvetica", options.bold ? "bold" : "normal");
    pdf.setFontSize(options.fontSize || 10);
    pdf.setTextColor(...(options.color || [55, 65, 81]));
    pdf.splitTextToSize(text(content), width).forEach((line) => {
      ensureSpace(lineHeight);
      pdf.text(line, margin, y);
      y += lineHeight;
    });
    y += options.after === undefined ? 2 : options.after;
  };
  const heading = (value) => {
    ensureSpace(12);
    y += 2;
    addText(value, { fontSize: 13, bold: true, color: [91, 33, 182], after: 3 });
  };
  const addList = (label, items) => {
    const values = Array.isArray(items) ? items.filter((item) => typeof item === "string" && item.trim()) : [];
    if (!values.length) return;
    addText(label, { bold: true, after: 1 });
    values.forEach((item) => addText(`- ${item}`, { fontSize: 9, after: 1 }));
  };

  pdf.setFillColor(91, 33, 182);
  pdf.rect(0, 0, pdf.internal.pageSize.getWidth(), 10, "F");
  addText("Personalized Interview Practice Guide", {
    fontSize: 18, bold: true, color: [55, 33, 100], after: 5,
  });
  addText(`Target role: ${text(session.jobTitle, "Role not provided")}`, { bold: true });
  addText(`Company: ${text(session.companyName, "Company not provided")}`);
  addText(`Resume: ${text(session.resumeTitle, "Resume")}`);
  addText(`Difficulty: ${text(session.difficulty)} · ${session.questionCount || 0} requested practice questions`);
  addText(`Created: ${session.createdAt ? new Date(session.createdAt).toLocaleString() : "Date unavailable"}`);
  addText("These are AI-generated practice prompts, not actual questions from the employer or a prediction of interview content.", { fontSize: 9 });
  addText("Expected answers are study guidance based on the saved resume facts and target job. Adapt them to your real experience.", { fontSize: 9 });

  const questions = Array.isArray(session.questions) ? session.questions : [];
  const seenConcepts = new Set();
  const recommendations = new Set();
  questions.forEach((question) => {
    if (question.relatedSkillOrProject) seenConcepts.add(question.relatedSkillOrProject);
    if (question.relatedJobRequirement) seenConcepts.add(question.relatedJobRequirement);
    if (question.category === "MISSING_SKILL" && question.relatedSkillOrProject) {
      recommendations.add(`Review ${question.relatedSkillOrProject} and practice explaining your current level honestly.`);
    }
    if (question.category === "PROJECT_BASED" && question.relatedProject) {
      recommendations.add(`Refresh the design choices, technologies, and trade-offs in ${question.relatedProject}.`);
    }
  });

  heading("Questions and suggested answers");
  questions.forEach((question, index) => {
    ensureSpace(28);
    addText(`${index + 1}. ${text(question.questionText)}`, { bold: true, color: [91, 33, 182] });
    addText(`${CATEGORY_LABELS[question.category] || text(question.category)} · ${text(question.difficulty)} · Practice question`, { fontSize: 8 });
    addText(`Why it is included: ${text(question.reasonForAsking)}`, { fontSize: 9 });
    if (question.relatedSkillOrProject) addText(`Related skill / project: ${question.relatedSkillOrProject}`, { fontSize: 9 });
    if (question.relatedJobRequirement) addText(`Related job requirement: ${question.relatedJobRequirement}`, { fontSize: 9 });
    addText(`Suggested answer: ${text(question.expectedAnswer)}`, { fontSize: 9 });
    addList("Important answer points:", question.importantAnswerPoints);
    addList("Common mistakes to avoid:", question.commonMistakes);
    if (question.followUpQuestion) addText(`Optional follow-up: ${question.followUpQuestion}`, { fontSize: 9, after: 4 });
  });

  heading("Important concepts to revise");
  addList("Based on the selected questions:", [...seenConcepts]);
  heading("Personalized preparation recommendations");
  addList("Practice focus:", [...recommendations]);
  addList("Batch status:", (session.batches || []).map((batch) =>
    `Batch ${batch.index + 1}: ${batch.status}${batch.status === "FAILED" ? " — retry it in the preparation page" : ""}`
  ));

  const pageCount = pdf.internal.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(107, 114, 128);
    pdf.text(`AI-generated practice guide · Page ${page} of ${pageCount}`, margin, height - 8);
  }
  return pdf;
};

export const downloadInterviewPreparationReport = (session) => {
  createInterviewPreparationPdf(session).save("personalized-interview-practice-guide.pdf");
};
