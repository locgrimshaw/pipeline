export function money(value: number | null | undefined): string {
  if (value == null) return '—'
  if (value >= 1_000_000) return `£${(value / 1_000_000).toFixed(1)}m`
  if (value >= 1_000) return `£${Math.round(value / 1_000)}k`
  return `£${value}`
}

export function date(value: string | null | undefined): string {
  if (!value) return '—'
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function ago(value: string | null | undefined): string {
  if (!value) return 'never'
  const hours = (Date.now() - new Date(value).getTime()) / 36e5
  if (hours < 1) return `${Math.round(hours * 60)} min ago`
  if (hours < 48) return `${Math.round(hours)}h ago`
  return `${Math.round(hours / 24)} days ago`
}

export function sectorLabel(s: string): string {
  return s.replace(/_/g, ' ')
}

export const SECTORS = [
  'aviation', 'rail', 'energy', 'data_centres',
  'education', 'healthcare', 'housing', 'civic',
]
