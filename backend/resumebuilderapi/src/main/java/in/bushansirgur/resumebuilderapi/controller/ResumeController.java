package in.bushansirgur.resumebuilderapi.controller;

import in.bushansirgur.resumebuilderapi.document.Resume;
import in.bushansirgur.resumebuilderapi.dto.CreateResumeRequest;
import in.bushansirgur.resumebuilderapi.dto.ResumeImportResponse;
import in.bushansirgur.resumebuilderapi.service.FileUploadService;
import in.bushansirgur.resumebuilderapi.service.ResumeImportService;
import in.bushansirgur.resumebuilderapi.service.ResumeService;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.List;
import java.util.Map;

import static in.bushansirgur.resumebuilderapi.util.AppConstants.*;

@RestController
@RequestMapping(RESUME)
@RequiredArgsConstructor
@Slf4j
public class ResumeController {

    private final ResumeService resumeService;
    private final FileUploadService fileUploadService;
    private final ResumeImportService resumeImportService;

    @PostMapping
    public ResponseEntity<?> createResume(@Valid @RequestBody CreateResumeRequest request,
                                          Authentication authentication) {
        //Step 1: Call the service method
        Resume newResume = resumeService.createResume(request, authentication.getPrincipal());

        //Step 2: return response
        return ResponseEntity.status(HttpStatus.CREATED).body(newResume);
    }

    @PostMapping(value = "/import/extract", consumes = "multipart/form-data")
    public ResponseEntity<ResumeImportResponse> extractResume(@RequestPart("file") MultipartFile file,
                                                              Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sign in to import a resume.");
        }
        return ResponseEntity.ok(resumeImportService.extract(file, authentication.getPrincipal()));
    }

    @GetMapping
    public ResponseEntity<?> getUserResumes(Authentication authentication) {
        //Step 1: Call the service method
        List<Resume> resumes = resumeService.getUserResumes(authentication.getPrincipal());

        //Step 2: return the response
        return ResponseEntity.ok(resumes);
    }

    @GetMapping(ID)
    public ResponseEntity<?> getResumeById(@PathVariable String id,
                                           Authentication authentication) {
        //Step 1: Call the service method
        Resume existingResume = resumeService.getResumeById(id, authentication.getPrincipal());

        //Step 2: return the response;
        return ResponseEntity.ok(existingResume);
    }

    @PutMapping(ID)
    public ResponseEntity<?> updateResume(@PathVariable String id,
                                          @RequestBody Resume updatedData,
                                          Authentication authentication) {
        //Step 1: Call the service method
        Resume updatedResume = resumeService.updateResume(id, updatedData, authentication.getPrincipal());

        //Step 2: return the response
        return ResponseEntity.ok(updatedResume);
    }

    @PutMapping(UPLOAD_IMAGES)
    public ResponseEntity<?> uploadResumeImages(@PathVariable String id,
                                                @RequestPart(value = "thumbnail", required = false) MultipartFile thumbnail,
                                                @RequestPart(value = "profileImage", required = false) MultipartFile profileImage,
                                                Authentication authentication) throws IOException {
        //Step 1: call the service method
        Map<String, String> response = fileUploadService.uploadResumeImages(id, authentication.getPrincipal(), thumbnail, profileImage);

        //Step 2: return the response
        return ResponseEntity.ok(response);
    }

    @DeleteMapping(ID)
    public ResponseEntity<?> deleteResume(@PathVariable String id,
                                          Authentication authentication) {
        //Step 1: Call the service method
        resumeService.deleteResume(id, authentication.getPrincipal());

        //Step 2: return response
        return ResponseEntity.ok(Map.of("message", "Resume deleted successfully"));
    }

}
