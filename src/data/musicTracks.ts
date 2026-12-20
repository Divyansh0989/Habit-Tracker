export type MusicTrack = { id: string; title: string; subtitle: string; filePath: string; duration: number }

// Drop your own MP3 files into public/music/ using the filenames below.
// Duration is in seconds. Zero lets the player read it from the file metadata.
export const musicTracks: MusicTrack[] = [
  { id: '1', title: 'First Leap', subtitle: 'Opening memory', filePath: '/music/track-1.mp3', duration: 0 },
  { id: '2', title: 'Great Responsibility', subtitle: 'A defining lesson', filePath: '/music/track-2.mp3', duration: 0 },
  { id: '3', title: 'Rain Over Queens', subtitle: 'City at dusk', filePath: '/music/track-3.mp3', duration: 0 },
  { id: '4', title: 'Night Swing', subtitle: 'After-hours memory', filePath: '/music/track-4.mp3', duration: 0 },
  { id: '5', title: 'Final Stand', subtitle: 'Closing memory', filePath: '/music/track-5.mp3', duration: 0 },
]
