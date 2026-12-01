package com.hushtalk.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import org.apache.tika.Tika;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.InputStream;
import java.util.Map;
import java.util.Set;

@Service
public class CloudinaryService {

    private final Cloudinary cloudinary;
    private final Tika tika = new Tika();

    @Value("${cloudinary.cloud-name:}")
    private String cloudName;

    @Value("${cloudinary.api-key:}")
    private String apiKey;

    @Value("${cloudinary.api-secret:}")
    private String apiSecret;

    private static final long IMAGE_MAX_SIZE =
            10L * 1024 * 1024;

    private static final long VIDEO_MAX_SIZE =
            50L * 1024 * 1024;

    private static final long AUDIO_MAX_SIZE =
            20L * 1024 * 1024;

    private static final long DOCUMENT_MAX_SIZE =
            25L * 1024 * 1024;

    private static final Set<String> IMAGE_TYPES = Set.of(
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif"
    );

    private static final Set<String> VIDEO_TYPES = Set.of(
            "video/mp4",
            "video/webm",
            "video/quicktime"
    );

    private static final Set<String> AUDIO_TYPES = Set.of(
            "audio/mpeg",
            "audio/wav",
            "audio/x-wav",
            "audio/ogg",
            "audio/webm",
            "audio/mp4"
    );

    private static final Set<String> DOCUMENT_TYPES = Set.of(
            "application/pdf",
            "text/plain",
            "text/csv",
            "application/csv",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    );

    public CloudinaryService(Cloudinary cloudinary) {
        this.cloudinary = cloudinary;
    }

    public record UploadedMedia(
            String publicId,
            String resourceType
    ) {
    }

    public String detectContentType(MultipartFile file) {

        try (InputStream input = file.getInputStream()) {

            return tika.detect(
                    input,
                    file.getOriginalFilename()
            );

        } catch (Exception exception) {
            throw new IllegalArgumentException(
                    "Unable to determine file type"
            );
        }
    }

    public void validateFile(MultipartFile file) {

        if (file == null || file.isEmpty()) {
            throw new IllegalArgumentException(
                    "Empty files are not allowed"
            );
        }

        if (file.getSize() > VIDEO_MAX_SIZE) {
            throw new IllegalArgumentException(
                    "File size cannot exceed 50 MB"
            );
        }

        String contentType = detectContentType(file);

        long maxSize;

        if (IMAGE_TYPES.contains(contentType)) {
            maxSize = IMAGE_MAX_SIZE;
        } else if (VIDEO_TYPES.contains(contentType)) {
            maxSize = VIDEO_MAX_SIZE;
        } else if (AUDIO_TYPES.contains(contentType)) {
            maxSize = AUDIO_MAX_SIZE;
        } else if (DOCUMENT_TYPES.contains(contentType)) {
            maxSize = DOCUMENT_MAX_SIZE;
        } else {
            throw new IllegalArgumentException(
                    "Unsupported file type: " + contentType
            );
        }

        if (file.getSize() > maxSize) {
            throw new IllegalArgumentException(
                    "File exceeds the allowed size for its type"
            );
        }
    }

    public UploadedMedia upload(
            MultipartFile file,
            Long conversationId
    ) {

        validateFile(file);

        if (
                cloudName.isBlank()
                        || apiKey.isBlank()
                        || apiSecret.isBlank()
        ) {
            throw new IllegalStateException(
                    "Cloudinary credentials are not configured"
            );
        }

        try {

            Map<?, ?> result = cloudinary.uploader().upload(
                    file.getBytes(),
                    ObjectUtils.asMap(
                            "resource_type", "auto",
                            "type", "authenticated",
                            "folder",
                            "hushtalk/conversations/" + conversationId,
                            "unique_filename", true,
                            "overwrite", false
                    )
            );

            return new UploadedMedia(
                    (String) result.get("public_id"),
                    (String) result.get("resource_type")
            );

        } catch (Exception exception) {

            throw new RuntimeException(
                    "Cloudinary upload failed",
                    exception
            );
        }
    }

    public String generateSignedUrl(
            String publicId,
            String resourceType
    ) {

        return cloudinary.url()
                .resourceType(resourceType)
                .type("authenticated")
                .secure(true)
                .signed(true)
                .generate(publicId);
    }

    public void delete(
            String publicId,
            String resourceType
    ) {

        try {

            Map<?, ?> result = cloudinary.uploader().destroy(
                    publicId,
                    ObjectUtils.asMap(
                            "resource_type", resourceType,
                            "type", "authenticated",
                            "invalidate", true
                    )
            );

            Object status = result.get("result");

            if (
                    !"ok".equals(status)
                            && !"not found".equals(status)
            ) {
                throw new RuntimeException(
                        "Cloudinary deletion failed: " + status
                );
            }

        } catch (Exception exception) {

            throw new RuntimeException(
                    "Unable to delete media from Cloudinary",
                    exception
            );
        }
    }
}