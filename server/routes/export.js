/**
 * Excel 导出路由
 *
 * GET /order/export?ids=id1,id2,... — 导出订单到 Excel
 */
const express = require('express');
const router = express.Router();
const ExcelJS = require('exceljs');
const store = require('../order-store');

router.get('/export', async (req, res) => {
  try {
    const { ids } = req.query;
    let orders = store.getAll();
    if (ids) {
      const idSet = new Set(ids.split(','));
      orders = orders.filter((o) => idSet.has(o.id));
    }

    if (orders.length === 0) {
      return res.status(400).json({ success: false, error: '没有可导出的数据' });
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = '订单台账管理';
    const sheet = workbook.addWorksheet('订单台账', { properties: { defaultColWidth: 15 } });

    sheet.columns = [
      { header: '序号', key: 'index', width: 6 },
      { header: '订单号', key: 'orderNumber', width: 18 },
      { header: '订单类型', key: 'orderType', width: 10 },
      { header: '供应方', key: 'supplier', width: 22 },
      { header: '采购方', key: 'buyer', width: 22 },
      { header: '客户名称', key: 'customerName', width: 22 },
      { header: '产品名称', key: 'productName', width: 20 },
      { header: '数量', key: 'quantity', width: 10 },
      { header: '单位', key: 'unit', width: 8 },
      { header: '金额(元)', key: 'amount', width: 14 },
      { header: '联系人', key: 'contactPerson', width: 12 },
      { header: '交货日期', key: 'deliveryDate', width: 14 },
      { header: '付款方式', key: 'paymentMethod', width: 12 },
      { header: '源文件', key: 'sourceFile', width: 20 },
      { header: '状态', key: 'status', width: 10 },
    ];

    // 表头样式
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle' };
    headerRow.height = 28;

    // 数据行
    orders.forEach((order, index) => {
      const row = sheet.addRow({
        index: index + 1,
        orderNumber: order.orderNumber || '',
        orderType: order.orderType === 'purchase' ? '采购' : order.orderType === 'sales' ? '销售' : '未知',
        supplier: order.supplier || '',
        buyer: order.buyer || '',
        customerName: order.customerName || '',
        productName: order.productName || '',
        quantity: order.quantity || 0,
        unit: order.unit || '',
        amount: order.amount || 0,
        contactPerson: order.contactPerson || '',
        deliveryDate: order.deliveryDate || '',
        paymentMethod: order.paymentMethod || '',
        sourceFile: order.sourceFile || '',
        status: order.status === 'pending' ? '待处理' : '已完成',
      });
      if (index % 2 === 1) {
        row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      }
      row.getCell('amount').numFmt = '#,##0.00';
    });

    // 合计行
    const totalRow = sheet.addRow({
      index: '', orderNumber: '合计',
      quantity: orders.reduce((s, o) => s + (o.quantity || 0), 0),
      amount: orders.reduce((s, o) => s + (o.amount || 0), 0),
    });
    totalRow.font = { bold: true };
    totalRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    totalRow.getCell('amount').numFmt = '#,##0.00';

    sheet.views = [{ state: 'frozen', ySplit: 1 }];

    const buffer = await workbook.xlsx.writeBuffer();
    const fileName = encodeURIComponent(`订单台账_${new Date().toISOString().slice(0, 10)}.xlsx`);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${fileName}`);
    res.send(buffer);
  } catch (err) {
    console.error('Export error:', err);
    res.status(500).json({ success: false, error: '导出失败' });
  }
});

module.exports = router;
