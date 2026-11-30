const ICE_SERVERS = [{ urls: "stun:stun.cloudflare.com:3478" }];
const ICE_GATHER_TIMEOUT_MS = 3000;
const HEARTBEAT_INTERVAL_MS = 2_000;
const PEER_IDLE_TIMEOUT_MS = 10_000;
const HEARTBEAT = 2;
const GOODBYE = 3;
const FRAME_BYTES = 16_384;
const MAX_MESSAGE_BYTES = 1024 * 1024;
const MAX_BUFFERED_BYTES = 2 * MAX_MESSAGE_BYTES;

export class DirectPeer {
  private readonly connection = new RTCPeerConnection({
    iceServers: ICE_SERVERS,
  });
  private channel?: RTCDataChannel;
  private chunks: Uint8Array[] = [];
  private receivedBytes = 0;
  private closed = false;
  private heartbeat?: ReturnType<typeof setInterval>;
  private lastReceivedAt = 0;

  constructor(
    private readonly onOpen: () => void,
    private readonly onMessage: (data: Uint8Array<ArrayBuffer>) => void,
    private readonly onClose: () => void,
  ) {
    this.connection.addEventListener("datachannel", ({ channel }) => {
      if (this.channel || channel.label !== "game") {
        channel.close();
        return;
      }
      this.attach(channel);
    });
    this.connection.addEventListener("connectionstatechange", () => {
      if (this.connection.connectionState === "failed") this.close();
    });
  }

  public async offer(): Promise<string> {
    this.attach(this.connection.createDataChannel("game"));
    return this.gather(await this.connection.createOffer());
  }

  public async answer(sdp: string): Promise<string> {
    await this.connection.setRemoteDescription({ type: "offer", sdp });
    return this.gather(await this.connection.createAnswer());
  }

  public async acceptAnswer(sdp: string): Promise<void> {
    await this.connection.setRemoteDescription({ type: "answer", sdp });
  }

  public send(packet: Uint8Array): void {
    const channel = this.channel;
    if (channel?.readyState !== "open") return;
    if (
      packet.length > MAX_MESSAGE_BYTES ||
      channel.bufferedAmount > MAX_BUFFERED_BYTES
    ) {
      this.close();
      return;
    }

    // Chunk ordered messages for browsers with smaller SCTP message limits.
    const chunkSize = FRAME_BYTES - 1;
    try {
      for (let offset = 0; offset < packet.length; offset += chunkSize) {
        const chunk = packet.subarray(offset, offset + chunkSize);
        const frame = new Uint8Array(chunk.length + 1);
        frame[0] = offset + chunk.length < packet.length ? 1 : 0;
        frame.set(chunk, 1);
        channel.send(frame);
      }
    } catch {
      this.close();
    }
  }

  public close(): void {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.heartbeat);
    const channel = this.channel;
    if (channel?.readyState === "open") {
      try {
        channel.send(Uint8Array.of(GOODBYE));
      } catch {
        // The remote peer will also notice when its heartbeat expires.
      }
      channel.close();
      setTimeout(() => this.connection.close(), 500);
    } else {
      this.connection.close();
    }
    this.chunks = [];
    this.onClose();
  }

  private attach(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.binaryType = "arraybuffer";
    channel.addEventListener("open", () => {
      if (this.closed) return;
      this.lastReceivedAt = performance.now();
      this.heartbeat = setInterval(() => {
        if (
          channel.readyState !== "open" ||
          performance.now() - this.lastReceivedAt > PEER_IDLE_TIMEOUT_MS
        ) {
          this.close();
          return;
        }
        try {
          channel.send(Uint8Array.of(HEARTBEAT));
        } catch {
          this.close();
        }
      }, HEARTBEAT_INTERVAL_MS);
      this.onOpen();
    });
    channel.addEventListener("close", () => this.close());
    channel.addEventListener("error", () => this.close());
    channel.addEventListener("message", ({ data }: MessageEvent<unknown>) => {
      if (this.closed) return;
      if (
        !(data instanceof ArrayBuffer) ||
        data.byteLength === 0 ||
        data.byteLength > FRAME_BYTES
      ) {
        this.close();
        return;
      }
      this.lastReceivedAt = performance.now();
      const frame = new Uint8Array(data);
      if (frame.length === 1 && frame[0] === HEARTBEAT) return;
      if (frame.length === 1 || (frame[0] !== 0 && frame[0] !== 1)) {
        this.close();
        return;
      }
      const chunk = frame.subarray(1);
      if (this.chunks.length === 0 && frame[0] === 0) {
        this.onMessage(chunk);
        return;
      }
      this.receivedBytes += chunk.length;
      if (this.receivedBytes > MAX_MESSAGE_BYTES) {
        this.close();
        return;
      }
      this.chunks.push(chunk);
      if (frame[0] === 1) return;

      const packet = new Uint8Array(this.receivedBytes);
      let offset = 0;
      for (const part of this.chunks) {
        packet.set(part, offset);
        offset += part.length;
      }
      this.chunks = [];
      this.receivedBytes = 0;
      this.onMessage(packet);
    });
  }

  private async gather(
    description: RTCSessionDescriptionInit,
  ): Promise<string> {
    await this.connection.setLocalDescription(description);
    if (this.connection.iceGatheringState !== "complete") {
      await new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          this.connection.removeEventListener("icegatheringstatechange", check);
          resolve();
        };
        const check = () => {
          if (this.connection.iceGatheringState === "complete") finish();
        };
        const timer = setTimeout(finish, ICE_GATHER_TIMEOUT_MS);
        this.connection.addEventListener("icegatheringstatechange", check);
      });
    }
    const sdp = this.connection.localDescription?.sdp;
    if (!sdp || this.closed) throw new Error("Peer negotiation ended");
    return sdp;
  }
}
