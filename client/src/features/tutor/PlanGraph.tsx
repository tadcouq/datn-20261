import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, G, Marker, Path, Rect, Text as SvgText } from 'react-native-svg';
import { StatusBadge, type BadgeTone } from '@/components/ui';
import { NODE_H, NODE_W, layoutPlan } from '@/domain/plan-layout';
import type { TutorNode, TutorNodeStatus } from '@/domain/tutor';
import { t } from '@/i18n/core';
import { useAppTheme, useThemedStyles } from '@/theme/theme';
import type { ThemeColors } from '@/theme/colors';

export const NODE_TONE: Record<TutorNodeStatus, BadgeTone> = { UNKNOWN: 'neutral', SHAKY: 'warning', KNOWN: 'success', TAUGHT: 'success', CHECKED: 'success' };
export const NODE_LABEL: Record<TutorNodeStatus, string> = { UNKNOWN: 'Chưa học', SHAKY: 'Còn lung lay', KNOWN: 'Đã biết', TAUGHT: 'Đã giảng', CHECKED: 'Đã kiểm tra' };

const SCALES = [0.5, 0.75, 1, 1.25, 1.5];
const FILL_OPACITY: Record<TutorNodeStatus, number> = { UNKNOWN: 0, SHAKY: 0.16, KNOWN: 0.12, TAUGHT: 0.24, CHECKED: 0.4 };
const LINE_CHARS = 20;

/** Splits a title on spaces into at most two lines of about LINE_CHARS, ellipsising the rest. */
export function titleLines(title: string): string[] {
  const lines: string[] = [];
  let current = '';
  const words = title.trim().split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const next = current ? `${current} ${word}` : word;
    if (next.length <= LINE_CHARS || !current) { current = next; continue; }
    lines.push(current);
    current = word;
  }
  if (current) lines.push(current);
  if (lines.length <= 2) return lines.map((line) => (line.length > LINE_CHARS + 2 ? `${line.slice(0, LINE_CHARS)}…` : line));
  const second = `${lines[1]} ${lines.slice(2).join(' ')}`;
  return [lines[0]!, `${second.slice(0, LINE_CHARS)}…`];
}

/**
 * `compact`: no zoom buttons, fitted to the width, not selectable (a preview that its parent makes tappable).
 * `fill`: takes the height its parent gives instead of the 260px cap. `renderDetail` adds content to the selected node's card.
 */
export function PlanGraph({ nodes, activeKey, compact = false, fill = false, renderDetail }: { nodes: TutorNode[]; activeKey: string | null; compact?: boolean; fill?: boolean; renderDetail?: (node: TutorNode) => ReactNode }) {
  const { colors } = useAppTheme();
  const styles = useThemedStyles(createStyles);
  const [scale, setScale] = useState(1);
  const [boxWidth, setBoxWidth] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const layout = useMemo(() => layoutPlan(nodes.map((node) => ({ key: node.key, dependsOn: node.dependsOn }))), [nodes]);
  const byKey = useMemo(() => new Map(nodes.map((node) => [node.key, node])), [nodes]);
  const at = useMemo(() => new Map(layout.nodes.map((node) => [node.key, node])), [layout]);
  const chosen = !compact && selected ? byKey.get(selected) ?? null : null;
  const shown = compact && boxWidth > 0 && layout.width > 0 ? Math.min(1, boxWidth / layout.width) : scale;

  const colorOf = (status: TutorNodeStatus) => status === 'UNKNOWN' ? colors.border : status === 'SHAKY' ? colors.accent : colors.primary;
  const step = (direction: 1 | -1) => setScale((current) => {
    const next = direction > 0 ? SCALES.find((s) => s > current + 1e-6) : [...SCALES].reverse().find((s) => s < current - 1e-6);
    return next ?? current;
  });
  const fit = () => { if (boxWidth > 0 && layout.width > 0) setScale(Math.min(1, Math.max(0.5, boxWidth / layout.width))); };

  return <View style={[styles.wrap, fill && styles.fill]}>
    <View style={[styles.viewport, fill && styles.fill]} pointerEvents={compact ? 'none' : 'auto'} onLayout={(event) => setBoxWidth(event.nativeEvent.layout.width)}>
      <ScrollView style={compact ? styles.compact : fill ? styles.fill : styles.vertical} nestedScrollEnabled scrollEnabled={!compact}>
        <ScrollView horizontal nestedScrollEnabled scrollEnabled={!compact} showsHorizontalScrollIndicator={!compact}>
          <Svg width={layout.width * shown} height={layout.height * shown} viewBox={`0 0 ${layout.width} ${layout.height}`}>
            <Defs>
              <Marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse">
                <Path d="M0,0 L8,4 L0,8 Z" fill={colors.muted} />
              </Marker>
            </Defs>
            {layout.edges.map((edge) => {
              const from = at.get(edge.from)!;
              const to = at.get(edge.to)!;
              const x1 = from.x + NODE_W / 2, y1 = from.y + NODE_H, x2 = to.x + NODE_W / 2, y2 = to.y;
              const mid = (y1 + y2) / 2;
              return <Path key={`${edge.from}>${edge.to}`} d={`M${x1},${y1} C${x1},${mid} ${x2},${mid} ${x2},${y2}`} stroke={colors.muted} strokeWidth={1.5} fill="none" markerEnd="url(#arrow)" />;
            })}
            {layout.nodes.map((placed) => {
              const node = byKey.get(placed.key)!;
              const lines = titleLines(node.title);
              const isActive = placed.key === activeKey;
              const first = NODE_H / 2 + (lines.length > 1 ? -7 : 5);
              return <G key={placed.key} onPress={() => setSelected((current) => current === placed.key ? null : placed.key)}>
                <Rect x={placed.x} y={placed.y} width={NODE_W} height={NODE_H} rx={10} fill={colors.surface} />
                <Rect x={placed.x} y={placed.y} width={NODE_W} height={NODE_H} rx={10} fill={colorOf(node.status)} fillOpacity={FILL_OPACITY[node.status]}
                  stroke={isActive ? colors.accent : colorOf(node.status)} strokeWidth={isActive ? 2.5 : 1.5} />
                {lines.map((line, i) => <SvgText key={i} x={placed.x + NODE_W / 2} y={placed.y + first + i * 15} fontSize={13} fontWeight="700" fill={colors.text} textAnchor="middle">{line}</SvgText>)}
              </G>;
            })}
          </Svg>
        </ScrollView>
      </ScrollView>
      {compact ? null : <View style={styles.zoom}>
        <ZoomButton label="−" a11y={t('Thu nhỏ')} onPress={() => step(-1)} styles={styles} />
        <ZoomButton label={t('Vừa')} a11y={t('Vừa khung')} onPress={fit} styles={styles} />
        <ZoomButton label="+" a11y={t('Phóng to')} onPress={() => step(1)} styles={styles} />
      </View>}
    </View>
    {chosen ? <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text style={styles.cardTitle}>{chosen.title}</Text>
        <StatusBadge label={t(NODE_LABEL[chosen.status])} tone={NODE_TONE[chosen.status]} />
      </View>
      {chosen.summary ? <Text style={styles.body}>{chosen.summary}</Text> : null}
      <Text style={styles.muted}>{t('Đã hỏi {a}/{b} câu', { a: chosen.quizAsked, b: chosen.quizTarget })}</Text>
      {chosen.note ? <Text style={styles.muted}>{chosen.note}</Text> : null}
      {renderDetail ? renderDetail(chosen) : null}
    </View> : null}
  </View>;
}

function ZoomButton({ label, a11y, onPress, styles }: { label: string; a11y: string; onPress(): void; styles: ReturnType<typeof createStyles> }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={styles.zoomButton}><Text style={styles.zoomText}>{label}</Text></Pressable>;
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  wrap: { gap: 8 },
  viewport: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, overflow: 'hidden' },
  vertical: { maxHeight: 260 },
  compact: { maxHeight: 180 },
  fill: { flex: 1 },
  zoom: { position: 'absolute', right: 8, bottom: 8, flexDirection: 'row', gap: 6 },
  zoomButton: { minWidth: 36, height: 36, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  zoomText: { color: colors.text, fontWeight: '800' },
  card: { gap: 6, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '800' },
  body: { color: colors.text, fontSize: 15, lineHeight: 22 },
  muted: { color: colors.muted, lineHeight: 20 }
});
