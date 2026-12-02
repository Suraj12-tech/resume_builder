package in.bushansirgur.resumebuilderapi.service;

import in.bushansirgur.resumebuilderapi.document.CoverLetter;
import in.bushansirgur.resumebuilderapi.document.Resume;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.dto.CoverLetterRequest;
import in.bushansirgur.resumebuilderapi.repository.CoverLetterRepository;
import in.bushansirgur.resumebuilderapi.repository.ResumeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class CoverLetterServiceTest {

    private CoverLetterRepository coverLetterRepository;
    private ResumeRepository resumeRepository;
    private AuthService authService;
    private GeminiAiService geminiAiService;
    private CoverLetterService service;

    @BeforeEach
    void setUp() {
        coverLetterRepository = mock(CoverLetterRepository.class);
        resumeRepository = mock(ResumeRepository.class);
        authService = mock(AuthService.class);
        geminiAiService = mock(GeminiAiService.class);
        service = new CoverLetterService(
                coverLetterRepository, resumeRepository, authService, geminiAiService);
        when(authService.getProfile(any())).thenReturn(AuthResponse.builder().id("owner-1").build());
    }

    @Test
    void generatesAndPersistsCoverLetterForOwnedResume() {
        Object principal = new Object();
        Resume resume = Resume.builder().id("resume-1").userId("owner-1").title("My Resume").build();
        CoverLetterRequest request = request();
        when(resumeRepository.findByUserIdAndId("owner-1", "resume-1"))
                .thenReturn(Optional.of(resume));
        when(geminiAiService.generateCoverLetter(resume, request))
                .thenReturn(new GeminiAiService.CoverLetterDraft("Application: Engineer", "A".repeat(200)));
        when(geminiAiService.getConfiguredModelId()).thenReturn("gemini-test");
        when(coverLetterRepository.save(any(CoverLetter.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        CoverLetter saved = service.generate("resume-1", principal, request);

        assertEquals("owner-1", saved.getUserId());
        assertEquals("resume-1", saved.getResumeId());
        assertEquals("My Resume", saved.getResumeTitle());
        assertEquals("Application: Engineer", saved.getSubject());
        assertEquals("gemini-test", saved.getGeminiModelId());
        verify(geminiAiService).generateCoverLetter(resume, request);
    }

    @Test
    void rejectsResumeNotOwnedByCurrentUserWithoutCallingGemini() {
        when(resumeRepository.findByUserIdAndId("owner-1", "other-resume"))
                .thenReturn(Optional.empty());

        assertThrows(ResponseStatusException.class,
                () -> service.generate("other-resume", new Object(), request()));
        verifyNoInteractions(geminiAiService);
    }

    private CoverLetterRequest request() {
        CoverLetterRequest request = new CoverLetterRequest();
        request.setJobTitle("Software Engineer");
        request.setCompanyName("Example Co");
        request.setJobDescription("Develop backend systems and collaborate with engineering partners.");
        request.setTone("PROFESSIONAL");
        request.setLength("STANDARD");
        return request;
    }
}
