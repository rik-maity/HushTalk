
package com.hushtalk.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(
        name = "friendships",
        uniqueConstraints = {
                @UniqueConstraint(
                        name = "uk_friendship_user_pair",
                        columnNames = {
                                "user_low_id",
                                "user_high_id"
                        }
                )
        }
)
public class Friendship {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_low_id", nullable = false)
    private User userLow;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_high_id", nullable = false)
    private User userHigh;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) {
            createdAt = LocalDateTime.now();
        }
    }

    public Long getId() {
        return id;
    }

    public User getUserLow() {
        return userLow;
    }

    public void setUserLow(User userLow) {
        this.userLow = userLow;
    }

    public User getUserHigh() {
        return userHigh;
    }

    public void setUserHigh(User userHigh) {
        this.userHigh = userHigh;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
