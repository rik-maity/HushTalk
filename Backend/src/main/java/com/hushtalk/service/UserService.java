
package com.hushtalk.service;

import com.hushtalk.dto.UserRequest;
import com.hushtalk.dto.UserResponse;
import com.hushtalk.dto.PublicUserResponse;

import com.hushtalk.entity.User;

import com.hushtalk.exception.UserAlreadyExistsException;
import com.hushtalk.exception.UserNotFoundException;

import com.hushtalk.repository.UserRepository;

import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final EmailVerificationWorkflowService verificationWorkflow;

    public UserService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            EmailVerificationWorkflowService verificationWorkflow
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.verificationWorkflow = verificationWorkflow;
    }

    @Transactional
    public UserResponse createUser(UserRequest request) {

        String email = request.getEmail()
                .trim()
                .toLowerCase(Locale.ROOT);

        String username = request.getUsername()
                .trim()
                .toLowerCase(Locale.ROOT);

        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new UserAlreadyExistsException(
                    "An account with this email already exists."
            );
        }

        if (userRepository.existsByUsernameIgnoreCase(username)) {
            throw new UserAlreadyExistsException(
                    "This username is already taken."
            );
        }

        User user = new User();

        user.setUsername(username);
        user.setEmail(email);

        user.setPassword(
                passwordEncoder.encode(request.getPassword())
        );

        user.setEmailVerified(false);

        User savedUser = userRepository.save(user);

        verificationWorkflow.sendVerification(savedUser);

        return new UserResponse(
                savedUser.getId(),
                savedUser.getUsername(),
                savedUser.getEmail()
        );
    }

    @Transactional(readOnly = true)
    public List<PublicUserResponse> searchUsers(
            String query,
            Long currentUserId
    ) {

        if (query == null || query.isBlank()) {
            throw new IllegalArgumentException(
                    "Username search query is required."
            );
        }

        String username = query.trim();

        if (username.length() < 2) {
            throw new IllegalArgumentException(
                    "Enter at least 2 characters."
            );
        }

        return userRepository
                .findTop20ByUsernameStartingWithIgnoreCaseOrderByUsernameAsc(
                        username,
                        PageRequest.of(0, 20)
                )
                .stream()
                .filter(user ->
                        !user.getId().equals(currentUserId)
                )
                .map(this::toPublicResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public PublicUserResponse getPublicProfile(Long id) {

        User user = userRepository.findById(id)
                .orElseThrow(() ->
                        new UserNotFoundException(
                                "User not found with id: " + id
                        )
                );

        return toPublicResponse(user);
    }

    @Transactional(readOnly = true)
    public List<PublicUserResponse> getPublicUsers() {

        // Temporary compatibility for the existing chat UI.
        // Never return email, password or authentication information.

        return userRepository.findAll(
                        PageRequest.of(
                                0,
                                50,
                                org.springframework.data.domain.Sort
                                        .by("username")
                        )
                )
                .getContent()
                .stream()
                .map(this::toPublicResponse)
                .toList();
    }

    private PublicUserResponse toPublicResponse(User user) {

        return new PublicUserResponse(
                user.getId(),
                user.getUsername()
        );
    }
}
