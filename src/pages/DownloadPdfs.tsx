import React from 'react'
import { Button, Card, Space, message } from 'antd'
import { ArrowLeftOutlined, DownloadOutlined, FileTextOutlined, CheckCircleOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'

const SAMPLE_PDFS = [
  { id: 1, orderNumber: 'PO-2024-001', customerName: '华为技术有限公司', amount: 1250000 },
  { id: 2, orderNumber: 'PO-2024-002', customerName: '小米科技有限公司', amount: 850000 },
  { id: 3, orderNumber: 'PO-2024-003', customerName: '联想集团有限公司', amount: 960000 },
  { id: 4, orderNumber: 'PO-2024-004', customerName: '比亚迪股份有限公司', amount: 2400000 },
  { id: 5, orderNumber: 'PO-2024-005', customerName: '海尔智家股份有限公司', amount: 450000 },
]

const DownloadPdfs: React.FC = () => {
  const nav = useNavigate()

  const handleDownload = (pdf: typeof SAMPLE_PDFS[0]) => {
    // 生成示例 CSV 文件供测试
    const csvContent = `订单号,客户名称,产品名称,数量,单位,金额,日期\n${pdf.orderNumber},${pdf.customerName},示例产品A,100,件,${pdf.amount},2024-06-15`
    const blob = new Blob(['﻿' + csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `订单_${pdf.orderNumber}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
    message.success(`${pdf.customerName} 示例文件已下载`)
  }

  const handleDownloadAll = () => {
    SAMPLE_PDFS.forEach((pdf, i) => setTimeout(() => handleDownload(pdf), i * 300))
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc' }}>
      <header style={{ background: '#fff', borderBottom: '1px solid #e2e8f0', padding: '0 24px', height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => nav('/order-ledger')}>返回台账</Button>
          <span style={{ fontWeight: 600 }}>示例订单文件下载</span>
        </Space>
        <Button type="primary" icon={<DownloadOutlined />} onClick={handleDownloadAll}>下载全部</Button>
      </header>

      <main style={{ maxWidth: 1200, margin: '0 auto', padding: 24 }}>
        <Card style={{ marginBottom: 16 }}>
          <Card.Meta
            avatar={<FileTextOutlined style={{ fontSize: 24, color: '#3b82f6' }} />}
            title="使用说明"
            description="以下是5个示例客户订单文件，下载后可上传到台账系统进行AI数据提取。每个文件包含完整的订单信息。"
          />
        </Card>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
          {SAMPLE_PDFS.map(pdf => (
            <Card
              key={pdf.id}
              hoverable
              actions={[
                <Button type="link" icon={<DownloadOutlined />} onClick={() => handleDownload(pdf)}>下载</Button>,
              ]}
            >
              <Card.Meta
                avatar={<FileTextOutlined style={{ fontSize: 20, color: '#3b82f6' }} />}
                title={pdf.customerName}
                description={<span style={{ fontSize: 18, fontWeight: 700 }}>¥{pdf.amount.toLocaleString()}</span>}
              />
            </Card>
          ))}
        </div>

        <Card style={{ marginTop: 24 }}>
          <Card.Meta
            title="下一步操作"
            description={
              <ol style={{ paddingLeft: 20, lineHeight: 2 }}>
                <li>下载上述文件（可单个下载或全部下载）</li>
                <li>返回台账管理页面，点击"上传订单"按钮</li>
                <li>选择下载的文件（支持多选）</li>
                <li>点击"AI智能提取"，系统将自动识别订单数据</li>
                <li>确认提取的数据后，点击"添加到台账"</li>
              </ol>
            }
          />
          <Button type="primary" icon={<ArrowLeftOutlined />} onClick={() => nav('/order-ledger')} style={{ marginTop: 16 }}>
            返回台账管理
          </Button>
        </Card>
      </main>
    </div>
  )
}

export default DownloadPdfs
