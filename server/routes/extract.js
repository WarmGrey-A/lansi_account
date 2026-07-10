/**
 * AI 订单数据提取路由
 *
 * POST /order/extract — 从文本/图片中用 cube-llm 提取订单数据（SSE 流式）
 */
const express = require('express');
const router = express.Router();
const OpenAI = require('openai');

const LEDGER_FIELDS = [
  'orderNumber(订单号)', 'orderType(订单类型:purchase采购/sales销售/unknown未知)',
  'supplier(供应方)', 'buyer(采购方)', 'customerName(客户名称)',
  'orderDate(订单日期)', 'productName(产品名称)', 'quantity(数量)',
  'unit(单位:件/个/套/台/箱/批/吨/米/卷/只)', 'amount(金额)',
  'contactPerson(联系人)', 'deliveryDate(交货日期)', 'paymentMethod(付款方式)',
  'remark(备注)', 'sourceFile(来源文件名)',
];

function buildExtractPrompt(isImage) {
  const sourceType = isImage ? '图片' : '文档';
  return `你是一个专业的订单数据提取助手。请从以下${sourceType}内容中提取订单信息，以严格的JSON数组格式返回。

【订单类型识别】
- 如果内容包含"采购订单"、"采购合同"等关键词 → orderType = "purchase"
- 如果包含"销售订单"、"销售合同"等 → orderType = "sales"
- 否则 orderType = "unknown"

【供应方和采购方识别】
- 采购订单(purchase)：supplier=卖方/供货方, buyer=采购方/我方
- 销售订单(sales)：supplier=卖方/我方, buyer=采购方/客户

每个订单应包含以下字段：
${LEDGER_FIELDS.join('\n')}

请仔细分析内容，提取所有订单条目。只返回JSON数组，不要包含其他文字。

示例输出格式：
[
  {
    "orderNumber": "PO-2024-001",
    "orderType": "purchase",
    "supplier": "XX供应商",
    "buyer": "我方公司",
    "customerName": "XX有限公司",
    "orderDate": "2024-01-15",
    "productName": "电子产品A",
    "quantity": 100,
    "unit": "件",
    "amount": 5000.00,
    "contactPerson": "张三",
    "deliveryDate": "2024-02-15",
    "paymentMethod": "月结",
    "remark": "",
    "sourceFile": "订单文件.pdf"
  }
]`;
}

router.post('/extract', async (req, res) => {
  try {
    const { text, fileName, isImage, imageDataUrl } = req.body;

    if (!text && !isImage) {
      return res.status(400).json({ success: false, error: '缺少文本内容或图片数据' });
    }

    const baseURL = process.env.LLM_BASE_URL || 'cube-llm:11435/v1';
    const fullBaseURL = baseURL.startsWith('http') ? baseURL : `http://${baseURL}`;
    const MODEL = process.env.LLM_MODEL_CHAT || 'Qwen3.6-35B-A3B';

    const openai = new OpenAI({ baseURL: fullBaseURL, apiKey: 'not-needed' });
    const extractPrompt = buildExtractPrompt(isImage);

    let messages;
    if (isImage && imageDataUrl) {
      messages = [
        { role: 'system', content: extractPrompt },
        {
          role: 'user',
          content: [
            { type: 'text', text: `请从这张图片中提取订单数据。来源文件名：${fileName || 'unknown'}` },
            { type: 'image_url', image_url: { url: imageDataUrl, detail: 'high' } },
          ],
        },
      ];
    } else {
      messages = [
        { role: 'system', content: extractPrompt },
        { role: 'user', content: `请从以下文档文本中提取订单数据。来源文件名：${fileName}\n\n文档文本内容：\n${text}` },
      ];
    }

    const stream = await openai.chat.completions.create({
      model: MODEL,
      messages,
      stream: true,
      temperature: 0.1,
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    let fullContent = '';

    for await (const chunk of stream) {
      const delta = chunk.choices?.[0]?.delta;
      if (delta?.content) {
        fullContent += delta.content;
        res.write(`data: ${JSON.stringify({ type: 'chunk', content: delta.content })}\n\n`);
      }
    }

    // 解析 JSON 结果
    let orders = [];
    try {
      const jsonMatch = fullContent.match(/\[[\s\S]*\]/);
      if (jsonMatch) orders = JSON.parse(jsonMatch[0]);
    } catch (e) {
      console.error('Failed to parse AI response:', e.message);
    }

    res.write(`data: ${JSON.stringify({ type: 'result', orders, confidence: orders.length > 0 ? 0.85 : 0 })}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err) {
    console.error('Extract error:', err);
    if (!res.headersSent) {
      return res.status(500).json({ success: false, error: 'AI提取服务异常: ' + err.message });
    }
    res.write(`data: ${JSON.stringify({ type: 'error', error: 'AI提取过程中出错' })}\n\n`);
    res.end();
  }
});

module.exports = router;
