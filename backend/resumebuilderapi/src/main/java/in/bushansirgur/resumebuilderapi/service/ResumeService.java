package in.bushansirgur.resumebuilderapi.service;

import in.bushansirgur.resumebuilderapi.document.Resume;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.dto.CreateResumeRequest;
import in.bushansirgur.resumebuilderapi.repository.AnalysisCacheRepository;
import in.bushansirgur.resumebuilderapi.repository.ResumeRepository;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;

import static in.bushansirgur.resumebuilderapi.util.AppConstants.PREMIUM;

@Service
@RequiredArgsConstructor
@Slf4j
public class ResumeService {

    private final ResumeRepository resumeRepository;
    private final AnalysisCacheRepository analysisCacheRepository;
    private final JobAnalysisHistoryService jobAnalysisHistoryService;
    private final InterviewPreparationService interviewPreparationService;
    private final CoverLetterService coverLetterService;
    private final AuthService authService;

    public Resume createResume(CreateResumeRequest request, Object principalObject) {
        //Step 1: Create resume object
        Resume newResume = new Resume();

        //Step 2: Get the current profile
        AuthResponse response = authService.getProfile(principalObject);

        //Step 3: update the resume object
        newResume.setUserId(response.getId());
        newResume.setTitle(request.getTitle());
        validateTemplateAccess(request.getTemplate(), response);

        //Step 4: Set default data for resume
        setDefaultResumeData(newResume);
        applyProvidedResumeData(newResume, request);

        //Step 5: save the resume data
        return resumeRepository.save(newResume);
    }

    private void applyProvidedResumeData(Resume resume, CreateResumeRequest request) {
        validateProvidedResumeData(request);
        if (request.getTemplate() != null) resume.setTemplate(request.getTemplate());
        if (request.getProfileInfo() != null) resume.setProfileInfo(request.getProfileInfo());
        if (request.getContactInfo() != null) resume.setContactInfo(request.getContactInfo());
        if (request.getWorkExperience() != null) resume.setWorkExperience(request.getWorkExperience());
        if (request.getEducation() != null) {
            validateEducation(request.getEducation());
            resume.setEducation(request.getEducation());
        }
        if (request.getSkills() != null) resume.setSkills(request.getSkills());
        if (request.getProjects() != null) resume.setProjects(request.getProjects());
        if (request.getCertifications() != null) resume.setCertifications(request.getCertifications());
        if (request.getLanguages() != null) resume.setLanguages(request.getLanguages());
        if (request.getInterests() != null) resume.setInterests(request.getInterests());
    }

    private void validateProvidedResumeData(CreateResumeRequest request) {
        if (request.getTitle() == null || request.getTitle().isBlank() || request.getTitle().length() > 100) {
            throw invalidEducation("Resume title must be between 1 and 100 characters.");
        }
        checkListSize(request.getWorkExperience(), 30);
        checkListSize(request.getEducation(), 30);
        checkListSize(request.getSkills(), 100);
        checkListSize(request.getProjects(), 30);
        checkListSize(request.getCertifications(), 50);
        checkListSize(request.getLanguages(), 30);
        checkListSize(request.getInterests(), 50);

        if (request.getTemplate() != null) {
            checkText(request.getTemplate().getTheme(), 10);
            checkListSize(request.getTemplate().getColorPalette(), 5);
            if (request.getTemplate().getColorPalette() != null) {
                request.getTemplate().getColorPalette().forEach(value -> checkText(value, 20));
            }
        }
        if (request.getProfileInfo() != null) {
            checkText(request.getProfileInfo().getFullName(), 200);
            checkText(request.getProfileInfo().getDesignation(), 200);
            checkText(request.getProfileInfo().getSummary(), 4000);
            checkText(request.getProfileInfo().getProfilePreviewUrl(), 1000);
        }
        if (request.getContactInfo() != null) {
            checkText(request.getContactInfo().getEmail(), 320);
            String email = request.getContactInfo().getEmail();
            if (email != null && !email.isBlank()
                    && !email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
                throw invalidEducation("Enter a valid email address.");
            }
            checkText(request.getContactInfo().getPhone(), 60);
            checkText(request.getContactInfo().getLocation(), 300);
            checkText(request.getContactInfo().getLinkedIn(), 500);
            checkText(request.getContactInfo().getGithub(), 500);
            checkText(request.getContactInfo().getWebsite(), 500);
        }
        if (request.getSkills() != null) request.getSkills().forEach(item -> {
            if (item != null) checkText(item.getName(), 150);
        });
        if (request.getProjects() != null) request.getProjects().forEach(item -> {
            if (item == null) return;
            checkText(item.getTitle(), 300);
            checkText(item.getDescription(), 4000);
            checkListSize(item.getTechnologies(), 50);
            if (item.getTechnologies() != null) item.getTechnologies().forEach(value -> checkText(value, 100));
            checkText(item.getGithub(), 500);
            checkText(item.getLiveDemo(), 500);
        });
        if (request.getWorkExperience() != null) request.getWorkExperience().forEach(item -> {
            if (item == null) return;
            checkText(item.getCompany(), 300);
            checkText(item.getRole(), 300);
            checkText(item.getDescription(), 4000);
            checkText(item.getStartDate(), 50);
            checkText(item.getEndDate(), 50);
        });
        if (request.getCertifications() != null) request.getCertifications().forEach(item -> {
            if (item != null) {
                checkText(item.getTitle(), 300);
                checkText(item.getIssuer(), 300);
                checkText(item.getYear(), 20);
            }
        });
        if (request.getLanguages() != null) request.getLanguages().forEach(item -> {
            if (item != null) checkText(item.getName(), 100);
        });
        if (request.getInterests() != null) request.getInterests().forEach(value -> checkText(value, 200));
    }

    private void checkListSize(List<?> values, int maximum) {
        if (values != null && values.size() > maximum) {
            throw invalidEducation("Resume contains too many entries in a section.");
        }
    }

    private void checkText(String value, int maximum) {
        if (value != null && value.length() > maximum) {
            throw invalidEducation("A resume field exceeds the supported length.");
        }
    }

    private void setDefaultResumeData(Resume newResume) {
        newResume.setProfileInfo(new Resume.ProfileInfo());
        newResume.setContactInfo(new Resume.ContactInfo());
        newResume.setWorkExperience(new ArrayList<>());
        newResume.setEducation(new ArrayList<>());
        newResume.setSkills(new ArrayList<>());
        newResume.setProjects(new ArrayList<>());
        newResume.setCertifications(new ArrayList<>());
        newResume.setLanguages(new ArrayList<>());
        newResume.setInterests(new ArrayList<>());
    }

    public List<Resume> getUserResumes(Object principal) {
        //Step 1: Get the current profile
        AuthResponse response = authService.getProfile(principal);

        //Step 2: Call the repository finder method
        List<Resume> resumes = resumeRepository.findByUserIdOrderByUpdatedAtDesc(response.getId());

        //Step 3: return result
        return resumes;
    }

    public Resume getResumeById(String resumeId, Object principal) {
        //Step 1: Get the current profile
        AuthResponse response = authService.getProfile(principal);

        //Step 2: Call the repo finder method
        Resume existingResume = resumeRepository.findByUserIdAndId(response.getId(), resumeId)
                .orElseThrow(() -> new RuntimeException("Resume not found"));

        //Step 3: return result
        return existingResume;
    }

    public Resume updateResume(String resumeId, Resume updatedData, Object principal) {
        validateEducation(updatedData.getEducation());
        //Step 1: get the current profile
        AuthResponse response = authService.getProfile(principal);

        //Step 2: call the repository finder method
        Resume existingResume = resumeRepository.findByUserIdAndId(response.getId(), resumeId)
                .orElseThrow(() -> new RuntimeException("Resume not found"));

        //Step 3: update the new data
        if (updatedData.getTitle() != null) existingResume.setTitle(updatedData.getTitle());
        if (updatedData.getThumbnailLink() != null) existingResume.setThumbnailLink(updatedData.getThumbnailLink());
        if (updatedData.getTemplate() != null) {
            validateTemplateAccess(updatedData.getTemplate(), response);
            existingResume.setTemplate(updatedData.getTemplate());
        }
        if (updatedData.getProfileInfo() != null) existingResume.setProfileInfo(updatedData.getProfileInfo());
        if (updatedData.getContactInfo() != null) existingResume.setContactInfo(updatedData.getContactInfo());
        if (updatedData.getWorkExperience() != null) existingResume.setWorkExperience(updatedData.getWorkExperience());
        if (updatedData.getEducation() != null) existingResume.setEducation(updatedData.getEducation());
        if (updatedData.getSkills() != null) existingResume.setSkills(updatedData.getSkills());
        if (updatedData.getProjects() != null) existingResume.setProjects(updatedData.getProjects());
        if (updatedData.getCertifications() != null) existingResume.setCertifications(updatedData.getCertifications());
        if (updatedData.getLanguages() != null) existingResume.setLanguages(updatedData.getLanguages());
        if (updatedData.getInterests() != null) existingResume.setInterests(updatedData.getInterests());

        // Null fields in a partial update must not erase saved resume sections.
        return resumeRepository.save(existingResume);

    }

    private void validateEducation(List<Resume.Education> education) {
        if (education == null) return;
        for (Resume.Education item : education) {
            if (item == null) continue;
            String scale = item.getGradingScale();
            String scoreText = item.getAcademicScore();
            checkText(item.getDegree(), 300);
            checkText(item.getSpecialization(), 300);
            checkText(item.getInstitution(), 300);
            checkText(item.getStartDate(), 50);
            checkText(item.getEndDate(), 50);
            checkText(item.getStartYear(), 4);
            checkText(item.getGraduationYear(), 4);
            checkText(item.getAcademicScore(), 20);
            checkText(item.getActiveBacklogs(), 3);
            if (scale != null && !scale.isBlank()
                    && !List.of("CGPA_4", "CGPA_10", "PERCENTAGE").contains(scale)) {
                throw invalidEducation("Choose a supported academic grading scale.");
            }
            if (scoreText != null && !scoreText.isBlank()) {
                if (scale == null || scale.isBlank()) {
                    throw invalidEducation("Choose a grading scale before saving an academic score.");
                }
                double score;
                try {
                    score = Double.parseDouble(scoreText);
                } catch (NumberFormatException ex) {
                    throw invalidEducation("Academic score must be a valid number.");
                }
                double maximum = "PERCENTAGE".equals(scale) ? 100
                        : "CGPA_4".equals(scale) ? 4 : 10;
                if (!Double.isFinite(score) || score < 0 || score > maximum) {
                    throw invalidEducation("Academic score is outside the selected grading scale.");
                }
            }
            String backlogs = item.getActiveBacklogs();
            if (backlogs != null && !backlogs.isBlank()) {
                try {
                    if (Integer.parseInt(backlogs) < 0) {
                        throw invalidEducation("Active backlogs must be a non-negative whole number.");
                    }
                } catch (NumberFormatException ex) {
                    throw invalidEducation("Active backlogs must be a non-negative whole number.");
                }
            }
            validateYear(item.getStartYear(), "Start year");
            validateYear(item.getGraduationYear(), "Graduation year");
            if (item.getGraduationStatus() != null && !item.getGraduationStatus().isBlank()
                    && !List.of("EXPECTED", "COMPLETED").contains(item.getGraduationStatus())) {
                throw invalidEducation("Choose Expected or Completed graduation status.");
            }
        }
    }

    private void validateYear(String value, String label) {
        if (value == null || value.isBlank()) return;
        try {
            int year = Integer.parseInt(value);
            if (year < 1900 || year > 2200) throw invalidEducation(label + " must be a valid year.");
        } catch (NumberFormatException ex) {
            throw invalidEducation(label + " must be a valid year.");
        }
    }

    private ResponseStatusException invalidEducation(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private void validateTemplateAccess(Resume.Template template, AuthResponse user) {
        if (template == null || template.getTheme() == null) return;
        String theme = template.getTheme();
        if (!List.of("01", "02", "03", "04", "05").contains(theme)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a supported resume template.");
        }
        if (List.of("02", "03").contains(theme)
                && !PREMIUM.equalsIgnoreCase(user.getSubscriptionPlan())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Upgrade your plan to use this template.");
        }
    }

    public void deleteResume(String resumeId, Object principal) {
        //Step 1: get the current profile
        AuthResponse response = authService.getProfile(principal);

        //Step 2: call the repo finder method
        Resume existingResume = resumeRepository.findByUserIdAndId(response.getId(), resumeId)
                .orElseThrow(() -> new RuntimeException("Resume not found"));
        resumeRepository.delete(existingResume);
        analysisCacheRepository.deleteByUserIdAndResumeId(response.getId(), resumeId);
        jobAnalysisHistoryService.deleteByResume(response.getId(), resumeId);
        interviewPreparationService.deleteByResume(response.getId(), resumeId);
        coverLetterService.deleteByResume(response.getId(), resumeId);
    }
}
