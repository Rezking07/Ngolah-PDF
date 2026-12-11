import {
  ALL_FORMATS, BlobSource, BufferTarget, canEncodeAudio, Conversion, getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec, Input, Mp3OutputFormat, Mp4OutputFormat, Output, type AudioCodec,
} from 'mediabunny'

/**
 * Video & audio di browser dengan Mediabunny (WebCodecs): encoder bawaan browser dipakai,
 * jadi tidak perlu mengunduh ffmpeg dan file tidak keluar dari perangkat.
 */

export type VideoLevel = 'low' | 'medium' | 'high'

/** Tinggi maksimum (sisi pendek) dan bitrate video per tingkat kompresi. */
export const VIDEO_LEVELS: Record<VideoLevel, { maxShort: number; bitsPerPixel: number; audioBitrate: number }> = {
  low: { maxShort: 1080, bitsPerPixel: 0.1, audioBitrate: 128_000 },
  medium: { maxShort: 720, bitsPerPixel: 0.075, audioBitrate: 96_000 },
  high: { maxShort: 480, bitsPerPixel: 0.06, audioBitrate: 64_000 },
}

export class MediaUnsupportedError extends Error {
  reason: 'no-video' | 'no-audio' | 'no-encoder' | 'format'
  constructor(reason: MediaUnsupportedError['reason']) {
    super(reason)
    this.reason = reason
    this.name = 'MediaUnsupportedError'
  }
}

/** Ukuran keluaran: sisi pendek dibatasi, tidak pernah diperbesar, selalu genap. */
export function targetSize(width: number, height: number, maxShort: number) {
  const scale = Math.min(1, maxShort / Math.min(width, height))
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2)
  return { width: even(width), height: even(height) }
}

/** Bitrate video dari jumlah piksel per detik, dibatasi supaya wajar. */
export function videoBitrate(width: number, height: number, fps: number, bitsPerPixel: number) {
  const b = width * height * Math.min(Math.max(fps, 15), 60) * bitsPerPixel
  return Math.round(Math.min(Math.max(b, 250_000), 8_000_000))
}

function openInput(file: Blob) {
  return new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
}

async function run(conversion: Conversion, onProgress?: (f: number) => void) {
  if (!conversion.isValid) {
    const reasons = conversion.discardedTracks.map((d) => d.reason)
    throw new MediaUnsupportedError(reasons.includes('no_encodable_target_codec') ? 'no-encoder' : 'format')
  }
  conversion.onProgress = (p) => onProgress?.(p)
  await conversion.execute()
}

export async function compressVideo(file: Blob, level: VideoLevel, onProgress?: (f: number) => void): Promise<Blob> {
  const input = openInput(file)
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => {
      throw new MediaUnsupportedError('format')
    })
    if (!track) throw new MediaUnsupportedError('no-video')
    const cfg = VIDEO_LEVELS[level]
    // Ukuran setelah rotasi, supaya video potret tetap potret.
    const size = targetSize(track.displayWidth, track.displayHeight, cfg.maxShort)
    const stats = await track.computePacketStats(120).catch(() => null)
    const fps = stats?.averagePacketRate || 30
    const bitrate = videoBitrate(size.width, size.height, fps, cfg.bitsPerPixel)

    const format = new Mp4OutputFormat({ fastStart: 'in-memory' })
    const videoCodec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1', 'hevc'], { ...size, bitrate })
    if (!videoCodec) throw new MediaUnsupportedError('no-encoder')
    const audioCodec = await getFirstEncodableAudioCodec(['aac', 'opus'] as AudioCodec[], { bitrate: cfg.audioBitrate })

    const output = new Output({ format, target: new BufferTarget() })
    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      video: { width: size.width, height: size.height, fit: 'fill', codec: videoCodec, bitrate, forceTranscode: true },
      audio: audioCodec ? { codec: audioCodec, bitrate: cfg.audioBitrate, forceTranscode: true } : { discard: true },
      showWarnings: false,
    })
    await run(conversion, onProgress)
    const buf = output.target.buffer
    if (!buf) throw new MediaUnsupportedError('format')
    return new Blob([buf], { type: 'video/mp4' })
  } finally {
    input.dispose()
  }
}

let mp3Ready: Promise<void> | null = null
/** Browser tidak punya encoder MP3 bawaan; pasang encoder WASM bila perlu (dimuat sekali). */
function ensureMp3Encoder() {
  mp3Ready ??= (async () => {
    if (await canEncodeAudio('mp3')) return
    const { registerMp3Encoder } = await import('@mediabunny/mp3-encoder')
    registerMp3Encoder()
  })()
  return mp3Ready
}

export async function extractMp3(file: Blob, bitrate: number, onProgress?: (f: number) => void): Promise<Blob> {
  await ensureMp3Encoder()
  const input = openInput(file)
  try {
    const track = await input.getPrimaryAudioTrack().catch(() => {
      throw new MediaUnsupportedError('format')
    })
    if (!track) throw new MediaUnsupportedError('no-audio')
    const output = new Output({ format: new Mp3OutputFormat(), target: new BufferTarget() })
    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      video: { discard: true },
      audio: { codec: 'mp3', bitrate },
      showWarnings: false,
    })
    await run(conversion, onProgress)
    const buf = output.target.buffer
    if (!buf) throw new MediaUnsupportedError('format')
    return new Blob([buf], { type: 'audio/mpeg' })
  } finally {
    input.dispose()
  }
}

/** Durasi (detik) untuk ditampilkan di daftar file; null bila tidak terbaca. */
export async function probeDuration(file: Blob): Promise<number | null> {
  const input = openInput(file)
  try {
    return await input.computeDuration()
  } catch {
    return null
  } finally {
    input.dispose()
  }
}
