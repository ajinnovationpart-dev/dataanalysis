/**
 * 파이프라인 생성 액션
 */
const DataAnalysisPromptBuilder = require('../utils/DataAnalysisPromptBuilder');

class ActionGeneratePipeline {
  constructor(config) {
    this.llmAdapter = config.llmAdapter;
  }

  async execute(params) {
    const { preprocessingStrategy, edaResults, modelRecommendations, schema } = params;

    const prompt = DataAnalysisPromptBuilder.buildPipelineGenerationPrompt(
      preprocessingStrategy,
      edaResults,
      modelRecommendations,
      schema
    );
    
    try {
      const llmResponse = await this.llmAdapter.callLLM(prompt, {
        timeout: 900000, // 15분 (코드 생성은 더 오래 걸릴 수 있음)
        maxRetries: 1,
        maxTokens: 2000,
        temperature: 0.3 // 코드 생성은 낮은 temperature
      });

      // 코드 추출
      const pipelineCode = this.extractCode(llmResponse.content);

      return {
        pipelineCode,
        language: 'python',
        rawResponse: llmResponse.content
      };
    } catch (error) {
      console.warn('LLM call failed, generating basic pipeline code:', error.message);
      return this.generateBasicPipeline(preprocessingStrategy, modelRecommendations);
    }
  }

  generateBasicPipeline(preprocessingStrategy, modelRecommendations) {
    const basicCode = `# 데이터 분석 파이프라인
import pandas as pd
import numpy as np
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import StandardScaler

# 데이터 로드
df = pd.read_csv('data.csv')

# 전처리
# 결측치 처리
df = df.fillna(df.mean())

# 특성과 타겟 분리
X = df.drop('target', axis=1)
y = df['target']

# 데이터 분할
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

# 스케일링
scaler = StandardScaler()
X_train_scaled = scaler.fit_transform(X_train)
X_test_scaled = scaler.transform(X_test)

# 모델 학습
model = RandomForestClassifier(n_estimators=100, random_state=42)
model.fit(X_train_scaled, y_train)

# 평가
score = model.score(X_test_scaled, y_test)
print(f'Model accuracy: {score}')

# 참고: 이 코드는 기본 템플릿입니다. 실제 데이터에 맞게 수정이 필요합니다.
`;

    return {
      pipelineCode: basicCode,
      language: 'python',
      note: 'LLM 호출 실패로 기본 파이프라인 코드가 생성되었습니다.'
    };
  }

  extractCode(content) {
    // Python 코드 블록 추출
    const codeBlockMatch = content.match(/```python\n([\s\S]*?)\n```/);
    if (codeBlockMatch) {
      return codeBlockMatch[1];
    }

    // ``` 없이 코드만 있는 경우
    const codeMatch = content.match(/(import[\s\S]*)/);
    if (codeMatch) {
      return codeMatch[1];
    }

    return content;
  }
}

module.exports = ActionGeneratePipeline;
