# 데이터 분석 AI Agent - 로컬 버전

Salesforce 의존성 없이 로컬에서 독립 실행 가능한 데이터 분석 AI Agent입니다.

## 🚀 빠른 시작

### 1. 의존성 설치

```bash
npm install
```

### 2. 환경 변수 설정

```bash
# .env.example을 .env로 복사
cp .env.example .env

# .env 파일 편집
# LLM_PROVIDER=ollama 또는 huggingface
```

### 3. LLM 설정

#### 옵션 A: Ollama (로컬 LLM - 권장)

```bash
# Ollama 설치: https://ollama.ai
# Ollama 실행
ollama serve

# 모델 다운로드
ollama pull llama2
```

`.env` 파일:
```
LLM_PROVIDER=ollama
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llama2
```

#### 옵션 B: Hugging Face (API)

```bash
# API 키 발급: https://huggingface.co/settings/tokens
```

`.env` 파일:
```
LLM_PROVIDER=huggingface
HUGGINGFACE_API_KEY=your_api_key_here
```

### 4. 서버 실행

```bash
# 개발 모드 (자동 재시작)
npm run dev

# 또는 프로덕션 모드
npm start
```

### 5. 브라우저에서 접근

```
http://localhost:4000
```

## 📋 주요 기능

1. **문서 파싱** - CSV, JSON 파일 자동 파싱
2. **품질 진단** - 결측치, 이상치, 중복 데이터 분석
3. **전처리 전략** - 데이터 특성에 맞는 전처리 방법 제안
4. **EDA 분석** - 탐색적 데이터 분석 수행
5. **모델 추천** - 적합한 머신러닝 모델 추천
6. **파이프라인 생성** - 재현 가능한 Python 코드 생성

## 🔌 API 엔드포인트

### POST /api/analyze
분석 시작

**요청:**
```json
{
  "message": "이 CSV 파일을 분석해주세요",
  "options": {}
}
```

**파일 업로드:**
```
POST /api/analyze
Content-Type: multipart/form-data
file: [파일]
message: "분석 요청"
```

**응답:**
```json
{
  "success": true,
  "analysisId": "analysis_1234567890_abc123",
  "message": "Analysis started",
  "status": "processing"
}
```

### GET /api/analysis/:analysisId
분석 상태 조회

**응답:**
```json
{
  "analysisId": "analysis_1234567890_abc123",
  "status": "processing",
  "currentStage": "QUALITY_ASSESSMENT",
  "progress": {
    "current": 2,
    "total": 6
  }
}
```

### GET /api/analysis/:analysisId/result
분석 결과 조회

**응답:**
```json
{
  "analysisId": "analysis_1234567890_abc123",
  "status": "completed",
  "qualityScore": 85.5,
  "documentType": "CSV",
  "rowCount": 1000,
  "columnCount": 10,
  "qualityReport": {...},
  "preprocessingStrategy": {...},
  "edaResults": {...},
  "modelRecommendations": [...],
  "pipelineCode": "# Python code..."
}
```

## 📁 프로젝트 구조

```
data-analysis-agent-local/
├── server.js                 # Express 서버
├── src/
│   ├── orchestrators/       # 분석 오케스트레이터
│   ├── actions/             # 분석 액션들
│   ├── adapters/            # LLM 어댑터
│   ├── parsers/             # 파일 파서
│   └── utils/               # 유틸리티
├── public/                  # 프론트엔드 파일
│   ├── index.html
│   ├── css/
│   └── js/
├── uploads/                 # 업로드된 파일 (임시)
└── package.json
```

## 🛠️ 개발

```bash
# 개발 모드 (nodemon)
npm run dev

# 테스트
npm test
```

## 📝 참고사항

- 파일은 최대 10MB까지 업로드 가능
- 분석은 비동기로 실행되며, 상태를 주기적으로 확인해야 함
- Ollama는 로컬에서 실행되어야 함
- Hugging Face는 인터넷 연결 필요

---

**Salesforce 없이 완전히 독립적으로 실행 가능합니다!** 🎉
