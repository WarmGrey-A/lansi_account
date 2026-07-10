import React, { useState, useEffect, useCallback } from 'react'
import { Table, Input, Select, Button, Tag, Space, Modal, message, Popconfirm, Empty } from 'antd'
import {
  FileTextOutlined,
  DownloadOutlined,
  PlusOutlined,
  UploadOutlined,
  SearchOutlined,
  DeleteOutlined,
  EditOutlined,
  SettingOutlined,
  ExclamationCircleOutlined,
  FileExcelOutlined,
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import StatCard from '../components/StatCard'
import UploadDialog from '../components/UploadDialog'
import OrderFormDialog from '../components/OrderFormDialog'
import { apiGet, apiPost, apiPut, apiDelete, formatAmount } from '../utils/request'
import type { Order, OrderFormData, OrderStats } from '../types/order'
import { ORDER_STATUS_MAP } from '../types/order'
import styles from './Dashboard.module.less'

const Dashboard: React.FC = () => {
  const nav = useNavigate()
  const [orders, setOrders] = useState<Order[]>([])
  const [stats, setStats] = useState<OrderStats>({ total: 0, pending: 0, completed: 0, totalAmount: 0, monthAmount: 0 })
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editingOrder, setEditingOrder] = useState<Order | null>(null)
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([])
  const [page, setPage] = useState(1)
  const pageSize = 15

  const fetchData = useCallback(async () => {
    try {
      const res = await apiGet<{ success: boolean; data: { orders: Order[]; stats: OrderStats } }>('/order/list')
      if (res.success) {
        setOrders(res.data.orders)
        setStats(res.data.stats)
      }
    } catch (err) {
      console.error('Fetch error:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  // Filter
  const filtered = orders.filter(o => {
    const q = search.toLowerCase()
    const matchSearch = !q ||
      o.orderNumber?.toLowerCase().includes(q) ||
      o.customerName?.toLowerCase().includes(q) ||
      o.productName?.toLowerCase().includes(q)
    const matchStatus = statusFilter === 'all' || o.status === statusFilter
    return matchSearch && matchStatus
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize)

  // Handlers
  const handleExtracted = async (newOrders: OrderFormData[]) => {
    try {
      await apiPost('/order/batch-create', { orders: newOrders })
      message.success(`成功添加 ${newOrders.length} 条订单`)
      await fetchData()
    } catch (err) {
      message.error('添加失败')
    }
  }

  const handleSaveOrder = async (data: OrderFormData) => {
    try {
      if (editingOrder) {
        await apiPut('/order/update', { id: editingOrder.id, ...data })
        message.success('订单已更新')
      } else {
        await apiPost('/order/create', data)
        message.success('订单已添加')
      }
      await fetchData()
      setEditingOrder(null)
    } catch { message.error('操作失败') }
  }

  const handleDelete = async (id: string) => {
    try {
      await apiDelete(`/order/delete?id=${id}`)
      message.success('已删除')
      await fetchData()
    } catch { message.error('删除失败') }
  }

  const handleBatchDelete = async () => {
    try {
      await apiPost('/order/batch-delete', { ids: selectedRowKeys })
      message.success(`已删除 ${selectedRowKeys.length} 条`)
      setSelectedRowKeys([])
      await fetchData()
    } catch { message.error('批量删除失败') }
  }

  const handleExport = (ids?: string[]) => {
    const params = ids?.length ? `?ids=${ids.join(',')}` : ''
    window.open(`/api/order-ledger/order/export${params}`, '_blank')
  }

  const columns = [
    { title: '序号', key: 'index', width: 60, render: (_: any, __: any, idx: number) => (page - 1) * pageSize + idx + 1 },
    { title: '订单号', dataIndex: 'orderNumber', key: 'orderNumber', width: 160, render: (v: string) => v || '-' },
    {
      title: '订单类型', dataIndex: 'orderType', key: 'orderType', width: 90,
      render: (v: string) => {
        const map: Record<string, { color: string; text: string }> = {
          purchase: { color: 'blue', text: '采购' },
          sales: { color: 'green', text: '销售' },
          unknown: { color: 'default', text: '未知' },
        }
        const m = map[v] || map.unknown
        return <Tag color={m.color}>{m.text}</Tag>
      },
    },
    { title: '供应方', dataIndex: 'supplier', key: 'supplier', width: 150, render: (v: string) => v || '-' },
    { title: '采购方', dataIndex: 'buyer', key: 'buyer', width: 150, render: (v: string) => v || '-' },
    { title: '客户名称', dataIndex: 'customerName', key: 'customerName', width: 160, render: (v: string) => v || '-' },
    { title: '产品名称', dataIndex: 'productName', key: 'productName', width: 140, render: (v: string) => v || '-' },
    { title: '数量', dataIndex: 'quantity', key: 'quantity', width: 80, align: 'right' as const, render: (v: number) => v || '-' },
    { title: '单位', dataIndex: 'unit', key: 'unit', width: 60 },
    { title: '金额', dataIndex: 'amount', key: 'amount', width: 120, align: 'right' as const, render: (v: number) => v ? `¥${formatAmount(v)}` : '-' },
    { title: '联系人', dataIndex: 'contactPerson', key: 'contactPerson', width: 100, render: (v: string) => v || '-' },
    { title: '交货日期', dataIndex: 'deliveryDate', key: 'deliveryDate', width: 110, render: (v: string) => v || '-' },
    {
      title: '付款方式', dataIndex: 'paymentMethod', key: 'paymentMethod', width: 90,
      render: (v: string) => v ? <Tag>{v}</Tag> : '-',
    },
    {
      title: '源文件', dataIndex: 'sourceFile', key: 'sourceFile', width: 120,
      render: (v: string, record: Order) =>
        v ? <a href={record.fileUrl} target="_blank" rel="noreferrer"><FileTextOutlined /> {v}</a> : '-'
    },
    {
      title: '状态', dataIndex: 'status', key: 'status', width: 90,
      render: (v: string) => {
        const colors: Record<string, string> = { pending: 'warning', completed: 'success', extracting: 'processing', error: 'error' }
        return <Tag color={colors[v] || 'default'}>{ORDER_STATUS_MAP[v] || v}</Tag>
      },
    },
    {
      title: '操作', key: 'action', width: 90, fixed: 'right' as const,
      render: (_: any, record: Order) => (
        <Space>
          <Button type="link" size="small" icon={<EditOutlined />}
            onClick={() => { setEditingOrder(record); setFormOpen(true) }} />
          <Popconfirm title="确定删除？" onConfirm={() => handleDelete(record.id)}>
            <Button type="link" size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div className={styles.dashboard}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <div className={styles.logo}><FileTextOutlined /></div>
          <div>
            <h1 className={styles.title}>订单台账管理</h1>
            <p className={styles.subtitle}>AI驱动的智能订单数据管理</p>
          </div>
        </div>
        <div className={styles.headerActions}>
          <Button icon={<SettingOutlined />} onClick={() => nav('/order-ledger/templates')}>模板配置</Button>
          <Button icon={<DownloadOutlined />} onClick={() => nav('/order-ledger/download-pdfs')}>示例PDF</Button>
          <Button icon={<DownloadOutlined />} disabled={orders.length === 0} onClick={() => handleExport()}>导出Excel</Button>
          <Button icon={<PlusOutlined />} onClick={() => { setEditingOrder(null); setFormOpen(true) }}>手动添加</Button>
          <Button type="primary" icon={<UploadOutlined />} onClick={() => setUploadOpen(true)}>上传订单</Button>
        </div>
      </header>

      <main className={styles.main}>
        {/* Stats */}
        <div className={styles.statsRow}>
          <StatCard title="订单总数" value={stats.total} icon={<FileTextOutlined style={{ fontSize: 24, color: '#fff' }} />} color="#1e293b" />
          <StatCard title="待处理" value={stats.pending} icon={<ExclamationCircleOutlined style={{ fontSize: 24, color: '#fff' }} />} color="#f59e0b" />
          <StatCard title="累计金额" value={`¥${formatAmount(stats.totalAmount)}`} icon={<FileExcelOutlined style={{ fontSize: 24, color: '#fff' }} />} color="#3b82f6" />
          <StatCard title="本月金额" value={`¥${formatAmount(stats.monthAmount)}`} icon={<FileTextOutlined style={{ fontSize: 24, color: '#fff' }} />} color="#10b981" />
        </div>

        {/* Toolbar */}
        <div className={styles.toolbar}>
          <div className={styles.toolbarInner}>
            <div className={styles.toolbarLeft}>
              <Input
                placeholder="搜索订单号/客户/产品..."
                prefix={<SearchOutlined />}
                value={search}
                onChange={e => { setSearch(e.target.value); setPage(1) }}
                style={{ width: 260 }}
                allowClear
              />
              <Select value={statusFilter} onChange={v => { setStatusFilter(v); setPage(1) }} style={{ width: 130 }}>
                <Select.Option value="all">全部状态</Select.Option>
                <Select.Option value="pending">待处理</Select.Option>
                <Select.Option value="completed">已完成</Select.Option>
                <Select.Option value="error">提取失败</Select.Option>
              </Select>
            </div>
            <div className={styles.toolbarRight}>
              {selectedRowKeys.length > 0 && (
                <>
                  <Button danger size="small" icon={<DeleteOutlined />} onClick={handleBatchDelete}>
                    删除({selectedRowKeys.length})
                  </Button>
                  <Button size="small" icon={<DownloadOutlined />} onClick={() => handleExport(selectedRowKeys as string[])}>
                    导出选中
                  </Button>
                </>
              )}
              <span className={styles.recordCount}>共 {filtered.length} 条记录</span>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className={styles.tableContainer}>
          {loading ? (
            <div className={styles.emptyState}>加载中...</div>
          ) : (
            <Table
              dataSource={paginated}
              columns={columns}
              rowKey="id"
              pagination={false}
              scroll={{ x: 1700 }}
              locale={{ emptyText: <Empty description="暂无订单数据" /> }}
              rowSelection={{
                selectedRowKeys,
                onChange: (keys) => setSelectedRowKeys(keys),
              }}
            />
          )}
          {filtered.length > pageSize && (
            <div className={styles.pagination}>
              <span>第 {page}/{totalPages} 页</span>
              <Space>
                <Button disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</Button>
                {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                  let n: number
                  if (totalPages <= 5) n = i + 1
                  else if (page <= 3) n = i + 1
                  else if (page >= totalPages - 2) n = totalPages - 4 + i
                  else n = page - 2 + i
                  return <Button key={n} type={page === n ? 'primary' : 'default'} size="small" onClick={() => setPage(n)}>{n}</Button>
                })}
                <Button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>下一页</Button>
              </Space>
            </div>
          )}
        </div>
      </main>

      <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} onOrdersExtracted={handleExtracted} />
      <OrderFormDialog open={formOpen} onClose={() => { setFormOpen(false); setEditingOrder(null) }} order={editingOrder} onSave={handleSaveOrder} />
    </div>
  )
}

export default Dashboard
