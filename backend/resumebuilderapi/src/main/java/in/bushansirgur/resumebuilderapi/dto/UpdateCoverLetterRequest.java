package in.bushansirgur.resumebuilderapi.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UpdateCoverLetterRequest {

    @NotBlank
    @Size(max = 160)
    private String subject;

    @NotBlank
    @Size(max = 8000)
    private String body;
}
