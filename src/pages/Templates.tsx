import React, { useState, useEffect, useCallback, useRef } from 'react'
import { Card, Button, Modal, Form, Input, Table, Tag, message, Spin, Upload, Select, Empty, Space, Alert } from 'antd'
import {
  ArrowLeftOutlined,
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  FileTextOutlined,
  SettingOutlined,
  ThunderboltOutlined,
  CheckCircleOutlined,
  LoadingOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { apiGet, apiPost } from '../utils/request'
import type { OrderTemplate, OrderTemplateFormData, FieldMapping, LedgerFieldKey } from '../types/order'
import { LEDGER_FIELDS } from '../types/order'
import styles from './Templates.module.less'

interface AiMappedField {
  ledgerField: LedgerFieldKey
  sourceField: string
  confidence?: number
}

interface AiMappingResult {
  fieldMappings: AiMappedField[]
  extractedFields: string[]
  notes: string
}

const Templates: React.FC = () => {
  const nav = useNavigate()
  const [templates, setTemplates] = useState<OrderTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [aiModalOpen, setAiModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form] = Form.useForm()
  const [uploading, setUploading] = useState(false)
  const [sampleText, setSampleText] = useState('')
  const [sampleImage, setSampleImage] = useState('')
  const [fieldMappings, setFieldMappings] = useState<FieldMapping[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  // AI mapping state
  const [aiLoading, setAiLoading] = useState(false)
  const [aiResult, setAiResult] = useState<AiMappingResult | null>(null)
  const [manualMappings, setManualMappings] = useState<{ ledgerField: string; sourceField: string }[]>([])
  const [extractedFields, setExtractedFields] = useState<string[]>([])

  const fetchTemplates = useCallback(async () => {
    try {
      const res = await apiGet<{ success: boolean; data: OrderTemplate[] }>('/template/list')
      if (res.success) setTemplates(res.data)
    } catch {} finally { setLoading(false) }
  }, [])

  useEffect(() => { fetchTemplates() }, [fetchTemplates])

  const handleCreate = () => {
    setEditingId(null)
    form.resetFields()
    setFieldMappings([])
    setSampleText('')
    setSampleImage('')
    setModalOpen(true)
  }

  const handleEdit = (tpl: OrderTemplate) => {
    setEditingId(tpl.id)
    form.setFieldsValue({ name: tpl.name, customerName: tpl.customerName, description: tpl.description })
    setFieldMappings(tpl.fieldMappings || [])
    setSampleText(tpl.sampleText || '')
    setSampleImage(tpl.sampleImage || '')
    setModalOpen(true)
  }

  const handleSave = async () => {
    try {
      const values = await form.validateFields()
      const body: any = { ...values, fieldMappings }
      if (editingId) body.id = editingId
      if (sampleText) body.sampleText = sampleText
      if (sampleImage) body.sampleImage = sampleImage
      const res = await apiPost('/template/save', body)
      if (res.success) {
        message.success(editingId ? '模板已更新' : '模板已创建')
        setModalOpen(false)
        fetchTemplates()
      }
    } catch {}
  }

  const handleDelete = async (id: string) => {
    const res = await apiPost('/template/delete', { id })
    if (res.success) { message.success('已删除'); fetchTemplates() }
  }

  // File upload for sample
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    const formData = new FormData()
    formData.append('file', file)
    try {
      const res = await apiPost<{ success: boolean; data: any }>('/order/upload', formData)
      if (res.success) {
        if (res.data.isImage && res.data.imageDataUrl) {
          setSampleImage(res.data.imageDataUrl)
          setSampleText('')
        } else {
          setSampleText(res.data.text)
          setSampleImage('')
        }
        message.success('文件解析成功')
      }
    } catch { message.error('解析失败') } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  // AI mapping
  const handleAiMap = () => {
    if (!sampleText && !sampleImage) {
      message.warning('请先上传订单文件样本')
      return
    }
    setAiLoading(false)
    setAiResult(null)
    setManualMappings([])
    setExtractedFields([])
    setAiModalOpen(true)
  }

  const runAiMapping = async () => {
    setAiLoading(true)
    try {
      const body: any = {}
      if (sampleImage) body.sampleImage = sampleImage
      else body.sampleText = sampleText

      const res = await fetch(`/api/order-ledger/template/ai-map`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      const reader = res.body?.getReader()
      if (!reader) return
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        for (const line of buffer.split('\n')) {
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6).trim()
            if (dataStr === '[DONE]') continue
            try {
              const data = JSON.parse(dataStr)
              if (data.type === 'result') {
                const mappings: AiMappedField[] = (data.fieldMappings || []).map((m: any) => ({
                  ledgerField: m.ledgerField,
                  sourceField: m.sourceField,
                  confidence: m.confidence || 0.8,
                }))
                setAiResult({
                  fieldMappings: mappings,
                  extractedFields: data.extractedFields || [],
                  notes: data.notes || '',
                })
                setManualMappings(mappings.map((m: AiMappedField) => ({ ledgerField: m.ledgerField, sourceField: m.sourceField })))
                setExtractedFields(data.extractedFields || [])
              }
            } catch {}
          }
        }
      }
    } catch { message.error('AI映射失败') } finally { setAiLoading(false) }
  }

  const applyAiMapping = () => {
    setFieldMappings(
      manualMappings.filter(m => m.sourceField).map(m => ({
        ledgerField: m.ledgerField as LedgerFieldKey,
        sourceField: m.sourceField,
      }))
    )
    setAiModalOpen(false)
    message.success(`已应用 ${manualMappings.filter(m => m.sourceField).length} 个字段映射`)
  }

  const getLedgerLabel = (key: string) => LEDGER_FIELDS.find(f => f.key === key)?.label || key

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Space>
          <Button icon={<ArrowLeftOutlined />} onClick={() => nav('/order-ledger')}>返回</Button>
          <span style={{ fontWeight: 600 }}><SettingOutlined style={{ marginRight: 8 }} />订单模板配置</span>
        </Space>
        <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>新建模板</Button>
      </header>

      <main className={styles.main}>
        <Card style={{ marginBottom: 16 }}>
          <Alert
            type="info"
            showIcon
            message="订单模板用于配置不同客户PDF订单的字段映射关系。上传客户的真实订单文件，AI自动识别字段并映射到台账。"
          />
        </Card>

        {loading ? <Spin /> : templates.length === 0 ? (
          <Card>
            <Empty description="暂无订单模板">
              <Button type="primary" onClick={handleCreate}>新建模板</Button>
            </Empty>
          </Card>
        ) : (
          templates.map(tpl => (
            <Card key={tpl.id} style={{ marginBottom: 12 }} hoverable>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Space>
                  <FileTextOutlined style={{ fontSize: 24, color: '#10b981' }} />
                  <div>
                    <strong>{tpl.name}</strong>
                    <Tag style={{ marginLeft: 8 }}>{tpl.customerName}</Tag>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                      {tpl.fieldMappings.length} 个字段映射 · 更新于 {new Date(tpl.updatedAt).toLocaleDateString('zh-CN')}
                    </div>
                  </div>
                </Space>
                <Space>
                  <Button icon={<EditOutlined />} onClick={() => handleEdit(tpl)}>编辑</Button>
                  <Button danger icon={<DeleteOutlined />} onClick={() => handleDelete(tpl.id)}>删除</Button>
                </Space>
              </div>
            </Card>
          ))
        )}
      </main>

      {/* Create/Edit Modal */}
      <Modal title={editingId ? '编辑模板' : '新建模板'} open={modalOpen} onOk={handleSave} onCancel={() => setModalOpen(false)} width={700}>
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="模板名称" rules={[{ required: true }]}>
            <Input placeholder="如：华为标准订单模板" />
          </Form.Item>
          <Form.Item name="customerName" label="客户名称" rules={[{ required: true }]}>
            <Input placeholder="如：华为技术有限公司" />
          </Form.Item>
          <Form.Item name="description" label="模板描述">
            <Input placeholder="可选：描述该客户订单的特点" />
          </Form.Item>
          <Form.Item label="上传订单文件样本">
            <Space style={{ width: '100%' }} direction="vertical">
              <div
                style={{ border: '2px dashed #d9d9d9', borderRadius: 8, padding: 24, textAlign: 'center', cursor: 'pointer' }}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploading ? <Spin /> : sampleText || sampleImage ? (
                  <><CheckCircleOutlined style={{ fontSize: 32, color: '#10b981' }} /><p>已上传文件</p></>
                ) : (
                  <><UploadOutlined style={{ fontSize: 32, color: '#999' }} /><p>点击上传客户的真实订单文件</p></>
                )}
              </div>
              <input ref={fileInputRef} type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.jpg,.jpeg,.png" style={{ display: 'none' }} onChange={handleFileChange} />
              <Button icon={<ThunderboltOutlined />} onClick={handleAiMap} disabled={!sampleText && !sampleImage}>AI识别映射</Button>
            </Space>
          </Form.Item>
          <Form.Item label="当前字段映射">
            {fieldMappings.length === 0 ? (
              <div style={{ padding: 12, color: '#999', textAlign: 'center', border: '1px dashed #d9d9d9', borderRadius: 8 }}>
                暂无字段映射，请先上传文件后点击"AI识别映射"
              </div>
            ) : (
              <Table
                dataSource={fieldMappings}
                rowKey="ledgerField"
                pagination={false}
                size="small"
                columns={[
                  { title: '台账字段', dataIndex: 'ledgerField', render: (v: string) => <Tag>{getLedgerLabel(v)}</Tag> },
                  { title: 'PDF字段名称', dataIndex: 'sourceField' },
                  { title: '状态', render: (_: any, r: FieldMapping) => r.sourceField ? <Tag color="success">已映射</Tag> : <Tag color="warning">未映射</Tag> },
                ]}
              />
            )}
          </Form.Item>
        </Form>
      </Modal>

      {/* AI Mapping Modal */}
      <Modal title={<span><ThunderboltOutlined style={{ color: '#10b981' }} /> AI字段映射</span>} open={aiModalOpen} onCancel={() => setAiModalOpen(false)} width={700} footer={
        !aiResult
          ? <Button type="primary" icon={<ThunderboltOutlined />} onClick={runAiMapping} loading={aiLoading}>开始AI识别</Button>
          : <Space>
              <Button onClick={() => setAiModalOpen(false)}>取消</Button>
              <Button type="primary" onClick={applyAiMapping}>
                确认映射 ({manualMappings.filter(m => m.sourceField).length}/{LEDGER_FIELDS.length})
              </Button>
            </Space>
      }>
        {aiLoading && <div style={{ textAlign: 'center', padding: 40 }}><Spin tip="AI正在分析字段..." /></div>}
        {aiResult && (
          <div>
            <Alert
              style={{ marginBottom: 16 }}
              message={
                <Space>
                  <span>已映射 <strong>{manualMappings.filter(m => m.sourceField).length}/{LEDGER_FIELDS.length}</strong></span>
                </Space>
              }
              type="success"
              showIcon
            />
            <Table
              dataSource={LEDGER_FIELDS.map(f => {
                const mapping = manualMappings.find(m => m.ledgerField === f.key)
                const aiMapping = aiResult.fieldMappings.find(m => m.ledgerField === f.key)
                return { ...f, sourceField: mapping?.sourceField || '', aiSourceField: aiMapping?.sourceField }
              })}
              rowKey="key"
              pagination={false}
              size="small"
              columns={[
                { title: '台账字段', dataIndex: 'label', render: (v: string, r: any) => (
                  <Space>
                    {r.sourceField ? <CheckCircleOutlined style={{ color: '#10b981' }} /> : <LoadingOutlined style={{ color: '#faad14' }} />}
                    <span style={{ color: r.sourceField ? undefined : '#d48806' }}>{v}</span>
                  </Space>
                )},
                { title: 'AI建议', dataIndex: 'aiSourceField', render: (v: string) => v ? <Tag>{v}</Tag> : '-' },
                {
                  title: '手动调整', render: (_: any, r: any) => (
                    <Select
                      value={r.sourceField || undefined}
                      onChange={(v) => {
                        setManualMappings(prev => {
                          const filtered = prev.filter(m => m.ledgerField !== r.key)
                          return v ? [...filtered, { ledgerField: r.key, sourceField: v }] : filtered
                        })
                      }}
                      style={{ width: 180 }}
                      allowClear
                      placeholder="选择PDF字段"
                    >
                      {extractedFields.map(ef => <Select.Option key={ef} value={ef}>{ef}</Select.Option>)}
                    </Select>
                  ),
                },
              ]}
            />
          </div>
        )}
      </Modal>
    </div>
  )
}

export default Templates
