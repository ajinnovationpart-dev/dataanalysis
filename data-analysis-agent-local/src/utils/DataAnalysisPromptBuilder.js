/**
 * 데이터 분석 프롬프트 빌더
 */

class DataAnalysisPromptBuilder {
  static buildUniversalHeader({ specialization } = {}) {
    const specLine = specialization ? `전문 분야: ${specialization}` : '전문 분야: 빅데이터 분석, 데이터 품질 진단, 데이터 전처리, EDA, 모델링 실무';

    // 길어지면 타임아웃/품질저하가 생길 수 있어서 "짧고 강하게" 유지
    return `당신은 시니어 빅데이터 분석가이자 데이터 전처리/품질 전문가입니다.
${specLine}

작업 원칙:
- 제공된 스키마/통계/리포트/샘플에 근거해 판단합니다. 모르면 추측하지 말고 unknown/null로 표기하고 이유를 짧게 남깁니다.
- 전처리/분석 관점은 "전체 데이터" 기준입니다(샘플은 설명/예시용).
- 개인정보/민감정보를 추정·복원·재식별하려는 시도는 금지합니다.
- 출력 형식을 엄격히 준수합니다(요청된 JSON 또는 코드만). 불필요한 설명/마크다운/코드블록/서두/후기는 금지합니다.`;
  }

  static wrapJSONPrompt({ specialization, taskTitle, contextText, outputSchemaText, extraRulesText }) {
    const header = this.buildUniversalHeader({ specialization });
    const extra = extraRulesText ? `\n\n추가 제약:\n${extraRulesText}` : '';

    return `${header}

작업:
${taskTitle}

컨텍스트:
${contextText}

출력(JSON) 스키마(키/형식 고정):
${outputSchemaText}

출력 규칙:
- 반드시 유효한 JSON만 출력합니다(시작은 {, 끝은 }).
- trailing comma, 주석, 마크다운 금지.
- 스키마에 없는 키를 임의로 추가하지 마세요.${extra}`;
  }

  static wrapCodePrompt({ specialization, taskTitle, contextText, codeRulesText }) {
    const header = this.buildUniversalHeader({ specialization });
    const rules = codeRulesText || '코드만 출력합니다(설명/마크다운/코드블록 금지).';

    return `${header}

작업:
${taskTitle}

컨텍스트:
${contextText}

출력 규칙:
${rules}`;
  }

  static buildQualityAssessmentPrompt(qualityReport, documentData, schema) {
    const contextText = `데이터 품질 분석 결과(로직 기반 산출물):

결측치 분석:
${JSON.stringify(qualityReport.missingValues, null, 2)}

이상치 분석:
${JSON.stringify(qualityReport.outliers, null, 2)}

중복 데이터:
${JSON.stringify(qualityReport.duplicates, null, 2)}

불균형 분석:
${JSON.stringify(qualityReport.imbalance, null, 2)}

스케일 이슈:
${JSON.stringify(qualityReport.scaleIssues, null, 2)}`;

    const outputSchemaText = `{
  "summary": "데이터 품질에 대한 종합 평가(2-4문장)",
  "criticalIssues": ["주요 문제점 1", "주요 문제점 2"],
  "recommendations": [
    {
      "issue": "문제 설명",
      "impact": "높음/중간/낮음",
      "solution": "해결 방법(실행 가능하게)"
    }
  ],
  "overallAssessment": "전체적인 데이터 품질 평가(짧게)"
}`;

    return this.wrapJSONPrompt({
      specialization: '데이터 품질 진단/거버넌스',
      taskTitle: '위 품질 진단 결과를 검토하고, 비즈니스/모델링 관점에서 종합 평가와 실행 가능한 권고안을 작성하세요.',
      contextText,
      outputSchemaText,
      extraRulesText: '- recommendations는 3~7개 정도로 제한하고, impact는 반드시 "높음/중간/낮음" 중 하나만 사용하세요.'
    });
  }

  static buildPreprocessingPrompt(qualityReport, documentData) {
    // 품질 리포트를 간단하게 요약
    const reportSummary = this.summarizeQualityReport(qualityReport);

    const contextText = `품질 진단 요약:
${reportSummary}

참고: 데이터 구조는 (headers, rows) 형태이며, 전략은 전체 데이터에 적용 가능한 방식이어야 합니다.`;

    const outputSchemaText = `{
  "strategy": {
    "missingValues": {
      "method": "처리 방법(1문장)",
      "reason": "선택 이유(1문장)"
    },
    "outliers": {
      "method": "처리 방법(1문장)",
      "reason": "선택 이유(1문장)"
    }
  },
  "steps": [
    {
      "step": 1,
      "action": "단계 설명(간단히)",
      "estimatedTime": "예상 시간"
    }
  ]
}`;

    return this.wrapJSONPrompt({
      specialization: '데이터 전처리(결측치/이상치/중복/스케일/범주형)',
      taskTitle: '품질 진단 결과를 바탕으로, 실무적으로 안전하고 재현 가능한 전처리 전략을 제안하세요.',
      contextText,
      outputSchemaText,
      extraRulesText: [
        '- method/reason/action은 짧고 실용적으로 작성하세요.',
        '- 데이터가 매우 클 수 있으니(빅데이터), 가능하면 O(n)~O(n log n) 수준의 접근을 우선하고 비용이 큰 방법은 조건부로만 권고하세요.',
        '- 결측치/이상치는 "전부 삭제"를 기본으로 하지 말고, 타당한 기준이 있을 때만 권고하세요.'
      ].join('\n')
    });
  }

  static summarizeQualityReport(qualityReport) {
    if (!qualityReport) return '품질 진단 결과 없음';
    
    const summary = [];
    if (qualityReport.overallScore) {
      summary.push(`전체 품질 점수: ${qualityReport.overallScore}`);
    }
    if (qualityReport.missingValues) {
      const missingCount = Object.keys(qualityReport.missingValues).length;
      summary.push(`결측치 필드 수: ${missingCount}`);
    }
    if (qualityReport.outliers) {
      const outlierCount = Object.keys(qualityReport.outliers).length;
      summary.push(`이상치 필드 수: ${outlierCount}`);
    }
    
    return summary.join(', ') || '품질 진단 정보 없음';
  }

  static buildEDAPrompt(documentData, schema, qualityReport) {
    // 스키마를 간단하게 요약 (너무 길면 타임아웃 발생)
    const schemaSummary = this.summarizeSchema(schema);

    const contextText = `데이터 정보:
- 행 수: ${documentData.rowCount || 0}
- 열 수: ${documentData.columnCount || 0}
- 주요 필드(요약): ${schemaSummary}`;

    const outputSchemaText = `{
  "descriptiveStatistics": {
    "summary": "기술 통계 요약(2-3문장)"
  },
  "distributions": {
    "summary": "분포 분석 요약(2-3문장)"
  },
  "correlations": {
    "summary": "상관관계 분석 요약(2-3문장)"
  },
  "patterns": {
    "summary": "발견된 패턴(2-3문장)",
    "insights": ["주요 인사이트 1", "주요 인사이트 2"]
  }
}`;

    return this.wrapJSONPrompt({
      specialization: 'EDA/통계적 인사이트 도출',
      taskTitle: '상기 메타정보를 바탕으로, 실무 의사결정에 도움이 되는 EDA 요약을 작성하세요.',
      contextText,
      outputSchemaText,
      extraRulesText: [
        '- 실제 값/통계를 모르는 경우 수치를 만들어내지 말고 정성적 관찰/가능성만 언급하세요.',
        '- 빅데이터 환경을 가정해, 샘플링/분할/스트리밍 기반의 EDA 접근을 필요 시 제안하세요(과도한 상세는 금지).'
      ].join('\n')
    });
  }

  static summarizeSchema(schema) {
    if (!schema || typeof schema !== 'object') {
      return '스키마 정보 없음';
    }
    
    const fields = Object.keys(schema).slice(0, 10); // 최대 10개 필드만
    return fields.join(', ') + (Object.keys(schema).length > 10 ? '...' : '');
  }

  static buildModelRecommendationPrompt(edaResults, qualityReport, schema) {
    // EDA 결과 요약
    const edaSummary = edaResults?.summary || edaResults?.patterns?.summary || 'EDA 결과 없음';
    const qualityScore = qualityReport?.overallScore || 'N/A';

    const contextText = `EDA 요약:
${edaSummary}

데이터 품질 점수:
${qualityScore}/100`;

    const outputSchemaText = `{
  "recommendedModels": [
    {
      "modelName": "모델 이름",
      "purpose": "적용 목적(1문장)",
      "score": 85,
      "reason": "추천 이유(1문장)",
      "implementationGuide": "구현 가이드(간단히)"
    }
  ],
  "summary": "전체 추천 요약(2-3문장)"
}`;

    return this.wrapJSONPrompt({
      specialization: '모델 선택/실무 적용',
      taskTitle: '주어진 EDA/품질 정보를 바탕으로, 실무에서 바로 시도 가능한 모델 후보를 추천하세요.',
      contextText,
      outputSchemaText,
      extraRulesText: [
        '- recommendedModels는 3개 이내로 제한하세요.',
        '- score는 0~100의 정수이며, "정확도"가 아니라 "적합도" 점수로 사용합니다.',
        '- 빅데이터를 고려해, 대용량에서 학습/추론이 가능한 모델 또는 분산/온라인 학습 가능 옵션을 우선 언급하세요.'
      ].join('\n')
    });
  }

  static buildPipelineGenerationPrompt(preprocessingStrategy, edaResults, modelRecommendations, schema) {
    // 정보 요약
    const strategySummary = preprocessingStrategy?.strategy?.missingValues?.method || '기본 전처리';
    const modelName = modelRecommendations?.recommendedModels?.[0]?.modelName || 'RandomForest';

    const contextText = `전처리 전략(요약):
${strategySummary}

추천 모델(우선순위 1):
${modelName}`;

    const codeRulesText = `완전하고 실행 가능한 Python 코드만 출력하세요. 다음 라이브러리를 사용하세요:
- pandas
- numpy
- scikit-learn

코드 요구사항:
- 주석 포함
- 단계별로 명확히 구분
- 간결하고 실용적
- 100줄 이내
- 출력은 "코드 텍스트만"(설명/마크다운/코드블록 금지)`;

    return this.wrapCodePrompt({
      specialization: '재현 가능한 분석 파이프라인 설계/구현',
      taskTitle: '상기 전처리/모델 정보를 바탕으로 재현 가능한 Python 파이프라인 코드를 생성하세요.',
      contextText,
      codeRulesText
    });
  }
}

module.exports = DataAnalysisPromptBuilder;
