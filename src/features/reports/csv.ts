/** Without this Excel reads ₹ and Tamil names as broken letters. */
const UTF8_MARK = '\uFEFF'

export function downloadCsv(name: string, headers: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
  const csv = [headers, ...rows].map((r) => r.map(esc).join(',')).join('\n')
  save(`${name}.csv`, new Blob([UTF8_MARK + csv], { type: 'text/csv' }))
}

export function downloadJson(fileName: string, data: unknown) {
  save(fileName, new Blob([JSON.stringify(data)], { type: 'application/json' }))
}

function save(fileName: string, file: Blob) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}
