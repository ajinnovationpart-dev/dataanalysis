/**
 * 데이터 품질 진단 액션
 */
const DataAnalysisPromptBuilder = require('../utils/DataAnalysisPromptBuilder');

class ActionAssessDataQuality {
  constructor(config) {
    this.llmAdapter = config.llmAdapter;
  }

  async execute(params) {
    const { documentContent, dataType, schema } = params;

    // 데이터 품질 분석 (로직 기반)
    const qualityReport = {
      missingValues: this.analyzeMissingValues(documentContent),
      outliers: this.analyzeOutliers(documentContent, schema),
      duplicates: this.checkDuplicates(documentContent),
      imbalance: this.analyzeImbalance(documentContent, schema),
      scaleIssues: this.checkScaleIssues(documentContent, schema)
    };

    // LLM을 통한 종합 평가
    const prompt = DataAnalysisPromptBuilder.buildQualityAssessmentPrompt(
      qualityReport,
      documentContent,
      schema
    );

    try {
      const llmResponse = await this.llmAdapter.callLLM(prompt);
      const llmAnalysis = this.parseLLMResponse(llmResponse.content);

      qualityReport.llmAnalysis = llmAnalysis;
      qualityReport.overallScore = this.calculateOverallScore(qualityReport);
      qualityReport.recommendations = llmAnalysis.recommendations || [];

    } catch (error) {
      console.warn('LLM analysis failed, using basic analysis:', error.message);
      qualityReport.overallScore = this.calculateOverallScore(qualityReport);
    }

    return qualityReport;
  }

  analyzeMissingValues(data) {
    // data는 { headers: [...], rows: [...] } 구조
    if (!data || !data.rows || !data.headers) {
      console.warn('Invalid data structure in analyzeMissingValues:', data);
      return {};
    }
    
    const { rows, headers } = data;
    
    if (!Array.isArray(rows) || !Array.isArray(headers)) {
      console.warn('Rows or headers is not an array:', { 
        rowsIsArray: Array.isArray(rows),
        headersIsArray: Array.isArray(headers)
      });
      return {};
    }
    
    const missingAnalysis = {};

    headers.forEach(header => {
      const missingCount = rows.filter(row => 
        row[header] === null || row[header] === '' || row[header] === undefined
      ).length;
      
      const missingPercentage = (missingCount / rows.length) * 100;

      missingAnalysis[header] = {
        missingCount,
        missingPercentage: missingPercentage.toFixed(2),
        severity: missingPercentage > 50 ? 'high' : missingPercentage > 20 ? 'medium' : 'low'
      };
    });

    return missingAnalysis;
  }

  analyzeOutliers(data, schema) {
    // 간단한 이상치 탐지 (IQR 방법)
    if (!data || !data.rows || !data.headers) {
      return {};
    }
    
    const { rows, headers } = data;
    
    if (!Array.isArray(rows) || !Array.isArray(headers)) {
      return {};
    }
    
    const outlierAnalysis = {};

    headers.forEach(header => {
      const fieldSchema = schema[header];
      if (fieldSchema?.type !== 'number') return;

      const values = rows
        .map(row => parseFloat(row[header]))
        .filter(v => !isNaN(v));

      if (values.length < 4) return;

      values.sort((a, b) => a - b);
      const q1 = values[Math.floor(values.length * 0.25)];
      const q3 = values[Math.floor(values.length * 0.75)];
      const iqr = q3 - q1;
      const lowerBound = q1 - 1.5 * iqr;
      const upperBound = q3 + 1.5 * iqr;

      const outliers = values.filter(v => v < lowerBound || v > upperBound);

      outlierAnalysis[header] = {
        outlierCount: outliers.length,
        outlierPercentage: ((outliers.length / values.length) * 100).toFixed(2),
        bounds: { lower: lowerBound, upper: upperBound }
      };
    });

    return outlierAnalysis;
  }

  checkDuplicates(data) {
    if (!data || !data.rows || !Array.isArray(data.rows)) {
      return { duplicateCount: 0, duplicatePercentage: '0.00' };
    }
    
    const { rows } = data;
    const seen = new Set();
    const duplicates = [];

    rows.forEach((row, index) => {
      const rowKey = JSON.stringify(row);
      if (seen.has(rowKey)) {
        duplicates.push(index);
      } else {
        seen.add(rowKey);
      }
    });

    return {
      duplicateCount: duplicates.length,
      duplicatePercentage: ((duplicates.length / rows.length) * 100).toFixed(2)
    };
  }

  analyzeImbalance(data, schema) {
    // 범주형 필드의 불균형 분석
    if (!data || !data.rows || !data.headers) {
      return {};
    }
    
    const { rows, headers } = data;
    
    if (!Array.isArray(rows) || !Array.isArray(headers)) {
      return {};
    }
    
    const imbalanceAnalysis = {};

    headers.forEach(header => {
      const fieldSchema = schema[header];
      if (fieldSchema?.type !== 'string') return;

      const valueCounts = {};
      rows.forEach(row => {
        const value = row[header];
        valueCounts[value] = (valueCounts[value] || 0) + 1;
      });

      const counts = Object.values(valueCounts);
      const maxCount = Math.max(...counts);
      const minCount = Math.min(...counts);
      const imbalanceRatio = maxCount / minCount;

      if (imbalanceRatio > 10) {
        imbalanceAnalysis[header] = {
          imbalanceRatio: imbalanceRatio.toFixed(2),
          severity: 'high',
          valueDistribution: valueCounts
        };
      }
    });

    return imbalanceAnalysis;
  }

  checkScaleIssues(data, schema) {
    // 스케일 불일치 검사
    if (!data || !data.rows || !data.headers) {
      return [];
    }
    
    const { rows, headers } = data;
    
    if (!Array.isArray(rows) || !Array.isArray(headers)) {
      return [];
    }
    
    const scaleIssues = [];

    headers.forEach(header => {
      const fieldSchema = schema[header];
      if (fieldSchema?.type !== 'number') return;

      const values = rows
        .map(row => parseFloat(row[header]))
        .filter(v => !isNaN(v));

      if (values.length === 0) return;

      const max = Math.max(...values);
      const min = Math.min(...values);
      const range = max - min;

      // 범위가 매우 큰 경우 (스케일 불일치 가능)
      if (range > 1000000) {
        scaleIssues.push({
          field: header,
          range: range,
          max: max,
          min: min,
          recommendation: 'Consider normalization or standardization'
        });
      }
    });

    return scaleIssues;
  }

  calculateOverallScore(qualityReport) {
    let score = 100;

    // Missing values penalty
    Object.values(qualityReport.missingValues || {}).forEach(analysis => {
      if (analysis.severity === 'high') score -= 20;
      else if (analysis.severity === 'medium') score -= 10;
    });

    // Outliers penalty
    Object.values(qualityReport.outliers || {}).forEach(analysis => {
      if (parseFloat(analysis.outlierPercentage) > 10) score -= 10;
    });

    // Duplicates penalty
    if (qualityReport.duplicates?.duplicatePercentage > 10) {
      score -= 15;
    }

    return Math.max(0, Math.min(100, score));
  }

  parseLLMResponse(content) {
    try {
      // JSON 응답 파싱 시도
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      
      // 텍스트 응답
      return {
        summary: content,
        recommendations: []
      };
    } catch (error) {
      return {
        summary: content,
        recommendations: []
      };
    }
  }
}

module.exports = ActionAssessDataQuality;
