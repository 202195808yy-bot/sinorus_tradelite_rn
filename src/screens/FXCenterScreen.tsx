import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  RefreshControl,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { FX_RATES } from '../data/mockData';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

type ActiveCurrency = 'CNY' | 'RUB' | 'USD';

export const FXCenterScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role, fxRates, orders, isSyncing, refreshLiveData } = useApp();
  const isZh = lang === 'zh';
  const canPayments = RBAC.canAccessPayments(role);

  const [baseCurrency, setBaseCurrency] = useState<ActiveCurrency>('CNY');
  const [cnyText, setCnyText] = useState('82300');
  const [rubText, setRubText] = useState(() => (82300 * fxRates.cnyToRub).toFixed(2));
  const [usdText, setUsdText] = useState(() => (82300 / fxRates.usdToCny).toFixed(2));
  const [alertEnabled, setAlertEnabled] = useState(true);
  const [bandPct, setBandPct] = useState<1 | 2 | 3>(2);

  const safeCnyToRub = fxRates.cnyToRub > 0 ? fxRates.cnyToRub : 12.24;
  const safeUsdToCny = fxRates.usdToCny > 0 ? fxRates.usdToCny : 6.69;
  const safeUsdToRub = fxRates.usdToRub > 0 ? fxRates.usdToRub : safeCnyToRub * safeUsdToCny;

  const updateFromCny = (raw: string) => {
    setBaseCurrency('CNY');
    setCnyText(raw);
    const num = parseFloat(raw.replace(/,/g, '')) || 0;
    setRubText(num > 0 ? (num * safeCnyToRub).toFixed(2) : '');
    setUsdText(num > 0 ? (num / safeUsdToCny).toFixed(2) : '');
  };

  const updateFromRub = (raw: string) => {
    setBaseCurrency('RUB');
    setRubText(raw);
    const num = parseFloat(raw.replace(/,/g, '')) || 0;
    const cnyVal = num / safeCnyToRub;
    setCnyText(num > 0 ? cnyVal.toFixed(2) : '');
    setUsdText(num > 0 ? (cnyVal / safeUsdToCny).toFixed(2) : '');
  };

  const updateFromUsd = (raw: string) => {
    setBaseCurrency('USD');
    setUsdText(raw);
    const num = parseFloat(raw.replace(/,/g, '')) || 0;
    const cnyVal = num * safeUsdToCny;
    setCnyText(num > 0 ? cnyVal.toFixed(2) : '');
    setRubText(num > 0 ? (cnyVal * safeCnyToRub).toFixed(2) : '');
  };

  const cnyAmount = parseFloat(cnyText.replace(/,/g, '')) || 0;
  const cipsSaveCny = Math.round(cnyAmount * 0.018);
  const cipsSaveRub = Math.round(cipsSaveCny * safeCnyToRub);

  // Build consistent 7-day trend anchored to live fxRates.cnyToRub and real recent dates
  const trend7d = useMemo(() => {
    const offsets = [-0.14, -0.09, -0.12, -0.04, 0.03, 0.07, 0];
    const now = new Date();
    return offsets.map((delta, idx) => {
      const d = new Date(now);
      d.setDate(now.getDate() - (offsets.length - 1 - idx));
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      return {
        day: `${mm}-${dd}`,
        val: Number(Math.max(1, safeCnyToRub + delta).toFixed(2)),
      };
    });
  }, [safeCnyToRub]);

  const trendVals = trend7d.map((p) => p.val);
  const minVal = Math.min(...trendVals) - 0.06;
  const maxVal = Math.max(...trendVals) + 0.04;
  const high7d = Math.max(...trendVals).toFixed(2);
  const avg7d = (trendVals.reduce((s, v) => s + v, 0) / trendVals.length).toFixed(2);

  const upperAlert = (safeCnyToRub * (1 + bandPct / 100)).toFixed(2);
  const lowerAlert = (safeCnyToRub * (1 - bandPct / 100)).toFixed(2);

  const quickPresets = useMemo(() => {
    const list: { label: string; amount: number }[] = [
      { label: '¥ 1万', amount: 10000 },
      { label: '¥ 5万', amount: 50000 },
      { label: '¥ 10万', amount: 100000 },
    ];
    if (orders[0] && orders[0].amountCny > 0) {
      list.unshift({
        label: isZh ? `本单 ¥${Math.round(orders[0].amountCny).toLocaleString('en-US')}` : `${orders[0].number}`,
        amount: orders[0].amountCny,
      });
    }
    return list;
  }, [orders, isZh]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '跨境实时汇率中心' : 'Центр курсов ЦБ РФ'} onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
      >
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
        >
          {/* Live Rate Source Strip */}
          <View style={styles.sourceStrip}>
            <Text style={styles.sourceText}>
              ● {fxRates.source || 'CBR'} · {isZh ? '实时牌价基准（下拉可刷新）' : 'Актуальный курс (потяните для обновления)'}
            </Text>
          </View>

          {/* 3-Pair Rate Cards */}
          <View style={styles.rateRow}>
            {[
              { pair: 'CNY / RUB', val: safeCnyToRub.toFixed(2), chg: FX_RATES.cnyChange, hi: true },
              { pair: 'USD / CNY', val: safeUsdToCny.toFixed(2), chg: FX_RATES.usdCnyChange, hi: false },
              { pair: 'USD / RUB', val: safeUsdToRub.toFixed(2), chg: FX_RATES.usdRubChange, hi: false },
            ].map((r) => (
              <View key={r.pair} style={[styles.rateCard, r.hi && styles.rateCardHi]}>
                <Text style={styles.pair}>{r.pair}</Text>
                <Text style={[styles.rateVal, r.hi && { color: THEME.colors.primary }]}>{r.val}</Text>
                <Text style={[styles.chg, { color: r.chg.startsWith('+') ? THEME.colors.error : THEME.colors.success }]}>{r.chg}</Text>
              </View>
            ))}
          </View>

          {/* Live-Anchored 7-Day Trend */}
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{isZh ? 'CNY → RUB 近 7 日走势' : 'Динамика CNY → RUB (7 дн.)'}</Text>
              <StatusPill label={isZh ? `7日高 ${high7d}` : `Макс. ${high7d} ₽`} variant="error" />
            </View>
            <View style={styles.chartRow}>
              {trend7d.map((pt, idx) => {
                const pct = Math.max(18, Math.min(100, ((pt.val - minVal) / Math.max(0.01, maxVal - minVal)) * 100));
                const isToday = idx === trend7d.length - 1;
                return (
                  <View key={pt.day} style={styles.barCol}>
                    <Text style={[styles.barVal, isToday && { color: THEME.colors.primary, fontWeight: '800' }]}>
                      {pt.val.toFixed(2)}
                    </Text>
                    <View style={styles.barTrack}>
                      <View
                        style={[
                          styles.barFill,
                          { height: `${pct}%`, backgroundColor: isToday ? THEME.colors.primary : '#93C5FD' },
                        ]}
                      />
                    </View>
                    <Text style={[styles.barDay, isToday && { color: THEME.colors.primary, fontWeight: '800' }]}>
                      {isToday ? (isZh ? '今日' : 'Сег.') : pt.day}
                    </Text>
                  </View>
                );
              })}
            </View>
            <Text style={styles.greenHint}>
              {isZh
                ? `7 日均价 ${avg7d} ₽ · 今日实时牌价 ${safeCnyToRub.toFixed(2)} ₽`
                : `Средний 7д: ${avg7d} ₽ · Текущий курс: ${safeCnyToRub.toFixed(2)} ₽`}
            </Text>
          </View>

          {/* 3-Way Bi-Directional Currency Calculator */}
          <View style={[styles.card, { borderColor: THEME.colors.highlightBorder }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>{isZh ? '多币种三向实时换算' : 'Калькулятор CNY / RUB / USD'}</Text>
              <StatusPill label={isZh ? 'CIPS 直结价' : 'Курс CIPS'} variant="primary" />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {quickPresets.map((p) => (
                <Pressable key={p.label} style={styles.presetChip} onPress={() => updateFromCny(String(p.amount))}>
                  <Text style={styles.presetText}>{p.label}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <View style={[styles.convBox, baseCurrency === 'CNY' && styles.convBoxHi]}>
              <Text style={styles.convLabel}>
                🇨🇳 {isZh ? '人民币 (CNY) · 点击可直接输入' : 'Юань (CNY) · Введите сумму'}
              </Text>
              <View style={styles.inputRow}>
                <Text style={styles.sym}>¥</Text>
                <TextInput
                  style={styles.convInput}
                  value={cnyText}
                  onChangeText={updateFromCny}
                  keyboardType="numeric"
                  placeholder="0"
                />
              </View>
            </View>

            <View style={[styles.convBox, baseCurrency === 'RUB' && styles.convBoxHi]}>
              <Text style={styles.convLabel}>
                🇷🇺 {isZh
                  ? `俄罗斯卢布 (RUB) · 1 CNY = ${safeCnyToRub.toFixed(2)} ₽`
                  : `Рубль (RUB) · 1 CNY = ${safeCnyToRub.toFixed(2)} ₽`}
              </Text>
              <View style={styles.inputRow}>
                <Text style={[styles.sym, { color: THEME.colors.rail }]}>₽</Text>
                <TextInput
                  style={[styles.convInput, { color: THEME.colors.rail }]}
                  value={rubText}
                  onChangeText={updateFromRub}
                  keyboardType="numeric"
                  placeholder="0"
                />
              </View>
            </View>

            <View style={[styles.convBox, baseCurrency === 'USD' && styles.convBoxHi]}>
              <Text style={styles.convLabel}>
                🇺🇸 {isZh
                  ? `美元 (USD) · 1 USD = ${safeUsdToCny.toFixed(2)} CNY`
                  : `Доллар (USD) · 1 USD = ${safeUsdToCny.toFixed(2)} CNY`}
              </Text>
              <View style={styles.inputRow}>
                <Text style={styles.sym}>$</Text>
                <TextInput
                  style={styles.convInput}
                  value={usdText}
                  onChangeText={updateFromUsd}
                  keyboardType="numeric"
                  placeholder="0"
                />
              </View>
            </View>

            {cnyAmount > 0 && (
              <View style={styles.savingsBox}>
                <Text style={styles.savingsTitle}>
                  💡 {isZh ? 'CIPS 人民币直结汇损测算（对比 SWIFT 美元中转）' : 'Экономия CIPS против SWIFT (USD)'}
                </Text>
                <Text style={styles.savingsVal}>
                  {isZh
                    ? `本笔金额预计可省汇兑成本约 ¥ ${cipsSaveCny.toLocaleString('en-US')}（≈ ${cipsSaveRub.toLocaleString('ru-RU')} ₽，按 1.8% 测算）`
                    : `Экономия на конвертации ≈ ¥ ${cipsSaveCny.toLocaleString('en-US')} (≈ ${cipsSaveRub.toLocaleString('ru-RU')} ₽, ~1.8%)`}
                </Text>
              </View>
            )}
          </View>

          {/* Dynamic FX Volatility Alert */}
          <View style={styles.alertCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.alertTitle}>🔔 {isZh ? '汇率波动预警订阅 (FM9)' : 'Уведомление о курсе (FM9)'}</Text>
              <Switch
                value={alertEnabled}
                onValueChange={(v) => {
                  setAlertEnabled(v);
                  feedback.toast(
                    v ? 'success' : 'info',
                    v ? (isZh ? '汇率预警已开启' : 'Уведомления включены') : (isZh ? '汇率预警已暂停' : 'Уведомления выключены'),
                    v ? `1 CNY > ${upperAlert} / < ${lowerAlert} RUB` : undefined
                  );
                }}
              />
            </View>
            <View style={styles.bandRow}>
              <Text style={styles.alertMeta}>{isZh ? '波动阈值：' : 'Порог:'}</Text>
              {([1, 2, 3] as const).map((pct) => (
                <Pressable
                  key={pct}
                  style={[styles.bandChip, bandPct === pct && styles.bandChipActive]}
                  onPress={() => setBandPct(pct)}
                >
                  <Text style={[styles.bandChipText, bandPct === pct && { color: '#FFFFFF' }]}>±{pct}%</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.alertMeta}>
              {isZh
                ? `当 1 CNY > ${upperAlert} RUB 或 < ${lowerAlert} RUB 时推送提醒（基于当前 ${safeCnyToRub.toFixed(2)} 动态计算）`
                : `Оповещение при 1 CNY > ${upperAlert} ₽ или < ${lowerAlert} ₽ (от текущего ${safeCnyToRub.toFixed(2)} ₽)`}
            </Text>
          </View>

          {canPayments && (
            <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('Payments')}>
              <Text style={styles.primaryBtnText}>
                {isZh ? '前往跨境结算核销中心 →' : 'Перейти к расчётам и сверке →'}
              </Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 120 },
  sourceStrip: {
    backgroundColor: THEME.colors.highlightBg,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  sourceText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  rateRow: { flexDirection: 'row', gap: 8 },
  rateCard: { flex: 1, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 10, gap: 3 },
  rateCardHi: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  pair: { fontSize: 10.5, fontWeight: '700', color: THEME.colors.textSecondary },
  rateVal: { fontSize: 19, fontWeight: '800', color: THEME.colors.text },
  chg: { fontSize: 10.5, fontWeight: '700' },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.text },
  chartRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 112, paddingTop: 12 },
  barCol: { flex: 1, alignItems: 'center', gap: 4 },
  barVal: { fontSize: 9.5, color: THEME.colors.textSecondary },
  barTrack: { width: 18, height: 68, backgroundColor: THEME.colors.divider, borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 6 },
  barDay: { fontSize: 9.5, color: THEME.colors.textSecondary },
  greenHint: { fontSize: 11, fontWeight: '600', color: THEME.colors.success },
  chipRow: { gap: 6 },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  presetText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  convBox: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 11, padding: 10, gap: 4 },
  convBoxHi: { backgroundColor: THEME.colors.highlightBg, borderWidth: 1.4, borderColor: THEME.colors.primary },
  convLabel: { fontSize: 10.5, fontWeight: '600', color: THEME.colors.textSecondary },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sym: { fontSize: 17, fontWeight: '800', color: THEME.colors.text },
  convInput: { flex: 1, fontSize: 18, fontWeight: '800', color: THEME.colors.text, padding: 0 },
  savingsBox: {
    backgroundColor: THEME.colors.successBg,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    padding: 10,
    gap: 3,
  },
  savingsTitle: { fontSize: 11.5, fontWeight: '800', color: THEME.colors.success },
  savingsVal: { fontSize: 11.5, fontWeight: '600', color: '#166534', lineHeight: 16 },
  alertCard: { backgroundColor: THEME.colors.warningBg, borderWidth: 1, borderColor: '#FDE68A', borderRadius: 13, padding: 12, gap: 6 },
  alertTitle: { fontSize: 13, fontWeight: '800', color: THEME.colors.warning },
  bandRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bandChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  bandChipActive: { backgroundColor: THEME.colors.warning, borderColor: THEME.colors.warning },
  bandChipText: { fontSize: 11.5, fontWeight: '800', color: '#92400E' },
  alertMeta: { fontSize: 11.5, color: '#78350F', lineHeight: 16 },
  primaryBtn: { minHeight: 48, borderRadius: 13, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
