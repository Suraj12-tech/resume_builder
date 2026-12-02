package in.bushansirgur.resumebuilderapi.service;

import com.razorpay.Order;
import com.razorpay.RazorpayClient;
import com.razorpay.RazorpayException;
import com.razorpay.Utils;
import in.bushansirgur.resumebuilderapi.document.Payment;
import in.bushansirgur.resumebuilderapi.document.User;
import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import in.bushansirgur.resumebuilderapi.repository.PaymentRepository;
import in.bushansirgur.resumebuilderapi.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.json.JSONObject;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

import static in.bushansirgur.resumebuilderapi.util.AppConstants.PREMIUM;

@Service
@RequiredArgsConstructor
public class PaymentService {

    private final PaymentRepository paymentRepository;
    private final AuthService authService;
    private final UserRepository userRepository;
    private final MongoTemplate mongoTemplate;

    private static final int PREMIUM_AMOUNT_PAISE = 99900;
    private static final String PAYMENT_CURRENCY = "INR";

    @Value("${razorpay.key.id}")
    private String razorpayKeyId;
    @Value("${razorpay.key.secret}")
    private String razorpayKeySecret;


    public Payment createOrder(Object principal, String planType) throws RazorpayException {
        if (!PREMIUM.equalsIgnoreCase(planType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid payment plan.");
        }
        //Initial step
        AuthResponse authResponse = authService.getProfile(principal);

        //Step 1: Initialize the razorpay client
        RazorpayClient razorpayClient = createRazorpayClient();

        //Step 2: Pepare the JSON object to pass the razorpay
        int amount = PREMIUM_AMOUNT_PAISE;
        String currency = PAYMENT_CURRENCY;
        String receipt = PREMIUM+"_"+ UUID.randomUUID().toString().substring(0, 8);

        JSONObject orderRequest = new JSONObject();
        orderRequest.put("amount", amount);
        orderRequest.put("currency", currency);
        orderRequest.put("receipt", receipt);

        //Step 3: Call the razorpay API to create order
        Order razorpayOrder = razorpayClient.orders.create(orderRequest);

        //Step 4: Save the order details into database
        Payment newPayment = Payment.builder()
                .userId(authResponse.getId())
                .razorpayOrderId(razorpayOrder.get("id"))
                .amount(amount)
                .currency(currency)
                .planType(PREMIUM)
                .status("created")
                .receipt(receipt)
                .build();

        //Step 5: return the result
        return paymentRepository.save(newPayment);
    }

    public boolean verifyPayment(Object principal, String razorpayOrderId,
                                 String razorpayPaymentId, String razorpaySignature) throws RazorpayException {
        AuthResponse currentUser = authService.getProfile(principal);
        Payment payment = paymentRepository.findByRazorpayOrderIdAndUserId(razorpayOrderId, currentUser.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found"));

        if (!isExpectedOrder(payment)) {
            return false;
        }

        JSONObject attributes = new JSONObject();
        attributes.put("razorpay_order_id", razorpayOrderId);
        attributes.put("razorpay_payment_id", razorpayPaymentId);
        attributes.put("razorpay_signature", razorpaySignature);
        if (!Utils.verifyPaymentSignature(attributes, razorpayKeySecret)) {
            return false;
        }

        if ("paid".equals(payment.getStatus())) {
            if (!razorpayPaymentId.equals(payment.getRazorpayPaymentId())) {
                return false;
            }
            upgradeUserSubscription(payment.getUserId(), PREMIUM);
            return true;
        }
        if (!"created".equals(payment.getStatus())) {
            return false;
        }

        Payment existingPayment = paymentRepository.findByRazorpayPaymentId(razorpayPaymentId).orElse(null);
        if (existingPayment != null && !existingPayment.getId().equals(payment.getId())) {
            return false;
        }

        com.razorpay.Payment providerPayment = createRazorpayClient().payments.fetch(razorpayPaymentId);
        if (!isCapturedPayment(providerPayment, payment, razorpayOrderId)) {
            return false;
        }

        Query claim = Query.query(Criteria.where("razorpayOrderId").is(razorpayOrderId)
                .and("userId").is(currentUser.getId())
                .and("status").is("created")
                .and("amount").is(PREMIUM_AMOUNT_PAISE)
                .and("currency").is(PAYMENT_CURRENCY)
                .and("planType").is(payment.getPlanType()));
        Update markPaid = new Update()
                .set("razorpayPaymentId", razorpayPaymentId)
                .set("razorpaySignature", razorpaySignature)
                .set("status", "paid");
        if (mongoTemplate.updateFirst(claim, markPaid, Payment.class).getModifiedCount() != 1) {
            Payment latest = paymentRepository.findByRazorpayOrderIdAndUserId(razorpayOrderId, currentUser.getId())
                    .orElse(null);
            if (latest == null || !"paid".equals(latest.getStatus())
                    || !razorpayPaymentId.equals(latest.getRazorpayPaymentId())) {
                return false;
            }
        }

        upgradeUserSubscription(payment.getUserId(), PREMIUM);
        return true;
    }

    private boolean isExpectedOrder(Payment payment) {
        return payment.getAmount() != null
                && payment.getAmount() == PREMIUM_AMOUNT_PAISE
                && PAYMENT_CURRENCY.equals(payment.getCurrency())
                && PREMIUM.equalsIgnoreCase(payment.getPlanType());
    }

    private boolean isCapturedPayment(com.razorpay.Payment providerPayment, Payment order, String orderId) {
        Object providerAmount = providerPayment.get("amount");
        return "captured".equals(providerPayment.get("status"))
                && orderId.equals(providerPayment.get("order_id"))
                && PAYMENT_CURRENCY.equals(providerPayment.get("currency"))
                && String.valueOf(PREMIUM_AMOUNT_PAISE).equals(String.valueOf(providerAmount))
                && PREMIUM_AMOUNT_PAISE == order.getAmount();
    }

    RazorpayClient createRazorpayClient() throws RazorpayException {
        return new RazorpayClient(razorpayKeyId, razorpayKeySecret);
    }

    private void upgradeUserSubscription(String userId, String planType) {
        User existingUser = userRepository.findById(userId)
                        .orElseThrow(() -> new UsernameNotFoundException("User not found"));
        if (!PREMIUM.equalsIgnoreCase(existingUser.getSubscriptionPlan())) {
            existingUser.setSubscriptionPlan(planType);
            userRepository.save(existingUser);
        }
    }

    public List<Payment> getUserPayments(Object principal) {
        //Step 1: Get the current profile
        AuthResponse authResponse = authService.getProfile(principal);

        //Step 2: Call the repo finder method
        return paymentRepository.findByUserIdOrderByCreatedAtDesc(authResponse.getId());
    }

    public Payment getPaymentDetails(String orderId, Object principal) {
        AuthResponse authResponse = authService.getProfile(principal);
        return paymentRepository.findByRazorpayOrderIdAndUserId(orderId, authResponse.getId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found"));
    }
}
