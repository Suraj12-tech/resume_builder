package in.bushansirgur.resumebuilderapi.controller;

import in.bushansirgur.resumebuilderapi.service.PaymentService;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

class PaymentControllerSecurityTest {

    @Test
    void rejectsOversizedPaymentIdentifiersBeforeVerification() throws Exception {
        PaymentService paymentService = mock(PaymentService.class);
        PaymentController controller = new PaymentController(paymentService);
        Authentication authentication = mock(Authentication.class);
        Map<String, String> body = Map.of(
                "razorpay_order_id", "x".repeat(129),
                "razorpay_payment_id", "payment-id",
                "razorpay_signature", "signature");

        var response = controller.verifyPayment(body, authentication);

        assertEquals(400, response.getStatusCode().value());
        verifyNoInteractions(paymentService);
    }
}
