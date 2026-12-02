package com.promise_jar.repository;

import com.promise_jar.model.Promise;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PromiseRepository
    extends JpaRepository<Promise, Long> {

  @org.springframework.data.jpa.repository.Query("""
      select p from Promise p left join p.partner partner
      where (p.creator.id = :userId or partner.linkedUser.id = :userId)
      and (:era is null or p.eraKey = :era) order by p.createdAt, p.id
      """)
  List<Promise> visibleTo(Long userId, String era);

  interface PartnerTally {
    Long getPartnerId();
    Long getCreatorId();
    Long getAccountId();
    long getTotal();
    long getCompleted();
  }

  @org.springframework.data.jpa.repository.Query("""
      select partner.id as partnerId, p.creator.id as creatorId, linked.id as accountId,
             count(p) as total,
             sum(case when p.status = com.promise_jar.model.PromiseStatus.COMPLETED then 1 else 0 end) as completed
      from Promise p join p.partner partner left join partner.linkedUser linked
      where p.creator.id = :me or linked.id = :me
      group by partner.id, p.creator.id, linked.id
      """)
  List<PartnerTally> tallyByPartner(Long me);

  @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
  @org.springframework.data.jpa.repository.Query("select p from Promise p where p.id = :id")
  Optional<Promise> lockById(Long id);

  List<Promise> findByCreatorId(Long creatorId);

  List<Promise> findByCreatorIdAndEraKeyOrderByCreatedAtAscIdAsc(Long creatorId, String eraKey);

  Optional<Promise> findByCreatorIdAndClientRequestId(Long creatorId, String clientRequestId);

}
