/**
 * 전처리 실행 액션
 * 실제로 데이터 전처리를 수행하고 결과를 반환
 * 벡터 DB 준비 옵션 포함
 */
const DataAnalysisPromptBuilder = require('../utils/DataAnalysisPromptBuilder');
const EmbeddingService = require('../utils/EmbeddingService');
const VectorDBService = require('../utils/VectorDBService');

class ActionPerformPreprocessing {
  constructor(config) {
    this.llmAdapter = config.llmAdapter;
  }

  async execute(params) {
    const { documentData, preprocessingStrategy, qualityReport } = params;

    if (!documentData || !documentData.rows || !documentData.headers) {
      throw new Error('Invalid document data for preprocessing');
    }

    // 원본 데이터 보존 (깊은 복사)
    const originalData = JSON.parse(JSON.stringify(documentData));
    
    // 전처리 전 데이터 통계
    const beforeStats = this.calculateStats(originalData);

    // 전처리 수행 (documentData는 수정됨)
    const preprocessingResults = {
      missingValuesHandled: this.handleMissingValues(documentData, preprocessingStrategy),
      outliersHandled: this.handleOutliers(documentData, preprocessingStrategy, qualityReport),
      duplicatesRemoved: this.removeDuplicates(documentData),
      normalized: this.normalizeData(documentData, preprocessingStrategy),
      encoded: this.encodeCategorical(documentData, preprocessingStrategy)
    };

    // 전처리 후 데이터 통계
    const afterStats = this.calculateStats(documentData);

    // 전처리 요약
    const summary = {
      rowsBefore: beforeStats.rowCount,
      rowsAfter: afterStats.rowCount,
      columnsBefore: beforeStats.columnCount,
      columnsAfter: afterStats.columnCount,
      changes: this.summarizeChanges(preprocessingResults),
      totalProcessed: documentData.rows.length, // 전체 처리된 행 수
      sampleData: {
        before: this.getSampleRows(originalData, 5, 'before'), // 표시용 샘플
        after: this.getSampleRows(documentData, 5, 'after') // 표시용 샘플
      },
      note: `전체 ${beforeStats.rowCount}개 행에 대해 전처리가 수행되었습니다.`
    };

    // 벡터 DB 준비 (옵션)
    let vectorDBData = null;
    if (params.prepareForVectorDB !== false) {
      try {
        vectorDBData = await this.prepareForVectorDB(documentData);
      } catch (error) {
        console.warn('Vector DB preparation failed:', error.message);
        // 벡터 DB 준비 실패해도 계속 진행
      }
    }

    return {
      summary,
      preprocessingResults,
      beforeStats,
      afterStats,
      processedData: documentData, // 전처리된 데이터
      preprocessingSteps: this.getPreprocessingSteps(preprocessingResults),
      vectorDBData: vectorDBData // 벡터 DB용 데이터
    };
  }

  /**
   * 벡터 DB 준비
   * 참고: 벡터 DB는 샘플링해도 되지만, 전처리는 전체 데이터에 대해 수행됨
   */
  async prepareForVectorDB(data) {
    try {
      // 벡터 DB는 대용량 데이터의 경우 샘플링 (임베딩 생성 시간 고려)
      // 하지만 전처리는 이미 전체 데이터에 대해 수행됨
      const maxRowsForEmbedding = data.rows.length > 5000 ? 5000 : data.rows.length;
      
      const vectorData = await EmbeddingService.prepareForVectorDB(data, {
        maxRows: maxRowsForEmbedding // 임베딩은 샘플링하되, 전처리는 전체 데이터
      });

      // 컬렉션 생성 및 저장
      const collectionName = `preprocessed_${Date.now()}`;
      VectorDBService.createCollection(collectionName, vectorData.dimension);
      VectorDBService.addVectors(collectionName, vectorData.vectors);

      return {
        collectionName: collectionName,
        dimension: vectorData.dimension,
        vectorCount: vectorData.count,
        ready: true,
        note: '벡터 DB에 저장되었습니다. RAG 검색에 사용할 수 있습니다.'
      };
    } catch (error) {
      console.error('Vector DB preparation error:', error);
      return {
        ready: false,
        error: error.message,
        note: '벡터 DB 준비 실패. 기본 전처리 결과만 사용 가능합니다.'
      };
    }
  }

  handleMissingValues(data, strategy) {
    const { rows, headers } = data;
    let handledCount = 0;
    const handledFields = {};

    if (!strategy?.strategy?.missingValues) {
      return { handledCount: 0, method: 'none', handledFields: {} };
    }

    const method = strategy.strategy.missingValues.method || 'mean';
    
    headers.forEach(header => {
      const missingCount = rows.filter(row => 
        row[header] === null || row[header] === '' || row[header] === undefined
      ).length;

      if (missingCount > 0) {
        if (method.includes('평균') || method.includes('mean')) {
          // 숫자 필드만 평균값으로 대체
          const values = rows
            .map(row => parseFloat(row[header]))
            .filter(v => !isNaN(v));
          
          if (values.length > 0) {
            const mean = values.reduce((a, b) => a + b, 0) / values.length;
            rows.forEach(row => {
              if (row[header] === null || row[header] === '' || row[header] === undefined) {
                row[header] = mean;
                handledCount++;
              }
            });
            handledFields[header] = { count: missingCount, method: 'mean', value: mean };
          }
        } else if (method.includes('제거') || method.includes('remove')) {
          // 행 제거는 별도 처리
          handledFields[header] = { count: missingCount, method: 'remove' };
        } else {
          // 기본값으로 대체
          rows.forEach(row => {
            if (row[header] === null || row[header] === '' || row[header] === undefined) {
              row[header] = 'N/A';
              handledCount++;
            }
          });
          handledFields[header] = { count: missingCount, method: 'default' };
        }
      }
    });

    return {
      handledCount,
      method,
      handledFields
    };
  }

  handleOutliers(data, strategy, qualityReport) {
    const { rows, headers } = data;
    let totalRemovedCount = 0;
    const handledFields = {};

    if (!strategy?.strategy?.outliers || !qualityReport?.outliers) {
      return { removedCount: 0, method: 'none', handledFields: {} };
    }

    const method = strategy.strategy.outliers.method || 'iqr';
    const outlierInfo = qualityReport.outliers;

    // 이상치가 있는 필드들 수집
    const outlierFields = [];
    headers.forEach(header => {
      if (outlierInfo[header] && outlierInfo[header].bounds) {
        outlierFields.push({
          header: header,
          bounds: outlierInfo[header].bounds
        });
      }
    });

    // 이상치가 있는 행 제거 (전체 데이터에 대해)
    if (outlierFields.length > 0) {
      const originalCount = rows.length;
      const filteredRows = rows.filter(row => {
        // 모든 이상치 필드에 대해 검사
        for (const field of outlierFields) {
          const value = parseFloat(row[field.header]);
          if (!isNaN(value)) {
            // 값이 범위를 벗어나면 이상치로 간주
            if (value < field.bounds.lower || value > field.bounds.upper) {
              return false; // 이상치 행 제거
            }
          }
        }
        return true; // 정상 행 유지
      });

      // 실제로 rows 업데이트
      data.rows = filteredRows;
      totalRemovedCount = originalCount - filteredRows.length;

      // 각 필드별 통계
      outlierFields.forEach(field => {
        handledFields[field.header] = {
          method: 'iqr',
          bounds: field.bounds,
          note: '이상치 행이 제거되었습니다'
        };
      });
    }

    return {
      removedCount: totalRemovedCount,
      method,
      handledFields
    };
  }

  removeDuplicates(data) {
    const { rows } = data;
    const seen = new Set();
    const duplicates = [];
    const uniqueRows = [];

    rows.forEach((row, index) => {
      const rowKey = JSON.stringify(row);
      if (seen.has(rowKey)) {
        duplicates.push(index);
      } else {
        seen.add(rowKey);
        uniqueRows.push(row);
      }
    });

    // 실제로 중복 제거 (참조로 수정)
    data.rows = uniqueRows;

    return {
      duplicateCount: duplicates.length,
      removedCount: duplicates.length,
      originalCount: rows.length,
      finalCount: uniqueRows.length
    };
  }

  normalizeData(data, strategy) {
    const { rows, headers } = data;
    const normalizedFields = {};

    if (!strategy?.strategy?.normalization?.required) {
      return { normalized: false, fields: {} };
    }

    const targetFields = strategy.strategy.normalization.targetFields || [];
    
    // 전체 데이터에 대해 정규화 수행
    targetFields.forEach(fieldName => {
      // 전체 행에서 숫자 값 추출
      const values = rows
        .map(row => parseFloat(row[fieldName]))
        .filter(v => !isNaN(v));

      if (values.length > 0) {
        // 전체 데이터 기준으로 평균과 표준편차 계산
        const mean = values.reduce((a, b) => a + b, 0) / values.length;
        const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
        const stdDev = Math.sqrt(variance);

        if (stdDev > 0) {
          // 전체 행에 대해 정규화 적용
          rows.forEach(row => {
            const value = parseFloat(row[fieldName]);
            if (!isNaN(value)) {
              row[fieldName] = (value - mean) / stdDev; // Z-score 정규화
            }
          });

          normalizedFields[fieldName] = {
            method: 'z-score',
            mean: mean,
            stdDev: stdDev,
            processedRows: rows.length // 전체 행 수
          };
        }
      }
    });

    return {
      normalized: Object.keys(normalizedFields).length > 0,
      fields: normalizedFields,
      totalProcessedRows: rows.length
    };
  }

  encodeCategorical(data, strategy) {
    const { rows, headers } = data;
    const encodedFields = {};

    if (!strategy?.strategy?.encoding) {
      return { encoded: false, fields: {} };
    }

    const targetFields = strategy.strategy.encoding.targetFields || [];
    
    targetFields.forEach(fieldName => {
      // 고유 값 추출
      const uniqueValues = [...new Set(rows.map(row => row[fieldName]).filter(v => v !== null && v !== undefined))];
      
      if (uniqueValues.length > 0) {
        if (uniqueValues.length <= 50) {
          // One-hot encoding (전체 데이터에 대해)
          uniqueValues.forEach((value, index) => {
            const newFieldName = `${fieldName}_${String(value).replace(/[^a-zA-Z0-9]/g, '_')}`;
            headers.push(newFieldName);
            // 전체 행에 대해 인코딩 적용
            rows.forEach(row => {
              row[newFieldName] = row[fieldName] === value ? 1 : 0;
            });
          });

          encodedFields[fieldName] = {
            method: 'one-hot',
            uniqueValues: uniqueValues,
            newFields: uniqueValues.map(v => `${fieldName}_${String(v).replace(/[^a-zA-Z0-9]/g, '_')}`),
            processedRows: rows.length
          };
        } else {
          // 고유값이 너무 많으면 레이블 인코딩 사용 (전체 데이터)
          const valueMap = {};
          uniqueValues.forEach((value, index) => {
            valueMap[value] = index;
          });
          
          // 전체 행에 대해 레이블 인코딩 적용
          rows.forEach(row => {
            const value = row[fieldName];
            if (value !== null && value !== undefined) {
              row[fieldName] = valueMap[value];
            }
          });

          encodedFields[fieldName] = {
            method: 'label-encoding',
            uniqueValuesCount: uniqueValues.length,
            processedRows: rows.length
          };
        }
      }
    });

    return {
      encoded: true,
      fields: encodedFields
    };
  }

  calculateStats(data) {
    return {
      rowCount: data.rows.length,
      columnCount: data.headers.length,
      missingValues: this.countMissingValues(data),
      numericFields: this.countNumericFields(data),
      categoricalFields: this.countCategoricalFields(data)
    };
  }

  countMissingValues(data) {
    const { rows, headers } = data;
    let total = 0;
    headers.forEach(header => {
      total += rows.filter(row => 
        row[header] === null || row[header] === '' || row[header] === undefined
      ).length;
    });
    return total;
  }

  countNumericFields(data) {
    const { rows, headers } = data;
    return headers.filter(header => {
      const sample = rows.slice(0, 10).map(row => row[header]);
      return sample.some(v => !isNaN(parseFloat(v)) && isFinite(v));
    }).length;
  }

  countCategoricalFields(data) {
    const { rows, headers } = data;
    return headers.filter(header => {
      const sample = rows.slice(0, 10).map(row => row[header]);
      return !sample.some(v => !isNaN(parseFloat(v)) && isFinite(v));
    }).length;
  }

  summarizeChanges(results) {
    const changes = [];
    
    if (results.missingValuesHandled.handledCount > 0) {
      changes.push(`결측치 처리: ${results.missingValuesHandled.handledCount}개 값 처리`);
    }
    
    if (results.outliersHandled.removedCount > 0) {
      changes.push(`이상치 제거: ${results.outliersHandled.removedCount}개 행 제거`);
    }
    
    if (results.duplicatesRemoved.removedCount > 0) {
      changes.push(`중복 제거: ${results.duplicatesRemoved.removedCount}개 행 제거`);
    }
    
    if (results.normalized.normalized) {
      changes.push(`정규화: ${Object.keys(results.normalized.fields).length}개 필드 정규화`);
    }
    
    if (results.encoded.encoded) {
      changes.push(`인코딩: ${Object.keys(results.encoded.fields).length}개 필드 인코딩`);
    }

    return changes;
  }

  getSampleRows(data, count, type) {
    if (!data.rows || data.rows.length === 0) {
      return [];
    }

    // 처음, 중간, 끝 부분에서 샘플 추출 (대표성 향상)
    const totalRows = data.rows.length;
    const sample = [];
    
    if (totalRows <= count) {
      // 전체 데이터가 샘플 수보다 적으면 전체 반환
      sample.push(...data.rows);
    } else {
      // 처음 부분
      const firstCount = Math.ceil(count / 3);
      sample.push(...data.rows.slice(0, firstCount));
      
      // 중간 부분
      const midCount = Math.ceil(count / 3);
      const midStart = Math.floor(totalRows / 2) - Math.floor(midCount / 2);
      sample.push(...data.rows.slice(midStart, midStart + midCount));
      
      // 끝 부분
      const lastCount = count - sample.length;
      if (lastCount > 0) {
        sample.push(...data.rows.slice(-lastCount));
      }
    }

    return sample.map(row => {
      const sampleRow = {};
      data.headers.forEach(header => {
        sampleRow[header] = row[header];
      });
      return sampleRow;
    });
  }

  getPreprocessingSteps(results) {
    const steps = [];
    let stepNum = 1;

    if (results.missingValuesHandled.handledCount > 0) {
      steps.push({
        step: stepNum++,
        action: '결측치 처리',
        details: `${results.missingValuesHandled.handledCount}개 값 처리`,
        method: results.missingValuesHandled.method
      });
    }

    if (results.outliersHandled.removedCount > 0) {
      steps.push({
        step: stepNum++,
        action: '이상치 제거',
        details: `${results.outliersHandled.removedCount}개 행 제거`,
        method: results.outliersHandled.method
      });
    }

    if (results.duplicatesRemoved.removedCount > 0) {
      steps.push({
        step: stepNum++,
        action: '중복 제거',
        details: `${results.duplicatesRemoved.removedCount}개 행 제거`
      });
    }

    if (results.normalized.normalized) {
      steps.push({
        step: stepNum++,
        action: '정규화',
        details: `${Object.keys(results.normalized.fields).length}개 필드 정규화`
      });
    }

    if (results.encoded.encoded) {
      steps.push({
        step: stepNum++,
        action: '범주형 인코딩',
        details: `${Object.keys(results.encoded.fields).length}개 필드 인코딩`
      });
    }

    return steps;
  }
}

module.exports = ActionPerformPreprocessing;
