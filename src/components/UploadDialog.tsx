import React, { useState, useEffect } from 'react'
import { Modal, Upload, Button, Spin, message } from 'antd'
import {
  InboxOutlined,
  FileTextOutlined,
  CloseOutlined,
  CheckCircleOutlined,
  LoadingOutlined,
  CloseCircleOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons'
import { apiPost } from '../utils/request'
import type { OrderFormData } from '../types/order'
import styles from './UploadDialog.module.less'

const { Dragger } = Upload

interface Props {
  open: boolean
  onClose: () => void
  onOrdersExtracted: (orders: OrderFormData[]) => void
}

type Step = 'upload' | 'processing' | 'done'

interface FileStatus {
  name: string
  status: 'pending' | 'success' | 'error'
  orders?: number
}

const UploadDialog: React.FC<Props> = ({ open, onClose, onOrdersExtracted }) => {
  const [fileList, setFileList] = useState<File[]>([])
  const [step, setStep] = useState<Step>('upload')
  const [progress, setProgress] = useState('')
  const [fileStatuses, setFileStatuses] = useState<FileStatus[]>([])
  const [allOrders, setAllOrders] = useState<OrderFormData[]>([])

  useEffect(() => {
    if (!open) {
      setFileList([])
      setStep('upload')
      setProgress('')
      setFileStatuses([])
      setAllOrders([])
    }
  }, [open])

  const handleStartExtract = async () => {
    if (fileList.length === 0) return
    setStep('processing')
    const statuses = fileList.map(f => ({ name: f.name, status: 'pending' as const }))
    setFileStatuses(statuses)
    setAllOrders([])

    let totalOrders = 0

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i]
      setProgress(`正在处理 ${file.name} (${i + 1}/${fileList.length})`)

      try {
        // Step 1: Upload & parse
        const formData = new FormData()
        formData.append('file', file)
        const parseRes = await apiPost<{ success: boolean; data: any }>('/order/upload', formData)

        if (!parseRes.success) {
          setFileStatuses(prev => prev.map((s, idx) => idx === i ? { ...s, status: 'error' } : s))
          continue
        }

        // Step 2: AI extract
        setProgress(`AI正在提取 ${file.name} (${i + 1}/${fileList.length})`)
        const extractBody: any = { fileName: file.name, isImage: parseRes.data.isImage || false }
        if (parseRes.data.isImage && parseRes.data.imageDataUrl) {
          extractBody.imageDataUrl = parseRes.data.imageDataUrl
        } else {
          extractBody.text = parseRes.data.text
        }

        const extractRes = await fetch(`/api/order-ledger/order/extract`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(extractBody),
        })

        if (!extractRes.body) {
          setFileStatuses(prev => prev.map((s, idx) => idx === i ? { ...s, status: 'error' } : s))
          continue
        }

        const reader = extractRes.body.getReader()
        const decoder = new TextDecoder()
        let extracted: OrderFormData[] = []

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          const text = decoder.decode(value)
          for (const line of text.split('\n')) {
            if (line.startsWith('data: ')) {
              const dataStr = line.slice(6).trim()
              if (dataStr === '[DONE]') continue
              try {
                const data = JSON.parse(dataStr)
                if (data.type === 'result') {
                  extracted = data.orders || []
                } else if (data.type === 'error') {
                  throw new Error(data.error || 'AI提取失败')
                }
              } catch {}
            }
          }
        }

        if (extracted.length > 0) {
          const withFile = extracted.map(o => ({ ...o, sourceFile: file.name }))
          setAllOrders(prev => [...prev, ...withFile])
          totalOrders += extracted.length
          setFileStatuses(prev => prev.map((s, idx) => idx === i ? { ...s, status: 'success', orders: extracted.length } : s))
        } else {
          setFileStatuses(prev => prev.map((s, idx) => idx === i ? { ...s, status: 'error' } : s))
        }
      } catch (err) {
        console.error(`处理 ${file.name} 失败:`, err)
        setFileStatuses(prev => prev.map((s, idx) => idx === i ? { ...s, status: 'error' } : s))
      }
    }

    setProgress(`处理完成！共提取 ${totalOrders} 条订单数据`)
    setStep('done')
  }

  const handleDone = () => {
    if (allOrders.length > 0) {
      onOrdersExtracted(allOrders)
    }
    onClose()
  }

  const acceptedTypes = '.pdf,.doc,.docx,.xls,.xlsx,.txt,.jpg,.jpeg,.png,.webp,.gif'

  return (
    <Modal
      title={<span><FileTextOutlined style={{ marginRight: 8 }} />上传订单文件</span>}
      open={open}
      onCancel={() => { if (step !== 'processing') onClose() }}
      footer={null}
      width={600}
      destroyOnClose
    >
      <div className={styles.uploadDialog}>
        {step === 'upload' && (
          <>
            <Dragger
              multiple
              accept={acceptedTypes}
              beforeUpload={(file) => {
                setFileList(prev => {
                  const exists = prev.some(f => f.name === file.name)
                  return exists ? prev : [...prev, file]
                })
                return false
              }}
              onRemove={(file) => {
                setFileList(prev => prev.filter(f => f.name !== file.name))
              }}
              fileList={[] as any}
            >
              <p className="ant-upload-drag-icon"><InboxOutlined /></p>
              <p className="ant-upload-text">点击或拖拽文件到此处</p>
              <p className="ant-upload-hint">支持 PDF、Word、Excel、图片、TXT 等格式，可批量上传</p>
            </Dragger>

            {fileList.length > 0 && (
              <div className={styles.fileList}>
                {fileList.map((file, idx) => (
                  <div key={idx} className={styles.fileItem}>
                    <div className={styles.fileInfo}>
                      <FileTextOutlined style={{ color: '#3b82f6' }} />
                      <span className={styles.fileName}>{file.name}</span>
                      <span className={styles.fileSize}>{(file.size / 1024).toFixed(0)}KB</span>
                    </div>
                    <Button
                      type="text"
                      size="small"
                      danger
                      icon={<CloseOutlined />}
                      onClick={() => setFileList(prev => prev.filter((_, i) => i !== idx))}
                    />
                  </div>
                ))}
              </div>
            )}

            <Button
              type="primary"
              size="large"
              block
              disabled={fileList.length === 0}
              onClick={handleStartExtract}
              style={{ marginTop: 16 }}
              icon={<ThunderboltOutlined />}
            >
              AI智能提取 ({fileList.length} 个文件)
            </Button>
          </>
        )}

        {step === 'processing' && (
          <div className={styles.progressArea}>
            <Spin indicator={<LoadingOutlined style={{ fontSize: 40 }} spin />} />
            <p className={styles.progressText}>{progress}</p>
            <div className={styles.statusList}>
              {fileStatuses.map((fs, idx) => (
                <div key={idx} className={styles.statusItem}>
                  <div className={styles.statusLeft}>
                    {fs.status === 'pending' && <LoadingOutlined style={{ color: '#3b82f6' }} />}
                    {fs.status === 'success' && <CheckCircleOutlined style={{ color: '#10b981' }} />}
                    {fs.status === 'error' && <CloseCircleOutlined style={{ color: '#ef4444' }} />}
                    <span>{fs.name}</span>
                  </div>
                  <span className={styles.statusLabel}>
                    {fs.status === 'pending' && '等待处理'}
                    {fs.status === 'success' && `${fs.orders} 条订单`}
                    {fs.status === 'error' && '提取失败'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 'done' && (
          <div className={styles.doneArea}>
            <CheckCircleOutlined style={{ fontSize: 56, color: '#10b981' }} />
            <p style={{ fontSize: 18, fontWeight: 600, marginTop: 16 }}>{progress}</p>
            <p style={{ color: '#64748b', marginTop: 8 }}>数据已自动提取，点击下方按钮添加到台账</p>
            <Button type="primary" size="large" onClick={handleDone} style={{ marginTop: 20 }}>
              添加到台账
            </Button>
          </div>
        )}
      </div>
    </Modal>
  )
}

export default UploadDialog
