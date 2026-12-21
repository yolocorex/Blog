/*
 * @Description: 按需引入 ECharts 核心模块的轻量化图表封装组件（自动响应容器尺寸变化、明暗主题联动并在卸载时释放实例）
 */

import { memo, useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart, RadarChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  RadarComponent,
  TooltipComponent
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { ComposeOption } from 'echarts/core';
import type {
  BarSeriesOption,
  LineSeriesOption,
  PieSeriesOption,
  RadarSeriesOption
} from 'echarts/charts';
import type {
  GridComponentOption,
  LegendComponentOption,
  RadarComponentOption,
  TooltipComponentOption
} from 'echarts/components';
import { useAppSelector } from '@/store/hooks';
import { THEME_PALETTE } from '@/theme';

echarts.use([
  BarChart,
  LineChart,
  PieChart,
  RadarChart,
  GridComponent,
  LegendComponent,
  RadarComponent,
  TooltipComponent,
  CanvasRenderer
]);

/** 支持按需树摇的 ECharts 配置类型 */
export type ChartOption = ComposeOption<
  | BarSeriesOption
  | LineSeriesOption
  | PieSeriesOption
  | RadarSeriesOption
  | GridComponentOption
  | LegendComponentOption
  | RadarComponentOption
  | TooltipComponentOption
>;

interface EChartProps {
  option: ChartOption;
  style?: CSSProperties;
  className?: string;
}

/**
 * 轻量级 ECharts 容器组件：仅注册饼图与柱状图核心模块，自动融合全站明暗主题色板
 */
const EChart = ({ option, style, className }: EChartProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const resolvedTheme = useAppSelector((state) => state.theme.resolvedTheme);

  // 按当前生效主题自动注入基础文字、图例、提示框与坐标轴样式（调用方显式配置优先）
  const themedOption = useMemo<ChartOption>(() => {
    const palette = THEME_PALETTE[resolvedTheme];
    const baseAxisStyle = {
      axisLine: { lineStyle: { color: palette.chartAxisLine } },
      axisLabel: { color: palette.textSecondary },
      splitLine: { lineStyle: { color: palette.chartSplitLine } }
    };

    const mergeAxis = (axis: unknown) => {
      if (!axis) return undefined;
      if (Array.isArray(axis)) {
        return axis.map((item) => ({
          ...baseAxisStyle,
          ...(item as Record<string, unknown>)
        }));
      }
      return {
        ...baseAxisStyle,
        ...(axis as Record<string, unknown>)
      };
    };

    const rawOption = option as Record<string, unknown>;
    return {
      backgroundColor: 'transparent',
      textStyle: { color: palette.textPrimary },
      ...option,
      legend: option.legend
        ? {
            textStyle: { color: palette.textSecondary },
            ...(Array.isArray(option.legend) ? option.legend[0] : option.legend)
          }
        : undefined,
      tooltip: option.tooltip
        ? {
            backgroundColor: palette.chartTooltipBg,
            borderColor: palette.chartTooltipBorder,
            textStyle: { color: palette.textPrimary },
            ...(Array.isArray(option.tooltip) ? option.tooltip[0] : option.tooltip)
          }
        : undefined,
      ...(rawOption.xAxis ? { xAxis: mergeAxis(rawOption.xAxis) } : {}),
      ...(rawOption.yAxis ? { yAxis: mergeAxis(rawOption.yAxis) } : {}),
      ...(rawOption.radar
        ? {
            radar: {
              axisName: { color: palette.textSecondary },
              axisLine: { lineStyle: { color: palette.chartAxisLine } },
              splitLine: { lineStyle: { color: palette.chartSplitLine } },
              splitArea: { show: false },
              ...(rawOption.radar as Record<string, unknown>)
            }
          }
        : {})
    } as ChartOption;
  }, [option, resolvedTheme]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const chart = echarts.init(container);
    instanceRef.current = chart;

    const resizeObserver = new ResizeObserver(() => {
      chart.resize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    instanceRef.current?.setOption(themedOption, { notMerge: true });
  }, [themedOption]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={{ width: '100%', height: '300px', ...style }}
    />
  );
};

export default memo(EChart);
