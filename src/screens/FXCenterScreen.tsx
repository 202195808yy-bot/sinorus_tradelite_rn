import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { FX_RATES } from '../data/mockData';
import { THEME } from '../theme/theme';

export const FXCenterScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, fxRates, refreshLiveData } = useApp();
  const isZh = lang === 'zh';
  const [cnyInput, setCnyInput] = useState('82300');
  const [alertEnabled, setAlertEnabled] = useState(true);

  const cny = parseFloat(cnyInput.replace(/,/g, '')) || 0;
  const rub = (cny * fxRates.cnyToRub).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
  const usd = (cny / fxRates.usdToCny).toLocaleString('en-US', { maximumFractionDigits: 2 });

  const minVal = 13.0;
  const maxVal = 13.32;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '跨境实时汇率中心' : 'Центр курсов ЦБ РФ'} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.rateRow}>
          {[
            { pair: 'CNY / RUB', val: fxRates.cnyToRub.toFixed(2), chg: FX_RATES.cnyChange, hi: true },
            { pair: 'USD / CNY', val: fxRates.usdToCny.toFixed(2), chg: FX_RATES.usdCnyChange, hi: false },
            { pair: 'USD / RUB', val: fxRates.usdToRub.toFixed(2), chg: FX_RATES.usdRubChange, hi: false },
          ].map((r) => (
            <View key={r.pair} style={[styles.rateCard, r.hi && styles.rateCardHi]}>
              <Text style={styles.pair}>{r.pair}</Text>
              <Text style={[styles.rateVal, r.hi && { color: THEME.colors.primary }]}>{r.val}</Text>
              <Text style={[styles.chg, { color: r.chg.startsWith('+') ? THEME.colors.error : THEME.colors.success }]}>{r.chg}</Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>{isZh ? 'CNY → RUB 近 7 日走势' : 'Динамика CNY → RUB (7 дн.)'}</Text>
            <StatusPill label={isZh ? '7日高 13.28' : 'Макс. 13.28 ₽'} variant="error" />
          </View>
          <View style={styles.chartRow}>
            {FX_RATES.trend7d.map((pt, idx) => {
              const pct = Math.max(18, Math.min(100, ((pt.val - minVal) / (maxVal - minVal)) * 100));
              const isToday = idx === FX_RATES.trend7d.length - 1;
              return (
                <View key={pt.day} style={styles.barCol}>
                  <Text style={styles.barVal}>{pt.val.toFixed(2)}</Text>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { height: `${pct}%`, backgroundColor: isToday ? THEME.colors.primary : '#93C5FD' }]} />
                  </View>
                  <Text style={[styles.barDay, isToday && { color: THEME.colors.primary, fontWeight: '800' }]}>
                    {isToday ? (isZh ? '今日' : 'Сег.') : pt.day}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text style={styles.greenHint}>
            {isZh ? '7 日均价 13.14 ₽ · CIPS 人民币直结较美元中转省汇损约 1.8%' : 'Средний 7д: 13.14 ₽ · Прямой CIPS экономит ~1.8%'}
          </Text>
        </View>

        <View style={[styles.card, { borderColor: THEME.colors.highlightBorder }]}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>{isZh ? '多币种即时换算器' : 'Мультивалютный калькулятор'}</Text>
            <StatusPill label={isZh ? 'CIPS 参考价' : 'Курс CIPS'} variant="primary" />
          </View>

          <View style={styles.convBoxHi}>
            <Text style={styles.convLabel}>🇨🇳 {isZh ? '人民币 (CNY) · 输入基准金额' : 'Юань (CNY) · Базовая сумма'}</Text>
            <TextInput
              style={styles.convInput}
              value={cnyInput}
              onChangeText={setCnyInput}
              keyboardType="numeric"
              placeholder="82300"
            />
          </View>

          <View style={styles.convBox}>
            <Text style={styles.convLabel}>🇷🇺 {isZh ? '俄罗斯卢布 (RUB) · 1 CNY = 13.20 ₽' : 'Рубль (RUB) · 1 CNY = 13.20 ₽'}</Text>
            <Text style={[styles.convOut, { color: THEME.colors.rail }]}>₽ {rub}</Text>
          </View>

          <View style={styles.convBox}>
            <Text style={styles.convLabel}>🇺🇸 {isZh ? '美元 (USD) · 1 USD = 7.20 CNY' : 'Доллар (USD) · 1 USD = 7.20 CNY'}</Text>
            <Text style={styles.convOut}>$ {usd}</Text>
          </View>
        </View>

        <View style={styles.alertCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.alertTitle}>🔔 {isZh ? '汇率波动预警订阅 (FM9)' : 'Уведомление о курсе (FM9)'}</Text>
            <Switch value={alertEnabled} onValueChange={setAlertEnabled} />
          </View>
          <Text style={styles.alertMeta}>
            {isZh ? '当 1 CNY > 13.50 RUB 或 < 12.80 RUB 时推送提醒（离线展示最近同步牌价）' : 'Порог: 1 CNY > 13.50 ₽ или < 12.80 ₽ (в офлайне — кэш ЦБ РФ)'}
          </Text>
        </View>

        <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('Payments')}>
          <Text style={styles.primaryBtnText}>
            {isZh ? '带入当前换算金额去结算核销 →' : 'Перейти к оплате по текущему курсу →'}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  rateRow: { flexDirection: 'row', gap: 8 },
  rateCard: { flex: 1, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 10, gap: 3 },
  rateCardHi: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  pair: { fontSize: 10.5, fontWeight: '700', color: THEME.colors.textSecondary },
  rateVal: { fontSize: 19, fontWeight: '800', color: THEME.colors.text },
  chg: { fontSize: 10.5, fontWeight: '700' },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.text },
  chartRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 112, paddingTop: 12 },
  barCol: { flex: 1, alignItems: 'center', gap: 4 },
  barVal: { fontSize: 9.5, color: THEME.colors.textSecondary },
  barTrack: { width: 18, height: 68, backgroundColor: THEME.colors.divider, borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden' },
  barFill: { width: '100%', borderRadius: 6 },
  barDay: { fontSize: 9.5, color: THEME.colors.textSecondary },
  greenHint: { fontSize: 11, fontWeight: '600', color: THEME.colors.success },
  convBoxHi: { backgroundColor: THEME.colors.highlightBg, borderWidth: 1.3, borderColor: THEME.colors.primary, borderRadius: 11, padding: 10, gap: 4 },
  convBox: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 11, padding: 10, gap: 4 },
  convLabel: { fontSize: 10.5, fontWeight: '600', color: THEME.colors.textSecondary },
  convInput: { fontSize: 18, fontWeight: '800', color: THEME.colors.text, padding: 0 },
  convOut: { fontSize: 17, fontWeight: '800', color: THEME.colors.text },
  alertCard: { backgroundColor: THEME.colors.warningBg, borderWidth: 1, borderColor: '#FDE68A', borderRadius: 13, padding: 12, gap: 4 },
  alertTitle: { fontSize: 13, fontWeight: '800', color: THEME.colors.warning },
  alertMeta: { fontSize: 11.5, color: '#78350F' },
  primaryBtn: { minHeight: 48, borderRadius: 13, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
