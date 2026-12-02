package in.bushansirgur.resumebuilderapi.controller;

import in.bushansirgur.resumebuilderapi.document.CoverLetter;
import in.bushansirgur.resumebuilderapi.dto.CoverLetterRequest;
import in.bushansirgur.resumebuilderapi.dto.UpdateCoverLetterRequest;
import in.bushansirgur.resumebuilderapi.service.CoverLetterService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/cover-letters")
@RequiredArgsConstructor
public class CoverLetterController {

    private final CoverLetterService coverLetterService;

    @PostMapping("/resumes/{resumeId}/generate")
    public ResponseEntity<CoverLetter> generate(@PathVariable String resumeId,
                                                @Valid @RequestBody CoverLetterRequest request,
                                                Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(
                coverLetterService.generate(resumeId, authentication.getPrincipal(), request));
    }

    @GetMapping
    public ResponseEntity<List<CoverLetter>> list(@RequestParam(required = false) String resumeId,
                                                  Authentication authentication) {
        return ResponseEntity.ok(coverLetterService.list(authentication.getPrincipal(), resumeId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<CoverLetter> get(@PathVariable String id, Authentication authentication) {
        return ResponseEntity.ok(coverLetterService.get(authentication.getPrincipal(), id));
    }

    @PutMapping("/{id}")
    public ResponseEntity<CoverLetter> update(@PathVariable String id,
                                              @Valid @RequestBody UpdateCoverLetterRequest request,
                                              Authentication authentication) {
        return ResponseEntity.ok(coverLetterService.update(authentication.getPrincipal(), id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> delete(@PathVariable String id,
                                                       Authentication authentication) {
        coverLetterService.delete(authentication.getPrincipal(), id);
        return ResponseEntity.ok(Map.of("message", "Cover letter deleted."));
    }
}
