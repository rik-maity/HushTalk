package com.hushtalk.dto;

import java.time.LocalDateTime;

public class MediaAttachmentResponse {

    private final Long id;
    private final String fileName;
    private final String contentType;
    private final Long fileSize;
    private final String resourceType;
    private final String url;
    private final LocalDateTime createdAt;

    public MediaAttachmentResponse(
            Long id,
            String fileName,
            String contentType,
            Long fileSize,
            String resourceType,
            String url,
            LocalDateTime createdAt
    ) {
        this.id = id;
        this.fileName = fileName;
        this.contentType = contentType;
        this.fileSize = fileSize;
        this.resourceType = resourceType;
        this.url = url;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public String getFileName() {
        return fileName;
    }

    public String getContentType() {
        return contentType;
    }

    public Long getFileSize() {
        return fileSize;
    }

    public String getResourceType() {
        return resourceType;
    }

    public String getUrl() {
        return url;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}