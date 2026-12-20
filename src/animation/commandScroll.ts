export function getCommandScrollProgress() {
  return Math.max(0, Math.min(window.scrollY / Math.max(window.innerHeight * 0.75, 1), 1))
}
