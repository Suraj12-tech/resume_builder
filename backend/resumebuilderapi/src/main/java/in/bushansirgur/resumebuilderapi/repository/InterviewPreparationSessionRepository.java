package in.bushansirgur.resumebuilderapi.repository;

import in.bushansirgur.resumebuilderapi.document.InterviewPreparationSession;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface InterviewPreparationSessionRepository
        extends MongoRepository<InterviewPreparationSession, String> {

    Optional<InterviewPreparationSession> findByUserIdAndCacheKey(String userId, String cacheKey);

    Optional<InterviewPreparationSession> findByUserIdAndId(String userId, String id);

    List<InterviewPreparationSession> findByUserIdAndResumeIdOrderByUpdatedAtDesc(String userId, String resumeId);

    List<InterviewPreparationSession> findByUserIdOrderByUpdatedAtDesc(String userId);

    void deleteByUserIdAndResumeId(String userId, String resumeId);
}
