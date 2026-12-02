package in.bushansirgur.resumebuilderapi.controller;

import in.bushansirgur.resumebuilderapi.document.InterviewPreparationSession;
import in.bushansirgur.resumebuilderapi.dto.InterviewPreparationRequest;
import in.bushansirgur.resumebuilderapi.service.InterviewPreparationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/interview-preparation")
public class InterviewPreparationController {

    private final InterviewPreparationService preparationService;

    @PostMapping("/resumes/{resumeId}/sessions")
    public ResponseEntity<InterviewPreparationSession> generate(
            @PathVariable String resumeId,
            @Valid @RequestBody InterviewPreparationRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(preparationService.generate(
                resumeId, authentication.getPrincipal(), request));
    }

    @GetMapping("/sessions")
    public ResponseEntity<List<InterviewPreparationSession>> list(
            @RequestParam(required = false) String resumeId,
            Authentication authentication) {
        return ResponseEntity.ok(preparationService.list(authentication.getPrincipal(), resumeId));
    }

    @GetMapping("/sessions/{sessionId}")
    public ResponseEntity<InterviewPreparationSession> get(
            @PathVariable String sessionId, Authentication authentication) {
        return ResponseEntity.ok(preparationService.get(authentication.getPrincipal(), sessionId));
    }

    @PostMapping("/sessions/{sessionId}/batches/{batchIndex}/retry")
    public ResponseEntity<InterviewPreparationSession> retryBatch(
            @PathVariable String sessionId,
            @PathVariable int batchIndex,
            Authentication authentication) {
        return ResponseEntity.ok(preparationService.retryBatch(
                authentication.getPrincipal(), sessionId, batchIndex));
    }

    @PatchMapping("/sessions/{sessionId}/questions/{questionId}")
    public ResponseEntity<InterviewPreparationSession> updatePractice(
            @PathVariable String sessionId,
            @PathVariable String questionId,
            @Valid @RequestBody InterviewPreparationRequest.PracticeUpdate request,
            Authentication authentication) {
        return ResponseEntity.ok(preparationService.updatePractice(
                authentication.getPrincipal(), sessionId, questionId, request));
    }

    @PostMapping("/sessions/{sessionId}/questions/{questionId}/evaluate")
    public ResponseEntity<InterviewPreparationSession> evaluateAnswer(
            @PathVariable String sessionId,
            @PathVariable String questionId,
            @Valid @RequestBody InterviewPreparationRequest.EvaluationRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(preparationService.evaluateAnswer(
                authentication.getPrincipal(), sessionId, questionId, request));
    }

    @DeleteMapping("/sessions/{sessionId}")
    public ResponseEntity<Void> delete(
            @PathVariable String sessionId, Authentication authentication) {
        preparationService.delete(authentication.getPrincipal(), sessionId);
        return ResponseEntity.noContent().build();
    }
}
