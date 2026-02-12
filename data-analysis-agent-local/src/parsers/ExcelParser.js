/**
 * Excel 파서 (XLSX, XLS)
 */
const XLSX = require('xlsx');

class ExcelParser {
  parse(buffer) {
    try {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      
      // 첫 번째 시트 사용
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      
      // JSON으로 변환
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { 
        header: 1, // 첫 번째 행을 헤더로 사용
        defval: '' // 빈 셀은 빈 문자열로
      });
      
      if (jsonData.length === 0) {
        throw new Error('Excel file is empty');
      }
      
      // 첫 번째 행을 헤더로
      const headers = jsonData[0].map((h, i) => h || `Column_${i + 1}`);
      
      // 나머지를 데이터 행으로
      const rows = [];
      for (let i = 1; i < jsonData.length; i++) {
        const row = {};
        headers.forEach((header, index) => {
          row[header] = jsonData[i][index] !== undefined ? jsonData[i][index] : null;
        });
        rows.push(row);
      }
      
      return {
        headers,
        rows,
        metadata: {
          sheetName: firstSheetName,
          totalSheets: workbook.SheetNames.length,
          sheetNames: workbook.SheetNames
        }
      };
    } catch (error) {
      throw new Error(`Excel parsing failed: ${error.message}`);
    }
  }
}

module.exports = new ExcelParser();
