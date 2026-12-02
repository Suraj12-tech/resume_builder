package in.bushansirgur.resumebuilderapi.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.List;

@Data
public class InterviewPreparationRequest {

    private String jobAnalysisId;

    @Size(max = 200, message = "Company name must be 200 characters or fewer.")
    private String companyName;

    @Size(max = 200, message = "Job title must be 200 characters or fewer.")
    private String jobTitle;

    @Size(max = 20000, message = "Job description must be 20,000 characters or fewer.")
    private String jobDescription;

    @NotBlank
    private String difficulty;

    private int questionCount;

    @Size(min = 1, max = 7)
    private List<String> categories;

    @Data
    public static class PracticeUpdate {
        @Size(max = 5000, message = "Practice answers must be 5,000 characters or fewer.")
        private String answer;
        private Boolean completed;
        private Boolean bookmarked;
    }

    @Data
    public static class EvaluationRequest {
        @NotBlank
        @Size(max = 5000, message = "Practice answers must be 5,000 characters or fewer.")
        private String answer;
    }
}
