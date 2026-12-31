const scores = new WeakSet<File>()
export async function exampleScore() {
  const response = await fetch('./maps/Coast.m4a')
  if (!response.ok) throw new Error('Sample soundtrack unavailable')
  const track = new File([await response.blob()], 'Coast.m4a', { type: 'audio/mp4' })
  scores.add(track)
  return track
}
export function isScore(audio: File) {
  return scores.has(audio)
}
