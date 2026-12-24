import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { MOCK_OFFERS, TRANSPORT_META } from '../data/mockData';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { Incoterms, OfferItem, TransportMode } from '../types/models';
import { RBAC } from '../utils/rbac';

interface ScoredOffer extends OfferItem {
  priceScore: number;
  leadScore: number;
  ratingScore: number;
  totalScore: number;
  isOptimal: boolean;
}

/**
 * Multi-criteria weighted scoring algorithm (0–100):
 *   Price (50%) + Lead Time (30%) + Supplier Credit Rating (20%)
 */
function scoreOffers(offers: OfferItem[]): ScoredOffer[] {
  if (offers.length === 0) return [];
  const minPrice = Math.min(...offers.map((o) => Math.max(1, o.cnyNum)));
  const minLead = Math.min(...offers.map((o) => Math.max(1, o.leadDays)));

  const scored = offers.map((o) => {
    const priceScore = Math.round((minPrice / Math.max(1, o.cnyNum)) * 50 * 10) / 10;
    const leadScore = Math.round((minLead / Math.max(1, o.leadDays)) * 30 * 10) / 10;
    const ratingScore = Math.round((Math.min(5, Math.max(0, o.rating)) / 5) * 20 * 10) / 10;
    const totalScore = Math.round((priceScore + leadScore + ratingScore) * 10) / 10;
    return { ...o, priceScore, leadScore, ratingScore, totalScore, isOptimal: false };
  });

  const bestScore = Math.max(...scored.map((s) => s.totalScore));
  let marked = false;
  return scored.map((s) => {
    if (!marked && s.totalScore === bestScore) {
      marked = true;
      return { ...s, isOptimal: true };
    }
    return s;
  });
}

export const CompareOffersScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role, apiOnline, fxRates } = useApp();
  const isZh = lang === 'zh';
  const [sortBy, setSortBy] = useState<'score' | 'price' | 'lead' | 'rating'>('score');
  const [modeOnly, setModeOnly] = useState<'all' | TransportMode>('all');
  const [rawOffers, setRawOffers] = useState<OfferItem[]>(MOCK_OFFERS);
  const [selectedId, setSelectedId] = useState<string>('');
  const [showFormula, setShowFormula] = useState(false);

  useEffect(() => {
    if (!apiOnline) return;
    let active = true;
    tradeApi
      .fetchOffers()
      .then((rows: any[]) => {
        if (!active || !Array.isArray(rows) || rows.length === 0) return;
        const modes: TransportMode[] = ['rail', 'truck', 'sea', 'air'];
        const portsZh = ['满洲里铁路口岸', '后贝加尔斯克口岸', '大连港 → 海参崴', '北京 → 莫斯科 SVO'];
        const portsRu = ['Ж/Д Маньчжурия', 'МАПП Забайкальск', 'Далянь → Владивосток', 'PEK → SVO'];
        const mapped: OfferItem[] = rows.slice(0, 8).map((r: any, idx: number) => {
          const cnyNum = Math.round(Number(r.price || 0)) || 35000;
          const m = modes[idx % modes.length];
          return {
            id: String(r.id ?? idx),
            supplierZh: r.supplier_company_cn || r.supplier_name || `认证供应商 #${idx + 1}`,
            supplierRu: r.supplier_company_ru || r.supplier_name || `Поставщик #${idx + 1}`,
            cny: `¥ ${cnyNum.toLocaleString('en-US')}`,
            cnyNum,
            rub: `≈ ${Math.round(cnyNum * fxRates.cnyToRub).toLocaleString('ru-RU')} ₽`,
            mode: m,
            incoterms: (['EXW', 'FOB', 'CIF', 'DAP', 'DDP'].includes(String(r.incoterms))
              ? String(r.incoterms)
              : 'CIF') as Incoterms,
            leadDays: Math.max(1, Number(r.lead_days || 14)),
            moq: Math.max(1, Number(r.moq || 500)),
            rating: Number((4.4 + ((idx * 3) % 6) * 0.1).toFixed(1)),
            prepayPct: 30,
            portZh: portsZh[idx % portsZh.length],
            portRu: portsRu[idx % portsRu.length],
          };
        });
        setRawOffers(mapped);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiOnline, fxRates.cnyToRub]);

  const list = useMemo(() => {
    const filtered = rawOffers.filter((o) => modeOnly === 'all' || o.mode === modeOnly);
    const scored = scoreOffers(filtered);
    return [...scored].sort((a, b) => {
      if (sortBy === 'score') return b.totalScore - a.totalScore || a.cnyNum - b.cnyNum;
      if (sortBy === 'price') return a.cnyNum - b.cnyNum;
      if (sortBy === 'lead') return a.leadDays - b.leadDays;
      return b.rating - a.rating;
    });
  }, [rawOffers, sortBy, modeOnly]);

  useEffect(() => {
    if (list.length > 0 && !list.some((o) => o.id === selectedId)) {
      const optimal = list.find((o) => o.isOptimal) || list[0];
      setSelectedId(optimal.id);
    }
  }, [list, selectedId]);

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

  const selected = list.find((o) => o.id === selectedId) || list[0];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '供应商报价对比' : 'Сравнение офферов'} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.body}>
        <Pressable style={styles.fxBanner} onPress={() => navigation.navigate('FXCenter')}>
          <Text style={styles.fxText}>
            💱 {isZh
              ? `俄央行 ${fxRates.source} 实时：1 CNY = ${fxRates.cnyToRub.toFixed(2)} ₽`
              : `${fxRates.source}: 1 CNY = ${fxRates.cnyToRub.toFixed(2)} ₽`}
          </Text>
          <Text style={styles.fxLink}>{isZh ? '走势 →' : 'График →'}</Text>
        </Pressable>

        {/* Transparent Algorithm Banner */}
        <Pressable style={styles.algoCard} onPress={() => setShowFormula((v) => !v)}>
          <View style={styles.rowBetween}>
            <Text style={styles.algoTitle}>
              🧮 {isZh ? '最优推荐算法：价格 50% · 交期 30% · 信用 20%' : 'Алгоритм: Цена 50% · Срок 30% · Рейтинг 20%'}
            </Text>
            <Text style={styles.algoToggle}>{showFormula ? '▴' : '▾'}</Text>
          </View>
          {showFormula && (
            <Text style={styles.algoDesc}>
              {isZh
                ? '综合分 = (最低价 / 报价)×50 + (最短交期 / 交期)×30 + (信用分 / 5)×20，实时动态选出最高分报价作为「★ 最优推荐」。'
                : 'Балл = (МинЦена/Цена)×50 + (МинСрок/Срок)×30 + (Рейтинг/5)×20. Максимум получает метку «★ Лучший».'}
            </Text>
          )}
        </Pressable>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[
            { k: 'score', zh: '★ 综合最优', ru: '★ Лучший балл' },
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
        </ScrollView>

        {list.map((o) => {
          const act = selected?.id === o.id;
          const tm = TRANSPORT_META[o.mode];
          const liveRub = `≈ ${Math.round(o.cnyNum * fxRates.cnyToRub).toLocaleString('ru-RU')} ₽`;
          return (
            <Pressable key={o.id} style={[styles.card, act && styles.cardActive]} onPress={() => setSelectedId(o.id)}>
              <View style={styles.rowBetween}>
                <Text style={styles.supplier} numberOfLines={1}>{isZh ? o.supplierZh : o.supplierRu}</Text>
                {o.isOptimal ? (
                  <StatusPill label={isZh ? `★ 最优 · ${o.totalScore}分` : `★ ${o.totalScore} б.`} variant="primary" />
                ) : (
                  <StatusPill label={isZh ? `${o.totalScore} 分` : `${o.totalScore} б.`} variant="neutral" />
                )}
              </View>
              <Text style={[styles.price, act && { color: THEME.colors.primary }]}>
                {o.cny}  <Text style={styles.rub}>{liveRub}</Text>
              </Text>
              <StatusPill label={`${tm.icon} ${isZh ? `${tm.zh} · ${o.portZh}` : `${tm.ru} · ${o.portRu}`}`} variant={o.mode === 'rail' ? 'rail' : o.mode === 'sea' ? 'sea' : 'warning'} />
              <Text style={styles.meta}>
                {isZh
                  ? `${o.incoterms} · 交期 ${o.leadDays} 天 · 信用 ${o.rating} ★ · 起订 ${o.moq} · 预付 ${o.prepayPct}%`
                  : `${o.incoterms} · Срок ${o.leadDays} дн. · Рейтинг ${o.rating} ★ · MOQ ${o.moq}`}
              </Text>
              {/* Per-dimension Score Breakdown */}
              <View style={styles.scoreRow}>
                <Text style={styles.scoreChip}>{isZh ? `价格 ${o.priceScore}` : `Цена ${o.priceScore}`}</Text>
                <Text style={styles.scoreDot}>·</Text>
                <Text style={styles.scoreChip}>{isZh ? `交期 ${o.leadScore}` : `Срок ${o.leadScore}`}</Text>
                <Text style={styles.scoreDot}>·</Text>
                <Text style={styles.scoreChip}>{isZh ? `信用 ${o.ratingScore}` : `Рейт. ${o.ratingScore}`}</Text>
              </View>
            </Pressable>
          );
        })}

        {selected && (
          <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('OrderConfirm')}>
            <Text style={styles.primaryBtnText}>
              {isZh ? `确认所选报价并下单 (${selected.cny}) →` : `Выбрать оффер и оформить (${selected.cny}) →`}
            </Text>
          </Pressable>
        )}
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
  algoCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 5,
  },
  algoTitle: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.text, flex: 1 },
  algoToggle: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  algoDesc: { fontSize: 11, color: THEME.colors.textSecondary, lineHeight: 16 },
  chipRow: { gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 6 },
  cardActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary, borderWidth: 1.8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  supplier: { fontSize: 15, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  price: { fontSize: 20, fontWeight: '800', color: THEME.colors.text },
  rub: { fontSize: 12.5, fontWeight: '500', color: THEME.colors.textSecondary },
  meta: { fontSize: 11.5, color: THEME.colors.textSecondary },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 6,
    marginTop: 2,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.divider,
  },
  scoreChip: { fontSize: 11, fontWeight: '700', color: THEME.colors.primary },
  scoreDot: { fontSize: 11, color: THEME.colors.textMuted },
  primaryBtn: { minHeight: 48, borderRadius: 13, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
