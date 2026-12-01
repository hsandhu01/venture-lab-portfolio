export const scenarios = [
  { schemaVersion: 1, id: 'corner-coffee', name: 'Corner Coffee', product: 'coffee', description: 'Turn a neighborhood coffee cart into a profitable business.', days: 14, startingCash: 120000, basePrice: 600, unitCost: 170, rent: 6500, baseDemand: 45, capacity: 90, volatility: 25 },
  { schemaVersion: 1, id: 'print-club', name: 'Print Club', product: 'prints', description: 'Find the right price for an independent art print studio.', days: 14, startingCash: 200000, basePrice: 2400, unitCost: 750, rent: 12000, baseDemand: 18, capacity: 45, volatility: 35 }
];

export const fields = {
  days: [3, 60], startingCash: [10000, 10000000], basePrice: [100, 100000], unitCost: [1, 100000],
  rent: [0, 1000000], baseDemand: [1, 1000], capacity: [1, 2000], volatility: [0, 80]
};

export function validateScenario(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Scenario must be an object.');
  const allowed = new Set(['schemaVersion', 'id', 'name', 'product', 'description', ...Object.keys(fields)]);
  for (const key of Object.keys(value)) if (!allowed.has(key)) throw new Error(`Unknown scenario field: ${key}`);
  if (value.schemaVersion !== 1) throw new Error('Unsupported scenario schema version.');
  for (const key of ['id', 'name', 'product', 'description']) {
    if (typeof value[key] !== 'string' || !value[key].trim() || value[key].length > 180) throw new Error(`${key} must be 1–180 characters.`);
  }
  if (!/^[a-z0-9-]{1,60}$/.test(value.id)) throw new Error('ID must use lowercase letters, numbers and hyphens.');
  for (const [key, [min, max]] of Object.entries(fields)) {
    if (!Number.isSafeInteger(value[key]) || value[key] < min || value[key] > max) throw new Error(`${key} must be an integer from ${min} to ${max}.`);
  }
  if (value.unitCost >= value.basePrice) throw new Error('Unit cost must be below the reference price.');
  return Object.freeze(structuredClone(value));
}
