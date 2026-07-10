export type OrderType = 'purchase' | 'sales' | 'unknown';

export interface Order {
  id: string;
  orderNumber: string;
  orderType: OrderType;
  supplier: string;
  buyer: string;
  customerName: string;
  orderDate: string;
  productName: string;
  quantity: number;
  unit: string;
  amount: number;
  contactPerson: string;
  deliveryDate: string;
  paymentMethod: string;
  sourceFile: string;
  fileUrl?: string;
  remark: string;
  createdAt: string;
  status: 'pending' | 'extracting' | 'completed' | 'error';
}

export type OrderFormData = Omit<Order, 'id' | 'createdAt' | 'status'>;

export interface OrderStats {
  total: number;
  pending: number;
  completed: number;
  totalAmount: number;
  monthAmount: number;
}

export const PAYMENT_METHOD_OPTIONS = ['现金', '转账', '支票', '月结', '货到付款', '预付'];

export const ORDER_STATUS_MAP: Record<string, string> = {
  pending: '待处理',
  extracting: '提取中',
  completed: '已完成',
  error: '提取失败',
};

export const UNIT_OPTIONS = ['件', '个', '套', '台', '箱', '批', '吨', '米', '卷', '只'];

export const LEDGER_FIELDS = [
  { key: 'orderNumber', label: '订单号' },
  { key: 'orderType', label: '订单类型' },
  { key: 'supplier', label: '供应方' },
  { key: 'buyer', label: '采购方' },
  { key: 'customerName', label: '客户名称' },
  { key: 'orderDate', label: '订单日期' },
  { key: 'productName', label: '产品名称' },
  { key: 'quantity', label: '数量' },
  { key: 'unit', label: '单位' },
  { key: 'amount', label: '金额' },
  { key: 'contactPerson', label: '联系人' },
  { key: 'deliveryDate', label: '交货日期' },
  { key: 'paymentMethod', label: '付款方式' },
  { key: 'remark', label: '备注' },
] as const;

export type LedgerFieldKey = typeof LEDGER_FIELDS[number]['key'];

export interface FieldMapping {
  ledgerField: LedgerFieldKey;
  sourceField: string;
  extractPattern?: string;
}

export interface OrderTemplate {
  id: string;
  name: string;
  customerName: string;
  description?: string;
  fieldMappings: FieldMapping[];
  sampleText?: string;
  sampleImage?: string;
  createdAt: string;
  updatedAt: string;
}

export type OrderTemplateFormData = Omit<OrderTemplate, 'id' | 'createdAt' | 'updatedAt'>;
