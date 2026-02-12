/**
 * RAG (Retrieval Augmented Generation) 서비스
 * 벡터 DB에서 관련 데이터를 검색하여 LLM 컨텍스트로 제공
 */

const VectorDBService = require('./VectorDBService');
const EmbeddingService = require('./EmbeddingService');

class RAGService {
  /**
   * 쿼리에 대한 관련 데이터 검색
   */
  async retrieve(collectionName, query, topK = 5) {
    try {
      // 쿼리를 임베딩으로 변환
      const queryEmbedding = await EmbeddingService.embedText(query);

      // 벡터 DB에서 유사한 벡터 검색
      const results = VectorDBService.search(collectionName, queryEmbedding, topK);

      return {
        query: query,
        results: results.map(r => ({
          text: r.text,
          similarity: r.similarity,
          metadata: r.metadata
        })),
        count: results.length
      };
    } catch (error) {
      console.error('RAG retrieval failed:', error);
      return {
        query: query,
        results: [],
        count: 0,
        error: error.message
      };
    }
  }

  /**
   * 검색 결과를 LLM 컨텍스트로 포맷팅
   */
  formatContext(retrievalResults) {
    if (!retrievalResults || retrievalResults.results.length === 0) {
      return '관련 데이터를 찾을 수 없습니다.';
    }

    let context = '## 관련 데이터 컨텍스트\n\n';
    
    retrievalResults.results.forEach((result, index) => {
      context += `### 관련 데이터 ${index + 1} (유사도: ${(result.similarity * 100).toFixed(1)}%)\n`;
      context += `${result.text}\n\n`;
    });

    return context;
  }

  /**
   * RAG를 사용한 LLM 호출 (컨텍스트 포함)
   */
  async callLLMWithRAG(llmAdapter, query, collectionName, options = {}) {
    // 1. 관련 데이터 검색
    const retrievalResults = await this.retrieve(collectionName, query, options.topK || 5);

    // 2. 컨텍스트 포맷팅
    const context = this.formatContext(retrievalResults);

    // 3. LLM 프롬프트 구성
    const prompt = `${context}\n\n## 질문\n${query}\n\n위 컨텍스트를 참고하여 질문에 답변하세요.`;

    // 4. LLM 호출
    const response = await llmAdapter.callLLM(prompt, options);

    return {
      response: response,
      context: context,
      retrievalResults: retrievalResults
    };
  }
}

module.exports = new RAGService();
