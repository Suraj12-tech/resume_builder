package in.bushansirgur.resumebuilderapi.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class AiGenerationRequest {

    @NotNull
    private GenerationType type;

    @Size(max = 120)
    private String section;

    @Size(max = 12000)
    private String currentContent;

    @Size(max = 20000)
    private String jobDescription;

    @Size(max = 120)
    private String jobTitle;

    @Size(max = 120)
    private String companyName;

    @Size(max = 30000)
    private String resumeContext;

    private AnalysisSection analysisSection;

    @Size(max = 30000)
    private String analysisContext;

    private boolean bypassCache;

    @Size(max = 100)
    private String regenerationId;

    public enum GenerationType {
        SUMMARY,
        IMPROVE,
        SKILLS,
        SUGGESTIONS,
        JOB_ANALYSIS
    }

    public enum AnalysisSection {
        REQUIREMENTS,
        SKILL_EVIDENCE,
        CANDIDATE_ANALYSIS,
        RECOMMENDATIONS
    }
}
