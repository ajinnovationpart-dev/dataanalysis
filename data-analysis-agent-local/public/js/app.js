/**
 * 프론트엔드 애플리케이션
 */

// 현재 호스트를 기반으로 API URL 동적 생성
const API_BASE = `${window.location.protocol}//${window.location.host}/api`;

let currentAnalysisId = null;
let pollInterval = null;

// DOM 요소
const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const messageInput = document.getElementById('messageInput');
const startBtn = document.getElementById('startAnalysisBtn');
const progressSection = document.getElementById('progressSection');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');
const stages = document.getElementById('stages');
const resultsSection = document.getElementById('resultsSection');
const resultsContent = document.getElementById('resultsContent');

// 파일 업로드
uploadArea.addEventListener('click', () => fileInput.click());
uploadArea.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadArea.style.background = '#f0f2ff';
});
uploadArea.addEventListener('dragleave', () => {
    uploadArea.style.background = '#f8f9ff';
});
uploadArea.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadArea.style.background = '#f8f9ff';
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFileSelect(files[0]);
    }
});

fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        handleFileSelect(e.target.files[0]);
    }
});

function handleFileSelect(file) {
    if (file.size > 10 * 1024 * 1024) {
        alert('파일 크기는 10MB를 초과할 수 없습니다.');
        return;
    }

    fileInfo.style.display = 'block';
    fileInfo.innerHTML = `
        <strong>선택된 파일:</strong> ${file.name}<br>
        <strong>크기:</strong> ${(file.size / 1024).toFixed(2)} KB
    `;

    startBtn.disabled = false;
}

// 분석 시작
startBtn.addEventListener('click', async () => {
    const file = fileInput.files[0];
    const message = messageInput.value.trim();

    if (!file && !message) {
        alert('파일을 업로드하거나 메시지를 입력하세요.');
        return;
    }

    startBtn.disabled = true;
    startBtn.textContent = '분석 중...';

    try {
        const formData = new FormData();
        if (file) {
            formData.append('file', file);
        }
        if (message) {
            formData.append('message', message);
        }

        const response = await fetch(`${API_BASE}/analyze`, {
            method: 'POST',
            body: formData
        });

        const data = await response.json();

        if (data.success) {
            currentAnalysisId = data.analysisId;
            showProgress();
            startPolling();
        } else {
            alert('분석 시작 실패: ' + (data.error || 'Unknown error'));
            startBtn.disabled = false;
            startBtn.textContent = '분석 시작';
        }
    } catch (error) {
        console.error('Error:', error);
        alert('오류 발생: ' + error.message);
        startBtn.disabled = false;
        startBtn.textContent = '분석 시작';
    }
});

// 진행률 표시
function showProgress() {
    progressSection.style.display = 'block';
    resultsSection.style.display = 'none';
    
    const stageNames = [
        '문서 파싱',
        '품질 진단',
        '전처리 전략',
        '전처리 실행',
        'EDA 분석',
        '모델 추천',
        '파이프라인 생성'
    ];

    stages.innerHTML = stageNames.map(name => 
        `<div class="stage-item" data-stage="${name}">${name}</div>`
    ).join('');
}

// 폴링 시작
function startPolling() {
    if (pollInterval) {
        clearInterval(pollInterval);
    }

    pollInterval = setInterval(async () => {
        try {
            const response = await fetch(`${API_BASE}/analysis/${currentAnalysisId}`);
            const status = await response.json();

            updateProgress(status);

            if (status.status === 'completed') {
                clearInterval(pollInterval);
                await showResults();
            } else if (status.status === 'failed') {
                clearInterval(pollInterval);
                alert('분석 실패: ' + (status.error || 'Unknown error'));
                startBtn.disabled = false;
                startBtn.textContent = '분석 시작';
            }
        } catch (error) {
            console.error('Polling error:', error);
        }
    }, 2000); // 2초마다 확인
}

// 진행률 업데이트
function updateProgress(status) {
    const progress = status.progress || { current: 0, total: 7 };
    const percentage = (progress.current / progress.total) * 100;

    progressFill.style.width = `${percentage}%`;
    progressText.textContent = `${Math.round(percentage)}%`;

    // 단계 업데이트
    const stageItems = stages.querySelectorAll('.stage-item');
    stageItems.forEach((item, index) => {
        if (index < progress.current) {
            item.classList.add('completed');
            item.classList.remove('active');
        } else if (index === progress.current - 1) {
            item.classList.add('active');
        } else {
            item.classList.remove('active', 'completed');
        }
    });
}

// 결과 표시
async function showResults() {
    try {
        const response = await fetch(`${API_BASE}/analysis/${currentAnalysisId}/result`, {
            mode: 'cors',
            credentials: 'omit'
        });
        const result = await response.json();

        resultsSection.style.display = 'block';
        progressSection.style.display = 'none';

        let html = '';

        if (result.qualityScore !== undefined) {
            html += `
                <div class="result-item">
                    <h3>품질 점수</h3>
                    <p style="font-size: 2em; color: #667eea; font-weight: bold;">${result.qualityScore.toFixed(1)}/100</p>
                </div>
            `;
        }

        if (result.qualityReport) {
            html += `
                <div class="result-item">
                    <h3>품질 진단 리포트</h3>
                    <pre>${JSON.stringify(result.qualityReport, null, 2)}</pre>
                </div>
            `;
        }

        if (result.preprocessingResults) {
            const preprocess = result.preprocessingResults;
            html += `
                <div class="result-item">
                    <h3>📊 전처리 결과</h3>
                    <div style="margin-bottom: 15px;">
                        <h4>전처리 전후 비교</h4>
                        <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
                            <tr style="background: #f0f0f0;">
                                <th style="padding: 8px; border: 1px solid #ddd;">항목</th>
                                <th style="padding: 8px; border: 1px solid #ddd;">전처리 전</th>
                                <th style="padding: 8px; border: 1px solid #ddd;">전처리 후</th>
                            </tr>
                            <tr>
                                <td style="padding: 8px; border: 1px solid #ddd;">행 수</td>
                                <td style="padding: 8px; border: 1px solid #ddd;">${preprocess.beforeStats?.rowCount || 'N/A'}</td>
                                <td style="padding: 8px; border: 1px solid #ddd;">${preprocess.afterStats?.rowCount || 'N/A'}</td>
                            </tr>
                            <tr>
                                <td style="padding: 8px; border: 1px solid #ddd;">열 수</td>
                                <td style="padding: 8px; border: 1px solid #ddd;">${preprocess.beforeStats?.columnCount || 'N/A'}</td>
                                <td style="padding: 8px; border: 1px solid #ddd;">${preprocess.afterStats?.columnCount || 'N/A'}</td>
                            </tr>
                        </table>
                    </div>
                    ${preprocess.preprocessingSteps && preprocess.preprocessingSteps.length > 0 ? `
                        <div style="margin-top: 15px;">
                            <h4>전처리 단계</h4>
                            <ul>
                                ${preprocess.preprocessingSteps.map(step => 
                                    `<li><strong>${step.step}. ${step.action}</strong>: ${step.details}</li>`
                                ).join('')}
                            </ul>
                        </div>
                    ` : ''}
                    ${preprocess.summary?.changes && preprocess.summary.changes.length > 0 ? `
                        <div style="margin-top: 15px;">
                            <h4>변경 사항</h4>
                            <ul>
                                ${preprocess.summary.changes.map(change => `<li>${change}</li>`).join('')}
                            </ul>
                        </div>
                    ` : ''}
                    ${preprocess.summary?.sampleData?.before ? `
                        <div style="margin-top: 15px;">
                            <h4>전처리 전 샘플 데이터</h4>
                            <pre style="max-height: 200px; overflow: auto;">${JSON.stringify(preprocess.summary.sampleData.before, null, 2)}</pre>
                        </div>
                    ` : ''}
                    ${preprocess.summary?.note ? `
                        <div style="margin-top: 15px; padding: 10px; background: #e3f2fd; border-left: 4px solid #2196f3; border-radius: 5px;">
                            <strong>ℹ️ ${preprocess.summary.note}</strong>
                            <p style="margin: 5px 0 0 0; font-size: 0.9em; color: #666;">
                                전처리는 전체 데이터에 대해 수행되었습니다. 아래는 표시용 샘플입니다.
                            </p>
                        </div>
                    ` : ''}
                    ${preprocess.summary?.sampleData?.before ? `
                        <div style="margin-top: 15px;">
                            <h4>전처리 전 샘플 데이터 (전체 ${preprocess.beforeStats?.rowCount || 'N/A'}개 행 중 5개 샘플)</h4>
                            <pre style="max-height: 200px; overflow: auto;">${JSON.stringify(preprocess.summary.sampleData.before, null, 2)}</pre>
                        </div>
                    ` : ''}
                    ${preprocess.summary?.sampleData?.after ? `
                        <div style="margin-top: 15px;">
                            <h4>전처리 후 샘플 데이터 (전체 ${preprocess.afterStats?.rowCount || 'N/A'}개 행 중 5개 샘플)</h4>
                            <pre style="max-height: 200px; overflow: auto;">${JSON.stringify(preprocess.summary.sampleData.after, null, 2)}</pre>
                        </div>
                    ` : ''}
                    ${preprocess.vectorDBData && preprocess.vectorDBData.ready ? `
                        <div style="margin-top: 15px; padding: 15px; background: #e8f5e9; border-radius: 8px; border-left: 4px solid #4caf50;">
                            <h4>✅ 벡터 DB 준비 완료</h4>
                            <p>전처리된 데이터가 벡터 DB에 저장되었습니다. RAG 검색에 사용할 수 있습니다.</p>
                            <p><strong>컬렉션:</strong> ${preprocess.vectorDBData.collectionName}</p>
                            <p><strong>벡터 수:</strong> ${preprocess.vectorDBData.vectorCount}</p>
                            <p><strong>차원:</strong> ${preprocess.vectorDBData.dimension}</p>
                            <div style="margin-top: 10px;">
                                <input type="text" id="ragQueryInput" placeholder="데이터에 대해 질문하세요..." 
                                    style="width: 70%; padding: 8px; border: 1px solid #ddd; border-radius: 4px;">
                                <button class="download-btn" onclick="performRAGQuery('${currentAnalysisId}')" 
                                    style="margin-left: 10px; background: #4caf50;">
                                    🔍 검색
                                </button>
                            </div>
                            <div id="ragResults" style="margin-top: 10px;"></div>
                        </div>
                    ` : ''}
                    <div style="margin-top: 20px;">
                        <h4>전처리 결과 다운로드</h4>
                        <button class="download-btn" onclick="downloadPreprocessedData('${currentAnalysisId}', 'csv')" style="margin-right: 10px;">
                            📥 CSV 다운로드
                        </button>
                        <button class="download-btn" onclick="downloadPreprocessedData('${currentAnalysisId}', 'json')">
                            📥 JSON 다운로드
                        </button>
                    </div>
                </div>
            `;
        }

        if (result.preprocessingStrategy) {
            html += `
                <div class="result-item">
                    <h3>전처리 전략</h3>
                    <pre>${JSON.stringify(result.preprocessingStrategy, null, 2)}</pre>
                </div>
            `;
        }

        if (result.modelRecommendations) {
            html += `
                <div class="result-item">
                    <h3>추천 모델</h3>
                    <pre>${JSON.stringify(result.modelRecommendations, null, 2)}</pre>
                </div>
            `;
        }

        if (result.pipelineCode) {
            html += `
                <div class="result-item">
                    <h3>생성된 파이프라인 코드</h3>
                    <pre>${result.pipelineCode}</pre>
                    <button class="download-btn" onclick="downloadCode('${result.pipelineCode.replace(/'/g, "\\'")}')">코드 다운로드</button>
                </div>
            `;
        }

        resultsContent.innerHTML = html;
        startBtn.disabled = false;
        startBtn.textContent = '분석 시작';

    } catch (error) {
        console.error('Error fetching results:', error);
        alert('결과를 가져오는 중 오류 발생: ' + error.message);
    }
}

// 코드 다운로드
function downloadCode(code) {
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pipeline.py';
    a.click();
    URL.revokeObjectURL(url);
}

// 전처리 결과 다운로드
async function downloadPreprocessedData(analysisId, format) {
    try {
        const response = await fetch(`${API_BASE}/analysis/${analysisId}/download?format=${format}`, {
            mode: 'cors',
            credentials: 'omit'
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || '다운로드 실패');
        }

        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        
        // 파일명 추출 (Content-Disposition 헤더에서)
        const contentDisposition = response.headers.get('Content-Disposition');
        let filename = `preprocessed_data_${analysisId}.${format}`;
        if (contentDisposition) {
            const filenameMatch = contentDisposition.match(/filename="(.+)"/);
            if (filenameMatch) {
                filename = filenameMatch[1];
            }
        }
        
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        
    } catch (error) {
        console.error('Download error:', error);
        alert('다운로드 실패: ' + error.message);
    }
}

// RAG 검색 수행
async function performRAGQuery(analysisId) {
    const queryInput = document.getElementById('ragQueryInput');
    const resultsDiv = document.getElementById('ragResults');
    const query = queryInput.value.trim();

    if (!query) {
        alert('질문을 입력하세요.');
        return;
    }

    resultsDiv.innerHTML = '<p>검색 중...</p>';

    try {
        const response = await fetch(`${API_BASE}/analysis/${analysisId}/rag-query`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ query: query, topK: 5 }),
            mode: 'cors',
            credentials: 'omit'
        });

        const result = await response.json();

        if (result.success) {
            let html = '<div style="background: white; padding: 15px; border-radius: 5px; margin-top: 10px;">';
            html += `<h4>답변</h4><p>${result.answer}</p>`;
            
            if (result.retrievalResults && result.retrievalResults.results.length > 0) {
                html += '<h4>참고된 데이터</h4><ul>';
                result.retrievalResults.results.forEach((r, i) => {
                    html += `<li><strong>${i + 1}.</strong> ${r.text} <span style="color: #666;">(유사도: ${(r.similarity * 100).toFixed(1)}%)</span></li>`;
                });
                html += '</ul>';
            }
            
            html += '</div>';
            resultsDiv.innerHTML = html;
        } else {
            throw new Error(result.error || '검색 실패');
        }
    } catch (error) {
        console.error('RAG query error:', error);
        resultsDiv.innerHTML = `<p style="color: red;">검색 실패: ${error.message}</p>`;
    }
}
