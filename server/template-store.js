// ========== 模板数据存储（内存） ==========

let templates = [];

function generateId() {
  return `TPL-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`.toUpperCase();
}

function getAll() {
  return [...templates].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

function getById(id) {
  return templates.find((t) => t.id === id);
}

function getByCustomer(customerName) {
  return templates.find((t) => t.customerName === customerName || t.name.includes(customerName));
}

function create(data) {
  const now = new Date().toISOString();
  const template = { ...data, id: generateId(), createdAt: now, updatedAt: now };
  templates.push(template);
  return template;
}

function update(id, data) {
  const index = templates.findIndex((t) => t.id === id);
  if (index === -1) return null;
  templates[index] = { ...templates[index], ...data, updatedAt: new Date().toISOString() };
  return templates[index];
}

function remove(id) {
  const len = templates.length;
  templates = templates.filter((t) => t.id !== id);
  return templates.length < len;
}

module.exports = { getAll, getById, getByCustomer, create, update, remove };
