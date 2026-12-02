package in.bushansirgur.resumebuilderapi.service;

import com.razorpay.PaymentClient;
import com.razorpay.RazorpayClient;
import in.bushansirgur.resumebuilderapi.document.Payment;
import in.bushansirgur.resumebuilderapi.document.User;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.dto.PaymentResponse;
import in.bushansirgur.resumebuilderapi.repository.PaymentRepository;
import in.bushansirgur.resumebuilderapi.repository.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.json.JSONObject;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import com.mongodb.client.result.UpdateResult;

class PaymentServiceSecurityTest {

    private static final String SECRET = "a-test-only-payment-secret";
    private final Object principal = new Object();
    private PaymentRepository paymentRepository;
    private AuthService authService;
    private UserRepository userRepository;
    private MongoTemplate mongoTemplate;
    private PaymentService paymentService;
    private RazorpayClient razorpayClient;

    @BeforeEach
    void setUp() throws Exception {
        paymentRepository = mock(PaymentRepository.class);
        authService = mock(AuthService.class);
        userRepository = mock(UserRepository.class);
        mongoTemplate = mock(MongoTemplate.class);
        paymentService = spy(new PaymentService(paymentRepository, authService, userRepository, mongoTemplate));
        ReflectionTestUtils.setField(paymentService, "razorpayKeySecret", SECRET);
        ReflectionTestUtils.setField(paymentService, "razorpayKeyId", "test-key");
        when(authService.getProfile(principal)).thenReturn(AuthResponse.builder().id("owner-1").build());

        razorpayClient = mock(RazorpayClient.class);
        PaymentClient paymentClient = mock(PaymentClient.class);
        razorpayClient.payments = paymentClient;
        doReturn(razorpayClient).when(paymentService).createRazorpayClient();
    }

    @Test
    void anotherUserCannotVerifyAnOrder() throws Exception {
        when(paymentRepository.findByRazorpayOrderIdAndUserId("order-1", "owner-1"))
                .thenReturn(Optional.empty());

        assertThrows(ResponseStatusException.class,
                () -> paymentService.verifyPayment(principal, "order-1", "payment-1", "signature"));
        verify(paymentService, never()).createRazorpayClient();
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void verificationRequiresCapturedProviderPaymentForExpectedOrderAmountAndCurrency() throws Exception {
        Payment order = createdOrder("order-1");
        when(paymentRepository.findByRazorpayOrderIdAndUserId("order-1", "owner-1"))
                .thenReturn(Optional.of(order));
        when(paymentRepository.findByRazorpayPaymentId("payment-1")).thenReturn(Optional.empty());
        var providerPayment = new com.razorpay.Payment(new JSONObject()
                .put("status", "captured")
                .put("order_id", "some-other-order")
                .put("currency", "INR")
                .put("amount", 99900));
        when(razorpayClient.payments.fetch("payment-1")).thenReturn(providerPayment);

        boolean verified = paymentService.verifyPayment(
                principal, "order-1", "payment-1", signature("order-1", "payment-1"));

        assertFalse(verified);
        verify(mongoTemplate, never()).updateFirst(any(Query.class), any(Update.class), eq(Payment.class));
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void rejectsUncapturedOrMismatchedProviderAmountsAndCurrencies() throws Exception {
        Payment order = createdOrder("order-1");
        when(paymentRepository.findByRazorpayOrderIdAndUserId("order-1", "owner-1"))
                .thenReturn(Optional.of(order));
        when(paymentRepository.findByRazorpayPaymentId(any())).thenReturn(Optional.empty());
        when(razorpayClient.payments.fetch("not-captured")).thenReturn(providerPayment(
                "authorized", "order-1", "INR", 99900));
        when(razorpayClient.payments.fetch("wrong-amount")).thenReturn(providerPayment(
                "captured", "order-1", "INR", 100));
        when(razorpayClient.payments.fetch("wrong-currency")).thenReturn(providerPayment(
                "captured", "order-1", "USD", 99900));

        assertFalse(paymentService.verifyPayment(principal, "order-1", "not-captured",
                signature("order-1", "not-captured")));
        assertFalse(paymentService.verifyPayment(principal, "order-1", "wrong-amount",
                signature("order-1", "wrong-amount")));
        assertFalse(paymentService.verifyPayment(principal, "order-1", "wrong-currency",
                signature("order-1", "wrong-currency")));
        verify(mongoTemplate, never()).updateFirst(any(Query.class), any(Update.class), eq(Payment.class));
    }

    @Test
    void rejectsDatabaseOrderWithModifiedTrustedAmount() throws Exception {
        Payment order = createdOrder("order-1");
        order.setAmount(100);
        when(paymentRepository.findByRazorpayOrderIdAndUserId("order-1", "owner-1"))
                .thenReturn(Optional.of(order));

        assertFalse(paymentService.verifyPayment(principal, "order-1", "payment-1",
                signature("order-1", "payment-1")));
        verify(paymentService, never()).createRazorpayClient();
    }

    @Test
    void validCapturedPaymentAtomicallyMarksOwnedOrderPaidAndGrantsPremium() throws Exception {
        Payment order = createdOrder("order-1");
        when(paymentRepository.findByRazorpayOrderIdAndUserId("order-1", "owner-1"))
                .thenReturn(Optional.of(order));
        when(paymentRepository.findByRazorpayPaymentId("payment-1")).thenReturn(Optional.empty());
        var providerPayment = new com.razorpay.Payment(new JSONObject()
                .put("status", "captured")
                .put("order_id", "order-1")
                .put("currency", "INR")
                .put("amount", 99900));
        when(razorpayClient.payments.fetch("payment-1")).thenReturn(providerPayment);
        when(mongoTemplate.updateFirst(any(Query.class), any(Update.class), eq(Payment.class)))
                .thenReturn(UpdateResult.acknowledged(1, 1L, null));
        User user = User.builder().id("owner-1").subscriptionPlan("Basic").build();
        when(userRepository.findById("owner-1")).thenReturn(Optional.of(user));
        when(userRepository.save(user)).thenReturn(user);

        assertTrue(paymentService.verifyPayment(
                principal, "order-1", "payment-1", signature("order-1", "payment-1")));

        assertEquals("premium", user.getSubscriptionPlan());
        verify(mongoTemplate).updateFirst(any(Query.class), any(Update.class), eq(Payment.class));
        verify(userRepository).save(user);
    }

    @Test
    void repeatedSuccessfulVerificationDoesNotProcessPaymentTwice() throws Exception {
        Payment paid = createdOrder("order-1");
        paid.setStatus("paid");
        paid.setRazorpayPaymentId("payment-1");
        when(paymentRepository.findByRazorpayOrderIdAndUserId("order-1", "owner-1"))
                .thenReturn(Optional.of(paid));
        User user = User.builder().id("owner-1").subscriptionPlan("premium").build();
        when(userRepository.findById("owner-1")).thenReturn(Optional.of(user));

        assertTrue(paymentService.verifyPayment(
                principal, "order-1", "payment-1", signature("order-1", "payment-1")));

        verify(paymentService, never()).createRazorpayClient();
        verify(mongoTemplate, never()).updateFirst(any(Query.class), any(Update.class), eq(Payment.class));
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void orderDetailsAreOwnerScoped() {
        when(paymentRepository.findByRazorpayOrderIdAndUserId("order-1", "owner-1"))
                .thenReturn(Optional.empty());

        assertThrows(ResponseStatusException.class,
                () -> paymentService.getPaymentDetails("order-1", principal));
    }

    @Test
    void paymentResponseNeverSerializesInternalOrSignatureFields() throws Exception {
        Payment payment = createdOrder("private-order");
        payment.setRazorpayPaymentId("private-payment");
        payment.setRazorpaySignature("private-signature");

        String response = new ObjectMapper().writeValueAsString(PaymentResponse.from(payment));

        assertFalse(response.contains("owner-1"));
        assertFalse(response.contains("private-order"));
        assertFalse(response.contains("private-payment"));
        assertFalse(response.contains("private-signature"));
        assertTrue(response.contains("99900"));
    }

    private Payment createdOrder(String orderId) {
        return Payment.builder()
                .id("payment-record-1")
                .userId("owner-1")
                .razorpayOrderId(orderId)
                .amount(99900)
                .currency("INR")
                .planType("premium")
                .status("created")
                .build();
    }

    private com.razorpay.Payment providerPayment(String status, String orderId, String currency, int amount) {
        return new com.razorpay.Payment(new JSONObject()
                .put("status", status)
                .put("order_id", orderId)
                .put("currency", currency)
                .put("amount", amount));
    }

    private String signature(String orderId, String paymentId) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal((orderId + "|" + paymentId).getBytes(StandardCharsets.UTF_8)));
    }
}
