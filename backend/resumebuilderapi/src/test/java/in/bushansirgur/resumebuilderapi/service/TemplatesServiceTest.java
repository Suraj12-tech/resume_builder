package in.bushansirgur.resumebuilderapi.service;

import in.bushansirgur.resumebuilderapi.dto.AuthResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TemplatesServiceTest {

    @Mock
    private AuthService authService;

    @InjectMocks
    private TemplatesService templatesService;

    @Test
    void basicPlanGetsThreeFreeTemplates() {
        Object principal = new Object();
        when(authService.getProfile(principal)).thenReturn(
                AuthResponse.builder().id("user-1").subscriptionPlan("Basic").build());

        Map<String, Object> templates = templatesService.getTemplates(principal);

        assertEquals(List.of("01", "04", "05"), templates.get("availableTemplates"));
        assertEquals(List.of("01", "02", "03", "04", "05"), templates.get("allTemplates"));
    }

    @Test
    void premiumPlanGetsAllFiveTemplates() {
        Object principal = new Object();
        when(authService.getProfile(principal)).thenReturn(
                AuthResponse.builder().id("user-1").subscriptionPlan("Premium").build());

        Map<String, Object> templates = templatesService.getTemplates(principal);

        assertEquals(List.of("01", "02", "03", "04", "05"), templates.get("availableTemplates"));
    }
}
