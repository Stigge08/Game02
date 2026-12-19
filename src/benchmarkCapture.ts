// Exposed only by the dedicated benchmark build. No gameplay or networking authority.
export type BenchmarkFrame = {
  ms: number;
  calls: number;
  triangles: number;
  bodies: number;
  debris: number;
  heapBytes: number | null;
};
export type BenchmarkCapture = {
  ready: boolean;
  mapId: string | null;
  bots: number;
  connected: boolean;
  renderer: string;
  width: number;
  height: number;
  start: () => void;
  stop: () => BenchmarkFrame[];
};
declare global {
  interface Window { __game02Benchmark?: BenchmarkCapture; }
}
