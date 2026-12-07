/** Reassigning even the same canvas dimensions clears its drawing buffer. */
export function resizeCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  ratio: number
) {
  const pixelWidth = Math.max(1, Math.round(width * ratio))
  const pixelHeight = Math.max(1, Math.round(height * ratio))
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight
}
