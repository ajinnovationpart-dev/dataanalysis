/**
 * EDA 분석 액션
 */
const DataAnalysisPromptBuilder = require('../utils/DataAnalysisPromptBuilder');

class ActionPerformEDA {
  constructor(config) {
    this.llmAdapter = config.llmAdapter;
  }

  async execute(params) {
    const { dataContent, schema, qualityReport } = params;

    const prompt = DataAnalysisPromptBuilder.buildEDAPrompt(dataContent, schema, qualityReport);
    
    try {
      const llmResponse = await this.llmAdapter.callLLM(prompt, {
        timeout: 600000, // 10분
        maxRetries: 1,
        maxTokens: 1500
      });
      const edaResults = this.parseLLMResponse(llmResponse.content);

      return {
        ...edaResults,
        rawResponse: llmResponse.content
      };
    } catch (error) {
      console.warn('LLM call failed, returning basic EDA results:', error.message);
      // LLM 실패 시 기본 결과 반환
      return this.generateBasicEDAResults(dataContent, schema);
    }
  }

  generateBasicEDAResults(dataContent, schema) {
    // LLM 없이 기본 EDA 결과 생성
    return {
      descriptiveStatistics: {
        summary: '기본 통계 분석이 수행되었습니다. 상세 분석은 LLM이 필요합니다.'
      },
      distributions: {
        summary: '분포 분석은 LLM이 필요합니다.'
      },
      correlations: {
        summary: '상관관계 분석은 LLM이 필요합니다.'
      },
      patterns: {
        summary: '패턴 분석은 LLM이 필요합니다.',
        insights: ['LLM 호출 실패로 기본 분석만 수행되었습니다.']
      },
      note: 'LLM 호출 실패로 기본 결과만 제공됩니다.'
    };
  }

  parseLLMResponse(content) {
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
      return { summary: content };
    } catch (error) {
      return { summary: content, error: error.message };
    }
  }
}

module.exports = ActionPerformEDA;
