package in.bushansirgur.resumebuilderapi.controller;

import in.bushansirgur.resumebuilderapi.service.FileUploadService;
import in.bushansirgur.resumebuilderapi.service.ResumeImportService;
import in.bushansirgur.resumebuilderapi.service.ResumeService;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

class ResumeControllerTest {

    @Test
    void rejectsImportWithoutAuthentication() {
        ResumeService resumeService = mock(ResumeService.class);
        FileUploadService fileUploadService = mock(FileUploadService.class);
        ResumeImportService resumeImportService = mock(ResumeImportService.class);
        ResumeController controller = new ResumeController(resumeService, fileUploadService, resumeImportService);

        ResponseStatusException error = assertThrows(ResponseStatusException.class,
                () -> controller.extractResume(
                        new MockMultipartFile("file", "resume.pdf", "application/pdf", new byte[]{1}), null));

        assertEquals(401, error.getStatusCode().value());
        verifyNoInteractions(resumeImportService);
    }
}
