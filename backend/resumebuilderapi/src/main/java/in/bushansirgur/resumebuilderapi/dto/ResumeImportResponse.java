package in.bushansirgur.resumebuilderapi.dto;

import in.bushansirgur.resumebuilderapi.document.Resume;
import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class ResumeImportResponse {
    private Resume resume;
    private List<String> uncertainFields;
    private List<String> missingFields;
    private int pageCount;
}
