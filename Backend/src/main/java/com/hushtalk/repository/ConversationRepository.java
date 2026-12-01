package com.hushtalk.repository;

import com.hushtalk.entity.Conversation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ConversationRepository
        extends JpaRepository<Conversation, Long> {

    @Query("""
            SELECT c
            FROM Conversation c
            JOIN FETCH c.createdBy
            """)
    List<Conversation> findAllWithCreator();

    Optional<Conversation>
    findByDirectUserLow_IdAndDirectUserHigh_Id(
            Long lowId,
            Long highId
    );

    @Modifying
    @Query(value = """
            INSERT INTO conversations
                (name, type, created_by,
                 direct_user_low_id, direct_user_high_id)
            VALUES
                (NULL, 'DIRECT', :createdBy,
                 :lowId, :highId)
            ON CONFLICT (direct_user_low_id, direct_user_high_id)
            WHERE type = 'DIRECT'
            DO NOTHING
            """, nativeQuery = true)
    int insertDirectIfAbsent(
            @Param("createdBy") Long createdBy,
            @Param("lowId") Long lowId,
            @Param("highId") Long highId
    );
}