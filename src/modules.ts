export const domains = [
  'product',
  'architecture',
  'development',
  'design',
  'frontend',
  'quality',
  'knowledge',
  'research',
  'security',
  'delivery',
  'collaboration',
  'execution',
  'learning',
  'writing'
] as const

export type ModuleId = (typeof domains)[number]
