package in.bushansirgur.resumebuilderapi.document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.CompoundIndexes;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "job_analysis_history")
@CompoundIndexes({
        @CompoundIndex(name = "owner_source_unique", def = "{'userId': 1, 'sourceId': 1}", unique = true),
        @CompoundIndex(name = "owner_created_desc", def = "{'userId': 1, 'createdAt': -1}")
})
public class JobAnalysisHistory {

    @Id
    private String id;

    @Indexed
    private String userId;

    @Indexed
    private String resumeId;

    private String resumeTitle;

    private String resumeContentFingerprint;

    private String sourceId;

    private String companyName;

    private String jobTitle;

    private String jobDescription;

    private Integer overallScore;

    private Integer technicalSkillsScore;

    private Integer projectRelevanceScore;

    private Integer workExperienceScore;

    private Integer educationCompatibilityScore;

    private String eligibilityStatus;

    private Map<String, Object> analysis;

    private String geminiModelId;

    private String analyzerSchemaVersion;

    @Indexed
    private Instant createdAt;
}
