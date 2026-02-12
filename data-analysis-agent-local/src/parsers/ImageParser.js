/**
 * 이미지 파서 (JPG, PNG, GIF, BMP 등)
 * 이미지 메타데이터 추출 및 OCR 지원
 */
const sharp = require('sharp');
const Tesseract = require('tesseract.js');
const fileType = require('file-type');

class ImageParser {
  async parse(buffer) {
    try {
      // 파일 타입 확인
      const type = await fileType.fromBuffer(buffer);
      if (!type) {
        throw new Error('Unknown image file type');
      }

      // 이미지 메타데이터 추출
      const metadata = await sharp(buffer).metadata();
      
      // 이미지를 텍스트로 변환 (OCR)
      let ocrText = '';
      let ocrConfidence = 0;
      
      try {
        const { data: { text, confidence } } = await Tesseract.recognize(buffer, 'kor+eng', {
          logger: m => {} // 로그 비활성화
        });
        ocrText = text;
        ocrConfidence = confidence;
      } catch (ocrError) {
        console.warn('OCR failed:', ocrError.message);
        // OCR 실패해도 계속 진행
      }

      // 이미지 데이터를 구조화된 형식으로 변환
      const headers = [
        'Image_Width',
        'Image_Height',
        'Image_Format',
        'Image_Size_KB',
        'OCR_Text',
        'OCR_Confidence',
        'Color_Space',
        'Has_Alpha'
      ];

      const rows = [{
        Image_Width: metadata.width,
        Image_Height: metadata.height,
        Image_Format: metadata.format,
        Image_Size_KB: (buffer.length / 1024).toFixed(2),
        OCR_Text: ocrText.substring(0, 500), // 처음 500자만
        OCR_Confidence: ocrConfidence.toFixed(2),
        Color_Space: metadata.space || 'unknown',
        Has_Alpha: metadata.hasAlpha ? 'Yes' : 'No'
      }];

      return {
        headers,
        rows,
        metadata: {
          ...metadata,
          fileType: type.mime,
          ocrText: ocrText,
          ocrConfidence: ocrConfidence,
          hasText: ocrText.length > 0
        },
        fullText: ocrText
      };
    } catch (error) {
      throw new Error(`Image parsing failed: ${error.message}`);
    }
  }

  // 이미지 분석 (색상, 객체 등)
  async analyzeImage(buffer) {
    const metadata = await sharp(buffer).metadata();
    const stats = await sharp(buffer).stats();
    
    return {
      dimensions: {
        width: metadata.width,
        height: metadata.height
      },
      colors: {
        channels: metadata.channels,
        hasAlpha: metadata.hasAlpha,
        dominantColors: this.extractDominantColors(stats)
      },
      format: metadata.format
    };
  }

  extractDominantColors(stats) {
    // 통계에서 주요 색상 추출 (간단한 구현)
    return {
      note: 'Color analysis requires additional processing'
    };
  }
}

module.exports = new ImageParser();
