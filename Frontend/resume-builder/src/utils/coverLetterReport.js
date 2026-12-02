import { jsPDF } from "jspdf";

export const createCoverLetterPdf = (letter) => {
  const pdf = new jsPDF("p", "mm", "a4");
  const margin = 20;
  const width = pdf.internal.pageSize.getWidth() - margin * 2;
  const pageHeight = pdf.internal.pageSize.getHeight();
  let y = 24;
  const addParagraph = (value, size = 11, bold = false) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    const lines = pdf.splitTextToSize(value || "", width);
    lines.forEach((line) => {
      if (y > pageHeight - margin) {
        pdf.addPage();
        y = margin;
      }
      pdf.text(line, margin, y);
      y += size * 0.45;
    });
    y += 4;
  };

  addParagraph(letter.subject || "Cover Letter", 16, true);
  addParagraph(`${letter.jobTitle || ""}${letter.companyName ? ` · ${letter.companyName}` : ""}`, 10);
  (letter.body || "").split(/\n+/).filter(Boolean).forEach((paragraph) => addParagraph(paragraph));
  return pdf;
};

export const downloadCoverLetterPdf = (letter) =>
  createCoverLetterPdf(letter).save("cover-letter.pdf");
