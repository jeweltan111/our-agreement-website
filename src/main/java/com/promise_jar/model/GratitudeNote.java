package com.promise_jar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

@Entity
@Getter
@Setter
@Table(name = "gratitude_notes", uniqueConstraints = @UniqueConstraint(columnNames = {"promise_id", "author_id"}))
public class GratitudeNote {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "promise_id")
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Promise promise;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "author_id")
    private User author;

    @Column(columnDefinition = "TEXT")
    private String message;
    private boolean signed;
    private int revision;
}
