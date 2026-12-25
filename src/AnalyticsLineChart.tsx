import { useId, useState, type MouseEvent } from "react";

export type AnalyticsLineSeries = {
  label: string;
  color: string;
  values: number[];
};

type AnalyticsLineChartProps = {
  buckets: Date[];
  series: AnalyticsLineSeries[];
  label: string;
  valueFormat?: "duration" | "number";
  bucketFormat?: "time" | "date";
  numberUnit?: { singular: string; plural: string };
};

type Point = { x: number; y: number };

const smoothPath = (points: Point[]) => {
  if (!points.length) return "";
  let path = `M ${points[0].x} ${points[0].y}`;

  for (let index = 0; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const midpoint = (current.x + next.x) / 2;
    path += ` C ${midpoint} ${current.y}, ${midpoint} ${next.y}, ${next.x} ${next.y}`;
  }

  return path;
};

const formatMinuteTick = (value: number) =>
  value < 1
    ? `${Math.round(value * 60)} s`
    : `${value < 10 ? value.toFixed(1) : Math.round(value)} min`;

export function AnalyticsLineChart({
  buckets,
  series,
  label,
  valueFormat = "duration",
  bucketFormat = "time",
  numberUnit = { singular: "commande", plural: "commandes" },
}: AnalyticsLineChartProps) {
  const gradientId = `analytics-fill-${useId().replace(/:/g, "")}`;
  const [hoveredPoint, setHoveredPoint] = useState<{
    index: number;
    seriesIndex: number;
  } | null>(null);
  const width = 1000;
  const height = 330;
  const left = 68;
  const right = 24;
  const top = 26;
  const bottom = 64;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxValue = Math.max(0, ...series.flatMap((item) => item.values));
  const numberTickStep = Math.max(1, Math.ceil(maxValue / 4));
  const axisMax =
    valueFormat === "number"
      ? Math.max(
          numberTickStep,
          Math.ceil(maxValue / numberTickStep) * numberTickStep,
        )
      : maxValue > 0
        ? maxValue * 1.12
        : 1;
  const ticks =
    valueFormat === "number"
      ? Array.from(
          { length: Math.floor(axisMax / numberTickStep) + 1 },
          (_, index) => index * numberTickStep,
        )
      : Array.from({ length: 5 }, (_, index) => (axisMax * index) / 4);
  const formatAxisValue = (value: number) =>
    valueFormat === "number"
      ? Math.round(value).toLocaleString("fr-FR")
      : formatMinuteTick(value);
  const x = (index: number) =>
    left + (index * plotWidth) / Math.max(buckets.length - 1, 1);
  const y = (value: number) => top + plotHeight - (value / axisMax) * plotHeight;
  const labelStep = Math.max(1, Math.ceil(buckets.length / 6));
  const handleMouseMove = (event: MouseEvent<SVGSVGElement>) => {
    if (!series.length || !buckets.length) return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const cursorX = ((event.clientX - bounds.left) / bounds.width) * width;
    const cursorY = ((event.clientY - bounds.top) / bounds.height) * height;
    if (
      cursorX < left ||
      cursorX > width - right ||
      cursorY < top ||
      cursorY > top + plotHeight
    ) {
      setHoveredPoint(null);
      return;
    }

    const index = Math.max(
      0,
      Math.min(
        buckets.length - 1,
        Math.round(((cursorX - left) / plotWidth) * (buckets.length - 1)),
      ),
    );
    let closestSeriesIndex = 0;
    let closestDistance = Number.POSITIVE_INFINITY;
    series.forEach((item, seriesIndex) => {
      const distance = Math.abs(cursorY - y(item.values[index] ?? 0));
      if (distance < closestDistance) {
        closestDistance = distance;
        closestSeriesIndex = seriesIndex;
      }
    });
    if (closestDistance > 28) {
      setHoveredPoint(null);
      return;
    }

    setHoveredPoint((current) =>
      current?.index === index && current.seriesIndex === closestSeriesIndex
        ? current
        : { index, seriesIndex: closestSeriesIndex },
    );
  };
  const hoveredSeries = hoveredPoint
    ? series[hoveredPoint.seriesIndex]
    : undefined;
  const hoveredValue = hoveredPoint && hoveredSeries
    ? hoveredSeries.values[hoveredPoint.index] ?? 0
    : 0;
  const hoveredSeconds = Math.round(hoveredValue * 60);
  const hoveredDuration = hoveredSeconds >= 60
    ? `${Math.floor(hoveredSeconds / 60)} min ${hoveredSeconds % 60} s`
    : `${hoveredSeconds} s`;
  const hoveredMetric =
    valueFormat === "number"
      ? `${Math.round(hoveredValue).toLocaleString("fr-FR")} ${
          Math.round(hoveredValue) === 1 ? numberUnit.singular : numberUnit.plural
        }`
      : hoveredDuration;
  const tooltipWidth = 232;
  const tooltipHeight = 76;
  const hoveredX = hoveredPoint ? x(hoveredPoint.index) : 0;
  const hoveredY = hoveredSeries
    ? y(hoveredSeries.values[hoveredPoint?.index ?? 0] ?? 0)
    : 0;
  const tooltipX =
    hoveredX > width - right - tooltipWidth - 12
      ? hoveredX - tooltipWidth - 12
      : hoveredX + 12;
  const tooltipY = Math.max(
    top + 8,
    Math.min(hoveredY - tooltipHeight / 2, top + plotHeight - tooltipHeight - 8),
  );
  const hoveredLabel = hoveredSeries?.label
    ? hoveredSeries.label.length > 27
      ? `${hoveredSeries.label.slice(0, 24)}…`
      : hoveredSeries.label
    : "";

  return (
    <div className="analytics-chart-wrap">
      <svg
        className="analytics-line-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={label}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoveredPoint(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={series[0]?.color ?? "#38bdf8"} stopOpacity=".25" />
            <stop offset="100%" stopColor={series[0]?.color ?? "#38bdf8"} stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((tick, index) => {
          const tickY = y(tick);
          return (
            <g key={`tick-${index}`}>
              <line
                x1={left}
                x2={width - right}
                y1={tickY}
                y2={tickY}
                className="analytics-chart-grid"
              />
              <text
                x={left - 12}
                y={tickY + 4}
                textAnchor="end"
                className="analytics-chart-axis-label"
              >
                {formatAxisValue(tick)}
              </text>
            </g>
          );
        })}

        {series.map((item) => {
          const points = buckets.map((_, index) => ({
            x: x(index),
            y: y(item.values[index] ?? 0),
          }));
          const line = smoothPath(points);
          const shouldFill = series.length === 1;
          const area = shouldFill && points.length
            ? `${line} L ${points[points.length - 1].x} ${top + plotHeight} L ${points[0].x} ${top + plotHeight} Z`
            : "";

          return (
            <g key={item.label}>
              {area && (
                <path
                  d={area}
                  fill={`url(#${gradientId})`}
                  className="analytics-chart-area"
                />
              )}
              <path
                d={line}
                fill="none"
                stroke={item.color}
                strokeWidth={series.length === 1 ? 3 : 2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="analytics-chart-line"
              />
            </g>
          );
        })}

        {hoveredPoint && hoveredSeries && buckets[hoveredPoint.index] && (
          <g className="analytics-chart-tooltip" pointerEvents="none">
            <line
              x1={hoveredX}
              x2={hoveredX}
              y1={top}
              y2={top + plotHeight}
              className="analytics-chart-crosshair"
            />
            <circle
              cx={hoveredX}
              cy={hoveredY}
              r="6"
              fill={hoveredSeries.color}
              className="analytics-chart-hover-point"
            />
            <g transform={`translate(${tooltipX} ${tooltipY})`}>
              <rect
                width={tooltipWidth}
                height={tooltipHeight}
                rx="9"
                className="analytics-chart-tooltip-box"
              />
              <text x="12" y="20" className="analytics-chart-tooltip-time">
                {bucketFormat === "date"
                  ? buckets[hoveredPoint.index].toLocaleDateString("fr-FR", {
                      day: "2-digit",
                      month: "short",
                    })
                  : buckets[hoveredPoint.index].toLocaleTimeString("fr-FR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
              </text>
              <text
                x="12"
                y="42"
                fill={hoveredSeries.color}
                className="analytics-chart-tooltip-label"
              >
                {hoveredLabel}
              </text>
              <text x="12" y="62" className="analytics-chart-tooltip-value">
                {hoveredMetric}
              </text>
            </g>
          </g>
        )}

        {buckets.map((bucket, index) =>
          index % labelStep === 0 || index === buckets.length - 1 ? (
            <text
              key={bucket.toISOString()}
              x={x(index)}
              y={height - 24}
              textAnchor="middle"
              className="analytics-chart-axis-label"
            >
              {bucketFormat === "date"
                ? bucket.toLocaleDateString("fr-FR", {
                    day: "2-digit",
                    month: "2-digit",
                  })
                : bucket.toLocaleTimeString("fr-FR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
            </text>
          ) : null,
        )}
      </svg>

      {series.length > 1 && (
        <div className="analytics-chart-legend">
          {series.map((item) => (
            <span className="analytics-chart-legend-item" key={item.label}>
              <i style={{ backgroundColor: item.color }} aria-hidden="true" />
              {item.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
