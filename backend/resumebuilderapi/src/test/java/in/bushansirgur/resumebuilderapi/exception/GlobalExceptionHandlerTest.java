package in.bushansirgur.resumebuilderapi.exception;

import com.razorpay.RazorpayException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.exc.InvalidFormatException;
import in.bushansirgur.resumebuilderapi.document.Resume;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.converter.HttpMessageNotReadableException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

class GlobalExceptionHandlerTest {

    @Test
    void malformedTemplateColorPaletteReturnsBadRequest() {
        ObjectMapper objectMapper = new ObjectMapper();
        String payload = """
                {"template":{"theme":"01","colorPalette":""}}
                """;
        InvalidFormatException invalidFormatException = assertThrows(
                InvalidFormatException.class,
                () -> objectMapper.readValue(payload, Resume.class));
        HttpMessageNotReadableException exception =
                new HttpMessageNotReadableException("Malformed request body", invalidFormatException);

        var response = new GlobalExceptionHandler().handleMalformedJson(exception);

        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        assertEquals("Malformed request body", response.getBody().get("message"));
        assertFalse(response.getBody().containsKey("errors"));
    }

    @Test
    void genericErrorsDoNotExposeInternalExceptionDetails() {
        var response = new GlobalExceptionHandler().handleGenericException(
                new IllegalStateException("database credentials or private record details"));

        assertEquals(HttpStatus.INTERNAL_SERVER_ERROR, response.getStatusCode());
        assertEquals("Something went wrong. Contact administrator", response.getBody().get("message"));
        assertFalse(response.getBody().containsKey("errors"));
    }

    @Test
    void paymentProviderErrorsDoNotExposeProviderDetails() {
        var response = new GlobalExceptionHandler().handlePaymentProviderException(
                new RazorpayException("provider request failed with private details"));

        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, response.getStatusCode());
        assertEquals("Payment provider is temporarily unavailable. Please try again.",
                response.getBody().get("message"));
        assertFalse(response.getBody().toString().contains("private details"));
    }
}
