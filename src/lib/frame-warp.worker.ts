/// <reference lib="webworker" />

import { warpFramePixels, type FrameMeshPin } from "@/lib/frame-mesh";

type SourceMessage = {
  type: "source";
  key: string;
  size: number;
  source: Uint8ClampedArray;
};

type WarpMessage = {
  type: "warp";
  id: number;
  key: string;
  radius: number;
  stretchX: number;
  stretchY: number;
  pins: FrameMeshPin[];
};

type Incoming = SourceMessage | WarpMessage;

let cache: { key: string; size: number; source: Uint8ClampedArray } | null = null;

self.onmessage = (event: MessageEvent<Incoming>) => {
  const data = event.data;
  if (data.type === "source") {
    cache = { key: data.key, size: data.size, source: data.source };
    return;
  }
  if (!cache || cache.key !== data.key) return;
  const output = warpFramePixels(cache.source, cache.size, {
    center: cache.size / 2,
    radius: data.radius,
    stretchX: data.stretchX,
    stretchY: data.stretchY,
    pins: data.pins,
  });
  (self as unknown as Worker).postMessage({ type: "warped", id: data.id, output }, [output.buffer]);
};
