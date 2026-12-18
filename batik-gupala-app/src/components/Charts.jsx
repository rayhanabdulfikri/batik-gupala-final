import { useEffect, useRef, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import EmptyState from './EmptyState.jsx';
import { useLanguage } from '../contexts/LanguageContext.jsx';
import { formatCompactRupiah, formatDate, formatNumber, formatRupiah } from '../utils/format.js';

export const COLORS = {
  gold: '#E09F1F',
  goldDark: '#8B5B0A',
  brown: '#885134',
  champagne: '#FDE9AF',
  muted: '#B9B3A6',
  success: '#16A34A',
  danger: '#DC2626',
  info: '#2563EB',
};

export const PALETTE = [
  '#E09F1F',
  '#885134',
  '#8B5B0A',
  '#D9B26A',
  '#B9855F',
  '#5C7A5B',
  '#A3A096',
];

const legendText = (value) => <span style={{ color: 'var(--gh-muted)' }}>{value}</span>;

const axis = {
  tick: { fontSize: 11, fill: 'var(--gh-chart-axis)' },
  tickLine: false,
  axisLine: false,
};

const tooltipStyle = {
  borderRadius: 10,
  border: '1px solid var(--gh-border)',
  backgroundColor: 'var(--gh-surface)',
  fontSize: 12,
  boxShadow: '0 4px 14px rgba(40,40,40,.08)',
  maxWidth: 280,
  whiteSpace: 'normal',
  wordBreak: 'break-word',
};

const tooltipWrapperStyle = {
  zIndex: 20,
  maxWidth: 280,
  pointerEvents: 'none',
};

const gridStroke = 'var(--gh-border)';

function ChartFrame({ label, summary, height, isEmpty = false, children }) {
  const { t } = useLanguage();
  if (isEmpty) {
    return (
      <div className="gh-chart-empty" style={{ minHeight: height }} role="status">
        <EmptyState compact icon="analytics" title={t('Belum ada data.')} />
      </div>
    );
  }
  return (
    <figure
      className="gh-chart"
      style={{ height }}
      role="img"
      aria-label={`${label}. ${summary || ''}`}
    >
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </figure>
  );
}

// Tren pendapatan harian: periode berjalan vs pembanding
export function TrendChart({
  data,
  height = 280,
  currentLabel = 'Periode berjalan',
  prevLabel = 'Periode pembanding',
  showPrev = true,
  valueType = 'money',
}) {
  const isMoney = valueType === 'money';
  const formatValue = isMoney ? formatRupiah : formatNumber;
  const formatAxis = isMoney
    ? (v) => formatCompactRupiah(v).replace('Rp', '')
    : (v) => formatNumber(v);
  const total = data.reduce((s, d) => s + d.current, 0);
  return (
    <ChartFrame
      height={height}
      isEmpty={data.length === 0}
      label="Grafik tren pendapatan harian"
      summary={`Total periode berjalan ${formatValue(total)}`}
    >
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="gGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={COLORS.gold} stopOpacity={0.28} />
            <stop offset="100%" stopColor={COLORS.gold} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={gridStroke} />
        <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={24} />
        <YAxis
          {...axis}
          width={52}
          tickFormatter={formatAxis}
        />
        <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [formatValue(v), n]} />
        <Legend
          iconType="circle"
          wrapperStyle={{ fontSize: 12 }}
          formatter={legendText}
        />
        <Area
          type="monotone"
          dataKey="current"
          name={currentLabel}
          stroke={COLORS.gold}
          strokeWidth={2.4}
          fill="url(#gGold)"
          dot={false}
        />
        {showPrev && (
          <Line
            type="monotone"
            dataKey="prev"
            name={prevLabel}
            stroke={COLORS.muted}
            strokeWidth={1.8}
            strokeDasharray="5 4"
            dot={false}
          />
        )}
      </ComposedChart>
    </ChartFrame>
  );
}

// Batang periode vs pembanding per kelompok
export function CompareBars({
  data,
  height = 260,
  aLabel = 'Periode A',
  bLabel = 'Periode B',
  label = 'Perbandingan antarperiode',
}) {
  return (
    <ChartFrame
      height={height}
      isEmpty={data.length === 0}
      label={label}
      summary={`${data.length} kelompok data`}
    >
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
        <CartesianGrid vertical={false} stroke={gridStroke} />
        <XAxis dataKey="name" {...axis} />
        <YAxis
          {...axis}
          width={52}
          tickFormatter={(v) => formatCompactRupiah(v).replace('Rp', '')}
        />
        <Tooltip contentStyle={tooltipStyle} formatter={(v, n) => [formatRupiah(v), n]} />
        <Legend
          iconType="circle"
          wrapperStyle={{ fontSize: 12 }}
          formatter={legendText}
        />
        <Bar dataKey="a" name={aLabel} fill={COLORS.muted} radius={[6, 6, 0, 0]} />
        <Bar dataKey="b" name={bLabel} fill={COLORS.gold} radius={[6, 6, 0, 0]} />
      </BarChart>
    </ChartFrame>
  );
}

function useContainerWidth(ref) {
  const [width, setWidth] = useState(400);
  useEffect(() => {
    const el = ref.current;
    if (!el) {
      return undefined;
    }
    const update = () => {
      if (el.clientWidth > 0) {
        setWidth(el.clientWidth);
      }
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [ref]);
  return width;
}

function truncateAxisLabel(value, maxChars) {
  const text = String(value ?? '').trim();
  if (text.length <= maxChars) {
    return text;
  }
  return `${text.slice(0, Math.max(4, maxChars - 3)).trimEnd()}...`;
}

function SingleLineYAxisTick({ x, y, payload, maxChars, fontSize }) {
  const label = truncateAxisLabel(payload?.value, maxChars);
  return (
    <text
      x={x - 4}
      y={y}
      dy={3}
      textAnchor="end"
      fill="var(--gh-chart-axis)"
      fontSize={fontSize}
    >
      {label}
    </text>
  );
}

function HBarsTooltip({ active, payload, label, formatTooltip, maxWidth }) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const item = payload[0];
  const title = item?.payload?.fullName || label;
  return (
    <div
      style={{
        ...tooltipStyle,
        width: maxWidth,
        maxWidth,
        padding: '8px 10px',
        color: 'var(--gh-ink)',
      }}
    >
      <div style={{ fontWeight: 600, marginBottom: 4, lineHeight: 1.35 }}>{title}</div>
      <div style={{ color: 'var(--gh-ink-soft)' }}>
        {item?.name}: <strong>{formatTooltip(item?.value)}</strong>
      </div>
    </div>
  );
}

// Batang horizontal sederhana (kontribusi kategori/ukuran/provinsi)
export function HBars({
  data,
  height = 260,
  valueKey = 'revenue',
  label,
  money = true,
  tickFormatter,
  valueFormatter,
  barColor,
}) {
  const containerRef = useRef(null);
  const containerWidth = useContainerWidth(containerRef);
  const isNarrow = containerWidth < 380;
  const yAxisWidth = Math.min(142, Math.max(96, Math.round(containerWidth * 0.35)));
  const tickFontSize = isNarrow ? 10 : 11;
  const charPx = isNarrow ? 6.8 : 7.4;
  const maxLabelChars = Math.max(11, Math.floor((yAxisWidth - 10) / charPx));
  const tooltipWidth = Math.min(240, Math.max(165, Math.round(containerWidth * 0.6)));

  const formatTick =
    tickFormatter ||
    (money ? (v) => formatCompactRupiah(v).replace('Rp', '') : undefined);
  const formatTooltip = valueFormatter || (money ? (v) => formatRupiah(v) : (v) => v);
  return (
    <div ref={containerRef} style={{ width: '100%', minWidth: 0 }}>
      <ChartFrame
        height={height}
        isEmpty={data.length === 0}
        label={label}
        summary={`${data.length} kelompok data`}
      >
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
        >
          <CartesianGrid horizontal={false} stroke={gridStroke} />
          <XAxis
            type="number"
            {...axis}
            tick={{ fontSize: tickFontSize, fill: 'var(--gh-chart-axis)' }}
            tickFormatter={formatTick}
          />
          <YAxis
            type="category"
            dataKey="name"
            tickLine={false}
            axisLine={false}
            width={yAxisWidth}
            interval={0}
            tick={
              <SingleLineYAxisTick maxChars={maxLabelChars} fontSize={tickFontSize} />
            }
          />
          <Tooltip
            allowEscapeViewBox={{ x: false, y: true }}
            wrapperStyle={{ ...tooltipWrapperStyle, maxWidth: tooltipWidth }}
            content={
              <HBarsTooltip formatTooltip={formatTooltip} maxWidth={tooltipWidth} />
            }
          />
          <Bar dataKey={valueKey} name={label} radius={[0, 6, 6, 0]} barSize={16}>
            {data.map((d, i) => (
              <Cell
                key={d.name}
                fill={d.color || barColor || PALETTE[i % PALETTE.length]}
              />
            ))}
          </Bar>
        </BarChart>
      </ChartFrame>
    </div>
  );
}

// Laba/rugi harian: hijau (untung) dan merah (rugi)
export function ProfitBars({ data, height = 260, label = 'Laba bersih' }) {
  const loss = data.filter((d) => d.profit < 0).length;
  return (
    <ChartFrame
      height={height}
      isEmpty={data.length === 0}
      label="Grafik laba bersih harian"
      summary={`${loss} hari rugi dari ${data.length} hari`}
    >
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={gridStroke} />
        <XAxis
          dataKey="date"
          {...axis}
          tickFormatter={(d) => formatDate(d, false)}
          interval="preserveStartEnd"
          minTickGap={28}
        />
        <YAxis
          {...axis}
          width={52}
          tickFormatter={(v) => formatCompactRupiah(v).replace('Rp', '')}
        />
        <ReferenceLine y={0} stroke="var(--gh-chart-axis)" />
        <Tooltip
          contentStyle={tooltipStyle}
          labelFormatter={(d) => formatDate(d)}
          formatter={(v) => [formatRupiah(v), label]}
        />
        <Bar dataKey="profit" radius={[3, 3, 0, 0]}>
          {data.map((d) => (
            <Cell key={d.date} fill={d.profit >= 0 ? COLORS.success : COLORS.danger} />
          ))}
        </Bar>
      </BarChart>
    </ChartFrame>
  );
}

export function Donut({ data, height = 220, label }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="gh-donut">
      <ChartFrame
        height={height}
        isEmpty={data.length === 0}
        label={label}
        summary={`Total ${formatRupiah(total)}`}
      >
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius="58%"
            outerRadius="88%"
            paddingAngle={2}
            stroke="none"
          >
            {data.map((d, i) => (
              <Cell
                key={d.name}
                fill={PALETTE[i % PALETTE.length]}
                role="presentation"
                aria-hidden="true"
              />
            ))}
          </Pie>
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(v, n) => [formatRupiah(v), n]}
          />
        </PieChart>
      </ChartFrame>
      <ul className="gh-legend">
        {data.map((d, i) => (
          <li key={d.name}>
            <span
              style={{ background: PALETTE[i % PALETTE.length] }}
              aria-hidden="true"
            />
            {d.name}
            <strong>
              {total ? ((d.value / total) * 100).toFixed(1).replace('.', ',') : 0}%
            </strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
