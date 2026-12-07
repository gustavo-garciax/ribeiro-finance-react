import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  MdRestaurant,
  MdHome,
  MdDirectionsCar,
  MdFavorite,
  MdSportsEsports,
  MdSchool,
  MdMoreHoriz,
} from 'react-icons/md';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { useFinance } from '../contexts/useFinance';
import { useTheme } from '../contexts/useTheme';
import { CHART_COLORS } from '../utils/chartColors';
import { formatCurrency, getMonthName } from '../utils/formatters';
import './Analises.css';

const CATEGORY_ICONS = {
  'Alimentação': MdRestaurant,
  'Moradia': MdHome,
  'Transporte': MdDirectionsCar,
  'Saúde': MdFavorite,
  'Lazer': MdSportsEsports,
  'Educação': MdSchool,
  'Outros': MdMoreHoriz,
};

function CustomTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div className="chart-tooltip">
        <div className="chart-tooltip-label">{label}</div>
        <div className="chart-tooltip-value">{formatCurrency(payload[0].value)}</div>
      </div>
    );
  }
  return null;
}

export default function Analises() {
  const { transactions, getCategoryTotals, getMonthlyTotals, getCategoryColor } = useFinance();
  const { theme } = useTheme();
  const chart = CHART_COLORS[theme];

  const categoryTotals = useMemo(() => {
    const totals = getCategoryTotals();
    return totals.sort((a, b) => b.value - a.value);
  }, [getCategoryTotals]);

  const maxCategoryValue = useMemo(() => {
    if (categoryTotals.length === 0) return 0;
    return Math.max(...categoryTotals.map((c) => c.value));
  }, [categoryTotals]);

  const monthlyTotals = useMemo(() => {
    const totals = getMonthlyTotals();
    return totals.map((item) => {
      const [year, month] = item.month.split('-');
      return {
        name: `${getMonthName(parseInt(month, 10) - 1)}/${year.slice(2)}`,
        total: item.total,
      };
    });
  }, [getMonthlyTotals]);

  const hasData = transactions.length > 0;

  const grandTotal = useMemo(
    () => categoryTotals.reduce((acc, c) => acc + c.value, 0),
    [categoryTotals]
  );

  const header = (
    <header className="page-head">
      <h1 className="page-title">Análises</h1>
      <p className="page-lede">Quanto você gastou em cada categoria e como os meses se comparam.</p>
    </header>
  );

  if (!hasData) {
    return (
      <div className="an-page">
        {header}
        <div className="empty">
          As análises aparecem quando houver gastos. <Link to="/adicionar">Adicionar gasto</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="an-page">
      {header}

      <div className="an-grid">
        {/* Distribuição por Categoria */}
        <section className="panel" aria-labelledby="an-cat-title">
          <h2 id="an-cat-title" className="panel-title">Por categoria</h2>
          <p className="panel-note">Todo o período, total de {formatCurrency(grandTotal)}</p>

          <ul className="an-cats">
            {categoryTotals.map((category) => {
              const IconComponent = CATEGORY_ICONS[category.name] || MdMoreHoriz;
              const color = getCategoryColor(category.name);
              const widthPercent =
                maxCategoryValue > 0 ? (category.value / maxCategoryValue) * 100 : 0;
              const share = grandTotal > 0 ? (category.value / grandTotal) * 100 : 0;

              return (
                <li key={category.name} className="an-cat" style={{ '--cat': color }}>
                  <span className="an-cat-icon" aria-hidden="true">
                    <IconComponent size={18} />
                  </span>
                  <span className="an-cat-name">{category.name}</span>
                  <span className="an-cat-share">{share.toFixed(0)}%</span>
                  <span className="an-cat-amount">{formatCurrency(category.value)}</span>
                  <span className="an-track">
                    <span className="an-fill" style={{ width: `${widthPercent}%` }} />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Comparação Mensal */}
        <section className="panel" aria-labelledby="an-month-title">
          <h2 id="an-month-title" className="panel-title">Mês a mês</h2>
          <p className="panel-note">Total gasto em cada mês</p>
          <div className="an-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTotals} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={chart.grid} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: chart.tick, fontSize: 12 }}
                  axisLine={{ stroke: chart.axis }}
                  tickLine={false}
                />
                <YAxis
                  width={72}
                  tick={{ fill: chart.tick, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(value) => `R$ ${value.toLocaleString('pt-BR')}`}
                />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: chart.cursor }} />
                <Bar dataKey="total" fill={chart.bar} radius={[6, 6, 0, 0]} maxBarSize={44} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
