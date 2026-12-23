// Gráficos da Visão geral, desenhados em SVG: linha pequena dos cartões,
// linhas do mês, rosca das categorias e arco das metas.
import { useEffect, useRef, useState } from 'react';
import { formatCurrency } from '../utils/formatters';
import { CHART_COLORS } from '../utils/chartColors';

const round2 = (n) => Number(n.toFixed(2));

// Curva suave que passa por todos os pontos sem subir nem descer além deles
function smoothPath(points) {
  if (points.length === 0) return '';
  const start = `M${round2(points[0][0])},${round2(points[0][1])}`;
  if (points.length === 1) return start;

  const slopes = points.slice(1).map((p, i) => (p[1] - points[i][1]) / (p[0] - points[i][0]));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === points.length - 1) return slopes[i - 1];
    const [a, b] = [slopes[i - 1], slopes[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });

  const curves = points.slice(1).map((p, i) => {
    const from = points[i];
    const third = (p[0] - from[0]) / 3;
    const c1 = `${round2(from[0] + third)},${round2(from[1] + tangents[i] * third)}`;
    const c2 = `${round2(p[0] - third)},${round2(p[1] - tangents[i + 1] * third)}`;
    return `C${c1} ${c2} ${round2(p[0])},${round2(p[1])}`;
  });
  return start + curves.join('');
}

/** Linha pequena de tendência, com o último valor marcado */
export function Spark({ values, color, label }) {
  const W = 120;
  const H = 40;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const points = values.map((v, i) => [
    5 + (i / Math.max(values.length - 1, 1)) * (W - 10),
    hi === lo ? H / 2 : 5 + (1 - (v - lo) / (hi - lo)) * (H - 10),
  ]);
  const last = points[points.length - 1];
  return (
    <svg className="vg-spark" viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={label}>
      <path d={smoothPath(points)} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="4" fill={color} />
    </svg>
  );
}

const STEPS = [100, 250, 500, 1000, 1500, 2000, 2500, 5000, 10000, 20000, 50000];

// Marcas do eixo em números redondos, no máximo quatro intervalos
function axisTicks(top) {
  const step = STEPS.find((s) => top / s <= 4) ?? Math.ceil(top / 4);
  const n = Math.max(1, Math.ceil(top / step));
  return Array.from({ length: n + 1 }, (_, i) => i * step);
}

const shortMoney = (v) => (v >= 1000 ? `${(v / 1000).toLocaleString('pt-BR')} mil` : v.toLocaleString('pt-BR'));

/** Totais somados dia a dia, do dia 1 até hoje. series: [{ name, color, values, area }] */
export function MonthLines({ days, daysInMonth, monthShort, series }) {
  const box = useRef(null);
  const [width, setWidth] = useState(520);
  const [picked, setPicked] = useState(null); // dia apontado pelo mouse, dedo ou teclado

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const H = 260;
  const left = 50;
  const right = 12;
  const top = 12;
  const bottom = 28;
  const ticks = axisTicks(Math.max(...series.flatMap((s) => s.values), 1));
  const max = ticks[ticks.length - 1];
  const dayWidth = (width - left - right) / (daysInMonth - 1);
  const x = (day) => left + (day - 1) * dayWidth;
  const y = (value) => top + (1 - value / max) * (H - top - bottom);
  const clamp = (day) => Math.max(1, Math.min(days, day));

  const handlePoint = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setPicked(clamp(Math.round((e.clientX - rect.left - left) / dayWidth) + 1));
  };

  const handleKey = (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (move) {
      e.preventDefault();
      setPicked((day) => clamp((day ?? days) + move));
    }
    if (e.key === 'Escape') setPicked(null);
  };

  const shown = picked ?? days;
  const summary = series.map((s) => `${s.name} ${formatCurrency(s.values[days - 1])}`).join(', ');

  return (
    <div
      className="vg-lines"
      ref={box}
      onPointerMove={handlePoint}
      onPointerDown={handlePoint}
      onPointerLeave={() => setPicked(null)}
    >
      <svg
        viewBox={`0 0 ${width} ${H}`}
        width="100%"
        height={H}
        tabIndex={0}
        role="img"
        aria-label={`Até o dia ${days}: ${summary}. Use as setas para ver cada dia.`}
        onKeyDown={handleKey}
        onFocus={() => setPicked(days)}
        onBlur={() => setPicked(null)}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line x1={left} x2={width - right} y1={y(v)} y2={y(v)} stroke={v === 0 ? CHART_COLORS.axis : CHART_COLORS.grid} />
            <text x={left - 10} y={y(v) + 4.5} textAnchor="end" fontSize="13" fill={CHART_COLORS.tick}>
              {shortMoney(v)}
            </text>
          </g>
        ))}
        {[1, 8, 15, 22, daysInMonth].map((day) => (
          <text
            key={day}
            x={x(day)}
            y={H - 6}
            textAnchor={day === 1 ? 'start' : day === daysInMonth ? 'end' : 'middle'}
            fontSize="13"
            fill={CHART_COLORS.tick}
          >
            {day === 1 ? `1 ${monthShort}` : day}
          </text>
        ))}
        {series.map((s) => {
          const path = smoothPath(s.values.map((v, i) => [x(i + 1), y(v)]));
          return (
            <g key={s.name}>
              {s.area && <path d={`${path}L${x(days)},${y(0)}L${x(1)},${y(0)}Z`} fill={s.color} fillOpacity="0.12" />}
              <path d={path} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          );
        })}
        {picked && <line x1={x(picked)} x2={x(picked)} y1={top} y2={y(0)} stroke="#ffffff" strokeOpacity="0.35" />}
        {series.map((s) => (
          <circle
            key={s.name}
            cx={x(shown)}
            cy={y(s.values[shown - 1])}
            r="5"
            fill={s.color}
            stroke={CHART_COLORS.surface}
            strokeWidth="2"
          />
        ))}
      </svg>
      {picked && (
        <div
          className="chart-tooltip vg-tip"
          style={x(picked) > width / 2 ? { right: width - x(picked) + 12 } : { left: x(picked) + 12 }}
        >
          <div className="chart-tooltip-label">Até {picked} {monthShort}</div>
          {series.map((s) => (
            <div key={s.name} className="vg-tip-row">
              <i style={{ background: s.color }} />
              <b>{formatCurrency(s.values[picked - 1])}</b>
              <span>{s.name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const OUTER = 134;
const INNER = 82;
const ring = (r, turn) => {
  const angle = turn * Math.PI * 2;
  return `${round2(150 + r * Math.sin(angle))},${round2(150 - r * Math.cos(angle))}`;
};

// Fatia da rosca entre duas posições da volta (0 a 1)
function slicePath(from, to) {
  if (to - from > 0.9995) {
    // Uma categoria só: dois círculos completos
    return [OUTER, INNER]
      .map((r) => `M${ring(r, 0)}A${r},${r} 0 1 1 ${ring(r, 0.5)}A${r},${r} 0 1 1 ${ring(r, 0)}Z`)
      .join('');
  }
  const big = to - from > 0.5 ? 1 : 0;
  return (
    `M${ring(OUTER, from)}A${OUTER},${OUTER} 0 ${big} 1 ${ring(OUTER, to)}` +
    `L${ring(INNER, to)}A${INNER},${INNER} 0 ${big} 0 ${ring(INNER, from)}Z`
  );
}

/** Rosca. slices: [{ name, color, share }], com share de 0 a 100. A lista ao lado é a versão em texto. */
export function Donut({ slices, active, onActive, children }) {
  const arcs = slices.map((s, i) => {
    const from = slices.slice(0, i).reduce((acc, prev) => acc + prev.share, 0) / 100;
    return { ...s, from, to: from + s.share / 100 };
  });
  return (
    <div className="vg-donut">
      <svg viewBox="0 0 300 300" width="300" height="300" aria-hidden="true" onMouseLeave={() => onActive(null)}>
        {arcs.map((s) => {
          const middle = (s.from + s.to) * Math.PI;
          const out = active === s.name && arcs.length > 1 ? 9 : 0;
          return (
            <path
              key={s.name}
              className="vg-slice"
              d={slicePath(s.from, s.to)}
              fill={s.color}
              fillRule="evenodd"
              stroke={CHART_COLORS.surface}
              strokeWidth="3"
              strokeLinejoin="round"
              opacity={active && active !== s.name ? 0.45 : 1}
              transform={`translate(${round2(out * Math.sin(middle))} ${round2(-out * Math.cos(middle))})`}
              onMouseEnter={() => onActive(s.name)}
              onClick={() => onActive(s.name)}
            />
          );
        })}
      </svg>
      <div className="vg-donut-mid">{children}</div>
    </div>
  );
}

const ARC = 'M20,100A80,80 0 0 1 180,100';

/** Meio arco: quanto da meta já foi guardado */
export function Arc({ percent, label }) {
  const filled = Math.max(0, Math.min(100, percent));
  return (
    <div className="vg-arc">
      <svg viewBox="0 0 200 112" width="200" height="112" role="img" aria-label={label}>
        <path d={ARC} fill="none" stroke={CHART_COLORS.track} strokeWidth="18" strokeLinecap="round" />
        {filled > 0 && (
          <path
            d={ARC}
            fill="none"
            stroke={CHART_COLORS.bar}
            strokeWidth="18"
            strokeLinecap="round"
            strokeDasharray={`${round2((filled / 100) * Math.PI * 80)} 400`}
          />
        )}
      </svg>
      <strong aria-hidden="true">{Math.floor(filled)}%</strong>
    </div>
  );
}
