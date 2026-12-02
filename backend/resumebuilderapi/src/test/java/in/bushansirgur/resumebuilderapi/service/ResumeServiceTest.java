package in.bushansirgur.resumebuilderapi.service;

import in.bushansirgur.resumebuilderapi.document.Resume;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.dto.CreateResumeRequest;
import in.bushansirgur.resumebuilderapi.repository.AnalysisCacheRepository;
import in.bushansirgur.resumebuilderapi.repository.ResumeRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ResumeServiceTest {

    @Mock
    private ResumeRepository resumeRepository;

    @Mock
    private AnalysisCacheRepository analysisCacheRepository;

    @Mock
    private JobAnalysisHistoryService jobAnalysisHistoryService;

    @Mock
    private InterviewPreparationService interviewPreparationService;

    @Mock
    private CoverLetterService coverLetterService;

    @Mock
    private AuthService authService;

    @InjectMocks
    private ResumeService resumeService;

    private final Object principal = new Object();

    @BeforeEach
    void setUp() {
        org.mockito.Mockito.lenient().when(authService.getProfile(principal))
                .thenReturn(AuthResponse.builder().id("owner-1").build());
    }

    @Test
    void updateResumeSavesAllProvidedSectionsAndPreservesMissingSections() {
        Resume existing = Resume.builder()
                .id("resume-1")
                .userId("owner-1")
                .title("Original")
                .profileInfo(Resume.ProfileInfo.builder().fullName("Existing Name").build())
                .skills(new ArrayList<>(List.of(Resume.Skill.builder().name("Java").build())))
                .build();
        Resume update = Resume.builder()
                .title("Updated")
                .contactInfo(Resume.ContactInfo.builder().email("person@example.com").build())
                .workExperience(List.of(Resume.WorkExperience.builder().company("Example").build()))
                .education(List.of(Resume.Education.builder()
                        .degree("B.Tech")
                        .specialization("Computer Science")
                        .startYear("2021")
                        .graduationYear("2025")
                        .graduationStatus("EXPECTED")
                        .academicScore("8.5")
                        .gradingScale("CGPA_10")
                        .activeBacklogs("0")
                        .build()))
                .skills(List.of(Resume.Skill.builder().name("React").build()))
                .projects(List.of(Resume.Project.builder().title("Project").build()))
                .certifications(List.of(Resume.Certification.builder().title("Certificate").build()))
                .languages(List.of(Resume.Language.builder().name("English").build()))
                .interests(List.of("Reading"))
                .build();
        when(resumeRepository.findByUserIdAndId("owner-1", "resume-1"))
                .thenReturn(Optional.of(existing));
        when(resumeRepository.save(any(Resume.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Resume saved = resumeService.updateResume("resume-1", update, principal);

        assertEquals("resume-1", saved.getId());
        assertEquals("owner-1", saved.getUserId());
        assertEquals("Updated", saved.getTitle());
        assertEquals("Existing Name", saved.getProfileInfo().getFullName());
        assertEquals("person@example.com", saved.getContactInfo().getEmail());
        assertEquals("Example", saved.getWorkExperience().get(0).getCompany());
        assertEquals("B.Tech", saved.getEducation().get(0).getDegree());
        assertEquals("Computer Science", saved.getEducation().get(0).getSpecialization());
        assertEquals("8.5", saved.getEducation().get(0).getAcademicScore());
        assertEquals("React", saved.getSkills().get(0).getName());
        assertEquals("Project", saved.getProjects().get(0).getTitle());
        assertEquals("Certificate", saved.getCertifications().get(0).getTitle());
        assertEquals("English", saved.getLanguages().get(0).getName());
        assertEquals("Reading", saved.getInterests().get(0));
        verify(resumeRepository).findByUserIdAndId("owner-1", "resume-1");
        verify(resumeRepository).save(existing);
    }

    @Test
    void createsAReviewedImportedResumeWithExistingOwnerScopedCreateFlow() {
        CreateResumeRequest request = new CreateResumeRequest();
        request.setTitle("Imported resume");
        request.setProfileInfo(Resume.ProfileInfo.builder().fullName("Jane Example").build());
        request.setProjects(List.of(Resume.Project.builder()
                .title("Portfolio")
                .technologies(List.of("React", "Java"))
                .description("A project described in the uploaded resume.")
                .build()));
        when(resumeRepository.save(any(Resume.class))).thenAnswer(invocation -> invocation.getArgument(0));

        Resume created = resumeService.createResume(request, principal);

        assertEquals("owner-1", created.getUserId());
        assertEquals("Imported resume", created.getTitle());
        assertEquals("Jane Example", created.getProfileInfo().getFullName());
        assertEquals(List.of("React", "Java"), created.getProjects().get(0).getTechnologies());
    }

    @Test
    void freeUserCannotCreateResumeWithPremiumTemplate() {
        CreateResumeRequest request = new CreateResumeRequest();
        request.setTitle("Resume");
        request.setTemplate(Resume.Template.builder().theme("02").build());

        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> resumeService.createResume(request, principal));
        verify(resumeRepository, never()).save(any(Resume.class));
    }

    @Test
    void freeUserCanCreateBothNewFreeTemplates() {
        when(resumeRepository.save(any(Resume.class))).thenAnswer(invocation -> invocation.getArgument(0));
        for (String templateId : List.of("04", "05")) {
            CreateResumeRequest request = new CreateResumeRequest();
            request.setTitle("Resume " + templateId);
            request.setTemplate(Resume.Template.builder().theme(templateId).build());

            Resume created = resumeService.createResume(request, principal);

            assertEquals(templateId, created.getTemplate().getTheme());
        }
    }

    @Test
    void freeUserCannotChangeExistingResumeToPremiumTemplate() {
        Resume existing = Resume.builder().id("resume-1").userId("owner-1").build();
        when(resumeRepository.findByUserIdAndId("owner-1", "resume-1"))
                .thenReturn(Optional.of(existing));
        Resume update = Resume.builder()
                .template(Resume.Template.builder().theme("03").build())
                .build();

        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> resumeService.updateResume("resume-1", update, principal));
        verify(resumeRepository, never()).save(any(Resume.class));
    }

    @Test
    void freeUserCanChangeExistingResumeToNewFreeTemplates() {
        Resume existing = Resume.builder().id("resume-1").userId("owner-1").build();
        when(resumeRepository.findByUserIdAndId("owner-1", "resume-1"))
                .thenReturn(Optional.of(existing));
        when(resumeRepository.save(any(Resume.class))).thenAnswer(invocation -> invocation.getArgument(0));

        for (String templateId : List.of("04", "05")) {
            Resume update = Resume.builder()
                    .template(Resume.Template.builder().theme(templateId).build())
                    .build();

            Resume saved = resumeService.updateResume("resume-1", update, principal);

            assertEquals(templateId, saved.getTemplate().getTheme());
        }
    }

    @Test
    void getResumeDoesNotReturnAnotherUsersResume() {
        when(resumeRepository.findByUserIdAndId("owner-1", "private-resume"))
                .thenReturn(Optional.empty());

        assertThrows(RuntimeException.class,
                () -> resumeService.getResumeById("private-resume", principal));

        verify(resumeRepository).findByUserIdAndId("owner-1", "private-resume");
        verify(resumeRepository, never()).save(any(Resume.class));
    }

    @Test
    void updateDoesNotModifyAnotherUsersResume() {
        when(resumeRepository.findByUserIdAndId("owner-1", "private-resume"))
                .thenReturn(Optional.empty());

        assertThrows(RuntimeException.class,
                () -> resumeService.updateResume(
                        "private-resume", Resume.builder().title("Changed").build(), principal));

        verify(resumeRepository).findByUserIdAndId("owner-1", "private-resume");
        verify(resumeRepository, never()).save(any(Resume.class));
    }

    @Test
    void deletingResumeAlsoDeletesItsAssociatedAnalysisAndCoverLetterRecords() {
        Resume existing = Resume.builder().id("resume-1").userId("owner-1").build();
        when(resumeRepository.findByUserIdAndId("owner-1", "resume-1"))
                .thenReturn(Optional.of(existing));

        resumeService.deleteResume("resume-1", principal);

        verify(resumeRepository).delete(existing);
        verify(analysisCacheRepository).deleteByUserIdAndResumeId("owner-1", "resume-1");
        verify(jobAnalysisHistoryService).deleteByResume("owner-1", "resume-1");
        verify(interviewPreparationService).deleteByResume("owner-1", "resume-1");
        verify(coverLetterService).deleteByResume("owner-1", "resume-1");
    }

    @Test
    void rejectsAcademicScoresOutsideTheSelectedGradingScale() {
        Resume update = Resume.builder().education(List.of(Resume.Education.builder()
                .degree("B.Tech")
                .academicScore("120")
                .gradingScale("PERCENTAGE")
                .build())).build();

        assertThrows(org.springframework.web.server.ResponseStatusException.class,
                () -> resumeService.updateResume("resume-1", update, principal));
        verify(resumeRepository, never()).save(any(Resume.class));
    }

    @Test
    void allowsLegacyEducationWithoutOptionalAcademicFields() {
        Resume existing = Resume.builder().id("resume-1").userId("owner-1").build();
        when(resumeRepository.findByUserIdAndId("owner-1", "resume-1"))
                .thenReturn(Optional.of(existing));
        when(resumeRepository.save(any(Resume.class))).thenAnswer(invocation -> invocation.getArgument(0));
        Resume update = Resume.builder().education(List.of(Resume.Education.builder()
                .degree("B.Tech")
                .institution("Example")
                .build())).build();

        Resume saved = resumeService.updateResume("resume-1", update, principal);

        assertEquals("B.Tech", saved.getEducation().get(0).getDegree());
        assertEquals(null, saved.getEducation().get(0).getAcademicScore());
    }
}
