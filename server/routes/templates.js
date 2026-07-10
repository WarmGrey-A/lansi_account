/**
 * 模板 CRUD 路由
 *
 * GET  /template/list    — 获取所有模板
 * POST /template/save    — 创建或更新模板
 * POST /template/delete  — 删除模板
 */
const express = require('express');
const router = express.Router();
const store = require('../template-store');

router.get('/list', (req, res) => {
  const templates = store.getAll();
  res.json({ success: true, data: templates });
});

router.post('/save', (req, res) => {
  try {
    const { id, ...data } = req.body;
    if (!data.name || !data.customerName) {
      return res.status(400).json({ success: false, error: '模板名称和客户名称为必填项' });
    }
    if (id && store.getById(id)) {
      const updated = store.update(id, data);
      res.json({ success: true, data: updated });
    } else {
      const created = store.create(data);
      res.json({ success: true, data: created });
    }
  } catch (e) {
    res.status(500).json({ success: false, error: '操作失败' });
  }
});

router.post('/delete', (req, res) => {
  const { id } = req.body;
  if (!id) return res.status(400).json({ success: false, error: '缺少ID' });
  const result = store.remove(id);
  res.json({ success: result });
});

module.exports = router;
