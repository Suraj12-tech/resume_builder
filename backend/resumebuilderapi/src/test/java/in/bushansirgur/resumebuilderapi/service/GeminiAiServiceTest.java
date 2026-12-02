package in.bushansirgur.resumebuilderapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.bushansirgur.resumebuilderapi.document.Resume;
import in.bushansirgur.resumebuilderapi.dto.AiGenerationRequest;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.dto.CoverLetterRequest;
import in.bushansirgur.resumebuilderapi.exception.ExternalServiceException;
import in.bushansirgur.resumebuilderapi.document.AnalysisCache;
import in.bushansirgur.resumebuilderapi.repository.AnalysisCacheRepository;
import in.bushansirgur.resumebuilderapi.repository.ResumeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.ArrayList;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.ArgumentMatchers.anyString;

@ExtendWith(MockitoExtension.class)
class GeminiAiServiceTest {

    @Mock
    private ResumeRepository resumeRepository;

    @Mock
    private AnalysisCacheRepository analysisCacheRepository;

    @Mock
    private AuthService authService;

    @Mock
    private HttpClient httpClient;

    @Mock
    private HttpResponse<String> httpResponse;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private GeminiAiService service;
    private final Map<String, AnalysisCache> cachedAnalyses = new ConcurrentHashMap<>();

    @BeforeEach
    void setUp() {
        service = new GeminiAiService(
                resumeRepository, analysisCacheRepository, authService, objectMapper, httpClient);
        ReflectionTestUtils.setField(service, "apiKey", "test-key");
        ReflectionTestUtils.setField(service, "model", "gemini-3.1-flash-lite");
        ReflectionTestUtils.setField(service, "timeoutSeconds", 1L);
        ReflectionTestUtils.setField(service, "analysisTimeoutSeconds", 90L);
        ReflectionTestUtils.setField(service, "analysisMaxOutputTokens", 16384);
        ReflectionTestUtils.setField(service, "analysisRetryMaxOutputTokens", 24576);
        ReflectionTestUtils.setField(service, "analysisThinkingBudget", 0);
        ReflectionTestUtils.setField(service, "analysisCacheExpirationDays", 7L);
        lenient().when(analysisCacheRepository.findByCacheKeyAndUserIdAndResumeIdAndExpiresAtAfter(
                anyString(), anyString(), anyString(), any(Instant.class)))
                .thenAnswer(invocation -> {
                    AnalysisCache cache = cachedAnalyses.get(invocation.getArgument(0));
                    String userId = invocation.getArgument(1);
                    String resumeId = invocation.getArgument(2);
                    Instant now = invocation.getArgument(3);
                    return cache != null && cache.getUserId().equals(userId)
                            && cache.getResumeId().equals(resumeId)
                            && cache.getExpiresAt().isAfter(now)
                            ? Optional.of(cache) : Optional.empty();
                });
        lenient().when(analysisCacheRepository.findByCacheKeyAndUserIdAndResumeId(
                anyString(), anyString(), anyString()))
                .thenAnswer(invocation -> {
                    AnalysisCache cache = cachedAnalyses.get(invocation.getArgument(0));
                    return cache != null && cache.getUserId().equals(invocation.getArgument(1))
                            && cache.getResumeId().equals(invocation.getArgument(2))
                            ? Optional.of(cache) : Optional.empty();
                });
        lenient().when(analysisCacheRepository.save(any(AnalysisCache.class))).thenAnswer(invocation -> {
            AnalysisCache cache = invocation.getArgument(0);
            cachedAnalyses.put(cache.getCacheKey(), cache);
            return cache;
        });
        lenient().doAnswer(invocation -> {
            AnalysisCache cache = invocation.getArgument(0);
            cachedAnalyses.remove(cache.getCacheKey());
            return null;
        }).when(analysisCacheRepository).delete(any(AnalysisCache.class));
    }

    @Test
    void generatesTextFromGeminiForAnOwnedResume() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(
                "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"A verified summary.\"}]}}]}"
        );
        stubHttpResponse();

        AiGenerationRequest request = new AiGenerationRequest();
        request.setType(AiGenerationRequest.GenerationType.SUMMARY);
        request.setResumeContext("{\"designation\":\"Developer\"}");

        assertEquals("A verified summary.", service.generate("resume-1", principal, request));
        verify(resumeRepository).findByUserIdAndId("user-1", "resume-1");
    }

    @Test
    void generatesStructuredCoverLetterFromSavedResumeFacts() throws Exception {
        String structured = objectMapper.writeValueAsString(Map.of(
                "subject", "Application for Software Engineer",
                "body", "I am applying for this role. ".repeat(8)));
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(candidateResponse("STOP", structured));
        stubHttpResponse();
        CoverLetterRequest request = new CoverLetterRequest();
        request.setJobTitle("Software Engineer");
        request.setCompanyName("Example Co");
        request.setJobDescription("Develop Java services and collaborate with product teams.");
        request.setTone("PROFESSIONAL");
        request.setLength("STANDARD");

        GeminiAiService.CoverLetterDraft draft = service.generateCoverLetter(
                Resume.builder()
                        .profileInfo(Resume.ProfileInfo.builder().fullName("Jane Example").build())
                        .skills(List.of(Resume.Skill.builder().name("Java").build()))
                        .build(),
                request);

        assertEquals("Application for Software Engineer", draft.subject());
        assertTrue(draft.body().startsWith("I am applying"));
        ArgumentCaptor<HttpRequest> requestCaptor = ArgumentCaptor.forClass(HttpRequest.class);
        verify(httpClient).send(
                requestCaptor.capture(),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any());
        assertEquals("test-key", requestCaptor.getValue().headers()
                .firstValue("x-goog-api-key").orElse(""));
        assertTrue(requestCaptor.getValue().bodyPublisher().isPresent());
    }

    @Test
    void rejectsIncompleteStructuredCoverLetterResponse() throws Exception {
        String structured = objectMapper.writeValueAsString(Map.of(
                "subject", "Application",
                "body", "Too short."));
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(candidateResponse("STOP", structured));
        stubHttpResponse();
        CoverLetterRequest request = new CoverLetterRequest();
        request.setJobTitle("Engineer");
        request.setCompanyName("Example Co");
        request.setJobDescription("Build backend services and work with product teams.");
        request.setTone("PROFESSIONAL");
        request.setLength("STANDARD");

        assertThrows(ExternalServiceException.class, () -> service.generateCoverLetter(
                Resume.builder().build(), request));
    }

    @Test
    void validatesStructuredInterviewQuestionsAndReturnsOnlyExpectedCount() throws Exception {
        Map<String, Object> question = Map.of(
                "questionText", "Explain a Java interface.",
                "category", "TECHNICAL",
                "difficulty", "BEGINNER",
                "reasonForAsking", "Checks core Java understanding.",
                "relatedSkillOrProject", "Java",
                "relatedJobRequirement", "Java development",
                "expectedAnswer", "An interface defines a contract.",
                "importantAnswerPoints", List.of("Methods", "Implementations"),
                "commonMistakes", List.of("Calling it a class"),
                "followUpQuestion", "When would you use one?");
        String structured = objectMapper.writeValueAsString(Map.of("questions", List.of(question)));
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(objectMapper.writeValueAsString(Map.of(
                "candidates", List.of(Map.of(
                        "finishReason", "STOP",
                        "content", Map.of("parts", List.of(Map.of("text", structured))))))));
        stubHttpResponse();

        JsonNode result = service.generateInterviewQuestions("prompt", 1);

        assertEquals(1, result.size());
        assertEquals("TECHNICAL", result.get(0).path("category").asText());
    }

    @Test
    void rejectsMalformedInterviewQuestionAndHandlesProviderRateLimit() throws Exception {
        String structured = objectMapper.writeValueAsString(Map.of("questions", List.of(Map.of(
                "questionText", "Question without required fields"))));
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(objectMapper.writeValueAsString(Map.of(
                "candidates", List.of(Map.of(
                        "finishReason", "STOP",
                        "content", Map.of("parts", List.of(Map.of("text", structured))))))));
        stubHttpResponse();

        assertThrows(ExternalServiceException.class, () -> service.generateInterviewQuestions("prompt", 1));

        reset(httpResponse, httpClient);
        when(httpResponse.statusCode()).thenReturn(429);
        stubHttpResponse();
        ExternalServiceException rateLimit = assertThrows(
                ExternalServiceException.class, () -> service.generateInterviewQuestions("prompt", 1));
        assertTrue(rateLimit.getMessage().contains("rate limit"));
        ArgumentCaptor<HttpRequest> requestCaptor = ArgumentCaptor.forClass(HttpRequest.class);
        verify(httpClient).send(
                requestCaptor.capture(),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
        assertEquals("test-key", requestCaptor.getValue().headers().firstValue("x-goog-api-key").orElse(""));
        assertEquals(
                "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
                requestCaptor.getValue().uri().toString()
        );
    }

    @Test
    void extractsAndValidatesResumeFieldsWithStructuredJson() throws Exception {
        String extracted = """
                {
                  "profileInfo":{"fullName":"Jane Example","designation":"Developer","summary":""},
                  "contactInfo":{"email":"jane@example.com","phone":"","location":"","linkedIn":"","github":"","website":""},
                  "workExperience":[],
                  "education":[],
                  "skills":[{"name":"Java"}],
                  "projects":[{"title":"Demo","description":"An actual project","technologies":["Java"],"github":"","liveDemo":""}],
                  "certifications":[],
                  "languages":[],
                  "interests":[],
                  "uncertainFields":["education.graduationYear"]
                }
                """;
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(objectMapper.writeValueAsString(Map.of(
                "candidates", List.of(Map.of(
                        "finishReason", "STOP",
                        "content", Map.of("parts", List.of(Map.of("text", extracted))))))));
        stubHttpResponse();

        JsonNode result = service.extractResumeFromText("Jane Example - Java developer");

        assertEquals("Jane Example", result.path("profileInfo").path("fullName").asText());
        assertEquals("Java", result.path("projects").get(0).path("technologies").get(0).asText());
        assertTrue(result.path("uncertainFields").get(0).asText().contains("graduationYear"));
    }

    @Test
    void rejectsResumeExtractionWithMissingStructuredFieldsAndExplainsProviderLimit() throws Exception {
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(objectMapper.writeValueAsString(Map.of(
                "candidates", List.of(Map.of(
                        "finishReason", "STOP",
                        "content", Map.of("parts", List.of(Map.of("text", "{\"profileInfo\":{}}"))))))));
        stubHttpResponse();
        assertThrows(ExternalServiceException.class, () -> service.extractResumeFromText("some resume text"));

        reset(httpResponse, httpClient);
        when(httpResponse.statusCode()).thenReturn(503);
        stubHttpResponse();
        ExternalServiceException unavailable = assertThrows(
                ExternalServiceException.class, () -> service.extractResumeFromText("some resume text"));
        assertTrue(unavailable.getMessage().contains("temporarily unavailable"));
    }

    @Test
    void explainsMissingGeminiModelAndRequestTimeout() throws Exception {
        when(httpResponse.statusCode()).thenReturn(404);
        stubHttpResponse();
        ExternalServiceException missingModel = assertThrows(
                ExternalServiceException.class, () -> service.extractResumeFromText("resume text"));
        assertTrue(missingModel.getMessage().contains("HTTP 404"));

        reset(httpResponse, httpClient);
        org.mockito.Mockito.doThrow(new HttpTimeoutException("timeout"))
                .when(httpClient).send(
                        any(HttpRequest.class),
                        org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
                );
        ExternalServiceException timeout = assertThrows(
                ExternalServiceException.class, () -> service.extractResumeFromText("resume text"));
        assertTrue(timeout.getMessage().contains("timed out"));
    }

    @Test
    void doesNotCallGeminiWhenResumeDoesNotBelongToUser() throws Exception {
        Object principal = new Object();
        when(authService.getProfile(principal))
                .thenReturn(AuthResponse.builder().id("user-1").build());
        when(resumeRepository.findByUserIdAndId("user-1", "resume-1"))
                .thenReturn(Optional.empty());

        AiGenerationRequest request = request(AiGenerationRequest.AnalysisSection.REQUIREMENTS);
        assertThrows(RuntimeException.class,
                () -> service.analyzeJobDescriptionSection("resume-1", principal, request));
        verify(httpClient, org.mockito.Mockito.never()).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void returnsAllFourStructuredAnalysisSections() throws Exception {
        Object principal = new Object();
        for (AiGenerationRequest.AnalysisSection section : AiGenerationRequest.AnalysisSection.values()) {
            reset(authService, resumeRepository, httpClient, httpResponse);
            prepareOwnedResume(principal);
            when(httpResponse.statusCode()).thenReturn(200);
            when(httpResponse.body()).thenReturn(candidateResponse("STOP", validSection(section)));
            stubHttpResponse();

            JsonNode result = service.analyzeJobDescriptionSection(
                    "resume-1", principal, request(section));

            assertTrue(result.isObject());
            assertTrue(result.size() > 0);
        }
    }

    @Test
    void retriesOnlyTheTruncatedSectionWithTheLargerConfiguredBudget() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        HttpResponse<String> truncated = org.mockito.Mockito.mock(HttpResponse.class);
        HttpResponse<String> complete = org.mockito.Mockito.mock(HttpResponse.class);
        when(truncated.statusCode()).thenReturn(200);
        when(truncated.body()).thenReturn(candidateResponse("MAX_TOKENS", ""));
        when(complete.statusCode()).thenReturn(200);
        when(complete.body()).thenReturn(candidateResponse(
                "STOP", validSection(AiGenerationRequest.AnalysisSection.REQUIREMENTS)));
        when(httpClient.send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        )).thenReturn(truncated, complete);

        JsonNode result = service.analyzeJobDescriptionSection(
                "resume-1", principal, request(AiGenerationRequest.AnalysisSection.REQUIREMENTS));

        assertEquals("Software Engineer Intern", result.path("jobProfile").path("title").asText());
        verify(httpClient, org.mockito.Mockito.times(2)).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void rejectsTruncationAfterTheSingleSectionRetry() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(candidateResponse("MAX_TOKENS", ""));
        stubHttpResponse();

        ExternalServiceException error = assertThrows(ExternalServiceException.class,
                () -> service.analyzeJobDescriptionSection(
                        "resume-1", principal, request(AiGenerationRequest.AnalysisSection.RECOMMENDATIONS)));
        assertTrue(error.getMessage().contains("personalized recommendations"));
        verify(analysisCacheRepository, org.mockito.Mockito.never()).save(any(AnalysisCache.class));
        verify(httpClient, org.mockito.Mockito.times(2)).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void retriesInvalidJsonOnlyForItsCurrentSection() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        HttpResponse<String> invalid = org.mockito.Mockito.mock(HttpResponse.class);
        HttpResponse<String> valid = org.mockito.Mockito.mock(HttpResponse.class);
        when(invalid.statusCode()).thenReturn(200);
        when(invalid.body()).thenReturn(candidateResponse("STOP", "{invalid json"));
        when(valid.statusCode()).thenReturn(200);
        when(valid.body()).thenReturn(candidateResponse(
                "STOP", validSection(AiGenerationRequest.AnalysisSection.SKILL_EVIDENCE)));
        when(httpClient.send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        )).thenReturn(invalid, valid);

        JsonNode result = service.analyzeJobDescriptionSection(
                "resume-1", principal, request(AiGenerationRequest.AnalysisSection.SKILL_EVIDENCE));

        assertTrue(result.path("skillEvidence").isArray());
        verify(httpClient, org.mockito.Mockito.times(2)).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void reportsProviderRateLimitsWithoutRetryingOtherSections() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        lenient().when(httpResponse.statusCode()).thenReturn(429);
        stubHttpResponse();

        ExternalServiceException error = assertThrows(ExternalServiceException.class,
                () -> service.analyzeJobDescriptionSection(
                        "resume-1", principal, request(AiGenerationRequest.AnalysisSection.CANDIDATE_ANALYSIS)));
        assertTrue(error.getMessage().contains("rate limit"));
        verify(httpClient).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void rejectsValidJsonWithMissingRequiredSectionFields() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(candidateResponse("STOP", "{\"jobProfile\":{}}"));
        stubHttpResponse();

        ExternalServiceException error = assertThrows(ExternalServiceException.class,
                () -> service.analyzeJobDescriptionSection(
                        "resume-1", principal, request(AiGenerationRequest.AnalysisSection.REQUIREMENTS)));
        assertTrue(error.getMessage().contains("incomplete job requirements"));
        verify(analysisCacheRepository, org.mockito.Mockito.never()).save(any(AnalysisCache.class));
    }

    @Test
    void cachesAValidatedSectionAndReturnsItWithoutAnotherGeminiRequest() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(candidateResponse(
                "STOP", validSection(AiGenerationRequest.AnalysisSection.REQUIREMENTS)));
        stubHttpResponse();
        AiGenerationRequest request = request(AiGenerationRequest.AnalysisSection.REQUIREMENTS);

        JsonNode generated = service.analyzeJobDescriptionSection("resume-1", principal, request);
        JsonNode cached = service.analyzeJobDescriptionSection("resume-1", principal, request);

        assertEquals(false, generated.path("_cache").path("cached").asBoolean());
        assertEquals(true, cached.path("_cache").path("cached").asBoolean());
        assertEquals(generated.path("jobProfile"), cached.path("jobProfile"));
        assertEquals(1, cachedAnalyses.values().iterator().next().getCompletedSections().size());
        verify(httpClient).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void cachesAllFourCompletedStagesAndMakesNoProviderCallsOnRepeat() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        List<HttpResponse<String>> responses = new ArrayList<>();
        for (AiGenerationRequest.AnalysisSection section : AiGenerationRequest.AnalysisSection.values()) {
            HttpResponse<String> response = org.mockito.Mockito.mock(HttpResponse.class);
            when(response.statusCode()).thenReturn(200);
            when(response.body()).thenReturn(candidateResponse("STOP", validSection(section)));
            responses.add(response);
        }
        when(httpClient.send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()))
                .thenAnswer(invocation -> responses.remove(0));

        for (AiGenerationRequest.AnalysisSection section : AiGenerationRequest.AnalysisSection.values()) {
            service.analyzeJobDescriptionSection("resume-1", principal, request(section));
        }
        for (AiGenerationRequest.AnalysisSection section : AiGenerationRequest.AnalysisSection.values()) {
            JsonNode result = service.analyzeJobDescriptionSection("resume-1", principal, request(section));
            assertEquals(true, result.path("_cache").path("cached").asBoolean());
        }

        assertEquals(4, cachedAnalyses.values().iterator().next().getCompletedSections().size());
        verify(httpClient, org.mockito.Mockito.times(4)).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void changedResumeContentUsesANewCacheKey() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(candidateResponse(
                "STOP", validSection(AiGenerationRequest.AnalysisSection.REQUIREMENTS)));
        stubHttpResponse();
        AiGenerationRequest request = request(AiGenerationRequest.AnalysisSection.REQUIREMENTS);

        service.analyzeJobDescriptionSection("resume-1", principal, request);
        request.setResumeContext("{\"skills\":[\"Python\"],\"projects\":[],\"workExperience\":[],\"education\":[]}");
        service.analyzeJobDescriptionSection("resume-1", principal, request);

        assertEquals(2, cachedAnalyses.size());
        verify(httpClient, org.mockito.Mockito.times(2)).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void changedJobDescriptionUsesANewCacheKey() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(candidateResponse(
                "STOP", validSection(AiGenerationRequest.AnalysisSection.REQUIREMENTS)));
        stubHttpResponse();
        AiGenerationRequest request = request(AiGenerationRequest.AnalysisSection.REQUIREMENTS);

        service.analyzeJobDescriptionSection("resume-1", principal, request);
        request.setJobDescription(request.getJobDescription() + " Python is preferred.");
        service.analyzeJobDescriptionSection("resume-1", principal, request);

        assertEquals(2, cachedAnalyses.size());
        verify(httpClient, org.mockito.Mockito.times(2)).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void changedEducationContentUsesANewCacheKey() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(candidateResponse(
                "STOP", validSection(AiGenerationRequest.AnalysisSection.REQUIREMENTS)));
        stubHttpResponse();
        AiGenerationRequest request = request(AiGenerationRequest.AnalysisSection.REQUIREMENTS);
        request.setResumeContext("{\"education\":[{\"degree\":\"B.Tech\",\"academicScore\":\"7.0\",\"gradingScale\":\"CGPA_10\"}]}");

        service.analyzeJobDescriptionSection("resume-1", principal, request);
        request.setResumeContext("{\"education\":[{\"degree\":\"B.Tech\",\"academicScore\":\"8.0\",\"gradingScale\":\"CGPA_10\"}]}");
        service.analyzeJobDescriptionSection("resume-1", principal, request);

        assertEquals(2, cachedAnalyses.size());
        verify(httpClient, org.mockito.Mockito.times(2)).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void differentUsersDoNotShareCachedAnalyses() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(candidateResponse(
                "STOP", validSection(AiGenerationRequest.AnalysisSection.REQUIREMENTS)));
        stubHttpResponse();
        AiGenerationRequest request = request(AiGenerationRequest.AnalysisSection.REQUIREMENTS);

        service.analyzeJobDescriptionSection("resume-1", principal, request);
        when(authService.getProfile(principal)).thenReturn(AuthResponse.builder().id("user-2").build());
        when(resumeRepository.findByUserIdAndId("user-2", "resume-1"))
                .thenReturn(Optional.of(Resume.builder().id("resume-1").build()));
        service.analyzeJobDescriptionSection("resume-1", principal, request);

        assertEquals(2, cachedAnalyses.size());
        verify(httpClient, org.mockito.Mockito.times(2)).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void expiredCacheIsNotReturned() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(candidateResponse(
                "STOP", validSection(AiGenerationRequest.AnalysisSection.REQUIREMENTS)));
        stubHttpResponse();
        AiGenerationRequest request = request(AiGenerationRequest.AnalysisSection.REQUIREMENTS);
        String cleanedJobDescription = ReflectionTestUtils.invokeMethod(
                service, "cleanJobDescription", request.getJobDescription());
        String cacheKey = ReflectionTestUtils.invokeMethod(
                service,
                "createAnalysisCacheKey",
                "user-1",
                "resume-1",
                request.getResumeContext(),
                cleanedJobDescription,
                request.getJobTitle(),
                request.getCompanyName());
        AnalysisCache expired = AnalysisCache.builder()
                .cacheKey(cacheKey)
                .userId("user-1")
                .resumeId("resume-1")
                .expiresAt(Instant.now().minusSeconds(1))
                .completedSections(new ConcurrentHashMap<>())
                .build();
        expired.getCompletedSections().put(
                "REQUIREMENTS",
                objectMapper.convertValue(
                        objectMapper.readTree(validSection(AiGenerationRequest.AnalysisSection.REQUIREMENTS)),
                        new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() { }));
        cachedAnalyses.put(cacheKey, expired);

        JsonNode result = service.analyzeJobDescriptionSection("resume-1", principal, request);

        assertEquals(false, result.path("_cache").path("cached").asBoolean());
        verify(httpClient).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void providerErrorsAreNotSaved() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(429);
        stubHttpResponse();

        assertThrows(ExternalServiceException.class, () -> service.analyzeJobDescriptionSection(
                "resume-1", principal, request(AiGenerationRequest.AnalysisSection.REQUIREMENTS)));

        assertTrue(cachedAnalyses.isEmpty());
        verify(analysisCacheRepository, org.mockito.Mockito.never()).save(any(AnalysisCache.class));
    }

    @Test
    void manualRegenerationBypassesExistingStageCache() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(
                candidateResponse("STOP", validSection(AiGenerationRequest.AnalysisSection.REQUIREMENTS)),
                candidateResponse("STOP", validSection(AiGenerationRequest.AnalysisSection.REQUIREMENTS)));
        stubHttpResponse();
        AiGenerationRequest request = request(AiGenerationRequest.AnalysisSection.REQUIREMENTS);
        service.analyzeJobDescriptionSection("resume-1", principal, request);
        request.setBypassCache(true);
        request.setRegenerationId("manual-run-1");

        JsonNode regenerated = service.analyzeJobDescriptionSection("resume-1", principal, request);

        assertEquals(false, regenerated.path("_cache").path("cached").asBoolean());
        assertEquals("manual-run-1", cachedAnalyses.values().iterator().next().getRegenerationId());
        verify(httpClient, org.mockito.Mockito.times(2)).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void cachedSectionsCanBeReloadedAfterTheServiceIsRecreated() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(candidateResponse(
                "STOP", validSection(AiGenerationRequest.AnalysisSection.REQUIREMENTS)));
        stubHttpResponse();
        AiGenerationRequest request = request(AiGenerationRequest.AnalysisSection.REQUIREMENTS);
        service.analyzeJobDescriptionSection("resume-1", principal, request);
        service = new GeminiAiService(
                resumeRepository, analysisCacheRepository, authService, objectMapper, httpClient);
        ReflectionTestUtils.setField(service, "model", "gemini-3.1-flash-lite");

        Map<String, Object> saved = service.loadCachedJobAnalysis("resume-1", principal, request);

        assertEquals(true, saved.get("found"));
        assertEquals(List.of("REQUIREMENTS"), saved.get("completedSections"));
        verify(httpClient).send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        );
    }

    @Test
    void rejectsStructuredResponsesWithoutACompletionReason() throws Exception {
        Object principal = new Object();
        prepareOwnedResume(principal);
        when(httpResponse.statusCode()).thenReturn(200);
        when(httpResponse.body()).thenReturn(
                "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\""
                        + validSection(AiGenerationRequest.AnalysisSection.REQUIREMENTS)
                        .replace("\"", "\\\"")
                        + "\"}]}}]}"
        );
        stubHttpResponse();

        ExternalServiceException error = assertThrows(ExternalServiceException.class,
                () -> service.analyzeJobDescriptionSection(
                        "resume-1", principal, request(AiGenerationRequest.AnalysisSection.REQUIREMENTS)));

        assertTrue(error.getMessage().contains("did not confirm completion"));
    }

    @Test
    void removesPrivacyDisclaimersButPreservesActualEducationRequirements() throws Exception {
        String cleaned = ReflectionTestUtils.invokeMethod(service, "cleanJobDescription",
                "Responsibilities: build and test software.\n\n"
                + "Qualifications: Computer Science or related degree required.\n\n"
                + "Recruitment privacy notice: we process personal data for applicant records.");
        assertTrue(cleaned.contains("Responsibilities: build and test software."));
        assertTrue(cleaned.contains("Computer Science or related degree required."));
        assertFalse(cleaned.contains("Recruitment privacy notice"));
    }

    private void prepareOwnedResume(Object principal) {
        when(authService.getProfile(principal))
                .thenReturn(AuthResponse.builder().id("user-1").build());
        when(resumeRepository.findByUserIdAndId("user-1", "resume-1"))
                .thenReturn(Optional.of(Resume.builder().id("resume-1").build()));
    }

    private void stubHttpResponse() throws Exception {
        when(httpClient.send(
                any(HttpRequest.class),
                org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any()
        )).thenReturn(httpResponse);
    }

    private AiGenerationRequest request(AiGenerationRequest.AnalysisSection section) {
        AiGenerationRequest request = new AiGenerationRequest();
        request.setType(AiGenerationRequest.GenerationType.JOB_ANALYSIS);
        request.setAnalysisSection(section);
        request.setJobTitle("Software Engineer Intern");
        request.setJobDescription("Responsibilities: develop and test software. "
                + "Requirements: Computer Science degree, proficiency in at least one of Java or Python.");
        request.setResumeContext("{\"skills\":[\"Java\"],\"projects\":[],\"workExperience\":[],\"education\":[]}");
        request.setAnalysisContext("{\"requirements\":[]}");
        return request;
    }

    private String validSection(AiGenerationRequest.AnalysisSection section) throws Exception {
        return objectMapper.writeValueAsString(switch (section) {
            case REQUIREMENTS -> Map.of(
                    "jobProfile", Map.of(
                            "title", "Software Engineer Intern",
                            "roleType", "Software engineering",
                            "seniority", "Intern",
                            "fresherEligibility", "Zero years accepted",
                            "experienceRequirement", "0 years required",
                            "responsibilities", List.of("Build and test software")
                    ),
                    "requirements", List.of(Map.of(
                            "name", "Java",
                            "category", "Programming language",
                            "classification", "required",
                            "alternativeGroup", "one-primary-language",
                            "exactRequirement", "Proficiency in at least one of Java or Python.",
                            "priority", "High"
                    )),
                    "softSkills", List.of("Communication", "Teamwork"),
                    "educationRequirements", List.of(Map.of(
                            "requirement", "Computer Science or related degree",
                            "mandatory", false,
                            "candidateEvidence", "",
                            "assessment", "Insufficient evidence"
                    )),
                    "eligibilityRequirements", List.of(),
                    "eligibilityConditions", List.of()
            );
            case SKILL_EVIDENCE -> Map.of("skillEvidence", List.of(Map.of(
                    "name", "Java",
                    "resumeEvidence", "Java",
                    "matchExplanation", "Java is explicitly listed in the resume skills."
            )));
            case CANDIDATE_ANALYSIS -> Map.of(
                    "projectAnalyses", List.of(),
                    "portfolioProjects", List.of(),
                    "experienceAnalysis", Map.of(
                            "requiredExperience", "0 years",
                            "candidateProfessionalExperience", "No professional work documented",
                            "internshipRelevance", List.of(),
                            "transferableSkills", List.of(),
                            "experienceGaps", List.of(),
                            "fresherEligible", true,
                            "eligibilityExplanation", "Freshers are eligible.",
                            "practicalExposureRecommendations", List.of()
                    ),
                    "educationAnalysis", Map.of(
                            "matchedRequirements", List.of(),
                            "missingRequirements", List.of(),
                            "mandatoryGaps", List.of(),
                            "explanation", "Education details can be reviewed."
                    ),
                    "educationRequirements", List.of(),
                    "eligibilityConditions", List.of()
            );
            case RECOMMENDATIONS -> Map.of(
                    "technicalAnalysis", Map.of(
                            "explanation", "Technical requirement coverage is assessed from resume evidence.",
                            "importantGaps", List.of(),
                            "improvementSuggestions", List.of()
                    ),
                    "recommendations", List.of(Map.of(
                            "skillName", "Data structures",
                            "priority", "High",
                            "whyRelevant", "The JD asks for data structure fundamentals.",
                            "resumeEvidence", "",
                            "subtopics", List.of("Arrays", "Trees"),
                            "tools", List.of("Python"),
                            "practicalTask", "Implement and test a search tree.",
                            "projectIdea", "Add a tested search feature to a project.",
                            "estimatedDuration", "Estimate: 1-2 weeks",
                            "expectedOutcome", "Explain complexity and test cases."
                    )),
                    "roadmap", Map.of(
                            "immediateImprovements", List.of(),
                            "learningSequence", List.of("Data structures", "Algorithms"),
                            "implementationTasks", List.of(),
                            "existingProjectImprovements", List.of(),
                            "portfolioProjects", List.of(),
                            "estimatedPreparationDuration", "Estimate: 3 weeks",
                            "interviewTopics", List.of("Arrays", "Complexity")
                    )
            );
        });
    }

    private String candidateResponse(String finishReason, String text) throws Exception {
        return objectMapper.writeValueAsString(Map.of(
                "candidates", List.of(Map.of(
                        "finishReason", finishReason,
                        "content", Map.of("parts", List.of(Map.of("text", text)))
                )),
                "usageMetadata", Map.of(
                        "promptTokenCount", 100,
                        "candidatesTokenCount", Math.min(text.length(), 500),
                        "thoughtsTokenCount", 0,
                        "totalTokenCount", 100 + Math.min(text.length(), 500)
                )
        ));
    }
}
