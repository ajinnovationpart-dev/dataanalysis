/**
 * 임베딩 서비스
 * 텍스트 데이터를 벡터 임베딩으로 변환
 */
const { pipeline } = require('@xenova/transformers');

class EmbeddingService {
  constructor() {
    this.model = null;
    this.initialized = false;
  }

  /**
   * 임베딩 모델 초기화
   */
  async initialize() {
    if (this.initialized) {
      return;
    }

    try {
      // 작은 다국어 임베딩 모델 사용 (로컬 실행)
      this.model = await pipeline(
        'feature-extraction',
        'Xenova/multilingual-e5-small', // 또는 'Xenova/all-MiniLM-L6-v2'
        { quantized: true } // 양자화된 모델 사용 (더 빠름)
      );
      this.initialized = true;
      console.log('Embedding model initialized');
    } catch (error) {
      console.error('Failed to initialize embedding model:', error);
      throw error;
    }
  }

  /**
   * 텍스트를 임베딩 벡터로 변환
   */
  async embedText(text) {
    if (!this.initialized) {
      await this.initialize();
    }

    if (!text || typeof text !== 'string') {
      throw new Error('Text must be a non-empty string');
    }

    try {
      const result = await this.model(text, {
        pooling: 'mean',
        normalize: true
      });

      // 텍스트 임베딩 벡터 추출
      const embedding = Array.from(result.data);
      return embedding;
    } catch (error) {
      console.error('Embedding generation failed:', error);
      throw error;
    }
  }

  /**
   * 여러 텍스트를 일괄 임베딩
   */
  async embedTexts(texts) {
    if (!this.initialized) {
      await this.initialize();
    }

    if (!Array.isArray(texts) || texts.length === 0) {
      throw new Error('Texts must be a non-empty array');
    }

    const embeddings = [];
    for (const text of texts) {
      try {
        const embedding = await this.embedText(text);
        embeddings.push(embedding);
      } catch (error) {
        console.warn(`Failed to embed text: ${text.substring(0, 50)}...`, error.message);
        // 실패한 경우 0 벡터 사용
        embeddings.push(new Array(384).fill(0)); // 기본 차원
      }
    }

    return embeddings;
  }

  /**
   * 데이터 행을 텍스트로 변환
   */
  rowToText(row, headers) {
    return headers.map(header => {
      const value = row[header];
      return `${header}: ${value !== null && value !== undefined ? value : 'N/A'}`;
    }).join(' | ');
  }

  /**
   * 데이터셋을 벡터 형식으로 변환
   * 참고: 전처리는 전체 데이터에 대해 수행되지만, 벡터 DB는 샘플링 가능
   */
  async prepareForVectorDB(data, options = {}) {
    const { headers, rows } = data;
    const maxRows = options.maxRows || Math.min(rows.length, 5000); // 최대 5000개 행 (임베딩 시간 고려)
    
    // 전체 데이터가 maxRows보다 작으면 전체 사용, 크면 샘플링
    const rowsToEmbed = rows.length <= maxRows 
      ? rows 
      : this.smartSample(rows, maxRows); // 스마트 샘플링 (처음, 중간, 끝 부분 포함)

    // 각 행을 텍스트로 변환
    const texts = rowsToEmbed.map(row => this.rowToText(row, headers));

    // 임베딩 생성
    const embeddings = await this.embedTexts(texts);

    // 벡터 DB 형식으로 구조화
    const vectors = embeddings.map((embedding, index) => ({
      id: `row_${index}`,
      text: texts[index],
      embedding: embedding,
      metadata: {
        rowIndex: rows.length <= maxRows ? index : `sampled_${index}`,
        originalRow: rowsToEmbed[index],
        headers: headers,
        isSampled: rows.length > maxRows,
        totalRows: rows.length
      }
    }));

    return {
      vectors,
      dimension: embeddings[0]?.length || 384,
      count: vectors.length,
      headers: headers,
      note: rows.length > maxRows 
        ? `전체 ${rows.length}개 행 중 ${maxRows}개 샘플이 벡터화되었습니다. 전처리는 전체 데이터에 대해 수행되었습니다.`
        : `전체 ${rows.length}개 행이 벡터화되었습니다.`
    };
  }

  /**
   * 스마트 샘플링 (처음, 중간, 끝 부분 포함)
   */
  smartSample(rows, maxRows) {
    if (rows.length <= maxRows) {
      return rows;
    }

    const sample = [];
    const step = Math.floor(rows.length / maxRows);
    
    // 처음 부분
    for (let i = 0; i < maxRows * 0.3; i++) {
      sample.push(rows[i * step]);
    }
    
    // 중간 부분
    const midStart = Math.floor(rows.length * 0.3);
    const midEnd = Math.floor(rows.length * 0.7);
    for (let i = midStart; i < midEnd && sample.length < maxRows * 0.7; i += step) {
      sample.push(rows[i]);
    }
    
    // 끝 부분
    const remaining = maxRows - sample.length;
    const endStart = rows.length - remaining;
    for (let i = endStart; i < rows.length; i++) {
      sample.push(rows[i]);
    }

    return sample.slice(0, maxRows);
  }
}

module.exports = new EmbeddingService();
