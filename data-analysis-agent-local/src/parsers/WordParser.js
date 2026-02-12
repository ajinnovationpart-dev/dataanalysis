/**
 * Word 문서 파서 (DOCX)
 */
const mammoth = require('mammoth');

class WordParser {
  async parse(buffer) {
    try {
      // 텍스트 추출
      const result = await mammoth.extractRawText({ buffer });
      const text = result.value;
      
      // 테이블 추출 시도
      const htmlResult = await mammoth.convertToHtml({ buffer });
      const tables = this.extractTablesFromHtml(htmlResult.value);
      
      const lines = text.split('\n').filter(line => line.trim());
      
      // 테이블 데이터가 있으면 사용, 없으면 텍스트를 행으로 변환
      let headers = [];
      let rows = [];
      
      if (tables.length > 0) {
        // 첫 번째 테이블 사용
        const table = tables[0];
        headers = table.headers || [];
        rows = table.rows || [];
      } else {
        // 텍스트를 행으로 변환
        headers = ['Content'];
        rows = lines.map(line => ({ Content: line }));
      }
      
      return {
        headers,
        rows,
        metadata: {
          textLength: text.length,
          lineCount: lines.length,
          tableCount: tables.length
        },
        fullText: text
      };
    } catch (error) {
      throw new Error(`Word parsing failed: ${error.message}`);
    }
  }

  extractTablesFromHtml(html) {
    // HTML에서 테이블 추출 (간단한 구현)
    const tables = [];
    const tableRegex = /<table[^>]*>([\s\S]*?)<\/table>/gi;
    let match;
    
    while ((match = tableRegex.exec(html)) !== null) {
      const tableHtml = match[1];
      const table = this.parseTableHtml(tableHtml);
      if (table.headers.length > 0 || table.rows.length > 0) {
        tables.push(table);
      }
    }
    
    return tables;
  }

  parseTableHtml(tableHtml) {
    const headers = [];
    const rows = [];
    
    // <tr> 태그 찾기
    const trRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
    let trMatch;
    let isFirstRow = true;
    
    while ((trMatch = trRegex.exec(tableHtml)) !== null) {
      const rowHtml = trMatch[1];
      const cells = this.extractCells(rowHtml);
      
      if (isFirstRow) {
        headers.push(...cells);
        isFirstRow = false;
      } else {
        const rowObj = {};
        headers.forEach((header, index) => {
          rowObj[header || `Column_${index}`] = cells[index] || '';
        });
        rows.push(rowObj);
      }
    }
    
    return { headers, rows };
  }

  extractCells(rowHtml) {
    const cells = [];
    const tdRegex = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
    let tdMatch;
    
    while ((tdMatch = tdRegex.exec(rowHtml)) !== null) {
      let cellText = tdMatch[1];
      // HTML 태그 제거
      cellText = cellText.replace(/<[^>]+>/g, '').trim();
      cells.push(cellText);
    }
    
    return cells;
  }
}

module.exports = new WordParser();
