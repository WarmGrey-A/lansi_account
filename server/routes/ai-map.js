/**
 * AI 字段映射路由
 *
 * POST /template/ai-map — 分析文档/图片，自动映射字段到台账（SSE 流式）
 */
const express = require('express');
const router = express.Router();
const OpenAI = require('openai');

const AI_MAP_PROMPT = `你是一个专业的订单表单字段映射助手。用户会提供一份订单文件内容，你需要：
1. 识别订单中出现的所有字段标签/表头名称
2. 将这些字段映射到标准台账字段

标准台账字段列表：
- orderNumber: 订单号
- orderType: 订单类型
- supplier: 供应方
- buyer: 采购方
- customerName: 客户名称
- orderDate: 订单日期
- productName: 产品名称
- quantity: 数量
- unit: 单位
- amount: 金额
- contactPerson: 联系人
- deliveryDate: 交货日期
- paymentMethod: 付款方式
- remark: 备注

返回严格的JSON格式：
{
  "fieldMappings": [
    { "ledgerField": "台账字段key", "sourceField": "订单中对应的字段名称", "confidence": 0.9 }
  ],
  "extractedFields": ["订单中识别到的所有字段标签名称列表"],
  "confidence": 0.85,
  "notes": "映射说明"
}

注意：只映射订单中确实存在的字段，找不到的不要映射。
只返回JSON，不要包含其他文字。`;

router.post('/ai-map', async (req, res) => {
  try {
    const { sampleText, sampleImage } = req.body;

    if (!sampleText && !sampleImage) {
      return res.status(400).json({ success: false, error: '缺少文件内容' });
    }

    const baseURL = process.env.LLM_BASE_URL || 'cube-llm:11435/v1';
    const fullBaseURL = baseURL.startsWith('http') ? baseURL : `http://${baseURL}`;
    const MODEL = process.env.LLM_MODEL_CHAT || 'Qwen3.6-35B-A3B';

    const openai = new OpenAI({ baseURL: fullBaseURL, apiKey: 'not-needed' });

    let messages;
    if (sampleImage) {
      messages = [
        { role: 'system', content: AI_MAP_PROMPT },
        {
          role: 'user',
          content: [
            { type: 'text', text: '请分析以下订单图片，识别其中的字段并映射到台账字段：' },
            { type: 'image_url', image_url: { url: sampleImage } },
          ],
        },
      ];
    } else {
      messages = [
        { role: 'system', content: AI_MAP_PROMPT },
        { role: 'user', content: `请分析以下订单文本，识别字段并映射到台账字段：\n\n${sampleText}` },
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

    // 解析
    let result = { fieldMappings: [], extractedFields: [], confidence: 0, notes: '' };
    try {
      const jsonMatch = fullContent.match(/\{[\s\S]*\}/);
      if (jsonMatch) result = JSON.parse(jsonMatch[0]);
    } catch (e) {
      console.error('Parse AI map response error:', e.message);
    }

    res.write(`data: ${JSON.stringify({ type: 'result', ...result })}\n\n`);
    res.write('data: [DONE]\n\n');
    res.end();
  } catch (err) {
    console.error('AI map error:', err);
    if (!res.headersSent) {
      return res.status(500).json({ success: false, error: 'AI映射服务异常' });
    }
    res.end();
  }
});

module.exports = router;
