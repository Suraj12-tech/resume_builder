package in.bushansirgur.resumebuilderapi.dto;

import in.bushansirgur.resumebuilderapi.document.Payment;

import java.time.LocalDateTime;

public record PaymentResponse(
        Integer amount,
        String currency,
        String planType,
        String status,
        LocalDateTime createdAt
) {
    public static PaymentResponse from(Payment payment) {
        return new PaymentResponse(
                payment.getAmount(),
                payment.getCurrency(),
                payment.getPlanType(),
                payment.getStatus(),
                payment.getCreatedAt()
        );
    }
}
