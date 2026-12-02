package in.bushansirgur.resumebuilderapi.controller;

import in.bushansirgur.resumebuilderapi.service.EmailService;
import jakarta.mail.MessagingException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;

import static in.bushansirgur.resumebuilderapi.util.AppConstants.EMAIL;
import static in.bushansirgur.resumebuilderapi.util.AppConstants.SEND_RESUME;

@RestController
@RequiredArgsConstructor
@RequestMapping(EMAIL)
@Slf4j
public class EmailController {

    private final EmailService emailService;
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final long MAX_ATTACHMENT_SIZE = 5L * 1024 * 1024;

    @PostMapping(value = SEND_RESUME, consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> sendResumeByEmail(
            @RequestPart("recipientEmail") String recipientEmail,
            @RequestPart("subject") String subject,
            @RequestPart("message") String message,
            @RequestPart("pdfFile")MultipartFile pdfFile,
            Authentication authentication
            ) throws IOException, MessagingException {
        //Step 1: Validate the inputs
        Map<String, Object> response = new HashMap<>();
        if (Objects.isNull(recipientEmail) || Objects.isNull(pdfFile)
                || !EMAIL_PATTERN.matcher(recipientEmail).matches()
                || subject != null && (subject.length() > 200 || subject.contains("\r") || subject.contains("\n"))
                || message != null && message.length() > 10_000
                || pdfFile.isEmpty() || pdfFile.getSize() > MAX_ATTACHMENT_SIZE) {
            response.put("success", false);
            response.put("message", "Check the recipient, message and PDF attachment.");
            return ResponseEntity.badRequest().body(response);
        }

        //Step 2: Get the file data
        byte[] pdfBytes = pdfFile.getBytes();
        if (pdfBytes.length < 5 || !new String(pdfBytes, 0, 5, java.nio.charset.StandardCharsets.US_ASCII)
                .equals("%PDF-")) {
            response.put("success", false);
            response.put("message", "The attachment must be a valid PDF.");
            return ResponseEntity.badRequest().body(response);
        }
        String originalFilename = pdfFile.getOriginalFilename();
        String filename = Objects.nonNull(originalFilename)
                ? originalFilename.replaceAll("[\\r\\n\\\\/]", "_")
                : "resume.pdf";
        if (filename.length() > 100) filename = filename.substring(0, 100);

        //Step 3: Prepare the email content
        String emailSubject = Objects.nonNull(subject) ? subject : "Resume Application";
        String emailBody = Objects.nonNull(message) ? message : "Please find my resume attached.\n\n Best Regards";

        //Step 4: Call the service method
        emailService.sendEmailWithAttachment(recipientEmail, emailSubject, emailBody, pdfBytes, filename);

        //Step 5: return response
        response.put("success", true);
        response.put("message", "Resume sent successfully.");
        return ResponseEntity.ok(response);
    }

}
