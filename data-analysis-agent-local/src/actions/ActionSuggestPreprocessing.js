/**
 * 전처리 전략 제안 액션
 */
const DataAnalysisPromptBuilder = require('../utils/DataAnalysisPromptBuilder');

class ActionSuggestPreprocessing {
  constructor(config) {
    this.llmAdapter = config.llmAdapter;
  }

  async execute(params) {
    const { qualityReport, documentData } = params;

    const prompt = DataAnalysisPromptBuilder.buildPreprocessingPrompt(qualityReport, documentData);
    
    try {
      const llmResponse = await this.llmAdapter.callLLM(prompt, {
        timeout: 600000,
        maxRetries: 1,
        maxTokens: 1500
      });
      const strategy = this.parseLLMResponse(llmResponse.content);

      return {
        strategy,
        rawResponse: llmResponse.content
      };
    } catch (error) {
      console.warn('LLM call failed, returning basic preprocessing strategy:', error.message);
      return this.generateBasicStrategy(qualityReport);
    }
  }

  generateBasicStrategy(qualityReport) {
    return {
      strategy: {
        missingValues: {
          method: '평균값 또는 중앙값으로 대체',
          reason: '기본 전처리 전략'
        },
        outliers: {
          method: 'IQR 방법으로 이상치 제거',
          reason: '기본 전처리 전략'
        }
      },
      steps: [
        { step: 1, action: '결측치 처리', estimatedTime: '5분' },
        { step: 2, action: '이상치 처리', estimatedTime: '5분' }
      ],
      note: 'LLM 호출 실패로 기본 전략이 제공됩니다.'
    };
  }

  parseLLMResponse(content) {
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      return { raw: content };
    } catch (error) {
      return { raw: content, error: error.message };
    }
  }
}

module.exports = ActionSuggestPreprocessing;
