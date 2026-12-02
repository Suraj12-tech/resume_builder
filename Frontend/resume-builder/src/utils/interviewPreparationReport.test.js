import test from "node:test";
import assert from "node:assert/strict";
import { createInterviewPreparationPdf } from "./interviewPreparationReport.js";

test("creates a multipage personalized guide with answers, concepts, and progress-safe questions", () => {
  const session = {
    jobTitle: "Junior Java Engineer",
    companyName: "Example Company",
    resumeTitle: "Graduate resume",
    difficulty: "BEGINNER",
    questionCount: 25,
    createdAt: "2026-01-01T00:00:00Z",
    batches: [{ index: 0, status: "COMPLETE" }, { index: 1, status: "FAILED" }],
    questions: Array.from({ length: 25 }, (_, index) => ({
      questionText: `Personalized question ${index + 1}`,
      category: index % 2 ? "PROJECT_BASED" : "TECHNICAL",
      difficulty: "BEGINNER",
      reasonForAsking: "Connects candidate facts to job needs.",
      relatedSkillOrProject: index % 2 ? "Campus Portal" : "Java",
      relatedJobRequirement: "REST API development",
      expectedAnswer: "A concise, evidence-based suggested answer.",
      importantAnswerPoints: ["Explain the design", "Discuss trade-offs"],
      commonMistakes: ["Claiming unsupported experience"],
      followUpQuestion: "What would you improve?",
    })),
  };
  const pdf = createInterviewPreparationPdf(session);
  assert.ok(pdf.output("arraybuffer").byteLength > 3000);
  assert.ok(pdf.internal.getNumberOfPages() > 1);
});

test("handles sessions with no completed questions without inventing question content", () => {
  const pdf = createInterviewPreparationPdf({
    difficulty: "INTERMEDIATE",
    questionCount: 10,
    questions: [],
    batches: [{ index: 0, status: "FAILED" }],
  });
  assert.ok(pdf.output("arraybuffer").byteLength > 500);
  assert.equal(pdf.internal.getNumberOfPages(), 1);
});
