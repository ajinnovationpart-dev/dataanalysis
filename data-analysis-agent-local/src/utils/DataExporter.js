/**
 * 데이터 내보내기 유틸리티
 * CSV, JSON 형식으로 데이터 변환
 */

class DataExporter {
  /**
   * 데이터를 CSV 형식으로 변환
   */
  static toCSV(data) {
    if (!data || !data.headers || !data.rows) {
      throw new Error('Invalid data format');
    }

    const { headers, rows } = data;
    
    // CSV 헤더
    const csvLines = [headers.map(h => this.escapeCSV(h)).join(',')];
    
    // CSV 데이터 행
    rows.forEach(row => {
      const values = headers.map(header => {
        const value = row[header];
        return this.escapeCSV(value !== null && value !== undefined ? String(value) : '');
      });
      csvLines.push(values.join(','));
    });
    
    return csvLines.join('\n');
  }

  /**
   * 데이터를 JSON 형식으로 변환
   */
  static toJSON(data) {
    if (!data || !data.headers || !data.rows) {
      throw new Error('Invalid data format');
    }

    return JSON.stringify(data.rows, null, 2);
  }

  /**
   * CSV 값 이스케이프
   */
  static escapeCSV(value) {
    if (value === null || value === undefined) {
      return '';
    }
    
    const stringValue = String(value);
    
    // 쉼표, 따옴표, 줄바꿈이 있으면 따옴표로 감싸고 내부 따옴표는 이중화
    if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
      return `"${stringValue.replace(/"/g, '""')}"`;
    }
    
    return stringValue;
  }

  /**
   * Excel 형식으로 변환 (간단한 CSV 형식)
   */
  static toExcel(data) {
    // Excel은 CSV 형식과 유사하므로 CSV로 변환
    return this.toCSV(data);
  }
}

module.exports = DataExporter;
