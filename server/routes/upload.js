/**
 * 文件上传 & 解析路由
 *
 * POST /order/upload — 上传文件并提取文本内容
 *
 * 文件类型支持：
 * - PDF：使用 pdf-parse 提取文本
 * - Word：使用 mammoth 提取文本
 * - Excel：使用 xlsx 提取为 CSV
 * - 图片：转换为 base64 交给视觉模型
 * - TXT：直接读取
 */
const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const upload = multer({ storage: multer.memoryStorage() });

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

function getCategory(fileName, mimeType) {
  const ext = path.extname(fileName).toLowerCase();
  if (mimeType?.startsWith('image/')) return 'image';
  if (ext === '.pdf') return 'pdf';
  if (['.doc', '.docx'].includes(ext)) return 'word';
  if (['.xls', '.xlsx'].includes(ext)) return 'excel';
  if (ext === '.txt') return 'text';
  return 'unknown';
}

// Node.js PDF 解析（使用 pdf-parse）
async function parsePdf(buffer) {
  const pdfParse = await import('pdf-parse');
  const PDFParse = pdfParse.PDFParse || pdfParse.default?.PDFParse;
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  const textResult = await parser.getText();
  await parser.destroy();
  return textResult.text || '';
}

router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: '未选择文件' });
    }

    const category = getCategory(req.file.originalname, req.file.mimetype);
    if (category === 'unknown') {
      return res.status(400).json({
        success: false,
        error: `不支持的文件格式。支持 PDF、Word(doc/docx)、Excel(xls/xlsx)、图片、TXT`,
      });
    }

    const buffer = req.file.buffer;
    let text = '';
    let isImage = false;
    let imageDataUrl = '';

    switch (category) {
      case 'pdf':
        text = await parsePdf(buffer);
        break;
      case 'word': {
        const mammoth = require('mammoth');
        const result = await mammoth.extractRawText({ buffer });
        text = result.value;
        break;
      }
      case 'excel': {
        const XLSX = require('xlsx');
        const workbook = XLSX.read(buffer, { type: 'buffer' });
        const texts = [];
        for (const sheetName of workbook.SheetNames) {
          const sheet = workbook.Sheets[sheetName];
          texts.push(`[工作表: ${sheetName}]\n${XLSX.utils.sheet_to_csv(sheet)}`);
        }
        text = texts.join('\n\n');
        break;
      }
      case 'text':
        text = buffer.toString('utf-8');
        break;
      case 'image':
        isImage = true;
        imageDataUrl = `data:${req.file.mimetype};base64,${buffer.toString('base64')}`;
        break;
    }

    let fileUrl = '';
    try {
      if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
      const timestamp = Date.now();
      const ext = path.extname(req.file.originalname);
      const savedName = `${timestamp}_${Math.random().toString(36).substring(2, 8)}${ext}`;
      fs.writeFileSync(path.join(UPLOAD_DIR, savedName), buffer);
      fileUrl = `/order-ledger/uploads/${savedName}`;
    } catch (e) {
      console.error('文件保存失败:', e.message);
    }

    res.json({
      success: true,
      data: {
        fileName: req.file.originalname,
        fileCategory: category,
        text,
        isImage,
        imageDataUrl: isImage ? imageDataUrl : undefined,
        fileUrl,
      },
    });
  } catch (err) {
    console.error('文件解析失败:', err);
    res.status(500).json({ success: false, error: '文件解析失败: ' + err.message });
  }
});

module.exports = router;
