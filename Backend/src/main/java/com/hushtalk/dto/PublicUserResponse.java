
package com.hushtalk.dto;

public class PublicUserResponse {

    private Long id;
    private String username;

    public PublicUserResponse(Long id, String username) {
        this.id = id;
        this.username = username;
    }

    public Long getId() {
        return id;
    }

    public String getUsername() {
        return username;
    }
}
