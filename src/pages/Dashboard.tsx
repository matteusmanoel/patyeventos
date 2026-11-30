import { useEffect, useRef } from "react";
import { init, use, type EChartsCoreOption } from "echarts/core";
import { BarChart, PieChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  LegendComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import {
  Plus,
  ArrowUpRight,
  Wallet,
  CalendarDays,
  FileText,
  Coins,
} from "lucide-react";
import type { ReactNode } from "react";
import type { DataSet } from "../types";
import { brl } from "../lib";
import { dashboardData } from "./dashboardData";
import "./pages.css";
use([
  BarChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  CanvasRenderer,
]);
function Chart({
  option,
  label,
}: {
  option: EChartsCoreOption;
  label: string;
}) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!element.current) return;
    const chart = init(element.current);
    chart.setOption(option);
    let frame = 0;
    const resize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => chart.resize());
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element.current);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      observer.disconnect();
      chart.dispose();
    };
  }, [option]);
  return (
    <div
      ref={element}
      className="dashboard-chart"
      role="img"
      aria-label={label}
    />
  );
}
export function Dashboard({
  data,
  onNew,
  onInvoices,
  onOpenRequests,
  onOpenReceivables,
  onOpenDrafts,
}: {
  data: DataSet;
  onNew: () => void;
  onInvoices: () => void;
  onOpenRequests: () => void;
  onOpenReceivables: () => void;
  onOpenDrafts: () => void;
}) {
  const metrics = dashboardData(data);
  const incoming = data.siteRequests
    .filter((request) => request.status === "novo")
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
  const cards: {
    label: string;
    value: string | number;
    detail: ReactNode;
    Icon: typeof Coins;
    onClick?: () => void;
  }[] = [
    {
      label: "Recebido no mês",
      value: brl(metrics.monthNet),
      detail: "Líquido de reembolsos",
      Icon: Coins,
    },
    {
      label: "A receber",
      value: brl(metrics.pendingAmount),
      detail: `${metrics.pendingCount} faturas em aberto`,
      Icon: Wallet,
      onClick: onOpenReceivables,
    },
    {
      label: "Locações confirmadas",
      value: metrics.confirmedCount,
      detail: (
        <button type="button" className="text-button" onClick={onOpenDrafts}>
          {metrics.draftCount} orçamentos em rascunho
        </button>
      ),
      Icon: CalendarDays,
    },
    {
      label: "Faturas válidas",
      value: metrics.issuedCount,
      detail: `${metrics.paidCount} quitadas`,
      Icon: FileText,
    },
  ];
  const cashOption: EChartsCoreOption = {
    color: ["#a97919"],
    tooltip: {
      trigger: "axis",
      valueFormatter: (value: unknown) => brl(Number(value)),
    },
    grid: { left: 70, right: 15, bottom: 35, top: 20 },
    xAxis: {
      type: "category",
      data: metrics.months.map(
        (m) => `${m.month.slice(5)}/${m.month.slice(2, 4)}`,
      ),
      axisTick: { show: false },
    },
    yAxis: {
      type: "value",
      axisLabel: {
        formatter: (v: number) => (v >= 1000 ? `${v / 1000} mil` : String(v)),
      },
    },
    series: [
      {
        type: "bar",
        data: metrics.months.map((m) => m.amount),
        barMaxWidth: 42,
        itemStyle: { borderRadius: [6, 6, 0, 0] },
      },
    ],
  };
  const states = [
    { name: "Em aberto", value: metrics.pendingCount },
    { name: "Quitadas", value: metrics.paidCount },
    { name: "Canceladas", value: metrics.cancelledCount },
  ];
  const statusOption: EChartsCoreOption = {
    color: ["#b88724", "#37725e", "#bec1c0"],
    tooltip: { trigger: "item" },
    legend: { bottom: 0, type: "scroll" },
    series: [
      {
        type: "pie",
        radius: ["43%", "68%"],
        center: ["50%", "44%"],
        label: { show: false },
        data: states,
      },
    ],
  };
  return (
    <>
      <div className="page-heading">
        <h1>Visão geral</h1>
        <button onClick={onNew}>
          <Plus size={18} /> Nova locação
        </button>
      </div>
      {incoming.length > 0 && (
        <div className="callout dashboard-requests">
          <div>
            <strong>
              {incoming.length === 1
                ? "1 pedido novo do site"
                : `${incoming.length} pedidos novos do site`}
            </strong>
            <p>{incoming[0].contact_name}</p>
          </div>
          <button type="button" onClick={onOpenRequests}>
            Ver pedidos
          </button>
        </div>
      )}
      <div className="dashboard-cards">
        {cards.map(({ label, value, detail, Icon, onClick }) => {
          const body = (
            <>
              <div>
                <span>{label}</span>
                <Icon size={20} />
              </div>
              <strong>{value}</strong>
              {typeof detail === "string" ? <small>{detail}</small> : detail}
            </>
          );
          return onClick ? (
            <button
              type="button"
              className="panel dashboard-card dashboard-card-action"
              key={label}
              onClick={onClick}
            >
              {body}
            </button>
          ) : (
            <section className="panel dashboard-card" key={label}>
              {body}
            </section>
          );
        })}
      </div>
      <div className="dashboard-panels">
        <section className="panel">
          <h2>Recebimentos · últimos 6 meses</h2>
          <Chart
            option={cashOption}
            label={metrics.months
              .map((m) => `${m.month}: ${brl(m.amount)}`)
              .join("; ")}
          />
        </section>
        <section className="panel">
          <h2>Faturas</h2>
          <Chart
            option={statusOption}
            label={states.map((s) => `${s.name}: ${s.value}`).join("; ")}
          />
          {!data.invoices.length && (
            <p className="hint">Nenhuma fatura emitida.</p>
          )}
          <button className="secondary full" onClick={onInvoices}>
            Ver faturas <ArrowUpRight size={17} />
          </button>
        </section>
      </div>
    </>
  );
}
