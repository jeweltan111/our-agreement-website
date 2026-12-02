package com.promise_jar.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Instant;

@Entity
@Table(name = "promises", uniqueConstraints = @UniqueConstraint(
        name = "uk_promise_creator_request", columnNames = {"creator_id", "client_request_id"}))
public class Promise {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "era_key", length = 8)
    private String eraKey;

    @Column(name = "client_request_id", length = 64)
    private String clientRequestId;

    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean imported;
    private Instant originalCreatedAt;

    public String getEraKey() { return eraKey; }
    public void setEraKey(String eraKey) { this.eraKey = eraKey; }
    public String getClientRequestId() { return clientRequestId; }
    public void setClientRequestId(String clientRequestId) { this.clientRequestId = clientRequestId; }
    public boolean isImported() { return imported; }
    public void setImported(boolean imported) { this.imported = imported; }
    public Instant getOriginalCreatedAt() { return originalCreatedAt; }
    public void setOriginalCreatedAt(Instant value) { this.originalCreatedAt = value; }

    private String location;

    private LocalDate promiseDate;

    @Column(updatable = false)
    private LocalDateTime createdAt;

    private LocalDateTime completedAt;

    @Enumerated(EnumType.STRING)
    private PromiseStatus status;

    // =========================
    // 创建这个约定的用户 一对多关联
    // =========================
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "creator_id")
    @JsonIgnore
    private User creator;

    public Promise() {
    }

    @PrePersist
    public void onCreate() {
        this.createdAt = LocalDateTime.now();
    }

    // Getter & Setter
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location;
    }

    public LocalDate getPromiseDate() {
        return promiseDate;
    }

    public void setPromiseDate(LocalDate promiseDate) {
        this.promiseDate = promiseDate;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getCompletedAt() {
        return completedAt;
    }

    public void setCompletedAt(LocalDateTime completedAt) {
        this.completedAt = completedAt;
    }

    public PromiseStatus getStatus() {
        return status;
    }

    public void setStatus(PromiseStatus status) {
        this.status = status;
    }

    public User getCreator() {
        return creator;
    }

    public void setCreator(User creator) {
        this.creator = creator;
    }

    // =========================
    // 新增：约定对象（partner）
    // =========================
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "partner_id")
    @JsonIgnore
    private PromisePartner partner;

    public PromisePartner getPartner() {
        return partner;
    }

    public void setPartner(PromisePartner partner) {
        this.partner = partner;
    }

    public Long authorId() { return creator == null ? null : creator.getId(); }

    @Transient
    public String getSenderNickname() { return getLinkedUserId() == null ? null : creator.getNickname(); }

    @Transient
    public Long getLinkedUserId() {
        return partner == null || partner.getLinkedUser() == null ? null : partner.getLinkedUser().getId();
    }

    public boolean visibleTo(Long userId) {
        return userId != null && (userId.equals(authorId()) || userId.equals(getLinkedUserId()));
    }

    // Expose only display data; the related entity includes private account information.
    @Transient
    public Long getPartnerId() { return partner == null ? null : partner.getId(); }

    @Transient
    public String getPartnerName() { return partner == null ? null : partner.getName(); }

    @Transient
    public PartnerType getPartnerType() { return partner == null ? null : partner.getType(); }
}
