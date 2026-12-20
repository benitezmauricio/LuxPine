import { useEffect, useRef, useState } from 'react'
import { SkipForward, Volume2, VolumeX } from 'lucide-react'
import { useCopy } from './i18n'

type Song = { name: string; bpm: number; beatsPerBar: number; notes: string }

const songs: Song[] = [
  { name: 'Jingle Bells', bpm: 134, beatsPerBar: 4, notes: '64 64 64:2 64 64 64:2 64 67 60 62 64:4 65 65 65 65 65 64 64 64 67 67 65 62 60:4' },
  { name: 'Deck the Halls', bpm: 146, beatsPerBar: 4, notes: '67:1.5 65:.5 64 62 60 62 64 60 62:.5 64:.5 65:.5 62:.5 64:1.5 62:.5 60 59 60:2 67:1.5 65:.5 64 62 60 62 64 60 62:.5 64:.5 65:.5 62:.5 64:1.5 62:.5 60 59 60:2' },
  { name: 'We Wish You a Merry Christmas', bpm: 130, beatsPerBar: 3, notes: '67 72 72:.5 74:.5 72:.5 71:.5 69 69 69 74 74:.5 76:.5 74:.5 72:.5 71 67 67 76 76:.5 77:.5 76:.5 74:.5 72 69 67:.5 67:.5 69 74 71 72:3' },
  { name: 'Joy to the World', bpm: 136, beatsPerBar: 4, notes: '72:2 71:1.5 69:.5 67:3 65 64:2 62:2 60:3 67 69:3 69 71:3 71 72:4 72:.5 72:.5 71:.5 69:.5 67:2 67:.5 67:.5 65:.5 64:.5 62:2 72:2 71:1.5 69:.5 67:2 65 64:1.5 65:.5 64 62 60:4' },
  { name: 'O Christmas Tree', bpm: 140, beatsPerBar: 3, notes: '55 60 60:.5 60:.5 62 64 64:.5 64:.5 64 62 64 65 59 62 60:2 55 60 60:.5 60:.5 62 64 64:.5 64:.5 64 62 64 65 59 62 60:2 67:1.5 67:.5 64 69 67 67 65:1.5 65:.5 62 67 65 65 64 62 64 65 59 62 60:3' },
]

const desktopGain = 0.22
const touchGain = 0.625

function note(context: AudioContext, destination: AudioNode, pitch: number, time: number, length: number, strength: number, type: OscillatorType) {
  const oscillator = context.createOscillator()
  const envelope = context.createGain()
  oscillator.type = type
  oscillator.frequency.value = 440 * 2 ** ((pitch - 69) / 12)
  envelope.gain.setValueAtTime(0.001, time)
  envelope.gain.exponentialRampToValueAtTime(strength, time + 0.015)
  envelope.gain.exponentialRampToValueAtTime(0.001, time + length)
  oscillator.connect(envelope).connect(destination)
  oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect() }
  oscillator.start(time)
  oscillator.stop(time + length + 0.03)
  return oscillator
}

function synthesize(context: AudioContext, master: GainNode, song: Song, next: () => void) {
  const bus = context.createGain()
  bus.connect(master)
  const sources: AudioScheduledSourceNode[] = []
  const secondsPerBeat = 60 / song.bpm
  const start = context.currentTime + 0.025
  let beat = 0

  for (const entry of song.notes.split(' ')) {
    const [pitch, beats = 1] = entry.split(':').map(Number)
    const time = start + beat * secondsPerBeat
    sources.push(note(context, bus, pitch, time, 0.23 + beats * secondsPerBeat, 0.32, 'sine'))
    sources.push(note(context, bus, pitch + 12, time, 0.19, 0.075, 'sine'))
    if (beat % song.beatsPerBar === 0) {
      sources.push(note(context, bus, pitch - 24, time, 0.52, 0.16, 'triangle'))
    } else if (beat % 1 === 0) {
      sources.push(note(context, bus, pitch - 12, time + 0.07, 0.22, 0.06, 'triangle'))
    }
    beat += beats
  }

  const end = context.createConstantSource()
  end.offset.value = 0
  end.connect(bus)
  end.onended = next
  end.start(start)
  end.stop(start + beat * secondsPerBeat + 0.42)
  sources.push(end)
  return () => {
    end.onended = null
    for (const source of sources) source.stop()
    bus.disconnect()
  }
}

function createPlaylist(context: AudioContext, onTrack: (track: string | number) => void) {
  const audibleGain = window.matchMedia('(pointer: coarse)').matches ? touchGain : desktopGain
  const master = context.createGain()
  master.gain.value = audibleGain
  master.connect(context.destination)
  const audio = new Audio()
  context.createMediaElementSource(audio).connect(master)
  let index = 0
  let sequence = 0
  let stopSynth: (() => void) | undefined

  function stopTrack() {
    sequence += 1
    audio.onended = null
    audio.onerror = null
    audio.pause()
    stopSynth?.()
    stopSynth = undefined
  }

  function play(track: number) {
    stopTrack()
    index = track
    onTrack(index + 1)
    const current = sequence
    const fallback = () => {
      if (current !== sequence || stopSynth) return
      audio.pause()
      onTrack(songs[track].name)
      stopSynth = synthesize(context, master, songs[track], next)
    }
    audio.onerror = fallback
    audio.onended = next
    audio.src = import.meta.env.BASE_URL + 'audio/track-' + (index + 1) + '.mp3'
    void audio.play().catch(fallback)
  }

  function next() {
    play((index + 1) % songs.length)
  }

  function resumeContext() {
    if (context.state !== 'running' && context.state !== 'closed') void context.resume().catch(() => {})
  }

  return {
    play: () => play(0),
    next() {
      resumeContext()
      next()
    },
    resumePlayback() {
      resumeContext()
      if (!stopSynth && audio.paused && !audio.ended && audio.src) void audio.play().catch(() => {})
    },
    setMuted(muted: boolean) {
      const time = context.currentTime
      master.gain.cancelScheduledValues(time)
      master.gain.setValueAtTime(master.gain.value, time)
      master.gain.linearRampToValueAtTime(muted ? 0 : audibleGain, time + 0.12)
    },
    dispose() {
      stopTrack()
      audio.removeAttribute('src')
      audio.load()
      void context.close()
    },
  }
}

export function MusicToggle() {
  const t = useCopy()
  const playlist = useRef<ReturnType<typeof createPlaylist> | null>(null)
  const [started, setStarted] = useState(false)
  const [muted, setMuted] = useState(true)
  const [track, setTrack] = useState<string | number>('')
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => () => {
    playlist.current?.dispose()
    playlist.current = null
  }, [])

  useEffect(() => {
    function resumePlayback() {
      if (document.visibilityState === 'visible') playlist.current?.resumePlayback()
    }
    document.addEventListener('visibilitychange', resumePlayback)
    window.addEventListener('pageshow', resumePlayback)
    return () => {
      document.removeEventListener('visibilitychange', resumePlayback)
      window.removeEventListener('pageshow', resumePlayback)
    }
  }, [])

  async function toggle() {
    if (playlist.current) {
      const silence = !muted
      playlist.current.setMuted(silence)
      if (!silence) playlist.current.resumePlayback()
      setMuted(silence)
      return
    }

    if (!window.AudioContext) {
      setUnavailable(true)
      return
    }
    const context = new AudioContext()
    const session = createPlaylist(context, setTrack)
    playlist.current = session
    try {
      const resume = context.resume()
      session.play()
      await resume
      if (playlist.current !== session) return
      setStarted(true)
      setMuted(false)
      setUnavailable(false)
    } catch {
      if (playlist.current !== session) return
      session.dispose()
      playlist.current = null
      setUnavailable(true)
    }
  }

  const musicLabel = started && !muted ? t.mute : t.unmute
  const trackTitle = typeof track === 'number' ? t.track(track) : track
  return (
    <div className="music-control">
      {unavailable && <span role="status">{t.audioError}</span>}
      <div className="music-player" role="group" aria-label={t.playlist}>
        <button type="button" onClick={() => void toggle()} className={'music-button' + (!muted ? ' is-playing' : '')}
          aria-label={musicLabel} aria-pressed={!muted} title={musicLabel}>
          {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
        </button>
        <button type="button" className="music-button next-track" onClick={() => playlist.current?.next()}
          disabled={!started} aria-label={t.nextTrack} title={started ? t.nextTrack + ' · ' + trackTitle : t.nextTrack}>
          <SkipForward size={15} />
        </button>
      </div>
    </div>
  )
}
