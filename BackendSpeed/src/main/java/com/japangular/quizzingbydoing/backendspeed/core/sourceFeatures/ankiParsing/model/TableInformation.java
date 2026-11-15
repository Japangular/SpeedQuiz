package com.japangular.quizzingbydoing.backendspeed.core.sourceFeatures.ankiParsing.model;

import lombok.AllArgsConstructor;
import lombok.Data;

@Data
@AllArgsConstructor
public class TableInformation {
  private int totalAvailableRows;
  private String[] columnNames;
}
