import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill, PillVariant } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { CATEGORIES, TRANSPORT_META } from '../data/mockData';
import { THEME } from '../theme/theme';
import { Incoterms, TransportMode } from '../types/models';
import { RBAC } from '../utils/rbac';

type SortKey = 'default' | 'amount_desc' | 'amount_asc' | 'progress_desc';

const INCOTERMS_LIST: Incoterms[] = ['EXW', 'FOB', 'CIF', 'DAP', 'DDP'];

function formatCompactRub(rub: number, isZh: boolean): string {
  if (rub >= 1_000_000) {
    return isZh ? `≈ ${(rub / 10_000).toFixed(0)} 万 ₽` : `≈ ${(rub / 1_000_000).toFixed(2).replace('.', ',')} млн ₽`;
  }
  if (rub >= 10_000) {
    return isZh ? `≈ ${(rub / 10_000).toFixed(1)} 万 ₽` : `≈ ${(rub / 1_000).toFixed(0)} тыс. ₽`;
  }
  return `≈ ${Math.round(rub).toLocaleString('en-US')} ₽`;
}

export const OrdersScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role, orders, fxRates, isSyncing, refreshLiveData } = useApp();
  const isZh = lang === 'zh';
  const canCommercial = RBAC.canViewCommercial(role);
  const canRfq = RBAC.canCreateRfq(role);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [modeFilter, setModeFilter] = useState<'all' | TransportMode>('all');
  const [incotermFilter, setIncotermFilter] = useState<'all' | Incoterms>('all');
  const [onlyIncidents, setOnlyIncidents] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('default');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const activeAdvCount =
    (modeFilter !== 'all' ? 1 : 0) +
    (incotermFilter !== 'all' ? 1 : 0) +
    (onlyIncidents ? 1 : 0) +
    (sortBy !== 'default' ? 1 : 0);

  const hasAnyFilter =
    query.trim().length > 0 ||
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    activeAdvCount > 0;

  const resetAll = () => {
    setQuery('');
    setStatusFilter('all');
    setCategoryFilter('all');
    setModeFilter('all');
    setIncotermFilter('all');
    setOnlyIncidents(false);
    setSortBy('default');
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = orders.filter((o) => {
      const okSt = statusFilter === 'all' || o.status === statusFilter;
      const okCat = categoryFilter === 'all' || o.categoryCode === categoryFilter;
      const okMode = modeFilter === 'all' || o.mode === modeFilter;
      const okInco = incotermFilter === 'all' || o.incoterms === incotermFilter;
      const okInc = !onlyIncidents || o.incidentsCount > 0;
      const catMeta = CATEGORIES.find((c) => c.code === o.categoryCode);
      const okQ =
        !q ||
        o.number.toLowerCase().includes(q) ||
        o.titleZh.toLowerCase().includes(q) ||
        o.titleRu.toLowerCase().includes(q) ||
        o.supplierZh.toLowerCase().includes(q) ||
        o.supplierRu.toLowerCase().includes(q) ||
        o.incoterms.toLowerCase().includes(q) ||
        (catMeta?.zh || '').toLowerCase().includes(q) ||
        (catMeta?.ru || '').toLowerCase().includes(q);
      return okSt && okCat && okMode && okInco && okInc && okQ;
    });

    if (sortBy === 'amount_desc') return [...list].sort((a, b) => b.amountCny - a.amountCny);
    if (sortBy === 'amount_asc') return [...list].sort((a, b) => a.amountCny - b.amountCny);
    if (sortBy === 'progress_desc') return [...list].sort((a, b) => b.progress - a.progress);
    return list;
  }, [orders, query, statusFilter, categoryFilter, modeFilter, incotermFilter, onlyIncidents, sortBy]);

  const totalFilteredCny = useMemo(() => filtered.reduce((s, o) => s + (o.amountCny || 0), 0), [filtered]);

  const statusChips = [
    { k: 'all', zh: `全部 (${orders.length})`, ru: `Все (${orders.length})` },
    { k: 'production', zh: `生产 (${orders.filter((o) => o.status === 'production').length})`, ru: `Произв. (${orders.filter((o) => o.status === 'production').length})` },
    { k: 'in_transit', zh: `在途 (${orders.filter((o) => o.status === 'in_transit').length})`, ru: `В пути (${orders.filter((o) => o.status === 'in_transit').length})` },
    { k: 'customs', zh: `清关 (${orders.filter((o) => o.status === 'customs').length})`, ru: `Таможня (${orders.filter((o) => o.status === 'customs').length})` },
    { k: 'incident', zh: `异常 (${orders.filter((o) => o.status === 'incident').length})`, ru: `Споры (${orders.filter((o) => o.status === 'incident').length})` },
    { k: 'delivered', zh: `已签收 (${orders.filter((o) => o.status === 'delivered').length})`, ru: `Доставл. (${orders.filter((o) => o.status === 'delivered').length})` },
  ];

  const modeVariant = (m: TransportMode): PillVariant =>
    m === 'rail' ? 'rail' : m === 'sea' ? 'sea' : m === 'air' ? 'air' : 'warning';

  const getCatName = (code: string) => {
    const c = CATEGORIES.find((x) => x.code === code);
    return c ? (isZh ? c.zh : c.ru) : code;
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '订单分类检索' : 'Поиск и фильтр заказов'} />
      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        {/* Search + Advanced Toggle + New SKU */}
        <View style={styles.topRow}>
          <View style={styles.searchWrap}>
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder={isZh ? '🔍 订单号 / 商品 / 供应商 / 术语…' : '🔍 Номер / товар / поставщик…'}
              placeholderTextColor={THEME.colors.textSecondary}
            />
            {query.length > 0 && (
              <Pressable style={styles.clearX} onPress={() => setQuery('')}>
                <Text style={styles.clearXText}>✕</Text>
              </Pressable>
            )}
          </View>
          <Pressable
            style={[styles.advBtn, (showAdvanced || activeAdvCount > 0) && styles.advBtnActive]}
            onPress={() => setShowAdvanced((v) => !v)}
          >
            <Text style={[styles.advBtnText, (showAdvanced || activeAdvCount > 0) && { color: THEME.colors.primary }]}>
              ⚙ {activeAdvCount > 0 ? `${isZh ? '筛选' : 'Фильтр'}(${activeAdvCount})` : isZh ? '筛选' : 'Фильтр'}
            </Text>
          </Pressable>
          {canRfq && (
            <Pressable style={styles.newBtn} onPress={() => navigation.navigate('CatalogPicker')}>
              <Text style={styles.newBtnText}>{isZh ? '+ 选品' : '+ SKU'}</Text>
            </Pressable>
          )}
        </View>

        {/* Dimension 1: Status Filter Chips with Live Counts */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {statusChips.map((c) => (
            <Pressable
              key={c.k}
              style={[styles.chip, statusFilter === c.k && styles.chipActive]}
              onPress={() => setStatusFilter(c.k)}
            >
              <Text style={[styles.chipText, statusFilter === c.k && styles.chipTextActive]}>
                {isZh ? c.zh : c.ru}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Dimension 2: Product Category Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Pressable
            style={[styles.catChip, categoryFilter === 'all' && styles.catChipActive]}
            onPress={() => setCategoryFilter('all')}
          >
            <Text style={[styles.catChipText, categoryFilter === 'all' && styles.catChipTextActive]}>
              {isZh ? '全品类' : 'Все категории'}
            </Text>
          </Pressable>
          {CATEGORIES.map((cat) => {
            const cnt = orders.filter((o) => o.categoryCode === cat.code).length;
            const act = categoryFilter === cat.code;
            return (
              <Pressable
                key={cat.code}
                style={[styles.catChip, act && styles.catChipActive]}
                onPress={() => setCategoryFilter(cat.code)}
              >
                <Text style={[styles.catChipText, act && styles.catChipTextActive]}>
                  {isZh ? `${cat.zh} (${cnt})` : `${cat.ru} (${cnt})`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Collapsible Advanced Multi-dimensional Filter Panel (Transport + Incoterms + Incidents + Sort) */}
        {showAdvanced && (
          <View style={styles.advPanel}>
            <Text style={styles.advLabel}>{isZh ? '运输方式（4 式联运）' : 'Вид транспорта'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              <Pressable style={[styles.secChip, modeFilter === 'all' && styles.secChipActive]} onPress={() => setModeFilter('all')}>
                <Text style={[styles.secChipText, modeFilter === 'all' && { color: THEME.colors.rail }]}>
                  {isZh ? '全部' : 'Все'}
                </Text>
              </Pressable>
              {(['rail', 'truck', 'sea', 'air'] as TransportMode[]).map((m) => {
                const tm = TRANSPORT_META[m];
                const act = modeFilter === m;
                return (
                  <Pressable key={m} style={[styles.secChip, act && styles.secChipActive]} onPress={() => setModeFilter(m)}>
                    <Text style={[styles.secChipText, act && { color: THEME.colors.rail }]}>
                      {tm.icon} {isZh ? tm.zh : tm.ru}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.advLabel}>{isZh ? '贸易术语 (Incoterms 2020)' : 'Условия Incoterms 2020'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              <Pressable style={[styles.secChip, incotermFilter === 'all' && styles.secChipActive]} onPress={() => setIncotermFilter('all')}>
                <Text style={[styles.secChipText, incotermFilter === 'all' && { color: THEME.colors.rail }]}>
                  {isZh ? '全部术语' : 'Все'}
                </Text>
              </Pressable>
              {INCOTERMS_LIST.map((inc) => {
                const act = incotermFilter === inc;
                return (
                  <Pressable key={inc} style={[styles.secChip, act && styles.secChipActive]} onPress={() => setIncotermFilter(inc)}>
                    <Text style={[styles.secChipText, act && { color: THEME.colors.rail }]}>{inc}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.advLabel}>{isZh ? '排序与异常过滤' : 'Сортировка и риски'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {[
                { k: 'default', zh: '默认排序', ru: 'По умолч.' },
                { k: 'amount_desc', zh: '金额 高→低', ru: 'Сумма ↓' },
                { k: 'amount_asc', zh: '金额 低→高', ru: 'Сумма ↑' },
                { k: 'progress_desc', zh: '进度最快', ru: 'Прогресс ↓' },
              ].map((s) => {
                const act = sortBy === s.k;
                return (
                  <Pressable key={s.k} style={[styles.secChip, act && styles.secChipActive]} onPress={() => setSortBy(s.k as SortKey)}>
                    <Text style={[styles.secChipText, act && { color: THEME.colors.rail }]}>{isZh ? s.zh : s.ru}</Text>
                  </Pressable>
                );
              })}
              <Pressable
                style={[styles.secChip, onlyIncidents && { backgroundColor: THEME.colors.errorBg, borderColor: THEME.colors.error }]}
                onPress={() => setOnlyIncidents((v) => !v)}
              >
                <Text style={[styles.secChipText, onlyIncidents && { color: THEME.colors.error }]}>
                  ⚠ {isZh ? '仅看异常' : 'Только риски'}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        )}

        {/* Live Search Result Summary Bar */}
        <View style={styles.summaryBar}>
          <Text style={styles.summaryText} numberOfLines={1}>
            {canCommercial
              ? isZh
                ? `命中 ${filtered.length} 笔 · ¥ ${totalFilteredCny.toLocaleString('en-US')}（${formatCompactRub(totalFilteredCny * fxRates.cnyToRub, true)}）`
                : `Найдено: ${filtered.length} · ¥ ${totalFilteredCny.toLocaleString('en-US')} (${formatCompactRub(totalFilteredCny * fxRates.cnyToRub, false)})`
              : isZh
              ? `命中 ${filtered.length} 笔订单（商业金额已按角色权限脱敏）`
              : `Найдено заказов: ${filtered.length} (суммы скрыты по RBAC)`}
          </Text>
          {hasAnyFilter && (
            <Pressable onPress={resetAll}>
              <Text style={styles.clearAllLink}>{isZh ? '重置' : 'Сброс'}</Text>
            </Pressable>
          )}
        </View>

        {/* Filtered Order Cards */}
        {filtered.map((ord) => {
          const tm = TRANSPORT_META[ord.mode];
          return (
            <Pressable
              key={ord.id}
              style={[styles.card, ord.incidentsCount > 0 && { borderColor: '#FECACA' }]}
              onPress={() => navigation.navigate('OrderDetail', { orderNo: ord.number })}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.ordNo}>{ord.number}</Text>
                <View style={styles.badgeRow}>
                  <StatusPill label={getCatName(ord.categoryCode)} variant="primary" />
                  <StatusPill label={`${tm.icon} ${isZh ? tm.zh : tm.ru}`} variant={modeVariant(ord.mode)} />
                  {ord.incidentsCount > 0 && (
                    <StatusPill label={isZh ? `${ord.incidentsCount} 异常` : `${ord.incidentsCount} риск`} variant="error" />
                  )}
                </View>
              </View>
              <Text style={styles.ordTitle}>
                {isZh ? `${ord.supplierZh} · ${ord.titleZh} · ${ord.qty} ${ord.unitZh}` : `${ord.supplierRu} · ${ord.titleRu} · ${ord.qty} ${ord.unitRu}`}
              </Text>
              <View style={styles.rowBetween}>
                <Text style={styles.ordMeta}>
                  {ord.incoterms} · ETA {ord.eta} · {isZh ? `阶段 ${ord.stageCurrent}/${ord.stageTotal}` : `Этап ${ord.stageCurrent}/${ord.stageTotal}`}
                </Text>
                {canCommercial && (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.amount}>¥ {ord.amountCny.toLocaleString('en-US')}</Text>
                    <Text style={styles.rubSub}>{formatCompactRub(ord.amountCny * fxRates.cnyToRub, isZh)}</Text>
                  </View>
                )}
              </View>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.round(ord.progress * 100)}%`,
                      backgroundColor: ord.incidentsCount > 0 ? THEME.colors.error : THEME.colors.primary,
                    },
                  ]}
                />
              </View>
            </Pressable>
          );
        })}

        {filtered.length === 0 && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>{isZh ? '当前筛选条件下暂无订单' : 'Заказы по фильтру не найдены'}</Text>
            <Pressable style={styles.resetBtn} onPress={resetAll}>
              <Text style={styles.resetText}>{isZh ? '重置所有筛选' : 'Сбросить фильтры'}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 10, paddingBottom: 28 },
  topRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
  },
  searchInput: {
    flex: 1,
    paddingHorizontal: 11,
    minHeight: 42,
    fontSize: 13,
    color: THEME.colors.text,
  },
  clearX: { paddingHorizontal: 10, minHeight: 42, justifyContent: 'center' },
  clearXText: { fontSize: 13, fontWeight: '700', color: THEME.colors.textSecondary },
  advBtn: {
    minHeight: 42,
    paddingHorizontal: 10,
    borderRadius: 11,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    justifyContent: 'center',
  },
  advBtnActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  advBtnText: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  newBtn: {
    minHeight: 42,
    backgroundColor: THEME.colors.primary,
    borderRadius: 11,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  newBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  chipRow: { gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  catChip: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 8, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  catChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  catChipText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.textSecondary },
  catChipTextActive: { color: THEME.colors.primary, fontWeight: '800' },
  advPanel: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  advLabel: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.textSecondary },
  secChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border },
  secChipActive: { backgroundColor: THEME.colors.railBg, borderColor: THEME.colors.rail },
  secChipText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.textSecondary },
  summaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: THEME.colors.highlightBg,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 7,
    gap: 8,
  },
  summaryText: { flex: 1, fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  clearAllLink: { fontSize: 12, fontWeight: '800', color: THEME.colors.error },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  badgeRow: { flexDirection: 'row', gap: 5, flexWrap: 'wrap', justifyContent: 'flex-end', flex: 1 },
  ordNo: { fontSize: 14, fontWeight: '800', color: THEME.colors.primary },
  ordTitle: { fontSize: 13, fontWeight: '700', color: THEME.colors.text },
  ordMeta: { fontSize: 11.5, color: THEME.colors.textSecondary, flex: 1 },
  amount: { fontSize: 14.5, fontWeight: '800', color: THEME.colors.text },
  rubSub: { fontSize: 10.5, fontWeight: '600', color: THEME.colors.success },
  track: { height: 6, borderRadius: 3, backgroundColor: THEME.colors.border, overflow: 'hidden', marginTop: 2 },
  fill: { height: 6 },
  emptyCard: { backgroundColor: THEME.colors.surface, borderRadius: 14, padding: 20, alignItems: 'center', gap: 10 },
  emptyText: { fontSize: 13, color: THEME.colors.textSecondary },
  resetBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 9, backgroundColor: THEME.colors.highlightBg },
  resetText: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.primary },
});
