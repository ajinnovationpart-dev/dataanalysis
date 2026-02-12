/**
 * Ollama LLM 어댑터
 */
const axios = require('axios');

class OllamaAdapter {
  constructor(config) {
    this.baseUrl = config.baseUrl || 'http://localhost:11434';
    this.model = config.model || 'llama2';
  }

  /**
   * LLM 호출 (재시도 로직 포함)
   */
  async callLLM(prompt, options = {}) {
    const maxRetries = options.maxRetries !== undefined ? options.maxRetries : 1;
    const timeout = options.timeout || 900000; // 15분 (기본값)
    let lastError;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        if (attempt > 0) {
          console.log(`Ollama API retry attempt ${attempt}/${maxRetries}`);
          // 재시도 전 대기
          await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
        }

        // 프롬프트가 너무 길면 요약
        const processedPrompt = this.processPrompt(prompt, options);
        
        const response = await axios.post(`${this.baseUrl}/api/chat`, {
          model: options.model || this.model,
          messages: [
            {
              role: 'user',
              content: processedPrompt
            }
          ],
          stream: false,
          options: {
            temperature: options.temperature || 0.7,
            top_p: options.top_p || 0.9,
            num_predict: options.maxTokens || 2000 // 최대 토큰 수 제한
          }
        }, {
          timeout: timeout,
          headers: {
            'Content-Type': 'application/json'
          }
        });

        if (response.data && response.data.message) {
          return {
            content: response.data.message.content,
            model: response.data.model,
            done: response.data.done
          };
        }

        throw new Error('Invalid response from Ollama');

      } catch (error) {
        lastError = error;
        const isTimeout = error.code === 'ECONNABORTED' || error.message.includes('timeout');
        const isNetworkError = error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND';
        
        console.error(`Ollama API error (attempt ${attempt + 1}/${maxRetries + 1}):`, error.message);
        
        // 네트워크 오류나 타임아웃이 아니면 재시도하지 않음
        if (!isTimeout && !isNetworkError && attempt < maxRetries) {
          continue;
        }
        
        // 마지막 시도 실패 시
        if (attempt === maxRetries) {
          if (isTimeout) {
            throw new Error(`Ollama API timeout after ${timeout/1000}s. The model may be too slow or the prompt too large.`);
          }
          throw new Error(`Ollama API call failed after ${maxRetries + 1} attempts: ${error.message}`);
        }
      }
    }

    throw lastError || new Error('Ollama API call failed');
  }

  /**
   * 프롬프트 처리 (너무 길면 요약)
   */
  processPrompt(prompt, options) {
    const maxLength = options.maxPromptLength || 10000; // 최대 10,000자
    
    if (prompt.length <= maxLength) {
      return prompt;
    }

    console.warn(`Prompt too long (${prompt.length} chars), truncating to ${maxLength} chars`);
    
    // 앞부분과 뒷부분을 유지
    const frontPart = prompt.substring(0, maxLength * 0.6);
    const backPart = prompt.substring(prompt.length - maxLength * 0.3);
    
    return `${frontPart}\n\n[... 중간 내용 생략 ...]\n\n${backPart}`;
  }

  /**
   * 모델 목록 조회
   */
  async listModels() {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`);
      return response.data.models || [];
    } catch (error) {
      console.error('Failed to list Ollama models:', error.message);
      return [];
    }
  }
}

module.exports = OllamaAdapter;
