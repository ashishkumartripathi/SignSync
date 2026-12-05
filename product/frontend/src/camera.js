/**
 * Camera state machine.
 *
 * The states are the product's own vocabulary, and they are reported to the UI
 * verbatim: "live" is only ever said when a video track is actually flowing.
 * A label that claims a stream the page does not have is a lie the user cannot
 * check, so the state is derived from track events, not from the click.
 */

export const CameraState = {
  IDLE: 'idle',
  REQUESTING: 'requesting',
  LIVE: 'live',
  PAUSED: 'paused',
  DENIED: 'denied',
  UNAVAILABLE: 'unavailable',
}

export class CameraController {
  constructor(video) {
    this.video = video
    this.stream = null
    this.state = CameraState.IDLE
    this.listeners = new Set()
    this._onTrackEnded = () => this.stop('unavailable')
  }

  onChange(listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  _emit() {
    for (const listener of this.listeners) listener(this.state)
  }

  _set(state) {
    this.state = state
    this._emit()
  }

  get active() {
    return this.state === CameraState.LIVE
  }

  async start() {
    if (this.stream) return this.state
    if (!navigator.mediaDevices?.getUserMedia) {
      this._set(CameraState.UNAVAILABLE)
      return this.state
    }

    this._set(CameraState.REQUESTING)
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      })
      this.video.srcObject = this.stream
      await this.video.play()
      for (const track of this.stream.getVideoTracks()) {
        track.addEventListener('ended', this._onTrackEnded)
      }
      this._set(CameraState.LIVE)
    } catch (error) {
      this.stream = null
      this._set(
        error && (error.name === 'NotAllowedError' || error.name === 'SecurityError')
          ? CameraState.DENIED
          : CameraState.UNAVAILABLE,
      )
    }
    return this.state
  }

  pause() {
    if (this.state !== CameraState.LIVE) return
    for (const track of this.stream?.getVideoTracks() || []) track.enabled = false
    this._set(CameraState.PAUSED)
  }

  resume() {
    if (this.state !== CameraState.PAUSED) return
    for (const track of this.stream?.getVideoTracks() || []) track.enabled = true
    this._set(CameraState.LIVE)
  }

  stop(reason = CameraState.IDLE) {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.removeEventListener('ended', this._onTrackEnded)
        track.stop()
      }
    }
    this.stream = null
    this.video.srcObject = null
    this._set(reason)
  }

  /** Draw the current frame to a canvas and return it as a JPEG blob. */
  async grab({ maxWidth = 640, quality = 0.82 } = {}) {
    const width = this.video.videoWidth
    const height = this.video.videoHeight
    if (!width || !height) return null

    const scale = Math.min(1, maxWidth / width)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const context = canvas.getContext('2d')
    context.drawImage(this.video, 0, 0, canvas.width, canvas.height)

    return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  }
}
