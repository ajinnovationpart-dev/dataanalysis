/**
 * 문서 파싱 액션
 * CSV, JSON, PDF, Excel, Word, 이미지 파일 지원
 */
const csvParser = require('../parsers/CSVParser');
const jsonParser = require('../parsers/JSONParser');
const pdfParser = require('../parsers/PDFParser');
const excelParser = require('../parsers/ExcelParser');
const wordParser = require('../parsers/WordParser');
const imageParser = require('../parsers/ImageParser');

class ActionParseDataDocument {
  async execute(params) {
    const { fileContent, fileName, fileType, fileBuffer } = params;

    if (!fileContent && !fileBuffer) {
      throw new Error('File content or buffer is required');
    }

    const detectedType = fileType || this.detectFileType(fileName);

    let parsedData;

    switch (detectedType.toUpperCase()) {
      case 'CSV':
      case 'TSV':
        parsedData = await csvParser.parse(fileContent);
        break;
      case 'JSON':
        parsedData = await jsonParser.parse(fileContent);
        break;
      case 'PDF':
        // PDF는 Buffer 필요
        const pdfBuffer = fileBuffer || Buffer.from(fileContent, 'base64');
        parsedData = await pdfParser.parse(pdfBuffer);
        break;
      case 'EXCEL':
      case 'XLSX':
      case 'XLS':
        // Excel은 Buffer 필요
        const excelBuffer = fileBuffer || Buffer.from(fileContent, 'base64');
        parsedData = excelParser.parse(excelBuffer);
        break;
      case 'WORD':
      case 'DOCX':
      case 'DOC':
        // Word는 Buffer 필요
        const wordBuffer = fileBuffer || Buffer.from(fileContent, 'base64');
        parsedData = await wordParser.parse(wordBuffer);
        break;
      case 'IMAGE':
      case 'JPG':
      case 'JPEG':
      case 'PNG':
      case 'GIF':
      case 'BMP':
      case 'WEBP':
        // 이미지는 Buffer 필요
        const imageBuffer = fileBuffer || Buffer.from(fileContent, 'base64');
        parsedData = await imageParser.parse(imageBuffer);
        break;
      default:
        throw new Error(`Unsupported file type: ${detectedType}`);
    }

    return {
      documentType: detectedType,
      rowCount: parsedData.rows.length,
      columnCount: parsedData.headers.length,
      headers: parsedData.headers,
      schema: this.extractSchema(parsedData),
      sampleRows: parsedData.rows.slice(0, 5), // 처음 5개 행만
      data: parsedData
    };
  }

  detectFileType(fileName) {
    if (!fileName) return 'CSV';
    
    const ext = fileName.split('.').pop().toLowerCase();
    const typeMap = {
      // 텍스트 파일
      'csv': 'CSV',
      'tsv': 'TSV',
      'json': 'JSON',
      'txt': 'CSV',
      // 문서 파일
      'pdf': 'PDF',
      'xlsx': 'EXCEL',
      'xls': 'EXCEL',
      'docx': 'WORD',
      'doc': 'WORD',
      // 이미지 파일
      'jpg': 'IMAGE',
      'jpeg': 'IMAGE',
      'png': 'IMAGE',
      'gif': 'IMAGE',
      'bmp': 'IMAGE',
      'webp': 'IMAGE',
      'svg': 'IMAGE'
    };
    
    return typeMap[ext] || 'CSV';
  }

  extractSchema(parsedData) {
    const schema = {};
    const { headers, rows } = parsedData;

    headers.forEach(header => {
      const values = rows.map(row => row[header]).filter(v => v !== null && v !== undefined);
      
      if (values.length === 0) {
        schema[header] = { type: 'unknown', nullable: true };
        return;
      }

      // 타입 추론
      const sample = values.slice(0, 100);
      const types = sample.map(v => this.inferType(v));
      const mostCommonType = this.getMostCommon(types);

      schema[header] = {
        type: mostCommonType,
        nullable: values.some(v => v === null || v === ''),
        sampleValues: sample.slice(0, 3)
      };
    });

    return schema;
  }

  inferType(value) {
    if (value === null || value === '') return 'null';
    if (typeof value === 'number') return 'number';
    if (typeof value === 'boolean') return 'boolean';
    if (!isNaN(value) && !isNaN(parseFloat(value))) return 'number';
    if (Date.parse(value)) return 'date';
    return 'string';
  }

  getMostCommon(arr) {
    const counts = {};
    arr.forEach(item => {
      counts[item] = (counts[item] || 0) + 1;
    });
    return Object.keys(counts).reduce((a, b) => counts[a] > counts[b] ? a : b);
  }
}

module.exports = ActionParseDataDocument;
