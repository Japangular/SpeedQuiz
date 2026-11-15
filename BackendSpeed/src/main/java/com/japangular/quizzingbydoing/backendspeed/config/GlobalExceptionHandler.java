package com.japangular.quizzingbydoing.backendspeed.config;

import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.kanjidict.exception.KanjiNotFoundException;
import com.japangular.quizzingbydoing.backendspeed.adapter.outbound.persistence.deck.DuplicateDeckException;
import com.japangular.quizzingbydoing.backendspeed.core.quizFeatures.exception.DeckNotFoundException;
import com.japangular.quizzingbydoing.backendspeed.core.sourceFeatures.transcriptCards.exceptions.DuplicateTranscriptException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import tools.jackson.core.JacksonException;

import java.time.Instant;
import java.util.stream.Collectors;

@RestControllerAdvice
public class GlobalExceptionHandler {

  private static final Logger logger = LoggerFactory.getLogger(GlobalExceptionHandler.class);

  @ExceptionHandler(KanjiNotFoundException.class)
  public ResponseEntity<ApiError> handleKanjiNotFound(KanjiNotFoundException ex) {
    return buildResponse(HttpStatus.NOT_FOUND, ex.getMessage());
  }

  @ExceptionHandler(DuplicateTranscriptException.class)
  public ResponseEntity<ApiError> handleDuplicateTranscript(DuplicateTranscriptException ex) {
    return buildResponse(HttpStatus.CONFLICT, ex.getMessage());
  }

  @ExceptionHandler(DeckNotFoundException.class)
  public ResponseEntity<ApiError> handleDeckNotFound(DeckNotFoundException ex) {
    return buildResponse(HttpStatus.NOT_FOUND, ex.getMessage());
  }

  @ExceptionHandler(JacksonException.class)
  public ResponseEntity<ApiError> handleJsonProcessing(JacksonException ex) {
    logger.warn("Invalid JSON in request: {}", ex.getOriginalMessage());
    return buildResponse(HttpStatus.BAD_REQUEST, "Invalid JSON format");
  }

  @ExceptionHandler(IllegalArgumentException.class)
  public ResponseEntity<ApiError> handleIllegalArgument(IllegalArgumentException ex) {
    return buildResponse(HttpStatus.BAD_REQUEST, ex.getMessage());
  }

  @ExceptionHandler(Exception.class)
  public ResponseEntity<ApiError> handleGeneric(Exception ex) {
    logger.error("Unhandled exception", ex);
    return buildResponse(HttpStatus.INTERNAL_SERVER_ERROR, "An unexpected error occurred");
  }

  @ExceptionHandler(MethodArgumentNotValidException.class)
  public ResponseEntity<ApiError> handleValidation(MethodArgumentNotValidException ex) {
    String message = ex.getBindingResult().getFieldErrors().stream()
        .map(fe -> fe.getField() + ": " + fe.getDefaultMessage())
        .collect(Collectors.joining(", "));
    return buildResponse(HttpStatus.BAD_REQUEST, message);
  }

  @ExceptionHandler(DuplicateDeckException.class)
  public ResponseEntity<ApiError> handleDuplicateDeck(DuplicateDeckException ex) {
    return ResponseEntity.status(HttpStatus.CONFLICT)
        .body(new ApiError(409, "deck_exists", ex.getMessage(), Instant.now()));
  }

  @ExceptionHandler(MaxUploadSizeExceededException.class)
  public ResponseEntity<ApiError> handleUploadTooLarge(MaxUploadSizeExceededException ex) {
    long maxBytes = ex.getMaxUploadSize(); // -1 if not known
    String msg = maxBytes > 0
        ? "File too large. Maximum allowed: " + (maxBytes / (1024 * 1024)) + " MB"
        : "File too large.";
    return buildResponse(HttpStatus.PAYLOAD_TOO_LARGE, msg);
  }

  private ResponseEntity<ApiError> buildResponse(HttpStatus status, String message) {
    ApiError error = ApiError.of(status.value(), status.getReasonPhrase(), message);
    return ResponseEntity.status(status).body(error);
  }
}