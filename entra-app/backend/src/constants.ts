// В SQL Server нет нативных enum, поэтому перечисления заданы строковыми
// константами. Значения хранятся в БД как строки (NVARCHAR).

export const Role = {
  ADMINISTRATOR: 'ADMINISTRATOR',
  OPERATOR: 'OPERATOR',
  VIEWER: 'VIEWER',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const Category = {
  NKT: 'NKT',
  PACKER: 'PACKER',
  AGRP: 'AGRP',
} as const;
export type Category = (typeof Category)[keyof typeof Category];

export const Bucket = {
  BASE: 'BASE',
  FIELD: 'FIELD',
  WELLHEAD: 'WELLHEAD',
  INWELL: 'INWELL',
  REPAIR: 'REPAIR', // в ремонте (возвращается в оборот после ремонта)
  SPECIAL: 'SPECIAL', // брак (из оборота выведено)
} as const;
export type Bucket = (typeof Bucket)[keyof typeof Bucket];

export const SiteType = {
  BASE: 'BASE',
  FIELD: 'FIELD',
  WELL: 'WELL',
  OTHER: 'OTHER',
} as const;
export type SiteType = (typeof SiteType)[keyof typeof SiteType];

export const OperationType = {
  INITIAL: 'INITIAL',
  IMPORT: 'IMPORT',
  MOVE: 'MOVE',
  ADJUST: 'ADJUST',
  INVENTORY: 'INVENTORY',
  WRITEOFF: 'WRITEOFF',
  REVERSAL: 'REVERSAL',
} as const;
export type OperationType = (typeof OperationType)[keyof typeof OperationType];

export const ImportStatus = {
  PENDING: 'PENDING',
  APPLIED: 'APPLIED',
  CANCELLED: 'CANCELLED',
} as const;
export type ImportStatus = (typeof ImportStatus)[keyof typeof ImportStatus];

export const ImportRowAction = {
  NEW: 'NEW',
  UPDATE: 'UPDATE',
  UNCHANGED: 'UNCHANGED',
  ERROR: 'ERROR',
} as const;
export type ImportRowAction = (typeof ImportRowAction)[keyof typeof ImportRowAction];

export const InventoryStatus = {
  OPEN: 'OPEN',
  COMPLETED: 'COMPLETED',
  APPROVED: 'APPROVED',
  CANCELLED: 'CANCELLED',
} as const;
export type InventoryStatus = (typeof InventoryStatus)[keyof typeof InventoryStatus];
