package in.bushansirgur.resumebuilderapi.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.util.Map;

@Data
public class SaveJobAnalysisHistoryRequest {

    @NotBlank
    @Size(max = 64)
    private String cacheKey;

    @Size(max = 100)
    private String regenerationId;

    @Size(max = 120)
    private String companyName;

    @Size(max = 120)
    private String jobTitle;

    @NotBlank
    @Size(max = 20000)
    private String jobDescription;

    @NotNull
    private Map<String, Object> analysis;
}
