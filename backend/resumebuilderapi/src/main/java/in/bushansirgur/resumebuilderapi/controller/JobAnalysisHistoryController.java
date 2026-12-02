package in.bushansirgur.resumebuilderapi.controller;

import in.bushansirgur.resumebuilderapi.document.JobAnalysisHistory;
import in.bushansirgur.resumebuilderapi.service.JobAnalysisHistoryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/job-analysis-history")
public class JobAnalysisHistoryController {

    private final JobAnalysisHistoryService historyService;

    @GetMapping
    public ResponseEntity<Map<String, Object>> list(
            Authentication authentication,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String resumeId,
            @RequestParam(required = false) String eligibility,
            @RequestParam(required = false) Integer minScore,
            @RequestParam(required = false) Integer maxScore,
            @RequestParam(defaultValue = "newest") String sortBy) {
        return ResponseEntity.ok(historyService.list(
                authentication.getPrincipal(), page, size, search, resumeId, eligibility,
                minScore, maxScore, sortBy));
    }

    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> stats(Authentication authentication) {
        return ResponseEntity.ok(historyService.stats(authentication.getPrincipal()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<JobAnalysisHistory> get(
            @PathVariable String id,
            Authentication authentication) {
        return ResponseEntity.ok(historyService.get(authentication.getPrincipal(), id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> delete(
            @PathVariable String id,
            Authentication authentication) {
        historyService.delete(authentication.getPrincipal(), id);
        return ResponseEntity.ok(Map.of("message", "Analysis history deleted."));
    }
}
