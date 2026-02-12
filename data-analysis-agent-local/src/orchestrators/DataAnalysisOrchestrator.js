/**
 * 데이터 분석 오케스트레이터
 * 6단계 분석 파이프라인 관리
 */

const ActionParseDataDocument = require('../actions/ActionParseDataDocument');
const ActionAssessDataQuality = require('../actions/ActionAssessDataQuality');
const ActionSuggestPreprocessing = require('../actions/ActionSuggestPreprocessing');
const ActionPerformPreprocessing = require('../actions/ActionPerformPreprocessing');
const ActionPerformEDA = require('../actions/ActionPerformEDA');
const ActionRecommendModels = require('../actions/ActionRecommendModels');
const ActionGeneratePipeline = require('../actions/ActionGeneratePipeline');

class DataAnalysisOrchestrator {
  constructor(config) {
    this.llmAdapter = config.llmAdapter;
    this.analyses = new Map(); // 분석 상태 저장
  }

  /**
   * 분석 시작
   */
  async startAnalysis(payload) {
    const { analysisId, userMessage, fileContent, fileName, fileType, options } = payload;

    // 분석 상태 초기화
    const analysis = {
      analysisId,
      status: 'processing',
      currentStage: 'DOCUMENT_PARSING',
      progress: { current: 0, total: 7 },
      results: {},
      error: null,
      startTime: new Date(),
      stages: [
        { name: 'DOCUMENT_PARSING', status: 'pending', result: null },
        { name: 'QUALITY_ASSESSMENT', status: 'pending', result: null },
        { name: 'PREPROCESSING_STRATEGY', status: 'pending', result: null },
        { name: 'PREPROCESSING_EXECUTION', status: 'pending', result: null },
        { name: 'EDA_ANALYSIS', status: 'pending', result: null },
        { name: 'MODEL_RECOMMENDATION', status: 'pending', result: null },
        { name: 'PIPELINE_GENERATION', status: 'pending', result: null }
      ]
    };

    this.analyses.set(analysisId, analysis);

    // 비동기로 분석 실행
    this.executeAnalysis(analysisId, payload).catch(error => {
      console.error(`Analysis ${analysisId} failed:`, error);
      const analysis = this.analyses.get(analysisId);
      if (analysis) {
        analysis.status = 'failed';
        analysis.error = error.message;
      }
    });

    return analysis;
  }

  /**
   * 분석 실행 (6단계)
   */
  async executeAnalysis(analysisId, payload) {
    const analysis = this.analyses.get(analysisId);
    if (!analysis) {
      throw new Error(`Analysis ${analysisId} not found`);
    }

    try {
      let previousResult = null;

      // 1. 문서 파싱
      analysis.currentStage = 'DOCUMENT_PARSING';
      analysis.progress.current = 1;
      analysis.stages[0].status = 'processing';
      const parseResult = await this.executeStage('DOCUMENT_PARSING', {
        fileContent: payload.fileContent,
        fileBuffer: payload.fileBuffer, // 바이너리 파일용
        fileName: payload.fileName,
        fileType: payload.fileType
      });
      analysis.stages[0].status = 'completed';
      analysis.stages[0].result = parseResult;
      analysis.results.documentParsing = parseResult;
      previousResult = parseResult;

      // 2. 품질 진단
      analysis.currentStage = 'QUALITY_ASSESSMENT';
      analysis.progress.current = 2;
      analysis.stages[1].status = 'processing';
      const qualityResult = await this.executeStage('QUALITY_ASSESSMENT', {
        documentContent: parseResult.data, // 실제 데이터는 data 속성에 있음
        dataType: payload.fileType,
        schema: parseResult.schema
      });
      analysis.stages[1].status = 'completed';
      analysis.stages[1].result = qualityResult;
      analysis.results.qualityAssessment = qualityResult;
      previousResult = qualityResult;

      // 3. 전처리 전략
      analysis.currentStage = 'PREPROCESSING_STRATEGY';
      analysis.progress.current = 3;
      analysis.stages[2].status = 'processing';
      const preprocessingStrategy = await this.executeStage('PREPROCESSING_STRATEGY', {
        qualityReport: qualityResult,
        documentData: parseResult
      });
      analysis.stages[2].status = 'completed';
      analysis.stages[2].result = preprocessingStrategy;
      analysis.results.preprocessingStrategy = preprocessingStrategy;
      previousResult = preprocessingStrategy;

      // 3-1. 전처리 실행 (실제 전처리 수행)
      analysis.currentStage = 'PREPROCESSING_EXECUTION';
      analysis.progress.current = 4;
      analysis.stages[3].status = 'processing';
      const preprocessingResult = await this.executeStage('PREPROCESSING_EXECUTION', {
        documentData: JSON.parse(JSON.stringify(parseResult.data)), // 깊은 복사
        preprocessingStrategy: preprocessingStrategy,
        qualityReport: qualityResult,
        prepareForVectorDB: true // 벡터 DB 준비 활성화
      });
      analysis.stages[3].status = 'completed';
      analysis.stages[3].result = preprocessingResult;
      analysis.results.preprocessingExecution = preprocessingResult;
      previousResult = preprocessingResult;

      // 4. EDA 분석 (전처리된 데이터 사용)
      analysis.currentStage = 'EDA_ANALYSIS';
      analysis.progress.current = 5;
      analysis.stages[4].status = 'processing';
      const edaData = preprocessingResult?.processedData || parseResult.data;
      const edaResult = await this.executeStage('EDA_ANALYSIS', {
        dataContent: edaData, // 전처리된 데이터 사용
        schema: parseResult.schema,
        qualityReport: qualityResult,
        preprocessingResults: preprocessingResult
      });
      analysis.stages[4].status = 'completed';
      analysis.stages[4].result = edaResult;
      analysis.results.edaAnalysis = edaResult;
      previousResult = edaResult;

      // 5. 모델 추천
      analysis.currentStage = 'MODEL_RECOMMENDATION';
      analysis.progress.current = 6;
      analysis.stages[5].status = 'processing';
      const modelResult = await this.executeStage('MODEL_RECOMMENDATION', {
        edaResults: edaResult,
        qualityReport: qualityResult,
        schema: parseResult.schema
      });
      analysis.stages[5].status = 'completed';
      analysis.stages[5].result = modelResult;
      analysis.results.modelRecommendation = modelResult;
      previousResult = modelResult;

      // 6. 파이프라인 생성
      analysis.currentStage = 'PIPELINE_GENERATION';
      analysis.progress.current = 7;
      analysis.stages[6].status = 'processing';
      const pipelineResult = await this.executeStage('PIPELINE_GENERATION', {
        preprocessingStrategy: preprocessingResult,
        edaResults: edaResult,
        modelRecommendations: modelResult,
        schema: parseResult.schema
      });
      analysis.stages[6].status = 'completed';
      analysis.stages[6].result = pipelineResult;
      analysis.results.pipelineGeneration = pipelineResult;

      // 완료
      analysis.status = 'completed';
      analysis.endTime = new Date();
      analysis.processingTime = (analysis.endTime - analysis.startTime) / 1000;

    } catch (error) {
      analysis.status = 'failed';
      analysis.error = error.message;
      analysis.endTime = new Date();
      throw error;
    }
  }

  /**
   * 단계 실행
   */
  async executeStage(stageName, params) {
    let action;
    let prompt;

    switch (stageName) {
      case 'DOCUMENT_PARSING':
        action = new ActionParseDataDocument();
        break;
      case 'QUALITY_ASSESSMENT':
        action = new ActionAssessDataQuality({ llmAdapter: this.llmAdapter });
        break;
      case 'PREPROCESSING_STRATEGY':
        action = new ActionSuggestPreprocessing({ llmAdapter: this.llmAdapter });
        break;
      case 'PREPROCESSING_EXECUTION':
        action = new ActionPerformPreprocessing({ llmAdapter: this.llmAdapter });
        break;
      case 'EDA_ANALYSIS':
        action = new ActionPerformEDA({ llmAdapter: this.llmAdapter });
        break;
      case 'MODEL_RECOMMENDATION':
        action = new ActionRecommendModels({ llmAdapter: this.llmAdapter });
        break;
      case 'PIPELINE_GENERATION':
        action = new ActionGeneratePipeline({ llmAdapter: this.llmAdapter });
        break;
      default:
        throw new Error(`Unknown stage: ${stageName}`);
    }

    return await action.execute(params);
  }

  /**
   * 분석 상태 조회
   */
  getAnalysisStatus(analysisId) {
    return this.analyses.get(analysisId) || null;
  }

  /**
   * 분석 결과 조회
   */
  getAnalysisResult(analysisId) {
    const analysis = this.analyses.get(analysisId);
    if (!analysis) {
      return null;
    }

    return {
      analysisId: analysis.analysisId,
      status: analysis.status,
      qualityScore: analysis.results.qualityAssessment?.overallScore,
      documentType: analysis.results.documentParsing?.documentType,
      rowCount: analysis.results.documentParsing?.rowCount,
      columnCount: analysis.results.documentParsing?.columnCount,
      qualityReport: analysis.results.qualityAssessment,
      preprocessingStrategy: analysis.results.preprocessingStrategy,
      preprocessingResults: analysis.results.preprocessingExecution, // 전처리 실행 결과
      vectorDBData: analysis.results.preprocessingExecution?.vectorDBData, // 벡터 DB 데이터
      edaResults: analysis.results.edaAnalysis,
      modelRecommendations: analysis.results.modelRecommendation,
      pipelineCode: analysis.results.pipelineGeneration?.pipelineCode,
      processingTime: analysis.processingTime,
      error: analysis.error
    };
  }
}

module.exports = DataAnalysisOrchestrator;
