// Exposed only by the dedicated benchmark build. No gameplay or networking authority.
export type BenchmarkFrame = {
  ms: number;
  updateMs: number;
  simulationMs: number;
  rigMs: number;
  renderMs: number;
  rigs: number;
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
