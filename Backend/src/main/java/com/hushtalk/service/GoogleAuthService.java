
package com.hushtalk.service;

import com.google.api.client.googleapis.auth.oauth2.GoogleIdToken;
import com.google.api.client.googleapis.auth.oauth2.GoogleIdTokenVerifier;
import com.google.api.client.http.javanet.NetHttpTransport;
import com.google.api.client.json.gson.GsonFactory;
import com.hushtalk.dto.AuthResponse;
import com.hushtalk.dto.GoogleAuthRequest;
import com.hushtalk.entity.OAuthAccount;
import com.hushtalk.entity.User;
import com.hushtalk.repository.OAuthAccountRepository;
import com.hushtalk.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.security.GeneralSecurityException;
import java.util.Collections;
import java.util.Locale;

@Service
public class GoogleAuthService {

    private static final Logger log =
            LoggerFactory.getLogger(GoogleAuthService.class);

    private final UserRepository userRepository;
    private final OAuthAccountRepository oauthAccountRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthService authService;
    private final GoogleIdTokenVerifier verifier;



    public GoogleAuthService(
            UserRepository userRepository,
            OAuthAccountRepository oauthAccountRepository,
            PasswordEncoder passwordEncoder,
            AuthService authService,
            @Value("${google.oauth.client-id}") String googleClientId
    ) {
        this.userRepository = userRepository;
        this.oauthAccountRepository = oauthAccountRepository;
        this.passwordEncoder = passwordEncoder;
        this.authService = authService;

        this.verifier = new GoogleIdTokenVerifier.Builder(
                new NetHttpTransport(),
                GsonFactory.getDefaultInstance()
        )
                .setAudience(Collections.singletonList(googleClientId))
                .build();
    }

    @Transactional
    public AuthResponse authenticate(GoogleAuthRequest request) {

        GoogleIdToken.Payload payload = verifyGoogleToken(
                request.getIdToken()
        );
        String subject = payload.getSubject();
        String email = payload.getEmail();

        Boolean emailVerified = payload.getEmailVerified();

        if (email == null || !Boolean.TRUE.equals(emailVerified)) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Google account email is not verified."
            );
        }

        String normalizedEmail = email
                .trim()
                .toLowerCase(Locale.ROOT);

        OAuthAccount existingAccount =
                oauthAccountRepository
                        .findByProviderAndProviderSubject("GOOGLE", subject)
                        .orElse(null);
        if (existingAccount != null) {
            return authService.createSession(existingAccount.getUser());
        }

        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "An account with this email already exists. Sign in to HushTalk first, then link Google from your account."
            );
        }

        String username = request.getUsername();

        if (username == null || username.isBlank()) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "USERNAME_REQUIRED"
            );
        }

        username = username.trim().toLowerCase(Locale.ROOT);

        if (!username.matches("^[a-z0-9_]{3,30}$")) {

            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Username must be 3–30 characters and contain only letters, numbers and underscores."
            );
        }

        if (userRepository.existsByUsernameIgnoreCase(username)) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This username is already taken."
            );
        }

        User user = new User();

        user.setUsername(username);
        user.setEmail(normalizedEmail);
        user.setPassword(null);
        user.setEmailVerified(true);
        User savedUser = userRepository.save(user);

        OAuthAccount oauthAccount = new OAuthAccount();

        oauthAccount.setUser(savedUser);
        oauthAccount.setProvider("GOOGLE");
        oauthAccount.setProviderSubject(subject);
        oauthAccount.setProviderEmail(normalizedEmail);
        oauthAccount.setEmailVerified(true);

        oauthAccountRepository.save(oauthAccount);
        return authService.createSession(savedUser);
    }


    @Transactional
    public void linkGoogleAccount(
            Long currentUserId,
            String idToken,
            String currentPassword
    ) {

        if (currentPassword == null || currentPassword.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Your current HushTalk password is required to link Google."
            );
        }

        User currentUser = userRepository.findById(currentUserId)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "HushTalk account not found."
                        )
                );

        // Require proof of possession of the existing HushTalk account.
        if (currentUser.getPassword() == null ||
                !passwordEncoder.matches(
                        currentPassword,
                        currentUser.getPassword()
                )) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Current HushTalk password is incorrect or this account has no local password."
            );
        }

        GoogleIdToken.Payload payload = verifyGoogleToken(idToken);

        String subject = payload.getSubject();
        String email = payload.getEmail();

        if (email == null ||
                !Boolean.TRUE.equals(payload.getEmailVerified())) {

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Google account email is not verified."
            );
        }

        // A Google identity can only belong to one HushTalk account.
        if (oauthAccountRepository.existsByProviderAndProviderSubject(
                "GOOGLE",
                subject
        )) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This Google account is already linked to a HushTalk account."
            );
        }

        // Only one Google identity per HushTalk account.
        if (oauthAccountRepository.existsByUserIdAndProvider(
                currentUserId,
                "GOOGLE"
        )) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "A Google account is already linked to this HushTalk account."
            );
        }

        String normalizedEmail = email
                .trim()
                .toLowerCase(Locale.ROOT);

        // Never link an email belonging to a different HushTalk user.
        if (userRepository.findByEmailIgnoreCase(normalizedEmail)
                .filter(existing ->
                        !existing.getId().equals(currentUserId))
                .isPresent()) {

            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "This Google email belongs to another HushTalk account."
            );
        }

        OAuthAccount oauthAccount = new OAuthAccount();

        oauthAccount.setUser(currentUser);
        oauthAccount.setProvider("GOOGLE");
        oauthAccount.setProviderSubject(subject);
        oauthAccount.setProviderEmail(normalizedEmail);
        oauthAccount.setEmailVerified(true);

        oauthAccountRepository.save(oauthAccount);
    }

    private GoogleIdToken.Payload verifyGoogleToken(String rawToken) {

        try {
            GoogleIdToken idToken = verifier.verify(rawToken);

            if (idToken == null) {

                throw new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Invalid Google ID token."
                );
            }

            return idToken.getPayload();

        } catch (GeneralSecurityException | IOException exception) {

            log.error("Google ID token verification failed", exception);

            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Unable to verify Google identity."
            );
        }
    }
}
