package in.bushansirgur.resumebuilderapi.document;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "interview_preparation_sessions")
@CompoundIndex(name = "owner_cache_unique", def = "{'userId': 1, 'cacheKey': 1}", unique = true)
public class InterviewPreparationSession {

    @Id
    private String id;

    @Indexed
    private String userId;

    @Indexed
    private String resumeId;

    private String resumeTitle;

    private String resumeFingerprint;

    private String jobAnalysisId;

    private String companyName;

    private String jobTitle;

    @JsonIgnore
    private String jobDescription;

    private String jobDescriptionFingerprint;

    private String difficulty;

    private List<String> categories;

    private int questionCount;

    private String geminiModelId;

    private String schemaVersion;

    private String cacheKey;

    private List<Map<String, Object>> questions;

    private List<Batch> batches;

    private Instant createdAt;

    private Instant updatedAt;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Batch {
        private int index;
        private int requestedCount;
        private String status;
        private String error;
    }
}
