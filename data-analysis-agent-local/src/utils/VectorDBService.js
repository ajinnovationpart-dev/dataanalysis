/**
 * 벡터 DB 서비스
 * 임베딩 벡터를 저장하고 검색
 * 
 * 참고: 실제 프로덕션에서는 Weaviate, Pinecone, Qdrant 등을 사용하지만,
 * 여기서는 간단한 인메모리 구현을 제공합니다.
 */

class VectorDBService {
  constructor() {
    this.collections = new Map(); // 컬렉션별 벡터 저장
  }

  /**
   * 컬렉션 생성
   */
  createCollection(collectionName, dimension) {
    if (this.collections.has(collectionName)) {
      return this.collections.get(collectionName);
    }

    const collection = {
      name: collectionName,
      dimension: dimension,
      vectors: [],
      metadata: {
        createdAt: new Date(),
        vectorCount: 0
      }
    };

    this.collections.set(collectionName, collection);
    return collection;
  }

  /**
   * 벡터 추가
   */
  addVectors(collectionName, vectors) {
    const collection = this.collections.get(collectionName);
    if (!collection) {
      throw new Error(`Collection ${collectionName} not found`);
    }

    vectors.forEach(vector => {
      collection.vectors.push({
        id: vector.id,
        embedding: vector.embedding,
        text: vector.text,
        metadata: vector.metadata || {}
      });
    });

    collection.metadata.vectorCount = collection.vectors.length;
    return collection.vectors.length;
  }

  /**
   * 유사도 검색 (코사인 유사도)
   */
  search(collectionName, queryEmbedding, topK = 5) {
    const collection = this.collections.get(collectionName);
    if (!collection) {
      throw new Error(`Collection ${collectionName} not found`);
    }

    if (collection.vectors.length === 0) {
      return [];
    }

    // 코사인 유사도 계산
    const similarities = collection.vectors.map(vector => {
      const similarity = this.cosineSimilarity(queryEmbedding, vector.embedding);
      return {
        ...vector,
        similarity: similarity
      };
    });

    // 유사도 순으로 정렬
    similarities.sort((a, b) => b.similarity - a.similarity);

    // 상위 K개 반환
    return similarities.slice(0, topK);
  }

  /**
   * 코사인 유사도 계산
   */
  cosineSimilarity(vecA, vecB) {
    if (vecA.length !== vecB.length) {
      throw new Error('Vectors must have the same dimension');
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < vecA.length; i++) {
      dotProduct += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }

    const denominator = Math.sqrt(normA) * Math.sqrt(normB);
    if (denominator === 0) {
      return 0;
    }

    return dotProduct / denominator;
  }

  /**
   * 컬렉션 정보 조회
   */
  getCollectionInfo(collectionName) {
    const collection = this.collections.get(collectionName);
    if (!collection) {
      return null;
    }

    return {
      name: collection.name,
      dimension: collection.dimension,
      vectorCount: collection.vectors.length,
      metadata: collection.metadata
    };
  }

  /**
   * 컬렉션 삭제
   */
  deleteCollection(collectionName) {
    return this.collections.delete(collectionName);
  }

  /**
   * 모든 컬렉션 목록
   */
  listCollections() {
    return Array.from(this.collections.keys());
  }

  /**
   * 컬렉션 데이터 내보내기 (JSON)
   */
  exportCollection(collectionName) {
    const collection = this.collections.get(collectionName);
    if (!collection) {
      return null;
    }

    return {
      name: collection.name,
      dimension: collection.dimension,
      vectors: collection.vectors.map(v => ({
        id: v.id,
        text: v.text,
        metadata: v.metadata
        // embedding은 크기가 커서 제외 (필요시 별도 저장)
      })),
      metadata: collection.metadata
    };
  }
}

module.exports = new VectorDBService();
