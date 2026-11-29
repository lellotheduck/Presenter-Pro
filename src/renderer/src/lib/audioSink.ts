// Tonausgabe für Videos in den Ausgabefenstern wählen (z. B. „Dante Virtual Soundcard“).
let label = ''
let deviceId: string | null = null
const videos = new Set<HTMLMediaElement>()

async function resolve(): Promise<void> {
  if (!label) {
    deviceId = ''
  } else {
    const devices = await navigator.mediaDevices?.enumerateDevices().catch(() => [])
    deviceId = devices?.find((d) => d.kind === 'audiooutput' && d.label.toLowerCase().includes(label.toLowerCase()))?.deviceId ?? ''
  }
  for (const v of videos) void apply(v)
}

async function apply(el: HTMLMediaElement): Promise<void> {
  const m = el as HTMLMediaElement & { setSinkId?: (id: string) => Promise<void> }
  if (deviceId !== null && m.setSinkId) await m.setSinkId(deviceId).catch(() => {})
}

export function setAudioOutput(l: string): void {
  if (l === label && deviceId !== null) return
  label = l
  void resolve()
}

/** ref-Callback für <video>-Elemente */
export function sinkRef(el: HTMLMediaElement | null): void {
  if (!el) return
  videos.add(el)
  void apply(el)
}
