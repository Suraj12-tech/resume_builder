package in.bushansirgur.resumebuilderapi.repository;

import in.bushansirgur.resumebuilderapi.document.JobAnalysisHistory;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Optional;
import java.util.List;

public interface JobAnalysisHistoryRepository extends MongoRepository<JobAnalysisHistory, String> {

    Optional<JobAnalysisHistory> findByUserIdAndId(String userId, String id);

    Optional<JobAnalysisHistory> findByUserIdAndSourceId(String userId, String sourceId);

    List<JobAnalysisHistory> findByUserIdOrderByCreatedAtDesc(String userId);

    void deleteByUserIdAndResumeId(String userId, String resumeId);
}
