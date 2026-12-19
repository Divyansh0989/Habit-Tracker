export function exportArchive(data) {
  return JSON.stringify(data,null,2)
}
export function importArchive(json) {
  const d=JSON.parse(json)
  if(d.version!==1||!Array.isArray(d.habits)||!d.edits||!Array.isArray(d.books)||!Array.isArray(d.logs)||!Array.isArray(d.focus)||!Array.isArray(d.sessions)||!Array.isArray(d.principles)||!Array.isArray(d.goals)||!Array.isArray(d.wins)||!d.settings)throw new Error('Invalid archive')
  return d
}
