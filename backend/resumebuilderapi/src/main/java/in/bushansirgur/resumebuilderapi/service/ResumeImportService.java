package in.bushansirgur.resumebuilderapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.bushansirgur.resumebuilderapi.document.Resume;
import in.bushansirgur.resumebuilderapi.dto.ResumeImportResponse;
import in.bushansirgur.resumebuilderapi.exception.ExternalServiceException;
import lombok.RequiredArgsConstructor;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ResumeImportService {

    static final long MAX_FILE_SIZE = 5L * 1024 * 1024;
    static final int MAX_PAGES = 10;
    static final int MAX_TEXT_LENGTH = 40_000;

    private final AuthService authService;
    private final GeminiAiService geminiAiService;
    private final ObjectMapper objectMapper;

    public ResumeImportResponse extract(MultipartFile file, Object principal) {
        authService.getProfile(principal);
        byte[] pdf = readAndValidateFile(file);
        try (PDDocument document = Loader.loadPDF(pdf)) {
            if (document.isEncrypted()) {
                throw invalidPdf("Password-protected PDFs are not supported. Remove the password and try again.");
            }
            int pageCount = document.getNumberOfPages();
            if (pageCount < 1 || pageCount > MAX_PAGES) {
                throw invalidPdf("The PDF must contain between 1 and 10 pages.");
            }

            PDFTextStripper stripper = new PDFTextStripper() {
                private int extractedCharacters;

                @Override
                protected void writeString(String text) throws IOException {
                    extractedCharacters += text.length();
                    if (extractedCharacters > MAX_TEXT_LENGTH) {
                        throw invalidPdf("This PDF contains too much text to import. Use a resume with less than 40,000 readable characters.");
                    }
                    super.writeString(text);
                }
            };
            stripper.setSortByPosition(true);
            String text = stripper.getText(document);
            String normalizedText = text == null ? "" : text.replaceAll("\\s+", " ").trim();
            if (normalizedText.length() < 30 || normalizedText.split("\\s+").length < 5) {
                throw invalidPdf("We couldn't read enough text in this PDF. Scanned or image-only resumes are not supported.");
            }
            JsonNode extracted = geminiAiService.extractResumeFromText(normalizedText);
            return createResponse(extracted, pageCount);
        } catch (InvalidPasswordException ex) {
            throw invalidPdf("Password-protected PDFs are not supported. Remove the password and try again.");
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (IOException ex) {
            throw invalidPdf("This PDF is corrupted or could not be read. Please choose another PDF.");
        }
    }

    private byte[] readAndValidateFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw invalidPdf("Choose a PDF file to import.");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE,
                    "The PDF must be 5 MB or smaller.");
        }
        String contentType = file.getContentType();
        if (contentType != null && !contentType.isBlank()
                && !contentType.equalsIgnoreCase("application/pdf")
                && !contentType.equalsIgnoreCase("application/octet-stream")) {
            throw invalidPdf("The selected file is not a PDF.");
        }
        String filename = file.getOriginalFilename();
        if (filename == null || !filename.toLowerCase().endsWith(".pdf")) {
            throw invalidPdf("Choose a file with a .pdf extension.");
        }
        try {
            byte[] bytes = file.getBytes();
            if (!hasPdfSignature(bytes)) {
                throw invalidPdf("The selected file does not have a valid PDF signature.");
            }
            return bytes;
        } catch (IOException ex) {
            throw invalidPdf("The PDF upload could not be read. Please retry.");
        }
    }

    private boolean hasPdfSignature(byte[] bytes) {
        int headerLength = Math.min(bytes.length, 1024);
        return new String(bytes, 0, headerLength, StandardCharsets.US_ASCII).contains("%PDF-");
    }

    private ResumeImportResponse createResponse(JsonNode result, int pageCount) {
        ObjectNode resumeJson = (ObjectNode) result.deepCopy();
        JsonNode uncertain = resumeJson.remove("uncertainFields");
        Resume resume;
        try {
            resume = objectMapper.treeToValue(resumeJson, Resume.class);
        } catch (IOException ex) {
            throw new ExternalServiceException("Gemini returned resume data in an unsupported format. Please retry extraction.");
        }
        resume.setId(null);
        resume.setUserId(null);
        resume.setTitle("");
        if (resume.getProfileInfo() == null) resume.setProfileInfo(new Resume.ProfileInfo());
        if (resume.getContactInfo() == null) resume.setContactInfo(new Resume.ContactInfo());
        if (resume.getWorkExperience() == null) resume.setWorkExperience(new ArrayList<>());
        if (resume.getEducation() == null) resume.setEducation(new ArrayList<>());
        if (resume.getSkills() == null) resume.setSkills(new ArrayList<>());
        if (resume.getProjects() == null) resume.setProjects(new ArrayList<>());
        if (resume.getCertifications() == null) resume.setCertifications(new ArrayList<>());
        if (resume.getLanguages() == null) resume.setLanguages(new ArrayList<>());
        if (resume.getInterests() == null) resume.setInterests(new ArrayList<>());
        normalizeExtractedValues(resume);

        List<String> uncertainFields = new ArrayList<>();
        if (uncertain != null && uncertain.isArray()) {
            uncertain.forEach(value -> {
                if (value.isTextual() && value.asText().length() <= 100) {
                    uncertainFields.add(value.asText());
                }
            });
        }
        List<String> missingFields = missingFields(resume);
        return ResumeImportResponse.builder()
                .resume(resume)
                .uncertainFields(uncertainFields.stream().distinct().toList())
                .missingFields(missingFields)
                .pageCount(pageCount)
                .build();
    }

    private void normalizeExtractedValues(Resume resume) {
        resume.getEducation().forEach(item -> {
            if (item == null) return;
            if (item.getGraduationStatus() == null
                    || !List.of("EXPECTED", "COMPLETED").contains(item.getGraduationStatus())) {
                item.setGraduationStatus("");
            }
            if (item.getGradingScale() == null
                    || !List.of("CGPA_10", "CGPA_4", "PERCENTAGE").contains(item.getGradingScale())) {
                item.setGradingScale("");
                item.setAcademicScore("");
            } else if (item.getAcademicScore() != null && !item.getAcademicScore().isBlank()) {
                try {
                    double score = Double.parseDouble(item.getAcademicScore());
                    double max = "PERCENTAGE".equals(item.getGradingScale()) ? 100
                            : "CGPA_4".equals(item.getGradingScale()) ? 4 : 10;
                    if (!Double.isFinite(score) || score < 0 || score > max) item.setAcademicScore("");
                } catch (NumberFormatException ex) {
                    item.setAcademicScore("");
                }
            }
            if (item.getActiveBacklogs() != null && !item.getActiveBacklogs().isBlank()
                    && !item.getActiveBacklogs().matches("\\d{1,3}")) {
                item.setActiveBacklogs("");
            }
        });
        resume.getWorkExperience().forEach(item -> {
            if (item == null) return;
            String type = item.getEmploymentType();
            if (type == null) return;
            String normalized = type.toLowerCase();
            if (normalized.contains("intern")) item.setEmploymentType("INTERNSHIP");
            else if (normalized.contains("full") || normalized.contains("permanent")) {
                item.setEmploymentType("FULL_TIME");
            } else item.setEmploymentType("");
        });
    }

    private List<String> missingFields(Resume resume) {
        List<String> missing = new ArrayList<>();
        if (blank(resume.getProfileInfo().getFullName())) missing.add("profileInfo.fullName");
        if (blank(resume.getContactInfo().getEmail())) missing.add("contactInfo.email");
        if (blank(resume.getContactInfo().getPhone())) missing.add("contactInfo.phone");
        if (resume.getEducation().isEmpty()) missing.add("education");
        if (resume.getSkills().isEmpty()) missing.add("skills");
        if (resume.getWorkExperience().isEmpty()) missing.add("workExperience");
        if (resume.getProjects().isEmpty()) missing.add("projects");
        return missing;
    }

    private boolean blank(String value) {
        return value == null || value.isBlank();
    }

    private ResponseStatusException invalidPdf(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
