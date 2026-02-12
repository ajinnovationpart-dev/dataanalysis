/**
 * 모델 추천 액션
 */
const DataAnalysisPromptBuilder = require('../utils/DataAnalysisPromptBuilder');

class ActionRecommendModels {
  constructor(config) {
    this.llmAdapter = config.llmAdapter;
  }

  async execute(params) {
    const { edaResults, qualityReport, schema } = params;

    const prompt = DataAnalysisPromptBuilder.buildModelRecommendationPrompt(edaResults, qualityReport, schema);
    
    try {
      const llmResponse = await this.llmAdapter.callLLM(prompt, {
        timeout: 600000,
        maxRetries: 1,
        maxTokens: 1500
      });
      const recommendations = this.parseLLMResponse(llmResponse.content);

      return {
        ...recommendations,
        rawResponse: llmResponse.content
      };
    } catch (error) {
      console.warn('LLM call failed, returning basic model recommendations:', error.message);
      return this.generateBasicRecommendations(schema);
    }
  }

  generateBasicRecommendations(schema) {
    return {
      recommendedModels: [
        {
          modelName: 'Random Forest',
          purpose: '범용 분류 및 회귀',
          score: 75,
          reason: '기본 추천 모델',
          implementationGuide: 'scikit-learn의 RandomForestClassifier 또는 RandomForestRegressor 사용'
        }
      ],
      summary: 'LLM 호출 실패로 기본 모델이 추천되었습니다.',
      note: 'LLM 호출 실패로 기본 추천만 제공됩니다.'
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

module.exports = ActionRecommendModels;
