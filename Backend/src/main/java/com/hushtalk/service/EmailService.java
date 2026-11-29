package com.hushtalk.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmailService {

    private final JavaMailSender mailSender;
    private final String from;
    private final String frontendBaseUrl;

    public EmailService(
            JavaMailSender mailSender,
            @Value("${app.mail.from}") String from,
            @Value("${app.frontend-base-url}") String frontendBaseUrl
    ) {
        this.mailSender = mailSender;
        this.from = from;
        this.frontendBaseUrl = frontendBaseUrl;
    }

    public void sendVerificationEmail(
            String email,
            String token
    ) {
        String verificationUrl =
                frontendBaseUrl + "/verify-email?token=" + token;

        SimpleMailMessage message = new SimpleMailMessage();

        message.setFrom(from);
        message.setTo(email);
        message.setSubject("Verify your HushTalk email");

        message.setText(
                "Welcome to HushTalk!\n\n" +
                        "Please verify your email by opening this link:\n\n" +
                        verificationUrl +
                        "\n\nThis link expires in 15 minutes.\n\n" +
                        "If you did not create this account, ignore this email."
        );

        mailSender.send(message);
    }

    public void sendPasswordResetEmail(
            String email,
            String token
    ) {
        String resetUrl =
                frontendBaseUrl + "/reset-password?token=" + token;

        SimpleMailMessage message = new SimpleMailMessage();

        message.setFrom(from);
        message.setTo(email);
        message.setSubject("Reset your HushTalk password");

        message.setText(
                "A password reset was requested for your HushTalk account.\n\n" +
                        "Open this link to reset your password:\n\n" +
                        resetUrl +
                        "\n\nThis link expires in 15 minutes.\n\n" +
                        "If you did not request this, ignore this email."
        );

        mailSender.send(message);
    }
}