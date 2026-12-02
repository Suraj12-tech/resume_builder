import { jsPDF } from "jspdf";
import { normalizeAtsParagraphs } from "./atsResumeText.js";

const margin = 14;
const clean = (value) => normalizeAtsParagraphs(value).trim();
const list = (value) => (Array.isArray(value) ? value.filter(Boolean) : []);
const safeUrl = (value) => {
  const url = clean(value);
  if (!url) return "";
  return /^https?:\/\//i.test(url) ? url : `https://${url}`;
};

export const createAtsResumePdf = (resume = {}) => {
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: false });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const contentWidth = pageWidth - margin * 2;
  const bottom = pageHeight - margin;
  const accent = resume.template?.colorPalette?.[3] || "#334155";
  let y = margin;

  const ensureSpace = (height) => {
    if (y + height > bottom) {
      pdf.addPage();
      y = margin;
    }
  };

  const wrappedLines = (value, width = contentWidth) => {
    return clean(value).split(/\n\n/).flatMap((paragraph) => (
      paragraph.split("\n").flatMap((line) => (
        line ? pdf.splitTextToSize(line, width) : [""]
      ))
    ));
  };

  const writeParagraph = (value, { fontSize = 9.5, color = "#334155", indent = 0, gap = 1.3, width } = {}) => {
    const lineHeight = fontSize * 0.42;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(fontSize);
    pdf.setTextColor(color);
    for (const line of wrappedLines(value, width ?? (contentWidth - indent))) {
      ensureSpace(lineHeight + gap);
      if (line) pdf.text(line, margin + indent, y);
      y += lineHeight + gap;
    }
  };

  const writeSectionTitle = (title) => {
    ensureSpace(13);
    y += 2;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(accent);
    pdf.text(title.toUpperCase(), margin, y);
    y += 1.7;
    pdf.setDrawColor(203, 213, 225);
    pdf.setLineWidth(0.25);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 4;
  };

  const writeHeadingAndDate = (heading, date, detail) => {
    const dateText = clean(date);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    const dateWidth = dateText ? pdf.getTextWidth(dateText) + 1 : 0;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    const headingWidth = contentWidth - dateWidth - (dateText ? 3 : 0);
    const headingLines = wrappedLines(heading, headingWidth);
    const rowHeight = Math.max(headingLines.length, 1) * 4.5;
    ensureSpace(rowHeight + 4);
    pdf.setTextColor("#172033");
    headingLines.forEach((line, index) => pdf.text(line, margin, y + index * 4.2));
    if (dateText) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor("#475569");
      pdf.text(dateText, pageWidth - margin, y, { align: "right" });
    }
    y += rowHeight;
    if (detail) writeParagraph(detail, { fontSize: 8.5, color: "#475569", gap: 1 });
  };

  const addContactItem = (label, value, url) => {
    ensureSpace(5);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor("#334155");
    const prefix = `${label}: `;
    pdf.text(prefix, margin, y);
    const labelWidth = pdf.getTextWidth(prefix);
    const valueLines = pdf.splitTextToSize(clean(value), contentWidth - labelWidth);
    valueLines.forEach((line, index) => {
      if (index > 0) ensureSpace(5);
      if (url) {
        pdf.textWithLink(line, margin + (index === 0 ? labelWidth : 0), y, { url });
      } else {
        pdf.text(line, margin + (index === 0 ? labelWidth : 0), y);
      }
      y += 4.2;
    });
  };

  const profile = resume.profileInfo || {};
  const contact = resume.contactInfo || {};
  const name = clean(profile.fullName) || "Your Name";
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(19);
  pdf.setTextColor("#0F172A");
  const nameLines = wrappedLines(name, contentWidth);
  nameLines.forEach((line) => {
    ensureSpace(9);
    pdf.text(line, pageWidth / 2, y, { align: "center" });
    y += 8;
  });

  if (clean(profile.designation)) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor("#334155");
    const titleLines = wrappedLines(profile.designation);
    titleLines.forEach((line) => {
      ensureSpace(5);
      pdf.text(line, pageWidth / 2, y, { align: "center" });
      y += 4.5;
    });
  }
  y += 1;
  if (clean(contact.location)) writeParagraph(contact.location, { fontSize: 8.5, color: "#475569", gap: 1, width: contentWidth });
  [
    ["Email", contact.email, contact.email ? `mailto:${clean(contact.email)}` : ""],
    ["Phone", contact.phone, contact.phone ? `tel:${clean(contact.phone).replace(/[^\d+]/g, "")}` : ""],
    ["LinkedIn", contact.linkedin || contact.linkedIn, safeUrl(contact.linkedin || contact.linkedIn)],
    ["GitHub", contact.github, safeUrl(contact.github)],
    ["Website", contact.website, safeUrl(contact.website)],
  ].filter(([, value]) => clean(value)).forEach(([label, value, url]) => addContactItem(label, value, url));

  const summary = clean(profile.summary);
  if (summary) {
    writeSectionTitle("Professional Summary");
    writeParagraph(summary, { fontSize: 9.2, color: "#334155" });
  }

  const skills = list(resume.skills).map((skill) => clean(skill?.name)).filter(Boolean);
  if (skills.length) {
    writeSectionTitle("Technical Skills");
    writeParagraph(`Technologies: ${skills.join(", ")}`, { fontSize: 9 });
  }

  const experience = list(resume.workExperience).filter((item) => item?.role || item?.company || item?.description);
  if (experience.length) {
    writeSectionTitle("Experience");
    experience.forEach((item) => {
      const heading = [clean(item.role), clean(item.company)].filter(Boolean).join(" | ");
      const detail = [
        clean(item.employmentType),
        clean(item.description),
      ].filter(Boolean).join("\n");
      writeHeadingAndDate(heading, [clean(item.startDate), clean(item.endDate)].filter(Boolean).join(" - "), detail);
    });
  }

  const projects = list(resume.projects).filter((item) => item?.title || item?.description);
  if (projects.length) {
    writeSectionTitle("Projects");
    projects.forEach((item) => {
      const detail = [
        list(item.technologies).length ? `Technologies: ${item.technologies.map(clean).filter(Boolean).join(", ")}` : "",
        clean(item.description),
        clean(item.github),
        clean(item.liveDemo),
      ].filter(Boolean).join("\n");
      writeHeadingAndDate(clean(item.title) || "Project", "", detail);
    });
  }

  const education = list(resume.education).filter((item) => item?.degree || item?.institution);
  if (education.length) {
    writeSectionTitle("Education");
    education.forEach((item) => {
      const heading = [clean(item.degree), clean(item.specialization), clean(item.institution)]
        .filter(Boolean).join(", ");
      const year = clean(item.graduationYear || item.endYear || item.endDate);
      const details = [
        item.academicScore
          ? `${item.gradingScale === "PERCENTAGE" ? "Percentage" : "CGPA"}: ${clean(item.academicScore)}${item.gradingScale === "PERCENTAGE" ? "%" : ""}`
          : "",
        item.activeBacklogs ? `Active backlogs: ${clean(item.activeBacklogs)}` : "",
      ].filter(Boolean).join(" | ");
      writeHeadingAndDate(heading, year, details);
    });
  }

  const certifications = list(resume.certifications).filter((item) => item?.title || item?.issuer);
  if (certifications.length) {
    writeSectionTitle("Certifications");
    certifications.forEach((item) => {
      writeHeadingAndDate(clean(item.title) || "Certification", clean(item.year), clean(item.issuer));
    });
  }

  const languages = list(resume.languages).map((item) => clean(item?.name)).filter(Boolean);
  if (languages.length) {
    writeSectionTitle("Languages");
    writeParagraph(languages.join(", "), { fontSize: 9 });
  }

  const interests = list(resume.interests).map(clean).filter(Boolean);
  if (interests.length) {
    writeSectionTitle("Interests");
    writeParagraph(interests.join(", "), { fontSize: 9 });
  }

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor("#64748B");
    pdf.text(`${page} / ${pageCount}`, pageWidth - margin, pageHeight - 8, { align: "right" });
  }
  pdf.setProperties({ title: clean(resume.title) || `${name} - Resume`, subject: "ATS-friendly resume" });
  return pdf;
};

export const downloadAtsResumePdf = (resume, filename = "resume.pdf") => {
  const pdf = createAtsResumePdf(resume);
  pdf.save(filename.endsWith(".pdf") ? filename : `${filename}.pdf`);
};
