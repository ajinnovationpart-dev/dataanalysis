/**
 * CSV 파서
 */
class CSVParser {
  parse(content) {
    const lines = content.split('\n').filter(line => line.trim());
    if (lines.length === 0) {
      throw new Error('Empty CSV file');
    }

    // 헤더 추출
    const headers = this.parseLine(lines[0]);
    
    // 데이터 행 파싱
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const values = this.parseLine(lines[i]);
      if (values.length === 0) continue;
      
      const row = {};
      headers.forEach((header, index) => {
        row[header] = values[index] || null;
      });
      rows.push(row);
    }

    return {
      headers,
      rows
    };
  }

  parseLine(line) {
    const values = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        values.push(this.cleanValue(current));
        current = '';
      } else {
        current += char;
      }
    }
    
    values.push(this.cleanValue(current));
    return values;
  }

  cleanValue(value) {
    return value.trim().replace(/^"|"$/g, '');
  }
}

module.exports = new CSVParser();
