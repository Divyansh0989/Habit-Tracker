type TrackRhythm = { bpm: number; beatTimes: number[]; hopSeconds: number; energy: number[] }
type Analysis = { version: number; tracks: Record<string, TrackRhythm> }

let analysis: Analysis | null = null
let loading: Promise<void> | null = null
let playback: { element: HTMLAudioElement; path: string } | null = null

export function loadAudioRhythm() {
  if (!loading) {
    loading = fetch('/music/audio-analysis.json')
      .then(response => response.ok ? response.json() : null)
      .then((data: Analysis | null) => {
        if (data?.version === 1 && data.tracks) analysis = data
      })
      .catch(() => {})
  }
  return loading
}

export function setRhythmPlayback(element: HTMLAudioElement | null, path = '') {
  playback = element ? { element, path } : null
}

// Read the media clock directly so seeking and pausing stay in sync.
export function readRhythmPulse(): number | null {
  if (!playback || playback.element.paused || playback.element.ended) return null
  const track = analysis?.tracks[playback.path]
  if (!track || !Array.isArray(track.beatTimes) || !Array.isArray(track.energy) ||
      !Number.isFinite(track.hopSeconds) || track.hopSeconds <= 0 || !track.energy.length) return null
  const time = playback.element.currentTime
  let low = 0, high = track.beatTimes.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (track.beatTimes[mid] <= time) low = mid + 1
    else high = mid
  }
  const beat = low ? track.beatTimes[low - 1] : -Infinity
  const frame = Math.min(track.energy.length - 1, Math.max(0, time / track.hopSeconds))
  const index = Math.floor(frame)
  const energy = track.energy[index] + ((track.energy[index + 1] ?? track.energy[index]) - track.energy[index]) * (frame - index)
  const pulse = Math.exp(-Math.max(0, time - beat) * 9) * (0.25 + 0.75 * energy)
  return Number.isFinite(pulse) ? Math.max(0, Math.min(1, pulse)) : null
}
