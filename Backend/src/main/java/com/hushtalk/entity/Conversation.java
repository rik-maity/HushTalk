package com.hushtalk.entity;

import jakarta.persistence.*;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "conversations")
public class Conversation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // GROUP conversations have a name. DIRECT conversations do not.
    @Column(nullable = true, length = 100)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ConversationType type = ConversationType.GROUP;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by", nullable = false)
    private User createdBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "direct_user_low_id")
    private User directUserLow;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "direct_user_high_id")
    private User directUserHigh;

    @OneToMany(
            mappedBy = "conversation",
            cascade = CascadeType.ALL,
            orphanRemoval = true
    )
    private List<ConversationMembership> memberships = new ArrayList<>();

    public Conversation() {
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public ConversationType getType() {
        return type;
    }

    public void setType(ConversationType type) {
        this.type = type;
    }

    public User getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(User createdBy) {
        this.createdBy = createdBy;
    }

    public User getDirectUserLow() {
        return directUserLow;
    }

    public void setDirectUserLow(User directUserLow) {
        this.directUserLow = directUserLow;
    }

    public User getDirectUserHigh() {
        return directUserHigh;
    }

    public void setDirectUserHigh(User directUserHigh) {
        this.directUserHigh = directUserHigh;
    }

    public List<ConversationMembership> getMemberships() {
        return memberships;
    }

    public void setMemberships(List<ConversationMembership> memberships) {
        this.memberships = memberships;
    }
}