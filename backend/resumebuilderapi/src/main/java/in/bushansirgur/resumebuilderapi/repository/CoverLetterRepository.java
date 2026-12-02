package in.bushansirgur.resumebuilderapi.repository;

import in.bushansirgur.resumebuilderapi.document.CoverLetter;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface CoverLetterRepository extends MongoRepository<CoverLetter, String> {
    List<CoverLetter> findByUserIdOrderByUpdatedAtDesc(String userId);

    List<CoverLetter> findByUserIdAndResumeIdOrderByUpdatedAtDesc(String userId, String resumeId);

    Optional<CoverLetter> findByUserIdAndId(String userId, String id);

    void deleteByUserIdAndResumeId(String userId, String resumeId);
}
