package in.bushansirgur.resumebuilderapi.service;

import com.mongodb.MongoException;
import com.mongodb.client.MongoClient;
import com.mongodb.client.MongoClients;
import in.bushansirgur.resumebuilderapi.document.AnalysisCache;
import in.bushansirgur.resumebuilderapi.document.JobAnalysisHistory;
import in.bushansirgur.resumebuilderapi.document.Resume;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.dto.CreateResumeRequest;
import in.bushansirgur.resumebuilderapi.repository.AnalysisCacheRepository;
import in.bushansirgur.resumebuilderapi.repository.JobAnalysisHistoryRepository;
import in.bushansirgur.resumebuilderapi.repository.ResumeRepository;
import org.bson.Document;
import org.junit.jupiter.api.Test;
import org.springframework.data.mongodb.repository.support.MongoRepositoryFactory;
import org.springframework.data.mongodb.core.MongoTemplate;

import java.util.List;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assumptions.assumeTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ResumeMongoPersistenceTest {

    @Test
    void resumeSectionsPersistAndReloadFromMongoDbWhenMongoIsAvailable() {
        try (MongoClient client = MongoClients.create(
                "mongodb://localhost:27017/?serverSelectionTimeoutMS=1000")) {
            try {
                client.getDatabase("admin").runCommand(new Document("ping", 1));
            } catch (MongoException exception) {
                assumeTrue(false, "Local MongoDB is not available");
            }

            MongoTemplate mongoTemplate = new MongoTemplate(client, "resumebuilder_v2");
            ResumeRepository repository =
                    new MongoRepositoryFactory(mongoTemplate).getRepository(ResumeRepository.class);
            AnalysisCacheRepository cacheRepository =
                    new MongoRepositoryFactory(mongoTemplate).getRepository(AnalysisCacheRepository.class);
            JobAnalysisHistoryRepository historyRepository =
                    new MongoRepositoryFactory(mongoTemplate).getRepository(JobAnalysisHistoryRepository.class);
            AuthService authService = mock(AuthService.class);
            ResumeService resumeService = new ResumeService(
                    repository, mock(AnalysisCacheRepository.class),
                    mock(JobAnalysisHistoryService.class),
                    mock(InterviewPreparationService.class),
                    mock(CoverLetterService.class), authService);
            String ownerId = "persistence-test-user-" + UUID.randomUUID();
            Object principal = new Object();
            when(authService.getProfile(principal))
                    .thenReturn(AuthResponse.builder().id(ownerId).build());

            CreateResumeRequest request = new CreateResumeRequest();
            request.setTitle("Persistence Test");
            Resume created = resumeService.createResume(request, principal);
            String resumeId = created.getId();

            Resume update = Resume.builder()
                    .title("Updated Persistence Test")
                    .template(Resume.Template.builder()
                            .theme("01")
                            .colorPalette(List.of("#ffffff", "#000000"))
                            .build())
                    .profileInfo(Resume.ProfileInfo.builder()
                            .fullName("Test Person")
                            .summary("Saved summary")
                            .build())
                    .contactInfo(Resume.ContactInfo.builder()
                            .email("test@example.com")
                            .linkedIn("https://linkedin.com/in/test")
                            .build())
                    .workExperience(List.of(Resume.WorkExperience.builder()
                            .company("Example Company")
                            .role("Developer")
                            .build()))
                    .education(List.of(Resume.Education.builder()
                            .degree("B.Tech")
                            .specialization("Computer Science")
                            .institution("Example University")
                            .startYear("2021")
                            .graduationYear("2025")
                            .graduationStatus("COMPLETED")
                            .academicScore("8.2")
                            .gradingScale("CGPA_10")
                            .activeBacklogs("0")
                            .build()))
                    .skills(List.of(Resume.Skill.builder().name("Java").progress(80).build()))
                    .projects(List.of(Resume.Project.builder()
                            .title("Example Project")
                            .description("A saved project")
                            .technologies(List.of("Java", "MongoDB"))
                            .build()))
                    .certifications(List.of(Resume.Certification.builder()
                            .title("Example Certificate")
                            .build()))
                    .languages(List.of(Resume.Language.builder().name("English").progress(100).build()))
                    .interests(List.of("Reading"))
                    .build();

            try {
                AnalysisCache cache = AnalysisCache.builder()
                        .cacheKey("persistence-test-" + UUID.randomUUID())
                        .userId(ownerId)
                        .resumeId("resume-persistence-test")
                        .modelId("gemini-3.1-flash-lite")
                        .schemaVersion("1")
                        .completedSections(Map.of("REQUIREMENTS", Map.of(
                                "requirements", List.of(Map.of("name", "Java")),
                                "jobProfile", Map.of("title", "Engineer"))))
                        .generatedAt(Instant.now())
                        .expiresAt(Instant.now().plus(7, ChronoUnit.DAYS))
                        .build();
                AnalysisCache storedCache = cacheRepository.save(cache);
                AnalysisCacheRepository restartedRepository = new MongoRepositoryFactory(
                        new MongoTemplate(client, "resumebuilder_v2"))
                        .getRepository(AnalysisCacheRepository.class);
                AnalysisCache reloadedCache = restartedRepository
                        .findByCacheKeyAndUserIdAndResumeIdAndExpiresAtAfter(
                                cache.getCacheKey(), ownerId, "resume-persistence-test", Instant.now())
                        .orElseThrow();
                assertEquals(storedCache.getCacheKey(), reloadedCache.getCacheKey());
                Map<?, ?> reloadedProfile = (Map<?, ?>) reloadedCache.getCompletedSections()
                        .get("REQUIREMENTS").get("jobProfile");
                assertEquals(
                        "Engineer",
                        reloadedProfile.get("title"));
                cacheRepository.deleteById(storedCache.getId());

                JobAnalysisHistory history = historyRepository.save(JobAnalysisHistory.builder()
                        .userId(ownerId)
                        .resumeId("resume-history-persistence-test")
                        .resumeTitle("History Persistence Test")
                        .sourceId("history-source-" + UUID.randomUUID())
                        .resumeContentFingerprint("resume-fingerprint")
                        .companyName("Example Co")
                        .jobTitle("Backend Developer")
                        .jobDescription("Java backend role")
                        .overallScore(82)
                        .technicalSkillsScore(90)
                        .eligibilityStatus("No confirmed mandatory gap identified")
                        .analysis(Map.of("source", "AI-enhanced"))
                        .geminiModelId("gemini-3.1-flash-lite")
                        .analyzerSchemaVersion("1")
                        .createdAt(Instant.now())
                        .build());
                JobAnalysisHistory reloadedHistory = new MongoRepositoryFactory(
                        new MongoTemplate(client, "resumebuilder_v2"))
                        .getRepository(JobAnalysisHistoryRepository.class)
                        .findByUserIdAndId(ownerId, history.getId())
                        .orElseThrow();
                assertEquals("Java backend role", reloadedHistory.getJobDescription());
                assertEquals(82, reloadedHistory.getOverallScore());
                historyRepository.deleteById(history.getId());

                Resume updated = resumeService.updateResume(resumeId, update, principal);
                Resume loaded = resumeService.getResumeById(resumeId, principal);

                assertNotNull(loaded);
                assertEquals(resumeId, updated.getId());
                assertEquals("Updated Persistence Test", loaded.getTitle());
                assertEquals(List.of("Java", "MongoDB"), loaded.getProjects().get(0).getTechnologies());
                assertEquals(1, repository.findByUserIdOrderByUpdatedAtDesc(ownerId).size());
                assertEquals(List.of("#ffffff", "#000000"),
                        loaded.getTemplate().getColorPalette());
                assertEquals("Test Person", loaded.getProfileInfo().getFullName());
                assertEquals("test@example.com", loaded.getContactInfo().getEmail());
                assertEquals("https://linkedin.com/in/test", loaded.getContactInfo().getLinkedIn());
                assertEquals("Example Company", loaded.getWorkExperience().get(0).getCompany());
                assertEquals("B.Tech", loaded.getEducation().get(0).getDegree());
                assertEquals("Computer Science", loaded.getEducation().get(0).getSpecialization());
                assertEquals("2025", loaded.getEducation().get(0).getGraduationYear());
                assertEquals("8.2", loaded.getEducation().get(0).getAcademicScore());
                assertEquals("CGPA_10", loaded.getEducation().get(0).getGradingScale());
                assertEquals("Java", loaded.getSkills().get(0).getName());
                assertEquals("Example Project", loaded.getProjects().get(0).getTitle());
                assertEquals("Example Certificate", loaded.getCertifications().get(0).getTitle());
                assertEquals("English", loaded.getLanguages().get(0).getName());
                assertEquals("Reading", loaded.getInterests().get(0));
            } finally {
                repository.deleteById(resumeId);
            }
        }
    }
}
