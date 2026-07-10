// ========== 订单数据存储（内存） ==========

let orders = [];

function generateId() {
  return `ORD-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`.toUpperCase();
}

function getAll() {
  return [...orders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

function getById(id) {
  return orders.find((o) => o.id === id);
}

function create(data) {
  const order = {
    ...data,
    id: generateId(),
    createdAt: new Date().toISOString(),
    status: data.sourceFile ? 'completed' : 'pending',
  };
  orders.push(order);
  return order;
}

function createBatch(dataList) {
  const newOrders = dataList.map((data) => ({
    ...data,
    id: generateId(),
    createdAt: new Date().toISOString(),
    status: 'completed',
  }));
  orders.push(...newOrders);
  return newOrders;
}

function update(id, data) {
  const index = orders.findIndex((o) => o.id === id);
  if (index === -1) return null;
  orders[index] = { ...orders[index], ...data };
  return orders[index];
}

function remove(id) {
  const len = orders.length;
  orders = orders.filter((o) => o.id !== id);
  return orders.length < len;
}

function removeBatch(ids) {
  const idSet = new Set(ids);
  const len = orders.length;
  orders = orders.filter((o) => !idSet.has(o.id));
  return len - orders.length;
}

function getStats() {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  return {
    total: orders.length,
    pending: orders.filter((o) => o.status === 'pending' || o.status === 'error').length,
    completed: orders.filter((o) => o.status === 'completed').length,
    totalAmount: orders.reduce((sum, o) => sum + (o.amount || 0), 0),
    monthAmount: orders
      .filter((o) => o.createdAt >= monthStart)
      .reduce((sum, o) => sum + (o.amount || 0), 0),
  };
}

module.exports = { getAll, getById, create, createBatch, update, remove, removeBatch, getStats };
