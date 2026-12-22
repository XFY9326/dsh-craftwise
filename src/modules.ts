export const domains = [
  'using',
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

export function skillName(id: ModuleId) {
  return id === 'using' ? 'using-craftwise' : `craftwise-${id}`
}
