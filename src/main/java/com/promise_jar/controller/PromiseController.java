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
import java.util.List;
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
    List<Promise> promises = eraKey == null
        ? promiseRepository.findByCreatorId(userId)
        : promiseRepository.findByCreatorIdAndEraKeyOrderByCreatedAtAscIdAsc(userId, eraKey);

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
        .filter(promise -> promise.getCreator() != null
            && promise.getCreator().getId().equals(userId))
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
  @PutMapping("/{id}")
  public ResponseEntity<Promise> updatePromise(
      @PathVariable Long id,
      @RequestBody Promise newPromise,
      HttpSession session) {

    Long userId = (Long) session.getAttribute("USER_ID");

    if (userId == null) {
      return ResponseEntity
          .status(HttpStatus.UNAUTHORIZED)
          .build();
    }

    if (newPromise.getEraKey() != null && !ERAS.contains(newPromise.getEraKey())) {
      return ResponseEntity.badRequest().build();
    }

    return promiseRepository.findById(id)
        .filter(promise -> promise.getCreator() != null
            && promise.getCreator().getId().equals(userId))
        .map(existingPromise -> {
          existingPromise.setTitle(newPromise.getTitle());
          existingPromise.setDescription(newPromise.getDescription());
          existingPromise.setLocation(newPromise.getLocation());
          existingPromise.setPromiseDate(newPromise.getPromiseDate());
          if (newPromise.getEraKey() != null) existingPromise.setEraKey(newPromise.getEraKey());

          if (newPromise.getStatus() != null) {
            existingPromise.setStatus(newPromise.getStatus());
          }
          if (newPromise.getCompletedAt() != null) {
            existingPromise.setCompletedAt(newPromise.getCompletedAt());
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
