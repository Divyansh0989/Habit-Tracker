export function getCommandScrollProgress() {
  const viewport = Math.max(window.innerHeight, 1)
  return Math.max(0, Math.min(window.scrollY / viewport, 1))
}
