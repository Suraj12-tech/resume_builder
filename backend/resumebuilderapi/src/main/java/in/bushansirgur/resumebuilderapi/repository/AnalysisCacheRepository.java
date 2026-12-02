package in.bushansirgur.resumebuilderapi.repository;

import in.bushansirgur.resumebuilderapi.document.AnalysisCache;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.time.Instant;
import java.util.Optional;

public interface AnalysisCacheRepository extends MongoRepository<AnalysisCache, String> {

    Optional<AnalysisCache> findByCacheKeyAndUserIdAndResumeIdAndExpiresAtAfter(
            String cacheKey,
            String userId,
            String resumeId,
            Instant now);

    Optional<AnalysisCache> findByCacheKeyAndUserIdAndResumeId(
            String cacheKey,
            String userId,
            String resumeId);

    void deleteByUserIdAndResumeId(String userId, String resumeId);
}
