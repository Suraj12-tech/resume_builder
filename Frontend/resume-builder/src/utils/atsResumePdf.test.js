import assert from "node:assert/strict";
import test from "node:test";
import { createAtsResumePdf } from "./atsResumePdf.js";

const sampleResume = {
  title: "Ada's engineering resume",
  profileInfo: {
    fullName: "Ada Lovelace",
    designation: "Software Engineer",
    summary: "Builds reliable systems and developer tools.",
  },
  contactInfo: {
    location: "London",
    email: "ada@example.com",
    github: "https://github.com/ada",
  },
  skills: [{ name: "Java" }, { name: "React" }, { name: "PostgreSQL" }],
  workExperience: [{
    role: "Software Engineer",
    company: "Analytical Engines",
    employmentType: "Full-time",
    startDate: "2023-01",
    endDate: "Present",
    description: "Built and maintained a reliable application platform.",
  }],
  projects: [{
    title: "Number Engine",
    technologies: ["Java", "PostgreSQL"],
    description: "Created a reusable numerical computation service.",
  }],
  education: [{
    degree: "BSc",
    specialization: "Mathematics",
    institution: "London University",
    graduationYear: "2022",
    academicScore: "3.8",
    gradingScale: "CGPA_4",
  }],
  certifications: [{ title: "Cloud Practitioner", issuer: "Example", year: "2024" }],
  languages: [{ name: "English" }],
  interests: ["Computing history"],
};

const textPositions = (pdf) => Array.from(
  pdf.output().matchAll(/([0-9.]+) ([0-9.]+) Td\n\(([^()]*)\) Tj/g),
  ([, x, y, text]) => ({ x: Number(x), y: Number(y), text })
);

const pointsToMm = (points) => points * 25.4 / 72;
const hardWrap = (text, width = 60) => {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    if (line && `${line} ${word}`.length > width) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines.join("\n");
};

test("ATS PDF contains selectable text in logical resume reading order", () => {
  const pdf = createAtsResumePdf(sampleResume);
  const output = pdf.output();

  assert.match(output, /\(Ada Lovelace\) Tj/);
  assert.match(output, /\(ada@example\.com\) Tj/);
  const orderedSections = [
    "PROFESSIONAL SUMMARY",
    "TECHNICAL SKILLS",
    "EXPERIENCE",
    "PROJECTS",
    "EDUCATION",
    "CERTIFICATIONS",
    "LANGUAGES",
    "INTERESTS",
  ];
  let previousIndex = -1;
  for (const section of orderedSections) {
    const index = output.indexOf(`(${section}) Tj`);
    assert.ok(index > previousIndex, `${section} should follow the preceding section in PDF text`);
    previousIndex = index;
  }
  assert.match(output, /\/MediaBox \[0 0 595\.\d+ 841\.\d+\]/);
  assert.match(output, /\/Subtype \/Link/);
  assert.doesNotMatch(output, /\/Subtype \/Image/);
});

test("short resume uses 14 mm margins and right-aligns the date", () => {
  const pdf = createAtsResumePdf(sampleResume);
  const positions = textPositions(pdf);
  const section = positions.find(({ text }) => text === "PROFESSIONAL SUMMARY");
  assert.ok(section);
  assert.ok(Math.abs(pointsToMm(section.x) - 14) < 0.1);

  const date = positions.find(({ text }) => text === "2023-01 - Present");
  assert.ok(date);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  const dateRightEdge = pointsToMm(date.x) + pdf.getTextWidth(date.text);
  assert.ok(Math.abs(dateRightEdge - 196) < 0.2);
});

test("hard-wrapped summary and descriptions reflow across the full width on multiple pages", () => {
  const longResume = {
    profileInfo: {
      fullName: "Ada Lovelace",
      summary: hardWrap("Summary sentence ".repeat(100)),
    },
    workExperience: [{
      role: "Software Engineer",
      company: "Example Company",
      startDate: "2020",
      endDate: "Present",
      description: hardWrap("Experience description sentence ".repeat(160)),
    }],
    projects: [{
      title: "Long Project",
      description: hardWrap("Project description sentence ".repeat(120)),
    }],
  };
  const pdf = createAtsResumePdf(longResume);
  const positions = textPositions(pdf);
  const summaryLines = positions.filter(({ text }) => text.startsWith("Summary sentence"));
  const experienceLines = positions.filter(({ text }) => text.startsWith("Experience description"));
  const projectLines = positions.filter(({ text }) => text.startsWith("Project description"));

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9.2);
  const widestSummaryLine = Math.max(...summaryLines.map(({ text }) => pdf.getTextWidth(text)));
  assert.ok(widestSummaryLine > 182 * 0.85, `summary should use the available width; got ${widestSummaryLine} mm`);
  pdf.setFontSize(8.5);
  const widestExperienceLine = Math.max(...experienceLines.map(({ text }) => pdf.getTextWidth(text)));
  const widestProjectLine = Math.max(...projectLines.map(({ text }) => pdf.getTextWidth(text)));
  assert.ok(widestExperienceLine > 182 * 0.85);
  assert.ok(widestProjectLine > 182 * 0.85);
  assert.ok(pdf.getNumberOfPages() > 1);
  assert.match(pdf.output(), /Experience description sentence/);
  assert.match(pdf.output(), /Project description sentence/);
});

test("intentional paragraphs and bullet items remain separated when soft wraps are joined", () => {
  const resume = {
    profileInfo: {
      fullName: "Ada Lovelace",
      summary: "First paragraph continued on the next line.\nStill in the same paragraph.\n\nSecond paragraph remains separate.\n- First achievement\ncontinued achievement text\n- Second achievement",
    },
  };
  const output = createAtsResumePdf(resume).output();

  assert.match(output, /\(First paragraph continued on the next line\. Still in the same paragraph\.\) Tj/);
  assert.match(output, /\(Second paragraph remains separate\.\) Tj/);
  assert.match(output, /\(- First achievement continued achievement text\) Tj/);
  assert.match(output, /\(- Second achievement\) Tj/);
});

test("ATS PDF paginates long content without losing searchable text", () => {
  const longResume = {
    ...sampleResume,
    workExperience: Array.from({ length: 18 }, (_, index) => ({
      role: `Engineer ${index + 1}`,
      company: "Example Company",
      startDate: "2020",
      endDate: "2024",
      description: `Experience entry ${index + 1}: ${"Designed and delivered maintainable software systems. ".repeat(9)}`,
    })),
  };
  const pdf = createAtsResumePdf(longResume);
  const output = pdf.output();

  assert.ok(pdf.getNumberOfPages() > 1);
  assert.match(output, /Experience entry 18/);
  assert.match(output, /\/Count \d+/);
});
