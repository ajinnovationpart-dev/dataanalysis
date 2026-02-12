# 🚀 시작하기

## 빠른 시작 (3단계)

### 1. 의존성 설치

```bash
cd E:\aj-agent-simple\data-analysis-agent-local
npm install
```

### 2. 환경 변수 설정

`.env` 파일 생성:

```bash
# .env 파일 생성
LLM_PROVIDER=ollama
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llama2
PORT=4000
```

### 3. LLM 설정

#### 옵션 A: Ollama (로컬 - 권장)

```bash
# Ollama 다운로드: https://ollama.ai
# 설치 후 실행
ollama serve

# 모델 다운로드
ollama pull llama2
```

#### 옵션 B: Hugging Face (API)

`.env` 파일:
```
LLM_PROVIDER=huggingface
HUGGINGFACE_API_KEY=your_api_key_here
```

### 4. 서버 실행

```bash
npm start
```

### 5. 브라우저에서 접근

```
http://localhost:4000
```

## ✅ 완료!

이제 Salesforce 없이 완전히 독립적으로 실행됩니다!

## 주요 기능

- ✅ 파일 업로드 (CSV, JSON)
- ✅ 6단계 자동 분석 파이프라인
- ✅ 실시간 진행률 표시
- ✅ 분석 결과 표시
- ✅ 파이프라인 코드 생성 및 다운로드

## 문제 해결

### Ollama 연결 실패
- Ollama가 실행 중인지 확인: `ollama list`
- URL 확인: `http://localhost:11434`

### 포트 충돌
- `.env`에서 `PORT=3001` 등으로 변경

---

**Salesforce 완전 독립형!** 🎉
