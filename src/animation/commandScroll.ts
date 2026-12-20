export function getCommandScrollProgress() {
  const stageContainer = document.getElementById('command-stage')
  if (!stageContainer) return 0
  const rect = stageContainer.getBoundingClientRect()
  const maxScroll = Math.max(rect.height - window.innerHeight, 1)
  return Math.max(0, Math.min(-rect.top / maxScroll, 1))
}
