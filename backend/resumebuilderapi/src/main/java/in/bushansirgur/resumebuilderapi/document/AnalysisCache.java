package in.bushansirgur.resumebuilderapi.document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "analysis_cache")
public class AnalysisCache {

    @Id
    private String id;

    @Indexed(unique = true)
    private String cacheKey;

    private String userId;

    private String resumeId;

    private String modelId;

    private String schemaVersion;

    private Map<String, Map<String, Object>> completedSections;

    private String regenerationId;

    private Instant generatedAt;

    @Indexed(expireAfter = "0s")
    private Instant expiresAt;
}
