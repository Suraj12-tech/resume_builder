package in.bushansirgur.resumebuilderapi.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CoverLetterRequest {

    @NotBlank
    @Size(max = 120)
    private String jobTitle;

    @NotBlank
    @Size(max = 120)
    private String companyName;

    @NotBlank
    @Size(min = 40, max = 12000)
    private String jobDescription;

    @NotBlank
    private String tone;

    @NotBlank
    private String length;
}
