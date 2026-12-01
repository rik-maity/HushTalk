
package com.hushtalk.controller;

import com.hushtalk.dto.UserRequest;
import com.hushtalk.dto.UserResponse;
import com.hushtalk.dto.PublicUserResponse;

import com.hushtalk.service.UserService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/users")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponse createUser(
            @Valid @RequestBody UserRequest request
    ) {
        return userService.createUser(request);
    }

    @GetMapping
    public List<PublicUserResponse> getPublicUsers() {
        return userService.getPublicUsers();
    }

    @GetMapping("/search")
    public List<PublicUserResponse> searchUsers(
            @RequestParam String username,
            @AuthenticationPrincipal Long userId
    ) {
        return userService.searchUsers(username, userId);
    }

    @GetMapping("/me")
    public PublicUserResponse getCurrentUser(
            @AuthenticationPrincipal Long userId
    ) {
        return userService.getPublicProfile(userId);
    }

    @GetMapping("/{id}")
    public PublicUserResponse getUserById(
            @PathVariable Long id
    ) {
        return userService.getPublicProfile(id);
    }
}
