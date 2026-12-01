
package com.hushtalk.repository;

import com.hushtalk.entity.FriendRequest;
import com.hushtalk.entity.FriendRequestStatus;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface FriendRequestRepository
        extends JpaRepository<FriendRequest, Long> {

    @Query("""
        SELECT COUNT(fr) > 0
        FROM FriendRequest fr
        WHERE fr.status = :status
        AND (
            (fr.requester.id = :firstId
             AND fr.recipient.id = :secondId)
            OR
            (fr.requester.id = :secondId
             AND fr.recipient.id = :firstId)
        )
    """)
    boolean existsBetweenUsers(
            @Param("firstId") Long firstId,
            @Param("secondId") Long secondId,
            @Param("status") FriendRequestStatus status
    );

    @Query("""
        SELECT fr
        FROM FriendRequest fr
        JOIN FETCH fr.requester
        JOIN FETCH fr.recipient
        WHERE fr.id = :id
    """)
    Optional<FriendRequest> findWithUsersById(
            @Param("id") Long id
    );

    @Query("""
        SELECT fr
        FROM FriendRequest fr
        JOIN FETCH fr.requester
        JOIN FETCH fr.recipient
        WHERE fr.recipient.id = :userId
        AND fr.status = :status
        ORDER BY fr.createdAt DESC
    """)
    List<FriendRequest> findIncoming(
            @Param("userId") Long userId,
            @Param("status") FriendRequestStatus status
    );

    @Query("""
        SELECT fr
        FROM FriendRequest fr
        JOIN FETCH fr.requester
        JOIN FETCH fr.recipient
        WHERE fr.requester.id = :userId
        AND fr.status = :status
        ORDER BY fr.createdAt DESC
    """)
    List<FriendRequest> findOutgoing(
            @Param("userId") Long userId,
            @Param("status") FriendRequestStatus status
    );
}
