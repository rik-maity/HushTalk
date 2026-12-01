package com.hushtalk.repository;

import com.hushtalk.entity.AppNotification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface NotificationRepository
        extends JpaRepository<AppNotification, Long> {

    @Query("""
        SELECT n
        FROM AppNotification n
        LEFT JOIN FETCH n.actor
        WHERE n.recipient.id = :userId
        ORDER BY n.createdAt DESC
    """)
    List<AppNotification> findAllForUser(
            @Param("userId") Long userId
    );

    Optional<AppNotification> findByIdAndRecipient_Id(
            Long id,
            Long recipientId
    );

    long countByRecipient_IdAndReadAtIsNull(Long recipientId);
}