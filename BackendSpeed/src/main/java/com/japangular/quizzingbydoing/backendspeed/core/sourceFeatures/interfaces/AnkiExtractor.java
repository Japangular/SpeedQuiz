package com.japangular.quizzingbydoing.backendspeed.core.sourceFeatures.interfaces;

import java.io.InputStream;
import java.util.List;

public interface AnkiExtractor {
  List<AnkiCard> extract(InputStream upload);
}
