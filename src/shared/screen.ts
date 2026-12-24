/** Maps a normalized landmark onto the screen, matching the preview's CSS object-fit: cover and mirroring. */
export function toScreen(video: HTMLVideoElement, mirrored: boolean) {
  const vw = video.videoWidth
  const vh = video.videoHeight
  const box = video.getBoundingClientRect()
  const scale = Math.max(box.width / vw, box.height / vh)
  return (p: { x: number; y: number }) => ({
    x: (mirrored ? 1 - p.x : p.x) * vw * scale + (box.width - vw * scale) / 2,
    y: p.y * vh * scale + (box.height - vh * scale) / 2,
  })
}
