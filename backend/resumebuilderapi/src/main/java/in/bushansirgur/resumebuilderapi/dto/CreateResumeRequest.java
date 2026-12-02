package in.bushansirgur.resumebuilderapi.dto;

import in.bushansirgur.resumebuilderapi.document.Resume;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

import java.util.List;

@Data
public class CreateResumeRequest {

    @NotBlank(message = "Title is required")
    private String title;

    private Resume.Template template;
    private Resume.ProfileInfo profileInfo;
    private Resume.ContactInfo contactInfo;
    private List<Resume.WorkExperience> workExperience;
    private List<Resume.Education> education;
    private List<Resume.Skill> skills;
    private List<Resume.Project> projects;
    private List<Resume.Certification> certifications;
    private List<Resume.Language> languages;
    private List<String> interests;
}
