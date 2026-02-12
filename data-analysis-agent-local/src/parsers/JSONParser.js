/**
 * JSON 파서
 */
class JSONParser {
  parse(content) {
    try {
      const data = JSON.parse(content);
      
      // 배열인 경우
      if (Array.isArray(data)) {
        if (data.length === 0) {
          throw new Error('Empty JSON array');
        }

        // 첫 번째 객체에서 헤더 추출
        const headers = Object.keys(data[0]);
        const rows = data.map(item => {
          const row = {};
          headers.forEach(header => {
            row[header] = item[header] !== undefined ? item[header] : null;
          });
          return row;
        });

        return { headers, rows };
      }
      
      // 객체인 경우
      if (typeof data === 'object') {
        const headers = Object.keys(data);
        const rows = [data];
        return { headers, rows };
      }

      throw new Error('Invalid JSON structure');

    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error('Invalid JSON format');
      }
      throw error;
    }
  }
}

module.exports = new JSONParser();
