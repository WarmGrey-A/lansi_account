import React, { useState, useEffect } from 'react'
import { Modal, Form, Input, InputNumber, Select, Button, DatePicker } from 'antd'
import type { Order, OrderFormData, OrderType } from '../types/order'
import { PAYMENT_METHOD_OPTIONS, UNIT_OPTIONS } from '../types/order'
import dayjs from 'dayjs'
import styles from './OrderFormDialog.module.less'

interface Props {
  open: boolean
  onClose: () => void
  order: Order | null
  onSave: (data: OrderFormData) => void
}

const OrderFormDialog: React.FC<Props> = ({ open, onClose, order, onSave }) => {
  const [form] = Form.useForm()

  useEffect(() => {
    if (open) {
      if (order) {
        form.setFieldsValue({
          ...order,
          orderDate: order.orderDate ? dayjs(order.orderDate) : null,
          deliveryDate: order.deliveryDate ? dayjs(order.deliveryDate) : null,
        })
      } else {
        form.resetFields()
        form.setFieldsValue({ orderType: 'unknown', unit: '件' })
      }
    }
  }, [open, order, form])

  const handleOk = async () => {
    try {
      const values = await form.validateFields()
      const data: OrderFormData = {
        ...values,
        orderDate: values.orderDate ? values.orderDate.format('YYYY-MM-DD') : '',
        deliveryDate: values.deliveryDate ? values.deliveryDate.format('YYYY-MM-DD') : '',
        orderType: values.orderType || 'unknown',
        quantity: values.quantity || 0,
        amount: values.amount || 0,
      }
      onSave(data)
    } catch {}
  }

  return (
    <Modal
      title={order ? '编辑订单' : '新增订单'}
      open={open}
      onCancel={onClose}
      onOk={handleOk}
      width={700}
      okText={order ? '保存修改' : '添加订单'}
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <div className={styles.formGrid}>
          <Form.Item name="orderNumber" label="订单号" className={styles.formField}>
            <Input placeholder="如: PO-2024-001" />
          </Form.Item>
          <Form.Item name="orderType" label="订单类型" className={styles.formField}>
            <Select>
              <Select.Option value="purchase">采购订单</Select.Option>
              <Select.Option value="sales">销售订单</Select.Option>
              <Select.Option value="unknown">未知</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item name="supplier" label="供应方" className={styles.formField}>
            <Input placeholder="供应方/卖方公司名称" />
          </Form.Item>
          <Form.Item name="buyer" label="采购方" className={styles.formField}>
            <Input placeholder="采购方/买方公司名称" />
          </Form.Item>
          <Form.Item name="customerName" label="客户名称" className={styles.formField}
            rules={[{ required: true, message: '请输入客户名称' }]}
          >
            <Input placeholder="客户/公司名称" />
          </Form.Item>
          <Form.Item name="orderDate" label="订单日期" className={styles.formField}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="productName" label="产品名称" className={styles.formField}>
            <Input placeholder="产品名称" />
          </Form.Item>
          <Form.Item name="quantity" label="数量" className={styles.formField}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="unit" label="单位" className={styles.formField}>
            <Select>
              {UNIT_OPTIONS.map(u => <Select.Option key={u} value={u}>{u}</Select.Option>)}
            </Select>
          </Form.Item>
          <Form.Item name="amount" label="金额(元)" className={styles.formField}>
            <InputNumber min={0} step={0.01} style={{ width: '100%' }} prefix="¥" />
          </Form.Item>
          <Form.Item name="contactPerson" label="联系人" className={styles.formField}>
            <Input placeholder="联系人姓名" />
          </Form.Item>
          <Form.Item name="deliveryDate" label="交货日期" className={styles.formField}>
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="paymentMethod" label="付款方式" className={styles.formField}>
            <Select allowClear placeholder="请选择">
              {PAYMENT_METHOD_OPTIONS.map(m => <Select.Option key={m} value={m}>{m}</Select.Option>)}
            </Select>
          </Form.Item>
          <Form.Item name="sourceFile" label="来源文件" className={styles.formField}>
            <Input placeholder="PDF文件名" />
          </Form.Item>
          <Form.Item name="remark" label="备注" className={`${styles.formField} ${styles.fullWidth}`}>
            <Input.TextArea rows={2} placeholder="备注信息" />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  )
}

export default OrderFormDialog
