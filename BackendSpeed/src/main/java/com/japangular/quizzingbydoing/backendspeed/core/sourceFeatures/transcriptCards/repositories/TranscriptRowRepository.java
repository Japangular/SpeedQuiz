package com.japangular.quizzingbydoing.backendspeed.core.sourceFeatures.transcriptCards.repositories;

import com.japangular.quizzingbydoing.backendspeed.core.sourceFeatures.transcriptCards.entities.TranscriptRow;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TranscriptRowRepository extends JpaRepository<TranscriptRow, Long> {
}
