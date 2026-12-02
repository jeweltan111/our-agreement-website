package com.promise_jar.controller;

import com.promise_jar.model.Promise;
import com.promise_jar.model.PromisePartner;
import com.promise_jar.model.PromiseStatus;
import com.promise_jar.model.User;
import com.promise_jar.repository.PromiseRepository;
import com.promise_jar.repository.PromisePartnerRepository;
import com.promise_jar.repository.UserRepository;

import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import org.springframework.dao.DataIntegrityViolationException;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.Set;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

@Tag(name = "约定管理", description = "约定的创建、查询、修改和删除")
@RestController
@RequestMapping("/api/promises")
public class PromiseController {

  private static final Set<String> ERAS = Set.of("10s", "20s", "30s", "40s", "50s");

  private final PromiseRepository promiseRepository;
  private final UserRepository userRepository;
  private final PromisePartnerRepository partnerRepository;

  public PromiseController(
      PromiseRepository promiseRepository,
      UserRepository userRepository,
      PromisePartnerRepository partnerRepository) {

    this.promiseRepository = promiseRepository;
    this.userRepository = userRepository;
    this.partnerRepository = partnerRepository;
  }

  @Operation(summary = "获取我的所有约定", description = "根据当前登录用户获取属于自己的全部约定")
  @GetMapping
  public ResponseEntity<List<Promise>> getAllPromises(
      @RequestParam(required = false) String eraKey,
      HttpSession session) {

    Long userId = (Long) session.getAttribute("USER_ID");

    if (userId == null) {
      return ResponseEntity
          .status(HttpStatus.UNAUTHORIZED)
          .build();
    }

    if (eraKey != null && !ERAS.contains(eraKey)) {
      return ResponseEntity.badRequest().build();
    }
    List<Promise> promises = promiseRepository.visibleTo(userId, eraKey);

    return ResponseEntity.ok(promises);
  }

  @Operation(summary = "查看一个约定", description = "根据约定ID查看当前用户拥有的约定")
  @GetMapping("/{id}")
  public ResponseEntity<Promise> getPromiseById(
      @PathVariable Long id,
      HttpSession session) {

    Long userId = (Long) session.getAttribute("USER_ID");

    if (userId == null) {
      return ResponseEntity
          .status(HttpStatus.UNAUTHORIZED)
          .build();
    }

    return promiseRepository.findById(id)
        .filter(promise -> promise.visibleTo(userId))
        .map(ResponseEntity::ok)
        .orElse(ResponseEntity.notFound().build());
  }

  @Operation(summary = "创建约定", description = "创建一个新的约定，并自动绑定当前登录用户")
  @PostMapping
  public ResponseEntity<Promise> createPromise(
      @Valid @RequestBody CreatePromiseRequest request,
      HttpSession session) {

    Long userId = (Long) session.getAttribute("USER_ID");

    if (userId == null) {
      return ResponseEntity
          .status(HttpStatus.UNAUTHORIZED)
          .build();
    }

    User user = userRepository.findById(userId)
        .orElse(null);

    if (user == null) {
      return ResponseEntity
          .status(HttpStatus.UNAUTHORIZED)
          .build();
    }

    if (request.clientRequestId() != null) {
      var previous = promiseRepository.findByCreatorIdAndClientRequestId(userId, request.clientRequestId());
      if (previous.isPresent()) return ResponseEntity.ok(previous.get());
    }

    PromisePartner partner = null;
    if (request.partnerId() != null) {
      partner = partnerRepository.findByIdAndOwnerId(request.partnerId(), userId).orElse(null);
      if (partner == null) return ResponseEntity.badRequest().build();
    }

    Promise promise = new Promise();
    promise.setPartner(partner);
    promise.setTitle(request.title().trim());
    promise.setDescription(request.description());
    promise.setLocation(request.location());
    promise.setPromiseDate(request.promiseDate());
    promise.setEraKey(request.eraKey());
    promise.setClientRequestId(request.clientRequestId());
    promise.setImported(Boolean.TRUE.equals(request.imported()));
    if (promise.isImported()) promise.setOriginalCreatedAt(request.originalCreatedAt());
    promise.setCreator(user);
    promise.setCreatedAt(LocalDateTime.now());

    if (promise.getStatus() == null) {
      promise.setStatus(PromiseStatus.ACTIVE);
    }

    try {
      Promise savedPromise = promiseRepository.save(promise);
      return ResponseEntity.status(HttpStatus.CREATED).body(savedPromise);
    } catch (DataIntegrityViolationException duplicate) {
      if (request.clientRequestId() != null) {
        var previous = promiseRepository.findByCreatorIdAndClientRequestId(userId, request.clientRequestId());
        if (previous.isPresent()) return ResponseEntity.ok(previous.get());
      }
      throw duplicate;
    }
  }

  @Operation(summary = "修改约定", description = "修改当前登录用户拥有的约定")
  @org.springframework.transaction.annotation.Transactional
  @PutMapping("/{id}")
  public ResponseEntity<Promise> updatePromise(
      @PathVariable Long id,
      @RequestBody Map<String, Object> updates,
      HttpSession session) {

    Long userId = (Long) session.getAttribute("USER_ID");

    if (userId == null) {
      return ResponseEntity
          .status(HttpStatus.UNAUTHORIZED)
          .build();
    }

    if (updates == null) return ResponseEntity.badRequest().build();
    for (String field : List.of("title", "description")) {
      if (updates.containsKey(field) && (!(updates.get(field) instanceof String text)
          || text.isBlank() || text.length() > (field.equals("title") ? 255 : 5000))) {
        return ResponseEntity.badRequest().build();
      }
    }
    if (updates.get("location") != null && (!(updates.get("location") instanceof String text)
        || text.length() > 255)) return ResponseEntity.badRequest().build();
    if (updates.get("eraKey") != null && !ERAS.contains(updates.get("eraKey")))
      return ResponseEntity.badRequest().build();
    final LocalDate promiseDate;
    final PromiseStatus status;
    try {
      Object date = updates.get("promiseDate");
      if (date != null && !(date instanceof String)) return ResponseEntity.badRequest().build();
      promiseDate = date == null || date.equals("") ? null : LocalDate.parse((String) date);
      Object state = updates.get("status");
      if (updates.containsKey("status") && !(state instanceof String)) return ResponseEntity.badRequest().build();
      status = state == null ? null : PromiseStatus.valueOf((String) state);
    } catch (IllegalArgumentException | DateTimeParseException invalid) {
      return ResponseEntity.badRequest().build();
    }

    return promiseRepository.lockById(id)
        .filter(promise -> userId.equals(promise.authorId()))
        .map(existingPromise -> {
          if (existingPromise.getLinkedUserId() != null && status != null
              && status != existingPromise.getStatus()
              && (status == PromiseStatus.COMPLETED || existingPromise.getStatus() == PromiseStatus.COMPLETED)) {
            return ResponseEntity.status(HttpStatus.CONFLICT).<Promise>build();
          }
          if (updates.containsKey("title")) existingPromise.setTitle(((String) updates.get("title")).trim());
          if (updates.containsKey("description")) existingPromise.setDescription((String) updates.get("description"));
          if (updates.containsKey("location")) existingPromise.setLocation((String) updates.get("location"));
          if (updates.containsKey("promiseDate")) existingPromise.setPromiseDate(promiseDate);
          if (updates.containsKey("eraKey")) existingPromise.setEraKey((String) updates.get("eraKey"));
          if (status != null) {
            existingPromise.setStatus(status);
            if (status == PromiseStatus.COMPLETED) {
              if (existingPromise.getCompletedAt() == null) existingPromise.setCompletedAt(LocalDateTime.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS));
            } else existingPromise.setCompletedAt(null);
          }

          Promise updatedPromise = promiseRepository.save(existingPromise);
          return ResponseEntity.ok(updatedPromise);
        })
        .orElse(ResponseEntity.notFound().build());
  }

  @Operation(summary = "删除约定", description = "删除当前登录用户拥有的约定")
  @DeleteMapping("/{id}")
  public ResponseEntity<Void> deletePromise(
      @PathVariable Long id,
      HttpSession session) {

    Long userId = (Long) session.getAttribute("USER_ID");

    if (userId == null) {
      return ResponseEntity
          .status(HttpStatus.UNAUTHORIZED)
          .build();
    }

    return promiseRepository.findById(id)
        .filter(promise -> promise.getCreator() != null
            && promise.getCreator().getId().equals(userId))
        .map(promise -> {
          promiseRepository.delete(promise);
          return ResponseEntity.noContent().<Void>build();
        })
        .orElse(ResponseEntity.notFound().build());
  }
}
