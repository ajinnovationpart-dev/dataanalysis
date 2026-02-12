/**
 * 데이터 분석 AI Agent - 로컬 서버
 * Salesforce 의존성 없이 독립 실행 가능
 */

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const DataAnalysisOrchestrator = require('./src/orchestrators/DataAnalysisOrchestrator');
const OllamaAdapter = require('./src/adapters/OllamaAdapter');
const HuggingFaceAdapter = require('./src/adapters/HuggingFaceAdapter');
const VectorDBService = require('./src/utils/VectorDBService');
const RAGService = require('./src/utils/RAGService');

const app = express();
const PORT = process.env.PORT || 4000;

// 미들웨어
app.use(cors({
  origin: '*', // 모든 origin 허용 (프로덕션에서는 특정 도메인으로 제한)
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 루트 경로 - index.html 제공
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 파일 업로드 설정
const upload = multer({
  dest: 'uploads/',
  limits: {
    fileSize: 50 * 1024 * 1024 // 50MB (이미지, PDF 등 대용량 파일 지원)
  },
  fileFilter: (req, file, cb) => {
    // 모든 파일 타입 허용
    cb(null, true);
  }
});

// LLM 어댑터 초기화
const ollamaAdapter = new OllamaAdapter({
  baseUrl: process.env.OLLAMA_URL || 'http://localhost:11434'
});

const huggingFaceAdapter = new HuggingFaceAdapter({
  apiKey: process.env.HUGGINGFACE_API_KEY,
  baseUrl: 'https://api-inference.huggingface.co'
});

// 오케스트레이터 초기화
const orchestrator = new DataAnalysisOrchestrator({
  llmAdapter: process.env.LLM_PROVIDER === 'huggingface' ? huggingFaceAdapter : ollamaAdapter
});

// API 라우트

// 건강 상태 확인
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Data Analysis Agent is running' });
});

// 분석 시작
app.post('/api/analyze', upload.single('file'), async (req, res) => {
  try {
    const { message, options } = req.body;
    const file = req.file;

    if (!message && !file) {
      return res.status(400).json({ error: 'Message or file is required' });
    }

    // 파일이 있으면 읽기
    let fileContent = null;
    let fileBuffer = null;
    let fileName = null;
    let fileType = null;

    if (file) {
      fileName = file.originalname;
      fileType = path.extname(fileName).toLowerCase().substring(1);
      
      // 파일 타입에 따라 텍스트 또는 바이너리로 읽기
      const binaryTypes = ['pdf', 'xlsx', 'xls', 'docx', 'doc', 
                          'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'];
      
      if (binaryTypes.includes(fileType)) {
        // 바이너리 파일
        fileBuffer = fs.readFileSync(file.path);
        fileContent = fileBuffer.toString('base64');
      } else {
        // 텍스트 파일
        fileContent = fs.readFileSync(file.path, 'utf8');
      }
      
      // 업로드 파일 삭제
      fs.unlinkSync(file.path);
    }

    // 분석 시작
    const analysisId = `analysis_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const payload = {
      analysisId,
      userMessage: message || `이 ${fileName} 파일을 분석해주세요`,
      fileContent,
      fileBuffer, // 바이너리 파일용
      fileName,
      fileType,
      options: options || {}
    };

    // 비동기로 분석 시작
    orchestrator.startAnalysis(payload)
      .then(result => {
        console.log(`Analysis ${analysisId} completed`);
      })
      .catch(error => {
        console.error(`Analysis ${analysisId} failed:`, error);
      });

    res.json({
      success: true,
      analysisId,
      message: 'Analysis started',
      status: 'processing'
    });

  } catch (error) {
    console.error('Error starting analysis:', error);
    res.status(500).json({ 
      error: 'Failed to start analysis', 
      message: error.message 
    });
  }
});

// 분석 상태 조회
app.get('/api/analysis/:analysisId', async (req, res) => {
  try {
    const { analysisId } = req.params;
    const status = await orchestrator.getAnalysisStatus(analysisId);
    
    if (!status) {
      return res.status(404).json({ error: 'Analysis not found' });
    }

    res.json(status);
  } catch (error) {
    console.error('Error getting analysis status:', error);
    res.status(500).json({ 
      error: 'Failed to get analysis status', 
      message: error.message 
    });
  }
});

// 분석 결과 조회
app.get('/api/analysis/:analysisId/result', async (req, res) => {
  try {
    const { analysisId } = req.params;
    const result = await orchestrator.getAnalysisResult(analysisId);
    
    if (!result) {
      return res.status(404).json({ error: 'Analysis result not found' });
    }

    res.json(result);
  } catch (error) {
    console.error('Error getting analysis result:', error);
    res.status(500).json({ 
      error: 'Failed to get analysis result', 
      message: error.message 
    });
  }
});

// RAG 검색 (벡터 DB에서 관련 데이터 검색)
app.post('/api/analysis/:analysisId/search', async (req, res) => {
  try {
    const { analysisId } = req.params;
    const { query, topK = 5 } = req.body;

    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }

    const result = await orchestrator.getAnalysisResult(analysisId);
    
    if (!result) {
      return res.status(404).json({ error: 'Analysis result not found' });
    }

    const vectorDBData = result.vectorDBData;
    if (!vectorDBData || !vectorDBData.collectionName) {
      return res.status(404).json({ error: 'Vector DB data not found. Preprocessing may not have prepared vector data.' });
    }

    // RAG 검색 수행
    const searchResults = await RAGService.retrieve(vectorDBData.collectionName, query, topK);

    res.json({
      success: true,
      query: query,
      results: searchResults.results,
      count: searchResults.count
    });

  } catch (error) {
    console.error('Error performing RAG search:', error);
    res.status(500).json({ 
      error: 'Failed to perform RAG search', 
      message: error.message 
    });
  }
});

// RAG를 사용한 LLM 질의응답
app.post('/api/analysis/:analysisId/rag-query', async (req, res) => {
  try {
    const { analysisId } = req.params;
    const { query, topK = 5 } = req.body;

    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }

    const result = await orchestrator.getAnalysisResult(analysisId);
    
    if (!result) {
      return res.status(404).json({ error: 'Analysis result not found' });
    }

    const vectorDBData = result.vectorDBData;
    if (!vectorDBData || !vectorDBData.collectionName) {
      return res.status(404).json({ error: 'Vector DB data not found' });
    }

    // LLM 어댑터 가져오기
    const llmAdapter = process.env.LLM_PROVIDER === 'huggingface' ? huggingFaceAdapter : ollamaAdapter;

    // RAG를 사용한 LLM 호출
    const ragResult = await RAGService.callLLMWithRAG(
      llmAdapter,
      query,
      vectorDBData.collectionName,
      { topK, timeout: 600000 }
    );

    res.json({
      success: true,
      query: query,
      answer: ragResult.response.content,
      context: ragResult.context,
      retrievalResults: ragResult.retrievalResults
    });

  } catch (error) {
    console.error('Error performing RAG query:', error);
    res.status(500).json({ 
      error: 'Failed to perform RAG query', 
      message: error.message 
    });
  }
});

// 전처리 결과 다운로드
app.get('/api/analysis/:analysisId/download', async (req, res) => {
  try {
    const { analysisId } = req.params;
    const { format = 'csv' } = req.query;
    
    const result = await orchestrator.getAnalysisResult(analysisId);
    
    if (!result) {
      return res.status(404).json({ error: 'Analysis result not found' });
    }

    const preprocessingResults = result.preprocessingResults;
    if (!preprocessingResults || !preprocessingResults.processedData) {
      return res.status(404).json({ error: 'Preprocessing results not found' });
    }

    const DataExporter = require('./src/utils/DataExporter');
    const processedData = preprocessingResults.processedData;

    let content;
    let contentType;
    let filename;

    switch (format.toLowerCase()) {
      case 'csv':
        content = DataExporter.toCSV(processedData);
        contentType = 'text/csv';
        filename = `preprocessed_data_${analysisId}.csv`;
        break;
      case 'json':
        content = DataExporter.toJSON(processedData);
        contentType = 'application/json';
        filename = `preprocessed_data_${analysisId}.json`;
        break;
      default:
        return res.status(400).json({ error: 'Invalid format. Use csv or json' });
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(content);

  } catch (error) {
    console.error('Error downloading preprocessing results:', error);
    res.status(500).json({ 
      error: 'Failed to download preprocessing results', 
      message: error.message 
    });
  }
});

// 서버 시작 - 모든 네트워크 인터페이스에서 리스닝
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Data Analysis Agent Server running on http://0.0.0.0:${PORT}`);
  console.log(`📊 Frontend: http://localhost:${PORT} or http://[your-ip]:${PORT}`);
  console.log(`🔧 LLM Provider: ${process.env.LLM_PROVIDER || 'ollama'}`);
  console.log(`🌐 Accessible from network: http://[your-ip]:${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  process.exit(0);
});
