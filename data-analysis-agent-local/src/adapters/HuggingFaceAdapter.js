/**
 * Hugging Face Inference API 어댑터
 */
const axios = require('axios');

class HuggingFaceAdapter {
  constructor(config) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl || 'https://api-inference.huggingface.co';
    this.model = config.model || 'mistralai/Mistral-7B-Instruct-v0.2';
  }

  /**
   * LLM 호출
   */
  async callLLM(prompt, options = {}) {
    try {
      const model = options.model || this.model;
      
      const response = await axios.post(
        `${this.baseUrl}/models/${model}`,
        {
          inputs: prompt,
          parameters: {
            temperature: options.temperature || 0.7,
            max_new_tokens: options.maxTokens || 512,
            return_full_text: false
          }
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 300000 // 5분
        }
      );

      // Hugging Face 응답 형식에 따라 파싱
      let content = '';
      if (Array.isArray(response.data)) {
        content = response.data[0]?.generated_text || response.data[0]?.text || '';
      } else if (typeof response.data === 'string') {
        content = response.data;
      } else if (response.data.generated_text) {
        content = response.data.generated_text;
      }

      return {
        content: content.trim(),
        model: model
      };

    } catch (error) {
      console.error('Hugging Face API error:', error.message);
      
      if (error.response?.status === 503) {
        // 모델이 로딩 중인 경우
        throw new Error('Model is loading. Please wait a moment and try again.');
      }
      
      throw new Error(`Hugging Face API call failed: ${error.message}`);
    }
  }
}

module.exports = HuggingFaceAdapter;
