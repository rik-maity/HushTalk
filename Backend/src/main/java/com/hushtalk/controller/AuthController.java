
package com.hushtalk.controller;

import com.hushtalk.dto.*;
import com.hushtalk.service.AuthService;
import com.hushtalk.service.EmailVerificationWorkflowService;
import com.hushtalk.service.GoogleAuthService;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private static final Logger log =
            LoggerFactory.getLogger(AuthController.class);

    private final AuthService authService;
    private final EmailVerificationWorkflowService verificationWorkflow;
    private final GoogleAuthService googleAuthService;

    public AuthController(
            AuthService authService,
            EmailVerificationWorkflowService verificationWorkflow,
            GoogleAuthService googleAuthService
    ) {
        this.authService = authService;
        this.verificationWorkflow = verificationWorkflow;
        this.googleAuthService = googleAuthService;
    }

    @PostMapping("/login")
    public AuthResponse login(
            @Valid @RequestBody LoginRequest request
    ) {
        return authService.login(request);
    }

    @PostMapping("/google")
    public AuthResponse googleLogin(
            @Valid @RequestBody GoogleAuthRequest request
    ) {
        log.info("[GOOGLE CONTROLLER] Google login endpoint reached");

        log.info("[GOOGLE CONTROLLER] ID token present: {}",
                request.getIdToken() != null &&
                        !request.getIdToken().isBlank());

        log.info("[GOOGLE CONTROLLER] Username present: {}",
                request.getUsername() != null &&
                        !request.getUsername().isBlank());

        return googleAuthService.authenticate(request);
    }


    @PostMapping("/google/link")
    public ResponseEntity<Void> linkGoogle(
            @Valid @RequestBody GoogleAuthRequest request,
            Authentication authentication
    ) {

        Long userId = (Long) authentication.getPrincipal();

        googleAuthService.linkGoogleAccount(
                userId,
                request.getIdToken(),
                request.getCurrentPassword()
        );

        return ResponseEntity.noContent().build();
    }


    @PostMapping("/verify-email")
    public ResponseEntity<String> verifyEmail(
            @Valid @RequestBody VerifyEmailRequest request
    ) {
        verificationWorkflow.verify(request.getToken());

        return ResponseEntity.ok(
                "Email verified successfully. You can now log in."
        );
    }

    @PostMapping("/resend-verification")
    public ResponseEntity<String> resendVerification(
            @Valid @RequestBody ResendVerificationRequest request
    ) {
        verificationWorkflow.resend(request.getEmail());

        return ResponseEntity.ok(
                "If an unverified account exists with this email, a verification link will be sent."
        );
    }

    @PostMapping("/refresh")
    public AuthResponse refresh(
            @Valid @RequestBody RefreshTokenRequest request
    ) {
        return authService.refresh(request);
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            @Valid @RequestBody RefreshTokenRequest request
    ) {
        authService.logout(request);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<String> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request
    ) {
        authService.forgotPassword(request);

        return ResponseEntity.ok(
                "If an account exists with this email, password reset instructions will be sent."
        );
    }

    @PostMapping("/reset-password")
    public ResponseEntity<String> resetPassword(
            @Valid @RequestBody ResetPasswordRequest request
    ) {
        authService.resetPassword(request);

        return ResponseEntity.ok(
                "Password has been reset successfully."
        );
    }


    @PutMapping("/change-password")
    public ResponseEntity<String> changePassword(
            @Valid @RequestBody ChangePasswordRequest request,
            Authentication authentication
    ) {

        Long userId = (Long) authentication.getPrincipal();

        authService.changePassword(userId, request);

        return ResponseEntity.ok(
                "Password changed successfully. Please sign in again."
        );
    }

}
