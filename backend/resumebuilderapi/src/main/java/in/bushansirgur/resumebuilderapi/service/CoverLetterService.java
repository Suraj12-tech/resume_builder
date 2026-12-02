package in.bushansirgur.resumebuilderapi.service;

import in.bushansirgur.resumebuilderapi.document.CoverLetter;
import in.bushansirgur.resumebuilderapi.document.Resume;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.dto.CoverLetterRequest;
import in.bushansirgur.resumebuilderapi.dto.UpdateCoverLetterRequest;
import in.bushansirgur.resumebuilderapi.repository.CoverLetterRepository;
import in.bushansirgur.resumebuilderapi.repository.ResumeRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class CoverLetterService {

    private final CoverLetterRepository coverLetterRepository;
    private final ResumeRepository resumeRepository;
    private final AuthService authService;
    private final GeminiAiService geminiAiService;

    public CoverLetter generate(String resumeId, Object principal, CoverLetterRequest request) {
        String userId = currentUserId(principal);
        Resume resume = resumeRepository.findByUserIdAndId(userId, resumeId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Resume not found."));
        validateRequest(request);
        GeminiAiService.CoverLetterDraft draft = geminiAiService.generateCoverLetter(resume, request);
        Instant now = Instant.now();
        return coverLetterRepository.save(CoverLetter.builder()
                .userId(userId)
                .resumeId(resume.getId())
                .resumeTitle(resume.getTitle())
                .companyName(request.getCompanyName().trim())
                .jobTitle(request.getJobTitle().trim())
                .jobDescription(request.getJobDescription().trim())
                .tone(request.getTone())
                .length(request.getLength())
                .subject(draft.subject())
                .body(draft.body())
                .geminiModelId(geminiAiService.getConfiguredModelId())
                .createdAt(now)
                .updatedAt(now)
                .build());
    }

    public List<CoverLetter> list(Object principal, String resumeId) {
        String userId = currentUserId(principal);
        if (resumeId == null || resumeId.isBlank()) {
            return coverLetterRepository.findByUserIdOrderByUpdatedAtDesc(userId);
        }
        return coverLetterRepository.findByUserIdAndResumeIdOrderByUpdatedAtDesc(userId, resumeId);
    }

    public CoverLetter get(Object principal, String id) {
        return findOwned(currentUserId(principal), id);
    }

    public CoverLetter update(Object principal, String id, UpdateCoverLetterRequest request) {
        String userId = currentUserId(principal);
        CoverLetter letter = findOwned(userId, id);
        letter.setSubject(request.getSubject().trim());
        letter.setBody(request.getBody().trim());
        letter.setUpdatedAt(Instant.now());
        return coverLetterRepository.save(letter);
    }

    public void delete(Object principal, String id) {
        coverLetterRepository.delete(findOwned(currentUserId(principal), id));
    }

    public void deleteByResume(String userId, String resumeId) {
        coverLetterRepository.deleteByUserIdAndResumeId(userId, resumeId);
    }

    private String currentUserId(Object principal) {
        AuthResponse profile = authService.getProfile(principal);
        return profile.getId();
    }

    private CoverLetter findOwned(String userId, String id) {
        return coverLetterRepository.findByUserIdAndId(userId, id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Cover letter not found."));
    }

    private void validateRequest(CoverLetterRequest request) {
        if (!List.of("PROFESSIONAL", "ENTHUSIASTIC", "CONCISE").contains(request.getTone())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a supported cover letter tone.");
        }
        if (!List.of("SHORT", "STANDARD", "DETAILED").contains(request.getLength())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a supported cover letter length.");
        }
    }
}
