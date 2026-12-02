package in.bushansirgur.resumebuilderapi.controller;

import in.bushansirgur.resumebuilderapi.dto.AiGenerationRequest;
import in.bushansirgur.resumebuilderapi.service.GeminiAiService;
import in.bushansirgur.resumebuilderapi.dto.SaveJobAnalysisHistoryRequest;
import in.bushansirgur.resumebuilderapi.service.JobAnalysisHistoryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/ai/resumes")
public class AiController {

    private final GeminiAiService geminiAiService;
    private final JobAnalysisHistoryService jobAnalysisHistoryService;

    @PostMapping("/{id}/generate")
    public ResponseEntity<Map<String, String>> generate(
            @PathVariable String id,
            @Valid @RequestBody AiGenerationRequest request,
            Authentication authentication) {
        if (request.getType() == AiGenerationRequest.GenerationType.IMPROVE
                && (request.getCurrentContent() == null || request.getCurrentContent().isBlank())) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "Current content is required for content improvement."
            ));
        }
        if (request.getType() == AiGenerationRequest.GenerationType.SKILLS
                && (request.getJobDescription() == null || request.getJobDescription().isBlank())) {
            return ResponseEntity.badRequest().body(Map.of(
                    "message", "A job description is required for skill recommendations."
            ));
        }
        String generatedText = geminiAiService.generate(
                id,
                authentication.getPrincipal(),
                request
        );
        return ResponseEntity.ok(Map.of("generatedText", generatedText));
    }

    @PostMapping("/{id}/analyze")
    public ResponseEntity<JsonNode> analyze(
            @PathVariable String id,
            @Valid @RequestBody AiGenerationRequest request,
            Authentication authentication) {
        if (request.getJobDescription() == null || request.getJobDescription().isBlank()) {
            return ResponseEntity.badRequest().<JsonNode>build();
        }
        JsonNode analysis = geminiAiService.analyzeJobDescriptionSection(
                id,
                authentication.getPrincipal(),
                request
        );
        return ResponseEntity.ok(analysis);
    }

    @PostMapping("/{id}/analysis/cache")
    public ResponseEntity<Map<String, Object>> loadCachedAnalysis(
            @PathVariable String id,
            @Valid @RequestBody AiGenerationRequest request,
            Authentication authentication) {
        if (request.getJobDescription() == null || request.getJobDescription().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("found", false));
        }
        return ResponseEntity.ok(geminiAiService.loadCachedJobAnalysis(
                id,
                authentication.getPrincipal(),
                request));
    }

    @PostMapping("/{id}/analysis/history")
    public ResponseEntity<?> saveAnalysisHistory(
            @PathVariable String id,
            @Valid @RequestBody SaveJobAnalysisHistoryRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(
                jobAnalysisHistoryService.save(id, authentication.getPrincipal(), request));
    }
}
