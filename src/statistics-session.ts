import { backendErrorCode } from "./backend-error";
import type { AnalysisRequest, AnalysisResult } from "./types";

type AnalysisTarget = Omit<AnalysisRequest, "analysisRevision">;

function matches(left: AnalysisTarget | undefined, right: AnalysisTarget): boolean {
  if (!left || left.generation !== right.generation || left.frame !== right.frame) return false;
  const a = left.roi, b = right.roi;
  return a === b || Boolean(a && b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);
}

/** One source analysis is shared by both dock placements and the detached window. */
export class StatisticsSession {
  private revision = 0;
  private active: AnalysisRequest | null = null;
  result: AnalysisResult | null = null;
  error: unknown = null;

  constructor(
    private readonly analyze: (request: AnalysisRequest) => Promise<AnalysisResult>,
    private readonly cancelAnalysis: (revision: number) => Promise<void>,
    private readonly changed: () => void,
  ) {}

  get loading(): boolean {
    return this.active !== null;
  }

  cancel(): void {
    if (!this.active) return;
    this.active = null;
    // A delayed IPC cancellation must not be able to publish an old result.
    void this.cancelAnalysis(++this.revision).catch(() => {});
  }

  clear(): void {
    this.cancel();
    this.result = null;
    this.error = null;
  }

  async request(target: AnalysisTarget): Promise<void> {
    if (matches(this.active ?? this.result?.snapshot, target)) return;
    const request = { ...target, analysisRevision: ++this.revision };
    this.active = request;
    this.result = null;
    this.error = null;
    this.changed();
    try {
      const result = await this.analyze(request);
      if (this.active !== request || result.snapshot.analysisRevision !== request.analysisRevision
        || !matches(result.snapshot, request)) return;
      this.result = result;
    } catch (error) {
      if (this.active !== request) return;
      const code = backendErrorCode(error);
      if (code !== "stale_analysis" && code !== "stale_generation") this.error = error;
    } finally {
      if (this.active === request) {
        this.active = null;
        this.changed();
      }
    }
  }
}
