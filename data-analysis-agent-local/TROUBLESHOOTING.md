# 문제 해결 가이드

## 404 에러 해결

### 1. 서버가 실행 중인지 확인

```bash
# 서버 실행 확인
npm start

# 또는 개발 모드
npm run dev
```

서버가 정상적으로 실행되면 다음과 같은 메시지가 표시됩니다:
```
🚀 Data Analysis Agent Server running on http://localhost:4000
📊 Frontend: http://localhost:4000
```

### 2. 브라우저에서 접근

```
http://localhost:4000
```

### 3. 파일 경로 확인

다음 파일들이 존재하는지 확인하세요:

```
data-analysis-agent-local/
├── public/
│   ├── index.html
│   ├── css/
│   │   └── style.css
│   └── js/
│       └── app.js
└── server.js
```

### 4. 포트 충돌 확인

다른 프로그램이 4000 포트를 사용 중일 수 있습니다:

```bash
# Windows에서 포트 사용 확인
netstat -ano | findstr :4000

# 사용 중인 프로세스 종료
taskkill /PID [프로세스ID] /F
```

### 5. 브라우저 캐시 클리어

브라우저의 캐시를 클리어하거나 시크릿 모드로 접근해보세요.

### 6. 콘솔 에러 확인

브라우저 개발자 도구(F12)를 열고 Console 탭에서 에러 메시지를 확인하세요.

## 일반적인 문제

### 문제: "Cannot find module"
**해결:**
```bash
npm install
```

### 문제: "EADDRINUSE: address already in use"
**해결:**
- 다른 터미널에서 서버가 실행 중인지 확인
- 포트를 변경: `.env` 파일에서 `PORT=4001` 등으로 변경

### 문제: "Ollama connection failed"
**해결:**
- Ollama가 실행 중인지 확인: `ollama list`
- `.env` 파일에서 `OLLAMA_URL` 확인

### 문제: 정적 파일이 로드되지 않음
**해결:**
- `public` 폴더가 프로젝트 루트에 있는지 확인
- 서버를 재시작

---

**여전히 문제가 있으면 서버 콘솔 로그를 확인하세요!**
