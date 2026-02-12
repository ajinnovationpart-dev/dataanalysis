# 벡터 DB 및 RAG 활용 가이드

## 📊 전처리 결과의 벡터 DB 활용

### 현재 구현

전처리된 데이터는 자동으로 벡터 DB에 저장되어 RAG(Retrieval Augmented Generation)에 활용할 수 있습니다.

## 🔄 작동 방식

### 1. 전처리 단계에서 자동 벡터화

```
원본 데이터 → 전처리 → 텍스트 변환 → 임베딩 생성 → 벡터 DB 저장
```

1. **전처리 수행**: 결측치, 이상치, 중복 제거 등
2. **텍스트 변환**: 각 데이터 행을 텍스트로 변환
   - 예: `Name: John | Age: 25 | City: Seoul`
3. **임베딩 생성**: 텍스트를 벡터 임베딩으로 변환
   - 모델: `Xenova/multilingual-e5-small` (다국어 지원)
   - 차원: 384차원 벡터
4. **벡터 DB 저장**: 컬렉션에 벡터 저장

### 2. RAG 검색

벡터 DB에 저장된 데이터를 검색하여 LLM 컨텍스트로 활용:

```
사용자 질문 → 임베딩 변환 → 벡터 DB 검색 → 관련 데이터 추출 → LLM 컨텍스트로 제공
```

## 🚀 사용 방법

### 방법 1: 웹 UI에서 검색

1. 분석 완료 후 "전처리 결과" 섹션 확인
2. "벡터 DB 준비 완료" 메시지 확인
3. 검색창에 질문 입력 (예: "나이가 30 이상인 사람은?")
4. "🔍 검색" 버튼 클릭
5. LLM이 관련 데이터를 참고하여 답변 제공

### 방법 2: API로 검색

#### 벡터 검색
```http
POST /api/analysis/{analysisId}/search
Content-Type: application/json

{
  "query": "나이가 30 이상인 사람은?",
  "topK": 5
}
```

**응답:**
```json
{
  "success": true,
  "query": "나이가 30 이상인 사람은?",
  "results": [
    {
      "text": "Name: Jane | Age: 30 | City: Busan",
      "similarity": 0.85,
      "metadata": {
        "rowIndex": 1,
        "originalRow": {...}
      }
    }
  ],
  "count": 5
}
```

#### RAG 질의응답
```http
POST /api/analysis/{analysisId}/rag-query
Content-Type: application/json

{
  "query": "이 데이터에서 가장 많은 도시는?",
  "topK": 5
}
```

**응답:**
```json
{
  "success": true,
  "query": "이 데이터에서 가장 많은 도시는?",
  "answer": "데이터를 분석한 결과, 가장 많은 도시는 서울입니다...",
  "context": "## 관련 데이터 컨텍스트\n\n...",
  "retrievalResults": {...}
}
```

## 💡 활용 사례

### 1. 데이터 질의응답
- "평균 나이는?"
- "서울에 사는 사람은 몇 명?"
- "가장 높은 수입을 가진 사람은?"

### 2. 패턴 발견
- "이 데이터의 주요 패턴은?"
- "이상한 값이 있는지 확인해줘"

### 3. 통계 분석
- "도시별 분포는?"
- "나이대별 그룹핑"

## 🔧 기술 스택

### 임베딩 모델
- **모델**: `Xenova/multilingual-e5-small`
- **차원**: 384차원
- **언어**: 한국어, 영어 등 다국어 지원
- **실행**: 로컬 (Transformers.js)

### 벡터 DB
- **현재**: 인메모리 구현 (간단한 검색)
- **프로덕션 권장**: Weaviate, Pinecone, Qdrant, Chroma

### 검색 알고리즘
- **방법**: 코사인 유사도 (Cosine Similarity)
- **정확도**: 높음 (벡터 유사도 기반)

## ⚙️ 설정

### 임베딩 모델 변경

`.env` 파일 (향후 지원):
```
EMBEDDING_MODEL=Xenova/multilingual-e5-small
EMBEDDING_DIMENSION=384
```

### 벡터 DB 옵션

전처리 시 벡터 DB 준비 비활성화:
```javascript
// prepareForVectorDB: false로 설정
```

## 📈 성능 고려사항

### 제한사항
- 최대 처리 행 수: 1,000개 (대용량 데이터는 샘플링)
- 인메모리 저장: 서버 재시작 시 데이터 손실
- 임베딩 생성 시간: 데이터 크기에 비례

### 최적화 팁
1. **샘플링**: 대용량 데이터는 샘플링 후 벡터화
2. **배치 처리**: 여러 텍스트를 한 번에 임베딩
3. **캐싱**: 동일한 텍스트는 캐시 활용

## 🔄 프로덕션 환경

### 외부 벡터 DB 사용

#### Weaviate 예시
```javascript
// Weaviate 클라이언트 설정
const weaviate = require('weaviate-ts-client');

const client = weaviate.client({
  scheme: 'http',
  host: 'localhost:8080',
});

// 벡터 저장
await client.data.creator()
  .withClassName('PreprocessedData')
  .withProperties({...})
  .withVector(embedding)
  .do();
```

#### Pinecone 예시
```javascript
const { Pinecone } = require('@pinecone-database/pinecone');

const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY
});

const index = pinecone.index('preprocessed-data');
await index.upsert([{
  id: 'row_1',
  values: embedding,
  metadata: {...}
}]);
```

## 📝 참고사항

- 벡터 DB는 전처리 단계에서 자동으로 준비됩니다
- 임베딩 모델은 첫 사용 시 자동으로 다운로드됩니다 (약 100MB)
- 벡터 검색은 실시간으로 수행됩니다
- LLM 호출 시 관련 컨텍스트가 자동으로 포함됩니다

---

**이제 전처리된 데이터를 벡터 DB에 저장하여 RAG 검색에 활용할 수 있습니다!** 🎉
