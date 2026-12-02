package in.bushansirgur.resumebuilderapi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ResumeImportServiceTest {

    @Mock
    private AuthService authService;

    @Mock
    private GeminiAiService geminiAiService;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private ResumeImportService service;

    @BeforeEach
    void setUp() throws Exception {
        service = new ResumeImportService(authService, geminiAiService, objectMapper);
        when(authService.getProfile(any()))
                .thenReturn(AuthResponse.builder().id("owner-1").build());
        org.mockito.Mockito.lenient().when(geminiAiService.extractResumeFromText(anyString()))
                .thenReturn(objectMapper.readTree("""
                        {
                          "profileInfo":{"fullName":"Jane Example","designation":"","summary":""},
                          "contactInfo":{"email":"jane@example.com","phone":"","location":"","linkedIn":"","github":"","website":""},
                          "workExperience":[],
                          "education":[],
                          "skills":[{"name":"Java"}],
                          "projects":[],
                          "certifications":[],
                          "languages":[],
                          "interests":[],
                          "uncertainFields":["education.graduationYear"]
                        }
                        """));
    }

    @Test
    void extractsTextFromSinglePageAndReturnsEditableResumeDraft() throws Exception {
        var result = service.extract(upload(pdf(1, true)), new Object());

        assertEquals(1, result.getPageCount());
        assertEquals("Jane Example", result.getResume().getProfileInfo().getFullName());
        assertEquals(List.of("Java"), result.getResume().getSkills().stream().map(item -> item.getName()).toList());
        assertTrue(result.getMissingFields().contains("education"));
        assertTrue(result.getUncertainFields().contains("education.graduationYear"));
        assertTrue(result.getResume().getUserId() == null);
        verify(geminiAiService).extractResumeFromText(org.mockito.ArgumentMatchers.contains("Jane Example"));
    }

    @Test
    void extractsTextFromMultipageResume() throws Exception {
        var result = service.extract(upload(pdf(4, true)), new Object());
        assertEquals(4, result.getPageCount());
        verify(geminiAiService).extractResumeFromText(anyString());
    }

    @Test
    void rejectsNonPdfSignatureBeforeCallingGemini() {
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.extract(upload("not a pdf".getBytes(StandardCharsets.UTF_8)), new Object()));
        assertTrue(error.getReason().contains("signature"));
        verify(geminiAiService, never()).extractResumeFromText(anyString());
    }

    @Test
    void rejectsOversizedFiles() {
        MockMultipartFile file = upload(new byte[(int) ResumeImportService.MAX_FILE_SIZE + 1]);
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.extract(file, new Object()));
        assertTrue(error.getReason().contains("5 MB"));
        verify(geminiAiService, never()).extractResumeFromText(anyString());
    }

    @Test
    void rejectsCorruptedPdfWithReadableMessage() {
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.extract(upload("%PDF-this is not a valid document".getBytes(StandardCharsets.UTF_8)),
                        new Object()));
        assertTrue(error.getReason().contains("corrupted"));
        verify(geminiAiService, never()).extractResumeFromText(anyString());
    }

    @Test
    void rejectsPasswordProtectedPdf() throws Exception {
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.extract(upload(encryptedPdf()), new Object()));
        assertTrue(error.getReason().contains("Password-protected"));
        verify(geminiAiService, never()).extractResumeFromText(anyString());
    }

    @Test
    void rejectsScannedPdfWithoutReadableText() throws Exception {
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.extract(upload(pdf(1, false)), new Object()));
        assertTrue(error.getReason().contains("Scanned or image-only"));
        verify(geminiAiService, never()).extractResumeFromText(anyString());
    }

    @Test
    void rejectsPdfsOverTenPages() throws Exception {
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.extract(upload(pdf(11, true)), new Object()));
        assertTrue(error.getReason().contains("10 pages"));
        verify(geminiAiService, never()).extractResumeFromText(anyString());
    }

    @Test
    void rejectsUnsupportedContentTypeAndFilename() {
        MockMultipartFile wrongType = new MockMultipartFile(
                "file", "resume.pdf", "text/plain", "%PDF-".getBytes(StandardCharsets.US_ASCII));
        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> service.extract(wrongType, new Object()));
        assertTrue(error.getReason().contains("not a PDF"));

        MockMultipartFile wrongName = new MockMultipartFile(
                "file", "resume.txt", "application/pdf", "%PDF-".getBytes(StandardCharsets.US_ASCII));
        error = assertThrows(ResponseStatusException.class,
                () -> service.extract(wrongName, new Object()));
        assertTrue(error.getReason().contains(".pdf"));
    }

    private MockMultipartFile upload(byte[] bytes) {
        return new MockMultipartFile("file", "resume.pdf", "application/pdf", bytes);
    }

    private byte[] pdf(int pages, boolean includeText) throws IOException {
        try (PDDocument document = new PDDocument(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            for (int pageIndex = 0; pageIndex < pages; pageIndex++) {
                PDPage page = new PDPage();
                document.addPage(page);
                if (includeText) {
                    try (PDPageContentStream content = new PDPageContentStream(document, page)) {
                        content.beginText();
                        content.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 12);
                        content.newLineAtOffset(50, 700);
                        content.showText("Jane Example Software Engineer Java Projects and Education");
                        content.endText();
                    }
                }
            }
            document.save(output);
            return output.toByteArray();
        }
    }

    private byte[] encryptedPdf() throws IOException {
        try (PDDocument document = new PDDocument(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            document.addPage(new PDPage());
            StandardProtectionPolicy policy = new StandardProtectionPolicy(
                    "owner-password", "user-password", new AccessPermission());
            policy.setEncryptionKeyLength(128);
            document.protect(policy);
            document.save(output);
            return output.toByteArray();
        }
    }
}
