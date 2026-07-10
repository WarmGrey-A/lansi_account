/**
 * 订单 CRUD 路由
 *
 * GET    /order/list          — 获取所有订单 + 统计
 * POST   /order/create        — 创建订单
 * POST   /order/batch-create  — 批量创建订单
 * PUT    /order/update        — 更新订单
 * DELETE /order/delete        — 删除订单
 * POST   /order/batch-delete   — 批量删除
 */
const express = require('express');
const router = express.Router();
const store = require('../order-store');

// 获取所有订单
router.get('/list', (req, res) => {
  const orders = store.getAll();
  const stats = store.getStats();
  res.json({ success: true, data: { orders, stats } });
});

// 创建订单
router.post('/create', (req, res) => {
  try {
    const order = store.create(req.body);
    res.json({ success: true, data: order });
  } catch (e) {
    res.status(400).json({ success: false, error: '创建订单失败' });
  }
});

// 批量创建
router.post('/batch-create', (req, res) => {
  try {
    const { orders } = req.body;
    if (!Array.isArray(orders)) {
      return res.status(400).json({ success: false, error: 'orders must be an array' });
    }
    const newOrders = store.createBatch(orders);
    res.json({ success: true, data: newOrders });
  } catch (e) {
    res.status(400).json({ success: false, error: '批量创建失败' });
  }
});

// 更新订单
router.put('/update', (req, res) => {
  try {
    const { id, ...data } = req.body;
    const order = store.update(id, data);
    if (!order) return res.status(404).json({ success: false, error: '订单不存在' });
    res.json({ success: true, data: order });
  } catch (e) {
    res.status(400).json({ success: false, error: '更新失败' });
  }
});

// 删除订单
router.delete('/delete', (req, res) => {
  const { id } = req.query;
  if (!id) return res.status(400).json({ success: false, error: '缺少 id' });
  const result = store.remove(id);
  res.json({ success: result });
});

// 批量删除
router.post('/batch-delete', (req, res) => {
  const { ids } = req.body;
  const count = store.removeBatch(ids);
  res.json({ success: true, data: { deleted: count } });
});

module.exports = router;
