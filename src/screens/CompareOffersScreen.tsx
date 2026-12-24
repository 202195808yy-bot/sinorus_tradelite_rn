import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { FX_RATES, MOCK_OFFERS, TRANSPORT_META } from '../data/mockData';
import { THEME } from '../theme/theme';
import { TransportMode } from '../types/models';
import { RBAC } from '../utils/rbac';

export const CompareOffersScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role } = useApp();
  const isZh = lang === 'zh';
  const [sortBy, setSortBy] = useState<'price' | 'lead' | 'rating'>('price');
  const [modeOnly, setModeOnly] = useState<'all' | TransportMode>('all');
  const [selectedId, setSelectedId] = useState(MOCK_OFFERS[0].id);

  const list = useMemo(() => {
    const filtered = MOCK_OFFERS.filter((o) => modeOnly === 'all' || o.mode === modeOnly);
    return [...filtered].sort((a, b) =>
      sortBy === 'price' ? a.cnyNum - b.cnyNum : sortBy === 'lead' ? a.leadDays - b.leadDays : b.rating - a.rating
    );
  }, [sortBy, modeOnly]);

  if (!RBAC.canCompareOffers(role)) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <HeaderBar title={isZh ? '比价与确认报价 (UC-04)' : 'Сравнение офферов (UC-04)'} onBack={() => navigation.goBack()} />
        <AccessDeniedCard
          ucCode="UC-04"
          role={role}
          lang={lang}
          allowedZh="买方 (R1)"
          allowedRu="Покупатель (R1)"
        />
      </SafeAreaView>
    );
  }

  const selected = list.find((o) => o.id === selectedId) || list[0] || MOCK_OFFERS[0];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '供应商报价对比' : 'Сравнение офферов'} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.body}>
        <Pressable style={styles.fxBanner} onPress={() => navigation.navigate('FXCenter')}>
          <Text style={styles.fxText}>
            💱 {isZh ? `俄央行 CBR 实时：1 CNY = ${FX_RATES.cnyToRub.toFixed(2)} ₽` : `ЦБ РФ: 1 CNY = ${FX_RATES.cnyToRub.toFixed(2)} ₽`}
          </Text>
          <Text style={styles.fxLink}>{isZh ? '走势 →' : 'График →'}</Text>
        </Pressable>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[
            { k: 'price', zh: '价格升序 ↑', ru: 'Цена ↑' },
            { k: 'lead', zh: '交期最短', ru: 'Срок ↑' },
            { k: 'rating', zh: '信用优先', ru: 'Рейтинг' },
          ].map((c) => (
            <Pressable key={c.k} style={[styles.chip, sortBy === c.k && styles.chipActive]} onPress={() => setSortBy(c.k as any)}>
              <Text style={[styles.chipText, sortBy === c.k && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
            </Pressable>
          ))}
          <Pressable
            style={[styles.chip, modeOnly === 'rail' && { backgroundColor: THEME.colors.rail, borderColor: THEME.colors.rail }]}
            onPress={() => setModeOnly((m) => (m === 'rail' ? 'all' : 'rail'))}
          >
            <Text style={[styles.chipText, modeOnly === 'rail' && { color: '#FFF' }]}>🚂 {isZh ? '仅看铁路' : 'Только Ж/Д'}</Text>
          </Pressable>
          <Pressable style={[styles.chip, { backgroundColor: THEME.colors.successBg }]} onPress={() => navigation.navigate('SupplierQuote')}>
            <Text style={[styles.chipText, { color: THEME.colors.success }]}>{isZh ? 'R2 报价端 →' : 'Форма R2 →'}</Text>
          </Pressable>
        </ScrollView>

        {list.map((o) => {
          const act = selected.id === o.id;
          const tm = TRANSPORT_META[o.mode];
          return (
            <Pressable key={o.id} style={[styles.card, act && styles.cardActive]} onPress={() => setSelectedId(o.id)}>
              <View style={styles.rowBetween}>
                <Text style={styles.supplier}>{isZh ? o.supplierZh : o.supplierRu}</Text>
                {o.best && <StatusPill label={isZh ? '★ 最优报价' : '★ Лучший'} variant="primary" />}
              </View>
              <Text style={[styles.price, act && { color: THEME.colors.primary }]}>
                {o.cny}  <Text style={styles.rub}>{o.rub}</Text>
              </Text>
              <StatusPill label={`${tm.icon} ${isZh ? `${tm.zh} · ${o.portZh}` : `${tm.ru} · ${o.portRu}`}`} variant={o.mode === 'rail' ? 'rail' : o.mode === 'sea' ? 'sea' : 'warning'} />
              <Text style={styles.meta}>
                {isZh
                  ? `${o.incoterms} · 交期 ${o.leadDays} 天 · 评分 ${o.rating} ★ · 起订 ${o.moq} · 预付 ${o.prepayPct}%`
                  : `${o.incoterms} · Срок ${o.leadDays} дн. · Рейтинг ${o.rating} ★ · MOQ ${o.moq}`}
              </Text>
            </Pressable>
          );
        })}

        <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('OrderConfirm')}>
          <Text style={styles.primaryBtnText}>
            {isZh ? `确认所选报价并下单 (${selected.cny}) →` : `Выбрать оффер и оформить (${selected.cny}) →`}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 10, paddingBottom: 32 },
  fxBanner: {
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  fxText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  fxLink: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  chipRow: { gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 6 },
  cardActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary, borderWidth: 1.8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  supplier: { fontSize: 15, fontWeight: '800', color: THEME.colors.text },
  price: { fontSize: 20, fontWeight: '800', color: THEME.colors.text },
  rub: { fontSize: 12.5, fontWeight: '500', color: THEME.colors.textSecondary },
  meta: { fontSize: 11.5, color: THEME.colors.textSecondary },
  primaryBtn: { minHeight: 48, borderRadius: 13, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
