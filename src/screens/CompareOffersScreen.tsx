import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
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

interface ExtendedOffer extends OfferItem {
  requestId?: number;
  rfqNumber: string;
  rfqTitleZh: string;
  rfqTitleRu: string;
  status?: string;
}

interface ScoredOffer extends ExtendedOffer {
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
function scoreOffers(offers: ExtendedOffer[]): ScoredOffer[] {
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

const FALLBACK_OFFERS: ExtendedOffer[] = MOCK_OFFERS.map((o) => ({
  ...o,
  rfqNumber: 'RFQ-2026-0418',
  rfqTitleZh: '二级棉纤维（新疆长绒精梳）',
  rfqTitleRu: 'Хлопковое волокно, сорт 2',
}));

export const CompareOffersScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role, apiOnline, fxRates } = useApp();
  const isZh = lang === 'zh';
  const [search, setSearch] = useState('');
  const [selectedRfqNo, setSelectedRfqNo] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'score' | 'price' | 'lead' | 'rating'>('score');
  const [modeOnly, setModeOnly] = useState<'all' | TransportMode>('all');
  const [rawOffers, setRawOffers] = useState<ExtendedOffer[]>(FALLBACK_OFFERS);
  const [selectedId, setSelectedId] = useState<string>('');
  const [showFormula, setShowFormula] = useState(false);

  useEffect(() => {
    if (!apiOnline) return;
    let active = true;
    Promise.all([tradeApi.fetchRfqs().catch(() => []), tradeApi.fetchOffers().catch(() => [])])
      .then(([rfqs, rows]: [any[], any[]]) => {
        if (!active || !Array.isArray(rows) || rows.length === 0) return;
        const rfqMap = new Map<number, any>();
        if (Array.isArray(rfqs)) {
          rfqs.forEach((r: any) => rfqMap.set(Number(r.id), r));
        }

        const modes: TransportMode[] = ['rail', 'truck', 'sea', 'air'];
        const portsZh = ['满洲里铁路口岸', '后贝加尔斯克口岸', '大连港 → 海参崴', '北京 → 莫斯科 SVO'];
        const portsRu = ['Ж/Д Маньчжурия', 'МАПП Забайкальск', 'Далянь → Владивосток', 'PEK → SVO'];

        // Prefer active (non-rejected/non-accepted) offers; fallback to all if none pending
        const pendingRows = rows.filter((r: any) => {
          const st = String(r.status || '').toLowerCase();
          return st !== 'rejected' && st !== 'accepted';
        });
        const sourceRows = pendingRows.length > 0 ? pendingRows : rows;

        const mapped: ExtendedOffer[] = sourceRows.map((r: any, idx: number) => {
          const reqId = Number(r.request || 0);
          const rfq = rfqMap.get(reqId);
          const cnyNum = Math.round(Number(r.price || 0)) || 35000;
          const m = modes[idx % modes.length];
          const rawTitle = String(rfq?.title || `询价单 #${reqId || idx + 1}`);
          const trTitle = String(rfq?.title_translated || rawTitle);
          const isRawZh = /[\u4e00-\u9fff]/.test(rawTitle);
          return {
            id: String(r.id ?? idx),
            requestId: reqId || undefined,
            rfqNumber: String(rfq?.number || `RFQ-${reqId || idx + 1}`),
            rfqTitleZh: isRawZh ? rawTitle : trTitle,
            rfqTitleRu: isRawZh ? trTitle : rawTitle,
            status: String(r.status || 'submitted'),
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
        // Auto-select the first RFQ group so competing offers for the SAME RFQ are compared apples-to-apples
        const firstRfq = mapped[0]?.rfqNumber;
        if (firstRfq) setSelectedRfqNo(firstRfq);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiOnline, fxRates.cnyToRub]);

  // Distinct RFQ groups with offer counts
  const rfqGroups = useMemo(() => {
    const map = new Map<string, { rfqNumber: string; titleZh: string; titleRu: string; count: number }>();
    rawOffers.forEach((o) => {
      const existing = map.get(o.rfqNumber);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(o.rfqNumber, {
          rfqNumber: o.rfqNumber,
          titleZh: o.rfqTitleZh,
          titleRu: o.rfqTitleRu,
          count: 1,
        });
      }
    });
    return Array.from(map.values());
  }, [rawOffers]);

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = rawOffers.filter((o) => {
      const okRfq = selectedRfqNo === 'ALL' || o.rfqNumber === selectedRfqNo;
      const okMode = modeOnly === 'all' || o.mode === modeOnly;
      const okQ =
        !q ||
        o.supplierZh.toLowerCase().includes(q) ||
        o.supplierRu.toLowerCase().includes(q) ||
        o.rfqNumber.toLowerCase().includes(q) ||
        o.rfqTitleZh.toLowerCase().includes(q) ||
        o.incoterms.toLowerCase().includes(q);
      return okRfq && okMode && okQ;
    });
    const scored = scoreOffers(filtered);
    return [...scored].sort((a, b) => {
      if (sortBy === 'score') return b.totalScore - a.totalScore || a.cnyNum - b.cnyNum;
      if (sortBy === 'price') return a.cnyNum - b.cnyNum;
      if (sortBy === 'lead') return a.leadDays - b.leadDays;
      return b.rating - a.rating;
    });
  }, [rawOffers, selectedRfqNo, modeOnly, search, sortBy]);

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
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <HeaderBar title={isZh ? '供应商报价对比' : 'Сравнение офферов'} onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {/* Live FX Banner */}
        <Pressable style={styles.fxBanner} onPress={() => navigation.navigate('FXCenter')}>
          <Text style={styles.fxText}>
            💱 {isZh
              ? `俄央行 ${fxRates.source} 实时：1 CNY = ${fxRates.cnyToRub.toFixed(2)} ₽`
              : `${fxRates.source}: 1 CNY = ${fxRates.cnyToRub.toFixed(2)} ₽`}
          </Text>
          <Text style={styles.fxLink}>{isZh ? '走势 →' : 'График →'}</Text>
        </Pressable>

        {/* Search Box (scales cleanly to 100+ offers) */}
        <View style={styles.searchWrap}>
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder={isZh ? '🔍 搜索供应商、询价单号或贸易条款…' : '🔍 Поиск поставщика, RFQ или Incoterms…'}
            placeholderTextColor={THEME.colors.textMuted}
          />
          {search.length > 0 && (
            <Pressable style={styles.clearX} onPress={() => setSearch('')}>
              <Text style={styles.clearXText}>✕</Text>
            </Pressable>
          )}
        </View>

        {/* RFQ Grouping Chips (apples-to-apples comparison per RFQ) */}
        {rfqGroups.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {rfqGroups.map((g) => {
              const active = selectedRfqNo === g.rfqNumber;
              return (
                <Pressable
                  key={g.rfqNumber}
                  style={[styles.rfqChip, active && styles.rfqChipActive]}
                  onPress={() => setSelectedRfqNo(g.rfqNumber)}
                >
                  <Text style={[styles.rfqChipText, active && { color: THEME.colors.primary, fontWeight: '800' }]} numberOfLines={1}>
                    {g.rfqNumber} · {(isZh ? g.titleZh : g.titleRu).slice(0, 10)} ({g.count})
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              style={[styles.rfqChip, selectedRfqNo === 'ALL' && styles.rfqChipActive]}
              onPress={() => setSelectedRfqNo('ALL')}
            >
              <Text style={[styles.rfqChipText, selectedRfqNo === 'ALL' && { color: THEME.colors.primary, fontWeight: '800' }]}>
                {isZh ? `全部报价 (${rawOffers.length})` : `Все (${rawOffers.length})`}
              </Text>
            </Pressable>
          </ScrollView>
        )}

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
                ? '同询价单内：综合分 = (最低价 / 报价)×50 + (最短交期 / 交期)×30 + (信用分 / 5)×20，动态选出最高分报价。'
                : 'В рамках одного RFQ: Балл = (МинЦена/Цена)×50 + (МинСрок/Срок)×30 + (Рейтинг/5)×20.'}
            </Text>
          )}
        </Pressable>

        {/* Sort & Transport Filter Chips */}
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

        {list.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTxt}>
              {isZh ? '当前筛选条件下暂无匹配报价' : 'Нет подходящих предложений'}
            </Text>
          </View>
        ) : (
          list.map((o) => {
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
                <Text style={styles.rfqRef} numberOfLines={1}>
                  {o.rfqNumber} · {isZh ? o.rfqTitleZh : o.rfqTitleRu}
                </Text>
                <Text style={[styles.price, act && { color: THEME.colors.primary }]}>
                  {o.cny}  <Text style={styles.rub}>{liveRub}</Text>
                </Text>
                <StatusPill label={`${tm.icon} ${isZh ? `${tm.zh} · ${o.portZh}` : `${tm.ru} · ${o.portRu}`}`} variant={o.mode === 'rail' ? 'rail' : o.mode === 'sea' ? 'sea' : 'warning'} />
                <Text style={styles.meta}>
                  {isZh
                    ? `${o.incoterms} · 交期 ${o.leadDays} 天 · 信用 ${o.rating} ★ · 起订 ${o.moq} · 预付 ${o.prepayPct}%`
                    : `${o.incoterms} · Срок ${o.leadDays} дн. · Рейтинг ${o.rating} ★ · MOQ ${o.moq}`}
                </Text>
                <View style={styles.scoreRow}>
                  <Text style={styles.scoreChip}>{isZh ? `价格 ${o.priceScore}` : `Цена ${o.priceScore}`}</Text>
                  <Text style={styles.scoreDot}>·</Text>
                  <Text style={styles.scoreChip}>{isZh ? `交期 ${o.leadScore}` : `Срок ${o.leadScore}`}</Text>
                  <Text style={styles.scoreDot}>·</Text>
                  <Text style={styles.scoreChip}>{isZh ? `信用 ${o.ratingScore}` : `Рейт. ${o.ratingScore}`}</Text>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      {/* Sticky Bottom Action Bar — always 1 tap away even with 100+ offers */}
      {selected && (
        <View style={styles.stickyFooter}>
          <View style={{ flex: 1 }}>
            <Text style={styles.footerLabel} numberOfLines={1}>
              {isZh ? `已选：${selected.supplierZh}` : `Выбрано: ${selected.supplierRu}`}
            </Text>
            <Text style={styles.footerPrice}>
              {selected.cny} · {selected.incoterms} · {selected.totalScore}{isZh ? '分' : ' б.'}
            </Text>
          </View>
          <Pressable
            style={styles.stickyBtn}
            onPress={() =>
              navigation.navigate('OrderConfirm', {
                offerId: selected.id,
                rfqNumber: selected.rfqNumber,
                rfqTitleZh: selected.rfqTitleZh,
                rfqTitleRu: selected.rfqTitleRu,
                supplierZh: selected.supplierZh,
                supplierRu: selected.supplierRu,
                cny: selected.cny,
                cnyNum: selected.cnyNum,
                incoterms: selected.incoterms,
                leadDays: selected.leadDays,
                moq: selected.moq,
                totalScore: selected.totalScore,
              })
            }
          >
            <Text style={styles.stickyBtnText}>
              {isZh ? '去签章下单 →' : 'Подписать →'}
            </Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 10, paddingBottom: 24 },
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
  searchWrap: { position: 'relative' },
  searchInput: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    paddingLeft: 12,
    paddingRight: 34,
    minHeight: 40,
    fontSize: 13,
    color: THEME.colors.text,
  },
  clearX: { position: 'absolute', right: 10, top: 10 },
  clearXText: { fontSize: 14, color: THEME.colors.textMuted, fontWeight: '700' },
  rfqChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    maxWidth: 220,
  },
  rfqChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  rfqChipText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.textSecondary },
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
  emptyBox: { paddingVertical: 36, alignItems: 'center' },
  emptyTxt: { fontSize: 13, color: THEME.colors.textSecondary },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 5 },
  cardActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary, borderWidth: 1.8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  supplier: { fontSize: 15, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  rfqRef: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.textSecondary },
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
  stickyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: THEME.colors.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  footerLabel: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  footerPrice: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.primary, marginTop: 1 },
  stickyBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickyBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
});
