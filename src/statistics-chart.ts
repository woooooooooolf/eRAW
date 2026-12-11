import { t } from "./i18n";
import type {
  AnalysisResult,
  GroupStatistics,
} from "./types";
import {
  histogramSeriesData,
  STATISTICS_LINE_SAMPLING,
  maximumHistogramDisplayCount,
  profileSeriesData,
  profileValueDomain,
  shouldShowProfileMarkers,
  statisticsAxisRangesEqual,
  type HistogramDatum,
} from "./statistics-chart-data";
import {
  profileHoverAtCoordinate,
  profilePointAtCoordinate,
  type StatisticsProfileHover,
} from "./statistics-link";
import {
  normalizeStatisticsRange,
  type StatisticsAxisRange,
  type StatisticsChartKey,
  type StatisticsViewState,
} from "./statistics-view-state";
import type { ImagePoint } from "./viewport-transform";

type EChartsRuntime = typeof import("./statistics-chart-runtime")["echarts"];
type ChartInstance = ReturnType<EChartsRuntime["init"]>;
type ChartOption = Parameters<ChartInstance["setOption"]>[0];
type StatisticsAxis = "x" | "y";

interface TooltipSeriesParameter {
  marker?: string;
  seriesName?: string;
  data?: HistogramDatum | [number, number | null];
  value?: [number, number | null];
}

interface ChartDomains {
  x: StatisticsAxisRange;
  y: StatisticsAxisRange;
}

interface ProfileRenderContext {
  chart: ChartInstance;
  groups: GroupStatistics[];
  profile: "rowProfile" | "columnProfile";
  colors: Record<string, string>;
  markerFill: string;
}

interface DataZoomEventItem {
  dataZoomId?: string;
  dataZoomIndex?: number;
  start?: number;
  end?: number;
}

interface DataZoomEvent extends DataZoomEventItem {
  batch?: DataZoomEventItem[];
}

interface AxisPointerUpdateEvent {
  axesInfo?: Array<{
    axisDim?: string;
    axisIndex?: number;
    value?: unknown;
  }>;
}

interface StatisticsChartCallbacks {
  onRangeChange(chart: StatisticsChartKey, axis: StatisticsAxis, range: StatisticsAxisRange | null): void;
  onProfileHover(hover: StatisticsProfileHover | null): void;
  onRenderStart(): void;
  onRenderError(chart: StatisticsChartKey, error: unknown): void;
  onRenderRecovery(chart: StatisticsChartKey): void;
}

let runtimePromise: Promise<EChartsRuntime> | null = null;

function loadECharts(): Promise<EChartsRuntime> {
  runtimePromise ??= import("./statistics-chart-runtime").then((module) => module.echarts);
  return runtimePromise;
}

function cssValue(style: CSSStyleDeclaration, name: string, fallback: string): string {
  return style.getPropertyValue(name).trim() || fallback;
}

function rgbVariable(style: CSSStyleDeclaration, name: string, fallback: string): string {
  const value = cssValue(style, name, fallback).replace(/,/g, " ").trim();
  return `rgb(${value})`;
}

function mixRgb(left: string, right: string, ratio: number): string {
  const values = (value: string) => value.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [128, 128, 128];
  const a = values(left);
  const b = values(right);
  return `rgb(${a.map((value, index) => Math.round(value * (1 - ratio) + b[index] * ratio)).join(" ")})`;
}

function translucentRgb(color: string, alpha: number): string {
  const channels = color.match(/[\d.]+/g)?.slice(0, 3) ?? ["128", "128", "128"];
  return `rgba(${channels.join(",")},${alpha})`;
}

function groupColors(root: HTMLElement): Record<string, string> {
  const style = getComputedStyle(root);
  const red = rgbVariable(style, "--channel-red-rgb", "239 91 111");
  const green = rgbVariable(style, "--channel-green-rgb", "68 196 126");
  const blue = rgbVariable(style, "--channel-blue-rgb", "76 137 241");
  const accent = rgbVariable(style, "--accent-rgb", "82 202 244");
  return {
    all: accent,
    Y: cssValue(style, "--text", "#d7e3ea"),
    R: red,
    G: green,
    Gr: mixRgb(green, accent, 0.22),
    Gb: mixRgb(green, blue, 0.28),
    B: blue,
  };
}

export function groupLabel(key: string): string {
  return key === "all" ? t("statistics.allCfa") : key;
}

function formatNumber(value: number, maximumFractionDigits = 3): string {
  return new Intl.NumberFormat(undefined, { maximumFractionDigits }).format(value);
}

function tooltipParameters(value: unknown): TooltipSeriesParameter[] {
  if (Array.isArray(value)) return value as TooltipSeriesParameter[];
  return value && typeof value === "object" ? [value as TooltipSeriesParameter] : [];
}

function histogramTooltip(parameters: unknown): string {
  const items = tooltipParameters(parameters);
  if (!items.length) return "";
  const datum = items[0].data;
  const start = datum && !Array.isArray(datum) ? datum.dnStart : Math.round(items[0].value?.[0] ?? 0);
  const end = datum && !Array.isArray(datum) ? datum.dnEnd : start;
  const range = start === end ? `DN ${start}` : `DN ${start}–${end}`;
  const rows = items.map((item) => {
    const value = Array.isArray(item.data) ? item.data[1] : item.data?.value[1] ?? item.value?.[1] ?? 0;
    return `${item.marker ?? ""}${item.seriesName ?? ""}: ${formatNumber(Number(value ?? 0))}`;
  });
  return [range, ...rows].join("<br/>");
}

function profileTooltip(parameters: unknown): string {
  const items = tooltipParameters(parameters);
  if (!items.length) return "";
  const firstValue = Array.isArray(items[0].data) ? items[0].data : items[0].value;
  const coordinate = firstValue?.[0] ?? 0;
  const rows = items.map((item) => {
    const value = Array.isArray(item.data) ? item.data[1] : item.value?.[1];
    return `${item.marker ?? ""}${item.seriesName ?? ""}: ${value === null || value === undefined ? "—" : formatNumber(value, 6)}`;
  });
  return [`${t("statistics.sourceCoordinate")}: ${coordinate}`, ...rows].join("<br/>");
}

function availableGroups(result: AnalysisResult): GroupStatistics[] {
  if (result.snapshot.cfa === "MONO") {
    return [result.groups.find((group) => group.key === "Y") ?? result.groups[0]];
  }
  return result.groups;
}

function profileMarkerOption(
  data: readonly (readonly [number, number])[],
  range: StatisticsAxisRange,
  plotWidth: number,
  color: string,
  fill: string,
): object {
  return {
    showSymbol: shouldShowProfileMarkers(data, range, plotWidth),
    symbol: "circle",
    symbolSize: 4,
    itemStyle: { color: fill, borderColor: color, borderWidth: 1.4 },
  };
}

export class StatisticsCharts {
  private readonly root: HTMLElement;
  private readonly callbacks: StatisticsChartCallbacks;
  private readonly instances = new Map<StatisticsChartKey, ChartInstance>();
  private readonly domains = new Map<StatisticsChartKey, ChartDomains>();
  private readonly profileContexts = new Map<"row" | "column", ProfileRenderContext>();
  private readonly pendingProfileRanges = new Map<"row" | "column", StatisticsAxisRange>();
  private readonly renderedProfileRanges = new Map<"row" | "column", StatisticsAxisRange>();
  private readonly profileHoverCleanups = new Map<"row" | "column", () => void>();
  private profileRefreshFrame = 0;
  private linkedPixelFrame = 0;
  private linkedPixel: ImagePoint | null = null;
  private profileHoverKey = "";
  private renderRevision = 0;

  constructor(root: HTMLElement, callbacks: StatisticsChartCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
  }

  render(result: AnalysisResult, viewState: StatisticsViewState): void {
    this.dispose();
    const revision = ++this.renderRevision;
    this.callbacks.onRenderStart();
    void this.renderLoaded(revision, result, viewState);
  }

  private async renderLoaded(revision: number, result: AnalysisResult, viewState: StatisticsViewState): Promise<void> {
    let runtime: EChartsRuntime;
    try {
      runtime = await loadECharts();
    } catch (error) {
      if (revision === this.renderRevision) this.renderAllFailures(error);
      return;
    }
    if (revision !== this.renderRevision) return;
    const groups = availableGroups(result);
    const histogramElement = this.root.querySelector<HTMLElement>("[data-stat-chart='histogram']");
    const rowElement = this.root.querySelector<HTMLElement>("[data-stat-chart='row']");
    const columnElement = this.root.querySelector<HTMLElement>("[data-stat-chart='column']");
    for (const element of [histogramElement, rowElement, columnElement]) {
      if (element) this.releaseUnmodifiedWheel(element);
    }
    const charts: Array<[StatisticsChartKey, HTMLElement | null, () => void]> = [
      ["histogram", histogramElement, () => histogramElement && this.createHistogram(runtime, histogramElement, result, groups, viewState)],
      ["row", rowElement, () => rowElement && this.createProfile(runtime, rowElement, "row", groups, "rowProfile", viewState, result.snapshot.roi)],
      ["column", columnElement, () => columnElement && this.createProfile(runtime, columnElement, "column", groups, "columnProfile", viewState, result.snapshot.roi)],
    ];
    for (const [index, [chartKey, element, create]] of charts.entries()) {
      if (revision !== this.renderRevision) return;
      if (element) this.renderChartSafely(chartKey, element, create);
      if (index < charts.length - 1) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      }
    }
  }

  private renderChartSafely(chartKey: StatisticsChartKey, element: HTMLElement, create: () => void): void {
    element.classList.remove("failed");
    element.textContent = "";
    try {
      create();
      this.callbacks.onRenderRecovery(chartKey);
    } catch (error) {
      this.instances.get(chartKey)?.dispose();
      this.instances.delete(chartKey);
      this.domains.delete(chartKey);
      if (chartKey !== "histogram") {
        this.profileContexts.delete(chartKey);
        this.clearProfileHoverBinding(chartKey);
      }
      element.classList.add("failed");
      const detail = error instanceof Error ? error.message : String(error);
      element.textContent = t("statistics.chartRenderFailed", { detail });
      this.callbacks.onRenderError(chartKey, error);
    }
  }

  private renderAllFailures(error: unknown): void {
    for (const chartKey of ["histogram", "row", "column"] as const) {
      const element = this.root.querySelector<HTMLElement>(`[data-stat-chart="${chartKey}"]`);
      if (element) this.renderChartSafely(chartKey, element, () => { throw error; });
    }
  }

  private releaseUnmodifiedWheel(element: HTMLElement): void {
    element.addEventListener("wheel", (event) => {
      if (event.ctrlKey || event.shiftKey) return;
      event.stopPropagation();
    }, { capture: true, passive: true });
  }

  resize(): void {
    this.instances.forEach((instance) => instance.resize());
  }

  applyXRange(chartKey: StatisticsChartKey, range: StatisticsAxisRange | null): void {
    const instance = this.instances.get(chartKey);
    const domain = this.domains.get(chartKey)?.x;
    if (!instance || !domain) return;
    const normalized = normalizeStatisticsRange(range, domain.start, domain.end);
    instance.dispatchAction(normalized
      ? { type: "dataZoom", dataZoomId: `${chartKey}-x-slider`, startValue: normalized.start, endValue: normalized.end }
      : { type: "dataZoom", dataZoomId: `${chartKey}-x-slider`, start: 0, end: 100 });
    this.callbacks.onRangeChange(chartKey, "x", normalized);
    this.updateRangeInputs(chartKey, normalized ?? domain);
    if (chartKey !== "histogram") this.scheduleProfileRefresh(chartKey, normalized ?? domain);
  }

  resetYRange(chartKey: StatisticsChartKey): void {
    const instance = this.instances.get(chartKey);
    if (!instance) return;
    instance.dispatchAction({ type: "dataZoom", dataZoomId: `${chartKey}-y-slider`, start: 0, end: 100 });
    this.callbacks.onRangeChange(chartKey, "y", null);
  }

  setGroupVisible(chartKey: StatisticsChartKey, groupKey: string, visible: boolean): void {
    const instance = this.instances.get(chartKey);
    if (!instance) return;
    instance.dispatchAction({
      type: visible ? "legendSelect" : "legendUnSelect",
      name: groupLabel(groupKey),
    });
  }

  setLinkedPixel(point: ImagePoint | null): void {
    this.linkedPixel = point ? { x: point.x, y: point.y } : null;
    if (this.linkedPixelFrame) return;
    this.linkedPixelFrame = requestAnimationFrame(() => {
      this.linkedPixelFrame = 0;
      this.applyLinkedPixel("row");
      this.applyLinkedPixel("column");
    });
  }

  dispose(): void {
    this.renderRevision += 1;
    if (this.profileRefreshFrame) cancelAnimationFrame(this.profileRefreshFrame);
    if (this.linkedPixelFrame) cancelAnimationFrame(this.linkedPixelFrame);
    this.profileRefreshFrame = 0;
    this.linkedPixelFrame = 0;
    this.pendingProfileRanges.clear();
    this.profileContexts.clear();
    this.renderedProfileRanges.clear();
    this.profileHoverCleanups.forEach((cleanup) => cleanup());
    this.profileHoverCleanups.clear();
    this.instances.forEach((instance) => instance.dispose());
    this.instances.clear();
    this.domains.clear();
    this.emitProfileHover(null);
  }

  private commonOption(colors: Record<string, string>): ChartOption {
    const style = getComputedStyle(this.root);
    const text = cssValue(style, "--text", "#d7e3ea");
    const muted = cssValue(style, "--muted", "#91a5b2");
    const dim = cssValue(style, "--dim", "#6f818d");
    const border = cssValue(style, "--border", "rgba(128, 150, 164, .28)");
    const surface = cssValue(style, "--modal-surface", "#17222b");
    return {
      animationDuration: 280,
      backgroundColor: "transparent",
      color: Object.values(colors),
      textStyle: { color: text, fontFamily: "system-ui, sans-serif" },
      grid: { left: 62, right: 54, top: 38, bottom: 66, containLabel: false },
      tooltip: {
        trigger: "axis",
        appendToBody: true,
        confine: true,
        borderWidth: 1,
        borderColor: border,
        backgroundColor: surface,
        textStyle: { color: text, fontSize: 12 },
        axisPointer: {
          type: "cross",
          label: { color: text, backgroundColor: surface, borderColor: border, borderWidth: 1 },
          lineStyle: { color: muted, type: "dashed" },
        },
      },
      xAxis: {
        type: "value",
        nameLocation: "end",
        nameGap: 12,
        nameTextStyle: { color: muted },
        axisLabel: { color: dim, hideOverlap: true },
        axisLine: { lineStyle: { color: border } },
        axisTick: { lineStyle: { color: border } },
        splitLine: { lineStyle: { color: border, type: "dashed", opacity: 0.55 } },
      },
      yAxis: {
        type: "value",
        nameLocation: "middle",
        nameGap: 48,
        nameTextStyle: { color: muted },
        axisLabel: {
          color: dim, hideOverlap: true,
          formatter: (value: number) => formatNumber(value, 2),
        },
        axisLine: { show: true, lineStyle: { color: border } },
        axisTick: { lineStyle: { color: border } },
        splitLine: { lineStyle: { color: border, type: "dashed", opacity: 0.55 } },
      },
    };
  }

  private dataZoom(
    chartKey: StatisticsChartKey,
    xRange: StatisticsAxisRange | null,
    yRange: StatisticsAxisRange | null,
    colors: Record<string, string>,
  ): NonNullable<ChartOption["dataZoom"]> {
    const style = getComputedStyle(this.root);
    const border = cssValue(style, "--border", "rgba(128, 150, 164, .28)");
    const surface = cssValue(style, "--soft-fill", "rgba(128, 150, 164, .08)");
    const dim = cssValue(style, "--dim", "#6f818d");
    const selectedBackground = {
      lineStyle: { color: colors.all, width: 1, opacity: 1 },
      areaStyle: { color: colors.all, opacity: 0.14 },
    };
    const sliderPalette = {
      dataBackground: { lineStyle: { color: dim, width: 1, opacity: 0.7 }, areaStyle: { color: dim, opacity: 0.08 } },
      selectedDataBackground: selectedBackground,
      moveHandleStyle: { color: colors.all, opacity: 0.7 },
      brushStyle: { color: colors.all, opacity: 0.18 },
      emphasis: {
        handleStyle: { color: colors.all, borderColor: colors.all },
        moveHandleStyle: { color: colors.all, opacity: 1 },
      },
    };
    const range = (value: StatisticsAxisRange | null) => value
      ? { startValue: value.start, endValue: value.end }
      : { start: 0, end: 100 };
    return [
      {
        id: `${chartKey}-x-inside`, type: "inside", xAxisIndex: 0, filterMode: "none",
        zoomOnMouseWheel: "ctrl", moveOnMouseMove: true, moveOnMouseWheel: false, ...range(xRange),
      },
      {
        id: `${chartKey}-x-slider`, type: "slider", xAxisIndex: 0, filterMode: "none",
        height: 16, bottom: 12, borderColor: border, backgroundColor: surface,
        fillerColor: translucentRgb(colors.all, 0.16),
        showDataShadow: true,
        ...sliderPalette,
        handleStyle: { color: colors.all, borderColor: colors.all },
        textStyle: { color: dim, fontSize: 9 }, showDetail: false, ...range(xRange),
      },
      {
        id: `${chartKey}-y-inside`, type: "inside", yAxisIndex: 0, filterMode: "none",
        zoomOnMouseWheel: "shift", moveOnMouseMove: false, moveOnMouseWheel: false, ...range(yRange),
      },
      {
        id: `${chartKey}-y-slider`, type: "slider", yAxisIndex: 0, orient: "vertical", filterMode: "none",
        width: 14, right: 8, top: 38, bottom: 66, borderColor: border, backgroundColor: surface,
        fillerColor: translucentRgb(colors.all, 0.12),
        showDataShadow: true,
        ...sliderPalette,
        handleStyle: { color: colors.all, borderColor: colors.all },
        textStyle: { color: dim, fontSize: 9 }, showDetail: false, ...range(yRange),
      },
    ];
  }

  private registerChart(
    chartKey: StatisticsChartKey,
    chart: ChartInstance,
    domains: ChartDomains,
  ): void {
    this.instances.set(chartKey, chart);
    this.domains.set(chartKey, domains);
    chart.on("datazoom", (event: unknown) => this.handleDataZoom(chartKey, event as DataZoomEvent));
  }

  private handleDataZoom(chartKey: StatisticsChartKey, event: DataZoomEvent): void {
    const domains = this.domains.get(chartKey);
    if (!domains) return;
    for (const item of event.batch ?? [event]) {
      const axis: StatisticsAxis = item.dataZoomId?.includes("-y-")
        || item.dataZoomIndex === 2
        || item.dataZoomIndex === 3
        ? "y"
        : "x";
      if (!Number.isFinite(item.start) || !Number.isFinite(item.end)) continue;
      const domain = domains[axis];
      const start = domain.start + (domain.end - domain.start) * Number(item.start) / 100;
      const end = domain.start + (domain.end - domain.start) * Number(item.end) / 100;
      const normalized = normalizeStatisticsRange({ start, end }, domain.start, domain.end);
      this.callbacks.onRangeChange(chartKey, axis, normalized);
      if (axis === "x") {
        this.updateRangeInputs(chartKey, normalized ?? domain);
        if (chartKey !== "histogram") this.scheduleProfileRefresh(chartKey, normalized ?? domain);
      }
    }
  }

  private scheduleProfileRefresh(chartKey: "row" | "column", range: StatisticsAxisRange): void {
    this.pendingProfileRanges.set(chartKey, range);
    if (this.profileRefreshFrame) return;
    this.profileRefreshFrame = requestAnimationFrame(() => {
      this.profileRefreshFrame = 0;
      for (const [key, pendingRange] of this.pendingProfileRanges) {
        this.refreshProfileSeries(key, pendingRange);
      }
      this.pendingProfileRanges.clear();
    });
  }

  private refreshProfileSeries(chartKey: "row" | "column", range: StatisticsAxisRange): void {
    const context = this.profileContexts.get(chartKey);
    if (!context || statisticsAxisRangesEqual(this.renderedProfileRanges.get(chartKey), range)) return;
    const plotWidth = Math.max(1, context.chart.getWidth() - 116);
    context.chart.setOption({
      series: context.groups.map((group) => {
        const data = profileSeriesData(group[context.profile], "mean", range);
        const color = context.colors[group.key] ?? context.colors.all;
        return {
          id: `${chartKey}-${group.key}`,
          data,
          ...profileMarkerOption(data, range, plotWidth, color, context.markerFill),
        };
      }),
    });
    this.renderedProfileRanges.set(chartKey, range);
  }

  private applyLinkedPixel(chartKey: "row" | "column"): void {
    const context = this.profileContexts.get(chartKey);
    if (!context) return;
    context.chart.setOption({
      series: this.profileLinkSeries(chartKey, context),
    });
  }

  private profileLinkSeries(
    chartKey: "row" | "column",
    context: ProfileRenderContext,
  ): object[] {
    const domains = this.domains.get(chartKey);
    const coordinate = this.linkedPixel
      ? chartKey === "row" ? this.linkedPixel.y : this.linkedPixel.x
      : null;
    const coordinateVisible = coordinate !== null
      && !!domains
      && coordinate >= domains.x.start
      && coordinate <= domains.x.end;
    const guideColor = context.colors.all;
    const guideData: Array<[number, number]> = coordinateVisible && domains
      ? [[coordinate, domains.y.start], [coordinate, domains.y.end]]
      : [];
    return [
      {
        id: `${chartKey}-link-guide`,
        name: "",
        type: "line",
        data: guideData,
        silent: true,
        showSymbol: false,
        animation: false,
        tooltip: { show: false },
        lineStyle: {
          width: 1.4,
          type: "dashed",
          color: guideColor,
          opacity: 0.72,
          shadowBlur: 8,
          shadowColor: guideColor,
        },
        emphasis: { disabled: true },
        z: 90,
      },
      ...context.groups.map((group) => {
        const point = coordinateVisible
          ? profilePointAtCoordinate(group[context.profile], coordinate!)
          : null;
        const color = context.colors[group.key] ?? guideColor;
        return {
          id: `${chartKey}-link-${group.key}`,
          name: groupLabel(group.key),
          type: "line",
          data: point?.mean === null || point?.mean === undefined
            ? []
            : [[point.coordinate, point.mean]],
          silent: true,
          animation: false,
          showSymbol: true,
          symbol: "circle",
          symbolSize: 9,
          tooltip: { show: false },
          lineStyle: { width: 0, opacity: 0 },
          itemStyle: {
            color: context.markerFill,
            borderColor: color,
            borderWidth: 2,
            shadowBlur: 8,
            shadowColor: color,
          },
          emphasis: { disabled: true },
          z: 100,
        };
      }),
    ];
  }

  private bindProfileHover(chartKey: "row" | "column", chart: ChartInstance): void {
    this.clearProfileHoverBinding(chartKey);
    const element = chart.getDom();
    const update = (rawEvent: unknown): void => {
      const event = rawEvent as AxisPointerUpdateEvent;
      const xAxis = event.axesInfo?.find((axis) => (
        axis.axisDim === "x" && (axis.axisIndex ?? 0) === 0
      ));
      const domain = this.domains.get(chartKey)?.x;
      this.emitProfileHover(domain && xAxis
        ? profileHoverAtCoordinate(chartKey, xAxis.value, domain.start, domain.end)
        : null);
    };
    const leave = (): void => this.emitProfileHover(null);
    chart.on("updateAxisPointer", update);
    element.addEventListener("pointerleave", leave, { capture: true, passive: true });
    this.profileHoverCleanups.set(chartKey, () => {
      chart.off("updateAxisPointer", update);
      element.removeEventListener("pointerleave", leave, true);
    });
  }

  private clearProfileHoverBinding(chartKey: "row" | "column"): void {
    this.profileHoverCleanups.get(chartKey)?.();
    this.profileHoverCleanups.delete(chartKey);
  }

  private emitProfileHover(hover: StatisticsProfileHover | null): void {
    const key = hover ? `${hover.axis}:${hover.coordinate}` : "";
    if (key === this.profileHoverKey) return;
    this.profileHoverKey = key;
    this.callbacks.onProfileHover(hover);
  }

  private updateRangeInputs(chartKey: StatisticsChartKey, range: StatisticsAxisRange): void {
    const start = this.root.querySelector<HTMLInputElement>(`[data-stat-range-chart="${chartKey}"][data-stat-range-edge="start"]`);
    const end = this.root.querySelector<HTMLInputElement>(`[data-stat-range-chart="${chartKey}"][data-stat-range-edge="end"]`);
    if (start) start.value = String(Math.round(range.start));
    if (end) end.value = String(Math.round(range.end));
  }

  private createHistogram(
    runtime: EChartsRuntime,
    element: HTMLElement,
    result: AnalysisResult,
    groups: GroupStatistics[],
    viewState: StatisticsViewState,
  ): void {
    const chartKey: StatisticsChartKey = "histogram";
    const colors = groupColors(this.root);
    const maximum = 2 ** result.snapshot.bitDepth - 1;
    const renderedGroups = groups.map((group) => histogramSeriesData(group.histogram));
    const yMaximum = maximumHistogramDisplayCount(renderedGroups);
    const domains = { x: { start: 0, end: maximum }, y: { start: 0, end: yMaximum } };
    const state = viewState.charts[chartKey];
    state.xRange = normalizeStatisticsRange(state.xRange, domains.x.start, domains.x.end);
    state.yRange = normalizeStatisticsRange(state.yRange, domains.y.start, domains.y.end);
    const visible = new Set(state.visibleGroups ?? groups.map((group) => group.key));
    const padding = Math.max(1, maximum * 0.006);
    const chart = runtime.init(element, undefined, { renderer: "canvas" });
    this.registerChart(chartKey, chart, domains);
    const common = this.commonOption(colors);
    chart.setOption({
      ...common,
      legend: {
        show: false,
        selected: Object.fromEntries(groups.map((group) => [groupLabel(group.key), visible.has(group.key)])),
      },
      tooltip: { ...(common.tooltip as object), formatter: histogramTooltip },
      dataZoom: this.dataZoom(chartKey, state.xRange, state.yRange, colors),
      xAxis: {
        ...(common.xAxis as object), name: "DN", min: -padding, max: maximum + padding,
        axisLabel: {
          ...((common.xAxis as { axisLabel?: object }).axisLabel ?? {}),
          formatter: (value: number) => value < 0 || value > maximum ? "" : formatNumber(value),
        },
      },
      yAxis: { ...(common.yAxis as object), name: t("statistics.count"), min: 0, max: yMaximum },
      series: groups.map((group, index) => {
        const width = group.key === "all" ? 2.4 : group.key === "G" ? 2 : 1.35;
        const opacity = group.key === "all" ? 1 : 0.86;
        const type = group.key === "G" ? "dashed" : "solid";
        const color = colors[group.key] ?? colors.all;
        return {
          id: `${chartKey}-${group.key}`,
          name: groupLabel(group.key),
          type: "line",
          data: renderedGroups[index],
          showSymbol: false,
          sampling: STATISTICS_LINE_SAMPLING,
          connectNulls: false,
          lineStyle: {
            width,
            type,
            color,
            opacity,
          },
          emphasis: { disabled: true, lineStyle: { width, type, color, opacity } },
          blur: { lineStyle: { width, type, color, opacity } },
        };
      }),
    });
    this.updateRangeInputs(chartKey, state.xRange ?? domains.x);
  }

  private createProfile(
    runtime: EChartsRuntime,
    element: HTMLElement,
    chartKey: "row" | "column",
    groups: GroupStatistics[],
    profile: "rowProfile" | "columnProfile",
    viewState: StatisticsViewState,
    roi: AnalysisResult["snapshot"]["roi"],
  ): void {
    const colors = groupColors(this.root);
    const xDomain = chartKey === "row"
      ? { start: roi.y, end: roi.y + roi.height - 1 }
      : { start: roi.x, end: roi.x + roi.width - 1 };
    const domains = { x: xDomain, y: profileValueDomain(groups, profile) };
    const state = viewState.charts[chartKey];
    state.xRange = normalizeStatisticsRange(state.xRange, domains.x.start, domains.x.end);
    state.yRange = normalizeStatisticsRange(state.yRange, domains.y.start, domains.y.end);
    const visible = new Set(state.visibleGroups ?? groups.map((group) => group.key));
    const chart = runtime.init(element, undefined, { renderer: "canvas" });
    this.registerChart(chartKey, chart, domains);
    const markerFill = cssValue(getComputedStyle(this.root), "--modal-surface", "#17222b");
    this.profileContexts.set(chartKey, { chart, groups, profile, colors, markerFill });
    this.bindProfileHover(chartKey, chart);
    const renderedRange = state.xRange ?? domains.x;
    this.renderedProfileRanges.set(chartKey, renderedRange);
    const plotWidth = Math.max(1, chart.getWidth() - 116);
    const common = this.commonOption(colors);
    chart.setOption({
      ...common,
      legend: {
        show: false,
        selected: Object.fromEntries(groups.map((group) => [groupLabel(group.key), visible.has(group.key)])),
      },
      tooltip: { ...(common.tooltip as object), formatter: profileTooltip },
      dataZoom: this.dataZoom(chartKey, state.xRange, state.yRange, colors),
      xAxis: {
        ...(common.xAxis as object), name: chartKey === "row" ? "Y" : "X", min: xDomain.start, max: xDomain.end,
      },
      yAxis: {
        ...(common.yAxis as object), name: t("statistics.meanDn"), min: domains.y.start, max: domains.y.end,
      },
      series: [...groups.map((group) => {
        const width = group.key === "all" ? 2.3 : group.key === "G" ? 1.9 : 1.3;
        const opacity = group.key === "all" ? 1 : 0.86;
        const type = group.key === "G" ? "dashed" : "solid";
        const color = colors[group.key] ?? colors.all;
        const data = profileSeriesData(group[profile], "mean", renderedRange);
        return {
          id: `${chartKey}-${group.key}`,
          name: groupLabel(group.key),
          type: "line",
          data,
          ...profileMarkerOption(data, renderedRange, plotWidth, color, markerFill),
          sampling: STATISTICS_LINE_SAMPLING,
          connectNulls: true,
          lineStyle: {
            width,
            type,
            color,
            opacity,
          },
          emphasis: { disabled: true, lineStyle: { width, type, color, opacity } },
          blur: { lineStyle: { width, type, color, opacity } },
        };
      }), ...this.profileLinkSeries(chartKey, this.profileContexts.get(chartKey)!)],
    });
    this.updateRangeInputs(chartKey, state.xRange ?? domains.x);
  }
}
