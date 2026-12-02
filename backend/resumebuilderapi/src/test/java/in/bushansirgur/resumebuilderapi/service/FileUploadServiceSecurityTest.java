package in.bushansirgur.resumebuilderapi.service;

import com.cloudinary.Cloudinary;
import in.bushansirgur.resumebuilderapi.repository.ResumeRepository;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

class FileUploadServiceSecurityTest {

    @Test
    void rejectsSpoofedImageTypeBeforeCloudUpload() {
        Cloudinary cloudinary = mock(Cloudinary.class);
        FileUploadService service = new FileUploadService(
                cloudinary, mock(AuthService.class), mock(ResumeRepository.class));
        MockMultipartFile file = new MockMultipartFile(
                "image", "avatar.png", "image/png", "not an image".getBytes());

        assertThrows(ResponseStatusException.class, () -> service.uploadSingleImage(file));
        verifyNoInteractions(cloudinary);
    }

    @Test
    void rejectsNonImageContentType() {
        Cloudinary cloudinary = mock(Cloudinary.class);
        FileUploadService service = new FileUploadService(
                cloudinary, mock(AuthService.class), mock(ResumeRepository.class));
        MockMultipartFile file = new MockMultipartFile(
                "image", "avatar.bin", "application/octet-stream", new byte[]{1, 2, 3});

        assertThrows(ResponseStatusException.class, () -> service.uploadSingleImage(file));
        verifyNoInteractions(cloudinary);
    }
}
