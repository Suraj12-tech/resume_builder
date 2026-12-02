package in.bushansirgur.resumebuilderapi.controller;

import com.razorpay.RazorpayException;
import in.bushansirgur.resumebuilderapi.document.Payment;
import in.bushansirgur.resumebuilderapi.dto.PaymentResponse;
import in.bushansirgur.resumebuilderapi.service.PaymentService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

import static in.bushansirgur.resumebuilderapi.util.AppConstants.*;

@RestController
@RequiredArgsConstructor
@RequestMapping(PAYMENT)
@Slf4j
public class PaymentController {

    private final PaymentService paymentService;

    @PostMapping(CREATE_ORDER)
    public ResponseEntity<?> createOrder(@RequestBody Map<String, String> request,
                                         Authentication authentication) throws RazorpayException {
        //Step 1: Validate the request
        String planType = request.get("planType");
        if (!PREMIUM.equalsIgnoreCase(planType)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid plan type"));
        }

        //Step 2: Call the service method
        Payment payment = paymentService.createOrder(authentication.getPrincipal(), planType);

        //Step 3: Prepare the response object
        Map<String, Object> response = Map.of(
                "orderId", payment.getRazorpayOrderId(),
                "amount", payment.getAmount(),
                "currency", payment.getCurrency(),
                "receipt", payment.getReceipt()
        );

        //Step 4: return the response
        return ResponseEntity.ok(response);
    }

    @PostMapping(VERIFY)
    public ResponseEntity<?> verifyPayment(@RequestBody Map<String, String> request,
                                           Authentication authentication) throws RazorpayException {
        //Step 1: Validate the request
        String razorpayOrderId = request.get("razorpay_order_id");
        String razorpayPaymentId = request.get("razorpay_payment_id");
        String razorpaySignature = request.get("razorpay_signature");

        if (razorpayOrderId == null || razorpayOrderId.isBlank() || razorpayOrderId.length() > 128
                || razorpayPaymentId == null || razorpayPaymentId.isBlank() || razorpayPaymentId.length() > 128
                || razorpaySignature == null || razorpaySignature.isBlank() || razorpaySignature.length() > 512) {
            return ResponseEntity.badRequest().body(Map.of("message", "Missing required payment parameters"));
        }

        //Step 2: Call the service method
        boolean isValid = paymentService.verifyPayment(
                authentication.getPrincipal(), razorpayOrderId, razorpayPaymentId, razorpaySignature);

        //Step 3: return the response
        if (isValid) {
            return ResponseEntity.ok(Map.of(
                    "message", "Payment verified successfully",
                    "status", "success"
            ));
        } else {
            return ResponseEntity.badRequest().body(Map.of("message", "Payment verification failed"));
        }
    }

    @GetMapping(HISTORY)
    public ResponseEntity<?> getPaymentHistory(Authentication authentication) {
        return ResponseEntity.ok(paymentService.getUserPayments(authentication.getPrincipal()).stream()
                .map(PaymentResponse::from)
                .toList());
    }

    @GetMapping(ORDER_DETAILS)
    public ResponseEntity<PaymentResponse> getOrderDetails(@PathVariable String orderId,
                                                           Authentication authentication) {
        Payment paymentDetails = paymentService.getPaymentDetails(orderId, authentication.getPrincipal());
        return ResponseEntity.ok(PaymentResponse.from(paymentDetails));
    }
}
