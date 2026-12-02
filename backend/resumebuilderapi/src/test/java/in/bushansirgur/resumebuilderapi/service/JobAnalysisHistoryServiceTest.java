package in.bushansirgur.resumebuilderapi.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import in.bushansirgur.resumebuilderapi.document.AnalysisCache;
import in.bushansirgur.resumebuilderapi.document.JobAnalysisHistory;
import in.bushansirgur.resumebuilderapi.document.Resume;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.dto.SaveJobAnalysisHistoryRequest;
import in.bushansirgur.resumebuilderapi.exception.ExternalServiceException;
import in.bushansirgur.resumebuilderapi.repository.AnalysisCacheRepository;
import in.bushansirgur.resumebuilderapi.repository.JobAnalysisHistoryRepository;
import in.bushansirgur.resumebuilderapi.repository.ResumeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;

@ExtendWith(MockitoExtension.class)
class JobAnalysisHistoryServiceTest {

    @Mock
    private JobAnalysisHistoryRepository historyRepository;
    @Mock
    private AnalysisCacheRepository cacheRepository;
    @Mock
    private ResumeRepository resumeRepository;
    @Mock
    private AuthService authService;
    @Mock
    private GeminiAiService geminiAiService;
    @Mock
    private MongoTemplate mongoTemplate;

    @InjectMocks
    private JobAnalysisHistoryService historyService;

    @org.mockito.Spy
    private ObjectMapper objectMapper = new ObjectMapper();
    private final Object principal = new Object();
    private final Resume ownedResume = Resume.builder()
            .id("resume-1")
            .userId("user-1")
            .title("My resume")
            .skills(List.of(Resume.Skill.builder().name("Java").build()))
            .build();

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(historyService, "geminiModel", "gemini-3.1-flash-lite");
        when(authService.getProfile(principal)).thenReturn(AuthResponse.builder().id("user-1").build());
        lenient().when(resumeRepository.findByUserIdAndId("user-1", "resume-1"))
                .thenReturn(Optional.of(ownedResume));
        lenient().when(geminiAiService.isAnalysisCacheKeyValid(
                eq("user-1"), eq("resume-1"), eq(ownedResume),
                eq("Java backend developer role"), eq("Backend Developer"), eq("Example Co"), eq("cache-key")))
                .thenReturn(true);
    }

    @Test
    void savesACompleteValidatedReportAndRecalculatesItsOverallScore() {
        SaveJobAnalysisHistoryRequest request = request();
        when(historyRepository.findByUserIdAndSourceId("user-1", "cache-key:initial"))
                .thenReturn(Optional.empty());
        when(cacheRepository.findByCacheKeyAndUserIdAndResumeIdAndExpiresAtAfter(
                eq("cache-key"), eq("user-1"), eq("resume-1"), any(Instant.class)))
                .thenReturn(Optional.of(completeCache()));
        when(historyRepository.save(any(JobAnalysisHistory.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        JobAnalysisHistory saved = historyService.save("resume-1", principal, request);

        assertEquals("My resume", saved.getResumeTitle());
        assertEquals("user-1", saved.getUserId());
        assertEquals(100, saved.getTechnicalSkillsScore());
        assertEquals(100, saved.getOverallScore());
        assertEquals(64, saved.getResumeContentFingerprint().length());
        verify(historyRepository).save(any(JobAnalysisHistory.class));
    }

    @Test
    void repeatedCacheRestoreDoesNotCreateDuplicateHistory() {
        JobAnalysisHistory existing = JobAnalysisHistory.builder()
                .id("history-1")
                .sourceId("cache-key:initial")
                .userId("user-1")
                .build();
        when(historyRepository.findByUserIdAndSourceId("user-1", "cache-key:initial"))
                .thenReturn(Optional.of(existing));

        JobAnalysisHistory saved = historyService.save("resume-1", principal, request());

        assertEquals("history-1", saved.getId());
        verify(cacheRepository, never()).findByCacheKeyAndUserIdAndResumeIdAndExpiresAtAfter(
                any(), any(), any(), any());
        verify(historyRepository, never()).save(any(JobAnalysisHistory.class));
    }

    @Test
    void refusesToSaveWithoutAllValidatedAiStages() {
        when(historyRepository.findByUserIdAndSourceId("user-1", "cache-key:initial"))
                .thenReturn(Optional.empty());
        AnalysisCache incomplete = completeCache();
        incomplete.getCompletedSections().remove("RECOMMENDATIONS");
        when(cacheRepository.findByCacheKeyAndUserIdAndResumeIdAndExpiresAtAfter(
                eq("cache-key"), eq("user-1"), eq("resume-1"), any(Instant.class)))
                .thenReturn(Optional.of(incomplete));

        assertThrows(ExternalServiceException.class,
                () -> historyService.save("resume-1", principal, request()));
        verify(historyRepository, never()).save(any(JobAnalysisHistory.class));
    }

    @Test
    void refusesClientSubmittedAnalysisForADifferentCacheKey() {
        when(geminiAiService.isAnalysisCacheKeyValid(
                eq("user-1"), eq("resume-1"), eq(ownedResume),
                eq("Java backend developer role"), eq("Backend Developer"), eq("Example Co"), eq("cache-key")))
                .thenReturn(false);

        assertThrows(ExternalServiceException.class,
                () -> historyService.save("resume-1", principal, request()));
        verify(cacheRepository, never()).findByCacheKeyAndUserIdAndResumeIdAndExpiresAtAfter(
                any(), any(), any(), any());
        verify(historyRepository, never()).save(any(JobAnalysisHistory.class));
    }

    @Test
    void preservesInsufficientEvidenceInEligibilityAssessment() {
        SaveJobAnalysisHistoryRequest request = request();
        request.setAnalysis(new LinkedHashMap<>(request.getAnalysis()));
        Map<String, Object> minimumScore = new LinkedHashMap<>();
        minimumScore.put("requirement", "Minimum CGPA 7");
        minimumScore.put("mandatory", true);
        minimumScore.put("status", "Matched");
        minimumScore.put("candidateQualification", "8 CGPA");
        minimumScore.put("explanation", "client value");
        minimumScore.put("missingInformation", "");
        minimumScore.put("recommendation", "client value");
        request.getAnalysis().put("eligibilityAssessment", new LinkedHashMap<>(Map.of(
                "status", "Eligible based on stated requirements",
                "explanation", "client value",
                "requirements", List.of(minimumScore))));
        AnalysisCache cache = completeCache();
        Map<String, Object> requirements = new LinkedHashMap<>(cache.getCompletedSections().get("REQUIREMENTS"));
        requirements.put("eligibilityRequirements", List.of(
                eligibilityRequirement("MINIMUM_SCORE", "Minimum CGPA 7", "CGPA", "10", "7")));
        cache.getCompletedSections().put("REQUIREMENTS", requirements);
        when(historyRepository.findByUserIdAndSourceId("user-1", "cache-key:initial"))
                .thenReturn(Optional.empty());
        when(cacheRepository.findByCacheKeyAndUserIdAndResumeIdAndExpiresAtAfter(
                eq("cache-key"), eq("user-1"), eq("resume-1"), any(Instant.class)))
                .thenReturn(Optional.of(cache));
        when(historyRepository.save(any(JobAnalysisHistory.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        JobAnalysisHistory saved = historyService.save("resume-1", principal, request);

        assertEquals("Insufficient information", saved.getEligibilityStatus());
        Map<?, ?> savedAssessment = (Map<?, ?>) saved.getAnalysis().get("eligibilityAssessment");
        Map<?, ?> savedRequirement = (Map<?, ?>) ((List<?>) savedAssessment.get("requirements")).get(0);
        assertEquals("Insufficient information", savedRequirement.get("status"));
        assertEquals("There is not enough verified information to assess this requirement.", savedRequirement.get("explanation"));
    }

    @Test
    void appliesOwnerFiltersAndBoundedPaginationAndSorting() {
        when(mongoTemplate.count(any(Query.class), eq(JobAnalysisHistory.class))).thenReturn(21L);
        when(mongoTemplate.find(any(Query.class), eq(JobAnalysisHistory.class))).thenReturn(List.of());

        Map<String, Object> page = historyService.list(
                principal, 2, 100, "Acme", "resume-1", "eligible", 70, 95, "highest");

        assertEquals(2, page.get("page"));
        assertEquals(50, page.get("size"));
        assertEquals(21L, page.get("total"));
        assertEquals(1, page.get("totalPages"));
        org.mockito.ArgumentCaptor<Query> queryCaptor = org.mockito.ArgumentCaptor.forClass(Query.class);
        verify(mongoTemplate).find(queryCaptor.capture(), eq(JobAnalysisHistory.class));
        Query query = queryCaptor.getValue();
        assertEquals(100, query.getSkip());
        assertEquals(50, query.getLimit());
        assertEquals(-1, query.getSortObject().get("overallScore"));
        String filters = query.getQueryObject().toJson();
        org.junit.jupiter.api.Assertions.assertTrue(filters.contains("userId"));
        org.junit.jupiter.api.Assertions.assertTrue(filters.contains("resume-1"));
        org.junit.jupiter.api.Assertions.assertTrue(filters.contains("Acme"));
    }

    @Test
    void doesNotReadAnotherUsersHistory() {
        when(historyRepository.findByUserIdAndId("user-1", "private-history"))
                .thenReturn(Optional.empty());

        assertThrows(RuntimeException.class, () -> historyService.get(principal, "private-history"));
    }

    private SaveJobAnalysisHistoryRequest request() {
        SaveJobAnalysisHistoryRequest request = new SaveJobAnalysisHistoryRequest();
        request.setCacheKey("cache-key");
        request.setJobTitle("Backend Developer");
        request.setCompanyName("Example Co");
        request.setJobDescription("Java backend developer role");
        request.setAnalysis(analysis());
        return request;
    }

    private Map<String, Object> analysis() {
        return Map.of(
                "source", "AI-enhanced",
                "completedSections", List.of(
                        "REQUIREMENTS", "SKILL_EVIDENCE", "CANDIDATE_ANALYSIS", "RECOMMENDATIONS"),
                "jobProfile", Map.of(
                        "title", "Backend Developer",
                        "experienceRequirement", "No mandatory years stated",
                        "requiresProfessionalExperience", false),
                "requirements", List.of(Map.of(
                        "name", "Java",
                        "category", "Programming language",
                        "classification", "required",
                        "alternativeGroup", "",
                        "status", "Matched",
                        "isTechnical", true,
                        "evidence", List.of())),
                "sections", Map.of(
                        "technicalSkills", Map.of("score", 87),
                        "projects", Map.of("score", 91, "items", List.of()),
                        "workExperience", Map.of("score", 85, "eligibilityGap", false),
                        "education", educationSection()),
                "recommendations", List.of(Map.of("skillName", "Spring")),
                "roadmap", Map.of("learningSequence", List.of("Spring")),
                "eligibilityConditions", List.of(),
                "eligibilityStatus", "Eligible based on stated requirements",
                "eligibilityAssessment", Map.of(
                        "status", "Eligible based on stated requirements",
                        "explanation", "No academic restriction was stated.",
                        "requirements", List.of()));
    }

    private Map<String, Object> educationSection() {
        Map<String, Object> section = new LinkedHashMap<>();
        section.put("score", null);
        section.put("requirements", List.of());
        return section;
    }

    private AnalysisCache completeCache() {
        Map<String, Map<String, Object>> stages = new LinkedHashMap<>();
        stages.put("REQUIREMENTS", Map.of(
                "jobProfile", Map.of("title", "Backend Developer", "experienceRequirement", "No mandatory years stated"),
                "requirements", List.of(Map.of(
                        "name", "Java", "category", "Programming language",
                        "classification", "required", "alternativeGroup", "")),
                "eligibilityRequirements", List.of()));
        stages.put("SKILL_EVIDENCE", Map.of(
                "skillEvidence", List.of(Map.of("name", "Java", "resumeEvidence", "Java"))));
        stages.put("CANDIDATE_ANALYSIS", Map.of(
                "educationRequirements", List.of(), "projectAnalyses", List.of(),
                "eligibilityConditions", List.of()));
        stages.put("RECOMMENDATIONS", Map.of(
                "recommendations", List.of(Map.of("skillName", "Spring"))));
        return AnalysisCache.builder()
                .cacheKey("cache-key")
                .userId("user-1")
                .resumeId("resume-1")
                .modelId("gemini-3.1-flash-lite")
                .schemaVersion("3")
                .generatedAt(Instant.now())
                .completedSections(stages)
                .build();
    }

    private Map<String, Object> eligibilityRequirement(
            String type, String exactRequirement, String scale, String gradingMaximum, String minimumScore) {
        return Map.ofEntries(
                Map.entry("type", type),
                Map.entry("exactRequirement", exactRequirement),
                Map.entry("requirement", exactRequirement),
                Map.entry("mandatory", true),
                Map.entry("degreeLevels", List.of()),
                Map.entry("eligibleBranches", List.of()),
                Map.entry("eligibleGraduationStatuses", List.of()),
                Map.entry("minimumScore", minimumScore),
                Map.entry("scoreScale", scale),
                Map.entry("gradingMaximum", gradingMaximum),
                Map.entry("graduationYearFrom", ""),
                Map.entry("graduationYearTo", ""),
                Map.entry("maximumBacklogs", ""),
                Map.entry("minimumExperienceMonths", ""),
                Map.entry("maximumExperienceMonths", ""),
                Map.entry("freshersAccepted", "NOT_STATED"));
    }
}
