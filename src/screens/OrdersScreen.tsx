import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill, PillVariant } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { MOCK_ORDERS, TRANSPORT_META } from '../data/mockData';
import { THEME } from '../theme/theme';
import { TransportMode } from '../types/models';

export const OrdersScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, orders, isSyncing, refreshLiveData } = useApp();
  const isZh = lang === 'zh';
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [modeFilter, setModeFilter] = useState<'all' | TransportMode>('all');
  const [onlyIncidents, setOnlyIncidents] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      const okSt = statusFilter === 'all' || o.status === statusFilter;
      const okMode = modeFilter === 'all' || o.mode === modeFilter;
      const okInc = !onlyIncidents || o.incidentsCount > 0;
      const okQ =
        !q ||
        o.number.toLowerCase().includes(q) ||
        o.titleZh.toLowerCase().includes(q) ||
        o.titleRu.toLowerCase().includes(q) ||
        o.supplierZh.toLowerCase().includes(q) ||
        o.supplierRu.toLowerCase().includes(q);
      return okSt && okMode && okInc && okQ;
    });
  }, [orders, query, statusFilter, modeFilter, onlyIncidents]);

  const modeVariant = (m: TransportMode): PillVariant =>
    m === 'rail' ? 'rail' : m === 'sea' ? 'sea' : m === 'air' ? 'air' : 'warning';

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '订单与交易管理' : 'Заказы и сделки'} />
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        <View style={styles.topRow}>
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={isZh ? '🔍 搜索订单号、商品、供应商或口岸…' : '🔍 Поиск по номеру, товару, поставщику…'}
            placeholderTextColor={THEME.colors.textSecondary}
          />
          <Pressable style={styles.newBtn} onPress={() => navigation.navigate('CatalogPicker')}>
            <Text style={styles.newBtnText}>{isZh ? '+ 选品' : '+ SKU'}</Text>
          </Pressable>
        </View>

        {/* Level-1 Status Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[
            { k: 'all', zh: '全部 (4)', ru: 'Все (4)' },
            { k: 'in_transit', zh: '在途', ru: 'В пути' },
            { k: 'customs', zh: '清关中', ru: 'Таможня' },
            { k: 'incident', zh: '异常', ru: 'Споры' },
            { k: 'delivered', zh: '已签收', ru: 'Доставлен' },
          ].map((c) => (
            <Pressable key={c.k} style={[styles.chip, statusFilter === c.k && styles.chipActive]} onPress={() => setStatusFilter(c.k)}>
              <Text style={[styles.chipText, statusFilter === c.k && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Level-2 Secondary Filter Bar (Transport Mode + Only Incidents) */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Pressable style={[styles.secChip, modeFilter === 'all' && styles.secChipActive]} onPress={() => setModeFilter('all')}>
            <Text style={[styles.secChipText, modeFilter === 'all' && { color: THEME.colors.rail }]}>
              {isZh ? '运输：全部' : 'Транспорт: все'}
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
          <Pressable
            style={[styles.secChip, onlyIncidents && { backgroundColor: THEME.colors.errorBg, borderColor: THEME.colors.error }]}
            onPress={() => setOnlyIncidents((v) => !v)}
          >
            <Text style={[styles.secChipText, onlyIncidents && { color: THEME.colors.error }]}>
              ⚠ {isZh ? '仅看异常' : 'Инциденты'}
            </Text>
          </Pressable>
        </ScrollView>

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
                <Text style={styles.amount}>¥ {ord.amountCny.toLocaleString()}</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.round(ord.progress * 100)}%`, backgroundColor: ord.incidentsCount > 0 ? THEME.colors.error : THEME.colors.primary }]} />
              </View>
            </Pressable>
          );
        })}

        {filtered.length === 0 && (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>{isZh ? '当前筛选条件下暂无订单' : 'Заказы по фильтру не найдены'}</Text>
            <Pressable
              style={styles.resetBtn}
              onPress={() => {
                setQuery('');
                setStatusFilter('all');
                setModeFilter('all');
                setOnlyIncidents(false);
              }}
            >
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
  topRow: { flexDirection: 'row', gap: 8 },
  searchInput: {
    flex: 1,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    minHeight: 42,
    fontSize: 13,
    color: THEME.colors.text,
  },
  newBtn: {
    backgroundColor: THEME.colors.primary,
    borderRadius: 11,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  newBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  chipRow: { gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  secChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  secChipActive: { backgroundColor: THEME.colors.railBg, borderColor: THEME.colors.rail },
  secChipText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.textSecondary },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  badgeRow: { flexDirection: 'row', gap: 6 },
  ordNo: { fontSize: 14, fontWeight: '800', color: THEME.colors.primary },
  ordTitle: { fontSize: 13, fontWeight: '700', color: THEME.colors.text },
  ordMeta: { fontSize: 11.5, color: THEME.colors.textSecondary },
  amount: { fontSize: 15, fontWeight: '800', color: THEME.colors.text },
  track: { height: 6, borderRadius: 3, backgroundColor: THEME.colors.border, overflow: 'hidden', marginTop: 2 },
  fill: { height: 6 },
  emptyCard: { backgroundColor: THEME.colors.surface, borderRadius: 14, padding: 20, alignItems: 'center', gap: 10 },
  emptyText: { fontSize: 13, color: THEME.colors.textSecondary },
  resetBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 9, backgroundColor: THEME.colors.highlightBg },
  resetText: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.primary },
});
