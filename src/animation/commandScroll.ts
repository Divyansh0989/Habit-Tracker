export function getCommandScrollProgress() {
  const stage = document.getElementById('command-stage')
  if (!stage) return 0
  const range = Math.max(stage.offsetHeight - window.innerHeight, 1)
  return Math.max(0, Math.min((window.scrollY - stage.offsetTop) / range, 1))
}
