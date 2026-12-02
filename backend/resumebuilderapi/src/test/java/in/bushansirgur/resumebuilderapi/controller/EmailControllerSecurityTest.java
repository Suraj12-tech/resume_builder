package in.bushansirgur.resumebuilderapi.controller;

import in.bushansirgur.resumebuilderapi.service.EmailService;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

class EmailControllerSecurityTest {

    @Test
    void rejectsHeaderInjectionInEmailSubject() throws Exception {
        EmailService emailService = mock(EmailService.class);
        EmailController controller = new EmailController(emailService);
        MockMultipartFile pdf = new MockMultipartFile(
                "pdf", "resume.pdf", "application/pdf", "%PDF-1.7".getBytes());

        var response = controller.sendResumeByEmail(
                "recipient@example.com", "Subject\r\nBcc: attacker@example.com",
                "Message", pdf, null);

        assertEquals(400, response.getStatusCode().value());
        verifyNoInteractions(emailService);
    }

    @Test
    void rejectsNonPdfAttachmentBeforeSendingEmail() throws Exception {
        EmailService emailService = mock(EmailService.class);
        EmailController controller = new EmailController(emailService);
        MockMultipartFile attachment = new MockMultipartFile(
                "file", "resume.pdf", "application/pdf", "not a pdf".getBytes());

        var response = controller.sendResumeByEmail(
                "recipient@example.com", "Resume", "Message", attachment, null);

        assertEquals(400, response.getStatusCode().value());
        verifyNoInteractions(emailService);
    }
}
