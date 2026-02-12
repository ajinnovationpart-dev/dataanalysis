/**
 * PDF 파서
 */
const pdf = require('pdf-parse');
const fs = require('fs');

class PDFParser {
  async parse(buffer) {
    try {
      const data = await pdf(buffer);
      
      // 텍스트 추출
      const text = data.text;
      const lines = text.split('\n').filter(line => line.trim());
      
      // 테이블 형태 데이터 추출 시도
      const tableData = this.extractTableData(lines);
      
      return {
        headers: tableData.headers || [],
        rows: tableData.rows || [],
        metadata: {
          pages: data.numpages,
          info: data.info,
          text: text.substring(0, 1000) // 처음 1000자만
        },
        fullText: text
      };
    } catch (error) {
      throw new Error(`PDF parsing failed: ${error.message}`);
    }
  }

  extractTableData(lines) {
    // 간단한 테이블 추출 로직
    // 실제로는 더 정교한 파싱이 필요할 수 있음
    const headers = [];
    const rows = [];
    
    // 첫 번째 줄을 헤더로 간주 (탭이나 여러 공백으로 구분)
    if (lines.length > 0) {
      const firstLine = lines[0];
      headers.push(...this.splitLine(firstLine));
    }
    
    // 나머지 줄을 데이터로
    for (let i = 1; i < Math.min(lines.length, 1000); i++) { // 최대 1000줄
      const row = this.splitLine(lines[i]);
      if (row.length > 0) {
        const rowObj = {};
        headers.forEach((header, index) => {
          rowObj[header || `column_${index}`] = row[index] || '';
        });
        rows.push(rowObj);
      }
    }
    
    return { headers, rows };
  }

  splitLine(line) {
    // 탭 또는 여러 공백으로 분리
    return line.split(/\t+| {2,}/).map(cell => cell.trim()).filter(cell => cell);
  }
}

module.exports = new PDFParser();
