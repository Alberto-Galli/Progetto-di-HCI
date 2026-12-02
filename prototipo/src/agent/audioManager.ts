/**
 * Browser Audio Manager for Gemini Live API:
 * - Microphone capture via getUserMedia + AudioWorklet (loaded via Blob URL for Vite compatibility)
 *   converting audio to 16 kHz mono PCM 16-bit little-endian encoded as base64.
 * - Gapless playback of incoming 24 kHz mono PCM 16-bit little-endian chunks on AudioContext.
 * - Instant barge-in via clearPlaybackQueue().
 */

const WORKLET_CODE = `
class Pcm16kCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetSampleRate = 16000;
    this.chunkSize = 1600; // 100ms at 16kHz
    this.buffer = new Int16Array(this.chunkSize);
    this.bufferOffset = 0;
    this.resamplePhase = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const channelData = input[0];
    const ratio = sampleRate / this.targetSampleRate;

    let idx = this.resamplePhase;
    while (idx < channelData.length) {
      const i0 = Math.floor(idx);
      const i1 = Math.min(i0 + 1, channelData.length - 1);
      const frac = idx - i0;
      const sample = channelData[i0] * (1 - frac) + channelData[i1] * frac;
      const clamped = Math.max(-1, Math.min(1, sample));
      this.buffer[this.bufferOffset++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;

      if (this.bufferOffset >= this.chunkSize) {
        const out = this.buffer.slice(0);
        this.port.postMessage(out.buffer, [out.buffer]);
        this.bufferOffset = 0;
      }

      idx += ratio;
    }

    this.resamplePhase = idx - channelData.length;
    return true;
  }
}

registerProcessor('pcm-16k-capture-processor', Pcm16kCaptureProcessor);
`;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64ToInt16Array(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
}

export class AudioManager {
  private captureContext: AudioContext | null = null;
  private playbackContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private workletBlobUrl: string | null = null;

  private activeSources = new Set<AudioBufferSourceNode>();
  private nextPlaybackTime = 0;
  private isCapturing = false;

  /**
   * Starts microphone capture and streams 16kHz PCM16LE base64 chunks + RMS volume to onAudioChunk.
   */
  async startCapture(onAudioChunk: (base64Pcm16k: string, rms: number) => void): Promise<void> {
    if (this.isCapturing) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Il browser non supporta la cattura audio (getUserMedia non disponibile).');
    }

    this.mediaStream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });

    this.captureContext = new AudioContext();
    if (this.captureContext.state === 'suspended') {
      await this.captureContext.resume();
    }

    const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
    this.workletBlobUrl = URL.createObjectURL(blob);
    await this.captureContext.audioWorklet.addModule(this.workletBlobUrl);

    this.sourceNode = this.captureContext.createMediaStreamSource(this.mediaStream);
    this.analyserNode = this.captureContext.createAnalyser();
    this.analyserNode.fftSize = 256;
    this.analyserNode.smoothingTimeConstant = 0.72;
    this.analyserData = new Uint8Array(new ArrayBuffer(this.analyserNode.fftSize));

    this.workletNode = new AudioWorkletNode(this.captureContext, 'pcm-16k-capture-processor');

    this.workletNode.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
      if (!this.isCapturing) return;
      const samples = new Int16Array(event.data);
      let sumSquares = 0;
      for (let i = 0; i < samples.length; i++) {
        const norm = samples[i] / 0x8000;
        sumSquares += norm * norm;
      }
      const rms = samples.length > 0 ? Math.sqrt(sumSquares / samples.length) : 0;
      const base64 = arrayBufferToBase64(event.data);
      onAudioChunk(base64, rms);
    };

    // Connect through a silent gain node so the worklet stays active without echoing mic audio
    const silentGain = this.captureContext.createGain();
    silentGain.gain.value = 0;
    this.sourceNode.connect(this.analyserNode);
    this.sourceNode.connect(this.workletNode);
    this.workletNode.connect(silentGain);
    silentGain.connect(this.captureContext.destination);

    this.ensurePlaybackContext();
    this.isCapturing = true;
  }

  private ensurePlaybackContext(): AudioContext {
    if (!this.playbackContext || this.playbackContext.state === 'closed') {
      this.playbackContext = new AudioContext({ sampleRate: 24000 });
      this.nextPlaybackTime = 0;
    }
    if (this.playbackContext.state === 'suspended') {
      void this.playbackContext.resume();
    }
    return this.playbackContext;
  }

  /**
   * Decodes a 24kHz PCM16LE base64 chunk and schedules it gaplessly on the 24kHz AudioContext.
   */
  enqueuePlaybackChunk(base64Pcm24k: string): void {
    if (!base64Pcm24k) return;
    const ctx = this.ensurePlaybackContext();
    const pcm16 = base64ToInt16Array(base64Pcm24k);
    if (pcm16.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, pcm16.length, 24000);
    const channel = audioBuffer.getChannelData(0);
    for (let i = 0; i < pcm16.length; i++) {
      channel[i] = pcm16[i] / 0x8000;
    }

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.015, this.nextPlaybackTime);
    this.nextPlaybackTime = startAt + audioBuffer.duration;

    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
    };

    source.start(startAt);
  }

  /**
   * Reads real-time normalized microphone volume (0..1) from the AnalyserNode.
   */
  getMicVolume(): number {
    if (!this.isCapturing || !this.analyserNode || !this.analyserData) {
      return 0;
    }
    this.analyserNode.getByteTimeDomainData(this.analyserData);
    let sumSquares = 0;
    for (let i = 0; i < this.analyserData.length; i++) {
      const normalized = (this.analyserData[i] - 128) / 128;
      sumSquares += normalized * normalized;
    }
    const rms = Math.sqrt(sumSquares / this.analyserData.length);
    // Boost slightly for responsive visual feedback, clamped to [0, 1]
    return Math.min(1, rms * 4.5);
  }

  /**
   * Returns true if any model audio chunk is currently playing or scheduled.
   */
  isPlaybackActive(): boolean {
    return this.activeSources.size > 0;
  }

  /**
   * Plays a subtle 2-tone chime for wake-word activation or silence auto-stop.
   */
  static playChime(kind: 'activate' | 'deactivate'): void {
    try {
      const ctx = new AudioContext();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      if (kind === 'activate') {
        osc.frequency.setValueAtTime(587.33, now); // D5
        osc.frequency.setValueAtTime(880, now + 0.08); // A5
      } else {
        osc.frequency.setValueAtTime(659.25, now); // E5
        osc.frequency.setValueAtTime(440, now + 0.08); // A4
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
      osc.onended = () => {
        void ctx.close();
      };
    } catch {
      // Ignore audio chime errors if autoplay policy blocks it
    }
  }

  /**
   * Immediately halts all queued/playing model audio for instant barge-in.
   */
  clearPlaybackQueue(): void {
    for (const source of this.activeSources) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    this.activeSources.clear();
    if (this.playbackContext) {
      this.nextPlaybackTime = this.playbackContext.currentTime;
    } else {
      this.nextPlaybackTime = 0;
    }
  }

  /**
   * Stops microphone capture, clears playback queue, and releases all audio resources.
   */
  async stop(): Promise<void> {
    this.isCapturing = false;
    this.clearPlaybackQueue();

    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      this.workletNode.disconnect();
      this.workletNode = null;
    }

    if (this.analyserNode) {
      this.analyserNode.disconnect();
      this.analyserNode = null;
    }
    this.analyserData = null;

    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }

    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }

    if (this.workletBlobUrl) {
      URL.revokeObjectURL(this.workletBlobUrl);
      this.workletBlobUrl = null;
    }

    if (this.captureContext && this.captureContext.state !== 'closed') {
      await this.captureContext.close();
    }
    this.captureContext = null;

    if (this.playbackContext && this.playbackContext.state !== 'closed') {
      await this.playbackContext.close();
    }
    this.playbackContext = null;
  }
}
