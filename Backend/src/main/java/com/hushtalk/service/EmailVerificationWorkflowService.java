package com.hushtalk.service;

import com.hushtalk.entity.User;
import com.hushtalk.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

@Service
public class EmailVerificationWorkflowService {

    private final UserRepository userRepository;
    private final EmailVerificationService verificationService;
    private final EmailService emailService;

    public EmailVerificationWorkflowService(
            UserRepository userRepository,
            EmailVerificationService verificationService,
            EmailService emailService
    ) {
        this.userRepository = userRepository;
        this.verificationService = verificationService;
        this.emailService = emailService;
    }

    @Transactional
    public void sendVerification(User user) {

        String token =
                verificationService.createVerificationToken(user);

        emailService.sendVerificationEmail(
                user.getEmail(),
                token
        );
    }

    @Transactional
    public void verify(String token) {
        verificationService.verifyToken(token);
    }

    @Transactional
    public void resend(String email) {

        String normalizedEmail = email
                .trim()
                .toLowerCase(Locale.ROOT);

        userRepository.findByEmailIgnoreCase(normalizedEmail)
                .filter(user -> !user.isEmailVerified())
                .ifPresent(this::sendVerification);
    }
}