package in.bushansirgur.resumebuilderapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.bushansirgur.resumebuilderapi.document.InterviewPreparationSession;
import in.bushansirgur.resumebuilderapi.document.JobAnalysisHistory;
import in.bushansirgur.resumebuilderapi.document.Resume;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.dto.InterviewPreparationRequest;
import in.bushansirgur.resumebuilderapi.exception.ExternalServiceException;
import in.bushansirgur.resumebuilderapi.repository.InterviewPreparationSessionRepository;
import in.bushansirgur.resumebuilderapi.repository.ResumeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InterviewPreparationServiceTest {

    @Mock
    private InterviewPreparationSessionRepository sessionRepository;
    @Mock
    private ResumeRepository resumeRepository;
    @Mock
    private JobAnalysisHistoryService jobHistoryService;
    @Mock
    private AuthService authService;
    @Mock
    private GeminiAiService geminiAiService;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private InterviewPreparationService service;
    private final Object principal = new Object();
    private Resume resume;
    private final Map<String, InterviewPreparationSession> stored = new HashMap<>();
    private final AtomicInteger nextSession = new AtomicInteger();

    @BeforeEach
    void setUp() {
        service = new InterviewPreparationService(
                sessionRepository, resumeRepository, jobHistoryService, authService, geminiAiService, objectMapper);
        resume = Resume.builder()
                .id("resume-1")
                .userId("user-1")
                .title("Developer resume")
                .profileInfo(Resume.ProfileInfo.builder().designation("Fresher").summary("CS graduate").build())
                .skills(List.of(Resume.Skill.builder().name("Java").build()))
                .projects(List.of(Resume.Project.builder()
                        .title("Campus Portal")
                        .description("A Java and Spring project built for student registration.")
                        .build()))
                .build();
        org.mockito.Mockito.lenient().when(authService.getProfile(principal))
                .thenReturn(AuthResponse.builder().id("user-1").build());
        org.mockito.Mockito.lenient().when(resumeRepository.findByUserIdAndId("user-1", "resume-1"))
                .thenReturn(Optional.of(resume));
        org.mockito.Mockito.lenient().when(geminiAiService.getConfiguredModelId()).thenReturn("gemini-3.1-flash-lite");
        org.mockito.Mockito.lenient().when(sessionRepository.findByUserIdAndCacheKey(anyString(), anyString())).thenAnswer(invocation ->
                stored.values().stream()
                        .filter(value -> invocation.getArgument(1).equals(value.getCacheKey()))
                        .findFirst());
        org.mockito.Mockito.lenient().when(sessionRepository.findByUserIdAndId(anyString(), anyString())).thenAnswer(invocation -> {
            return stored.values().stream()
                    .filter(value -> invocation.getArgument(1).equals(value.getId()))
                    .findFirst();
        });
        org.mockito.Mockito.lenient().when(sessionRepository.save(any(InterviewPreparationSession.class))).thenAnswer(invocation -> {
            InterviewPreparationSession value = invocation.getArgument(0);
            if (value.getId() == null) value.setId("session-" + nextSession.incrementAndGet());
            stored.put(value.getCacheKey(), value);
            return value;
        });
    }

    @Test
    void createsResumeAndJobSpecificQuestionsUsingActualProjectFacts() throws Exception {
        when(geminiAiService.generateInterviewQuestions(anyString(), eq(5))).thenReturn(questionBatch("PROJECT_BASED"));

        InterviewPreparationSession session = service.generate("resume-1", principal, request());

        assertEquals(10, session.getQuestionCount());
        assertEquals(10, session.getQuestions().size());
        assertEquals("Campus Portal", session.getQuestions().get(0).get("relatedSkillOrProject"));
        assertEquals("COMPLETE", session.getBatches().get(0).getStatus());
        assertTrue(session.getQuestions().get(0).containsKey("questionId"));
        verify(geminiAiService, org.mockito.Mockito.times(2)).generateInterviewQuestions(
                org.mockito.ArgumentMatchers.contains("Campus Portal"), eq(5));
        verify(geminiAiService, org.mockito.Mockito.times(2)).generateInterviewQuestions(
                org.mockito.ArgumentMatchers.contains("Spring backend role"), eq(5));
    }

    @Test
    void usesAnOwnedHistoricalJobDescriptionForPersonalizedGeneration() throws Exception {
        when(jobHistoryService.get(principal, "history-1")).thenReturn(JobAnalysisHistory.builder()
                .id("history-1")
                .resumeId("resume-1")
                .companyName("Example Co")
                .jobTitle("Java developer")
                .jobDescription("The job requires Java and Spring REST APIs.")
                .analysis(new HashMap<>())
                .build());
        when(geminiAiService.generateInterviewQuestions(anyString(), eq(5))).thenReturn(questionBatch("TECHNICAL"));
        InterviewPreparationRequest savedJobRequest = request();
        savedJobRequest.setJobAnalysisId("history-1");
        savedJobRequest.setJobDescription(null);

        InterviewPreparationSession session = service.generate("resume-1", principal, savedJobRequest);

        assertEquals("history-1", session.getJobAnalysisId());
        assertEquals("Example Co", session.getCompanyName());
        verify(geminiAiService, org.mockito.Mockito.times(2)).generateInterviewQuestions(
                org.mockito.ArgumentMatchers.contains("Spring REST APIs"), eq(5));
    }

    @Test
    void reusesCachedQuestionSetWithoutCallingGeminiAgain() throws Exception {
        when(geminiAiService.generateInterviewQuestions(anyString(), eq(5))).thenReturn(questionBatch("TECHNICAL"));
        InterviewPreparationSession first = service.generate("resume-1", principal, request());
        InterviewPreparationSession second = service.generate("resume-1", principal, request());

        assertEquals(first.getId(), second.getId());
        verify(geminiAiService, org.mockito.Mockito.times(2)).generateInterviewQuestions(anyString(), eq(5));
    }

    @Test
    void preservesSuccessfulBatchesAndRetriesOnlyFailedBatch() throws Exception {
        AtomicInteger call = new AtomicInteger();
        when(geminiAiService.generateInterviewQuestions(anyString(), eq(5))).thenAnswer(invocation -> {
            if (call.getAndIncrement() == 1) throw new ExternalServiceException("Temporary rate limit.");
            return questionBatch("TECHNICAL");
        });

        InterviewPreparationSession partial = service.generate("resume-1", principal, request());
        assertEquals(5, partial.getQuestions().size());
        assertEquals("FAILED", partial.getBatches().get(1).getStatus());
        InterviewPreparationSession complete = service.retryBatch(principal, partial.getId(), 1);
        assertEquals(10, complete.getQuestions().size());
        assertEquals("COMPLETE", complete.getBatches().get(1).getStatus());
        assertEquals(3, call.get());
    }

    @Test
    void createsTwentyFiveQuestionsInFiveBoundedBatches() throws Exception {
        when(geminiAiService.generateInterviewQuestions(anyString(), eq(5))).thenReturn(questionBatch("TECHNICAL"));
        InterviewPreparationRequest largeRequest = request();
        largeRequest.setQuestionCount(25);

        InterviewPreparationSession result = service.generate("resume-1", principal, largeRequest);

        assertEquals(25, result.getQuestions().size());
        assertEquals(5, result.getBatches().size());
        assertTrue(result.getBatches().stream().allMatch(batch -> "COMPLETE".equals(batch.getStatus())));
        verify(geminiAiService, org.mockito.Mockito.times(5)).generateInterviewQuestions(anyString(), eq(5));
    }

    @Test
    void evaluatesOnlyWhenExplicitlyRequestedAndPersistsAnswerAndFeedback() throws Exception {
        when(geminiAiService.generateInterviewQuestions(anyString(), eq(5))).thenReturn(questionBatch("TECHNICAL"));
        InterviewPreparationSession session = service.generate("resume-1", principal, request());
        when(geminiAiService.evaluateInterviewAnswer(anyString())).thenReturn(objectMapper.readTree("""
                {"score":8,"technicalCorrectness":"Good","completeness":"Strong","clarity":"Clear",
                 "correctPoints":["Uses a hash map"],"missingConcepts":["Complexity"],"improvementSuggestions":["Explain complexity"],
                 "exampleImprovedAnswer":"A concise explanation with complexity."}
                """));
        InterviewPreparationRequest.EvaluationRequest evaluation = new InterviewPreparationRequest.EvaluationRequest();
        evaluation.setAnswer("I would use a hash map.");

        InterviewPreparationSession saved = service.evaluateAnswer(
                principal, session.getId(), (String) session.getQuestions().get(0).get("questionId"), evaluation);

        assertEquals("I would use a hash map.", saved.getQuestions().get(0).get("userAnswer"));
        assertEquals(8, saved.getQuestions().get(0).get("evaluation") instanceof Map<?, ?> map
                ? map.get("score") : -1);
        verify(geminiAiService).evaluateInterviewAnswer(org.mockito.ArgumentMatchers.contains("untrusted content"));
    }

    @Test
    void persistsWrittenAnswersCompletionAndBookmarks() throws Exception {
        when(geminiAiService.generateInterviewQuestions(anyString(), eq(5))).thenReturn(questionBatch("TECHNICAL"));
        InterviewPreparationSession session = service.generate("resume-1", principal, request());
        InterviewPreparationRequest.PracticeUpdate update = new InterviewPreparationRequest.PracticeUpdate();
        update.setAnswer("Will explain this approach.");
        update.setCompleted(true);
        update.setBookmarked(true);

        InterviewPreparationSession saved = service.updatePractice(
                principal, session.getId(), (String) session.getQuestions().get(0).get("questionId"), update);

        assertEquals("Will explain this approach.", saved.getQuestions().get(0).get("userAnswer"));
        assertEquals(true, saved.getQuestions().get(0).get("completed"));
        assertEquals(true, saved.getQuestions().get(0).get("bookmarked"));
    }

    @Test
    void blocksAccessToAnotherOwnersSessionAndRejectsUnsupportedQuestionCounts() {
        when(sessionRepository.findByUserIdAndId("user-1", "private-session")).thenReturn(Optional.empty());
        ResponseStatusException missing = assertThrows(ResponseStatusException.class,
                () -> service.get(principal, "private-session"));
        assertEquals(HttpStatus.NOT_FOUND, missing.getStatusCode());

        InterviewPreparationRequest invalid = request();
        invalid.setQuestionCount(9);
        ResponseStatusException invalidCount = assertThrows(ResponseStatusException.class,
                () -> service.generate("resume-1", principal, invalid));
        assertEquals(HttpStatus.BAD_REQUEST, invalidCount.getStatusCode());
        verify(geminiAiService, never()).generateInterviewQuestions(anyString(), anyInt());
    }

    @Test
    void openingSavedSessionDoesNotCallGeminiAndResumeChangesInvalidateTheGenerationKey() throws Exception {
        when(geminiAiService.generateInterviewQuestions(anyString(), eq(5))).thenReturn(questionBatch("TECHNICAL"));
        InterviewPreparationSession first = service.generate("resume-1", principal, request());
        service.get(principal, first.getId());
        List<Resume.Skill> changedSkills = new ArrayList<>(resume.getSkills());
        changedSkills.add(Resume.Skill.builder().name("Spring").build());
        resume.setSkills(changedSkills);
        InterviewPreparationSession regenerated = service.generate("resume-1", principal, request());

        assertEquals(2, stored.size());
        assertTrue(!first.getCacheKey().equals(regenerated.getCacheKey()));
        verify(geminiAiService, org.mockito.Mockito.times(4)).generateInterviewQuestions(anyString(), eq(5));
    }

    @Test
    void marksAQuestionBatchFailedWhenItReturnsAnUnselectedCategory() throws Exception {
        when(geminiAiService.generateInterviewQuestions(anyString(), eq(5))).thenReturn(questionBatch("HR_BEHAVIORAL"));

        InterviewPreparationSession result = service.generate("resume-1", principal, request());

        assertEquals("FAILED", result.getBatches().get(0).getStatus());
        assertTrue(result.getQuestions().isEmpty());
    }

    @Test
    void refusesJobAnalysisOwnedByAnotherResume() {
        InterviewPreparationRequest request = request();
        request.setJobAnalysisId("history-from-other-resume");
        request.setJobDescription(null);
        when(jobHistoryService.get(principal, "history-from-other-resume"))
                .thenReturn(JobAnalysisHistory.builder().id("history-from-other-resume").resumeId("resume-2").build());

        ResponseStatusException failure = assertThrows(ResponseStatusException.class,
                () -> service.generate("resume-1", principal, request));

        assertEquals(HttpStatus.BAD_REQUEST, failure.getStatusCode());
        verify(geminiAiService, never()).generateInterviewQuestions(anyString(), anyInt());
    }

    @Test
    void removesInterviewSessionsWhenResumeIsDeleted() {
        service.deleteByResume("user-1", "resume-1");
        verify(sessionRepository).deleteByUserIdAndResumeId("user-1", "resume-1");
    }

    @Test
    void doesNotIncludeStoredJobDescriptionInSessionApiSerialization() throws Exception {
        InterviewPreparationSession session = InterviewPreparationSession.builder()
                .jobDescription("Private manually supplied job description")
                .build();
        String json = objectMapper.writeValueAsString(session);
        assertFalse(objectMapper.readTree(json).has("jobDescription"));
        assertFalse(json.contains("Private manually supplied job description"));
    }

    private InterviewPreparationRequest request() {
        InterviewPreparationRequest request = new InterviewPreparationRequest();
        request.setJobTitle("Spring backend role");
        request.setJobDescription("Build REST services using Java and Spring.");
        request.setDifficulty("BEGINNER");
        request.setQuestionCount(10);
        request.setCategories(List.of("TECHNICAL", "PROJECT_BASED"));
        return request;
    }

    private JsonNode questionBatch(String category) throws Exception {
        List<Map<String, Object>> questions = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            questions.add(Map.of(
                    "questionText", "Question " + i + " about Java",
                    "category", category,
                    "difficulty", "BEGINNER",
                    "reasonForAsking", "Tests relevant preparation.",
                    "relatedSkillOrProject", "Campus Portal",
                    "relatedJobRequirement", "Spring backend role",
                    "expectedAnswer", "A truthful concise answer.",
                    "importantAnswerPoints", List.of("Discuss design"),
                    "commonMistakes", List.of("Claiming unsupported experience"),
                    "followUpQuestion", "What trade-off did you consider?"));
        }
        return objectMapper.valueToTree(questions);
    }
}
