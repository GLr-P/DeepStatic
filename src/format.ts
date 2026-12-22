const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc']

/** Set by the settings page: numbers written out up to ten million. */
export const numbers = { full: false }

/** Short number: 950, 1.25K, 12.5M, 1.00e36. */
export function fmt(n: number): string {
  if (!Number.isFinite(n)) return '∞'
  const neg = n < 0
  const a = Math.abs(n)
  let out: string
  if (a < 1000) out = a < 10 ? (Math.round(a * 10) / 10).toString() : Math.floor(a).toString()
  else if (numbers.full && a < 1e7) out = Math.floor(a).toString().replace(/\B(?=(\d{3})+$)/g, ',')
  else {
    const tier = Math.floor(Math.log10(a) / 3)
    if (tier >= SUFFIX.length) out = a.toExponential(2)
    else {
      const v = a / 10 ** (tier * 3)
      out = (v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v).toString()) + SUFFIX[tier]
    }
  }
  return neg ? '-' + out : out
}

export const money = (n: number) => '$' + fmt(n)

export function fmtTime(sec: number): string {
  const s = Math.floor(sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s % 60}s`
  return `${s}s`
}
