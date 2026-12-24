import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { FX_RATES, TRANSPORT_META } from '../data/mockData';
import { THEME } from '../theme/theme';
import { TransportMode } from '../types/models';
import { RBAC } from '../utils/rbac';

export const SupplierQuoteScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role } = useApp();
  const isZh = lang === 'zh';
  const [price, setPrice] = useState('82300');
  const [moq, setMoq] = useState('500');
  const [leadDays, setLeadDays] = useState('14');
  const [mode, setMode] = useState<TransportMode>('rail');
  const [validUntil, setValidUntil] = useState('2026-12-05');

  if (!RBAC.canSubmitOffer(role)) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <HeaderBar title={isZh ? '供应商提交报价 (UC-02)' : 'Подача оффера (UC-02)'} onBack={() => navigation.goBack()} />
        <AccessDeniedCard
          ucCode="UC-02"
          role={role}
          lang={lang}
          allowedZh="供应商 (R2)"
          allowedRu="Поставщик (R2)"
        />
      </SafeAreaView>
    );
  }

  const numPrice = parseFloat(price) || 0;
  const approxRub = Math.round(numPrice * FX_RATES.cnyToRub).toLocaleString('ru-RU');

  const handleSubmit = () => {
    feedback.toast(
      'success',
      isZh ? '报价已提交' : 'Оффер отправлен',
      isZh
        ? `已向买方提交 ¥ ${price} 正式报价并自动译为俄语`
        : `Оффер ¥ ${price} отправлен с автопереводом RU↔ZH`
    );
    navigation.navigate('CompareOffers');
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '供应商提交报价 (R2)' : 'Подача оффера (R2)'} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.rfqBox}>
          <View style={styles.rowBetween}>
            <StatusPill label={isZh ? '俄方询价 · 已自动翻译' : 'Запрос РФ · Переведён'} variant="primary" />
            <Text style={styles.deadline}>{isZh ? '截止：2026-11-20' : 'Срок: 2026-11-20'}</Text>
          </View>
          <Text style={styles.rfqTitle}>
            {isZh ? 'TR-2026-0418 · 二级棉纤维 (500–2 500 件)' : 'TR-2026-0418 · Хлопок сорт 2 (500–2 500 шт.)'}
          </Text>
          <Text style={styles.rfqMeta}>
            {isZh ? '采购商：弗拉基米尔纺织 (RU) · 目标价 ¥ 82 300 · CIF' : 'Закупщик: ВладимирТекстиль · Бюджет ¥ 82 300 · CIF'}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>{isZh ? '报价总额 (CNY) *' : 'Цена предложения (CNY) *'}</Text>
          <TextInput style={styles.input} value={price} onChangeText={setPrice} keyboardType="numeric" />
          <Text style={styles.fxHint}>
            {isZh ? `买方将看到折算金额：≈ ${approxRub} ₽（CBR 13.20）` : `Покупатель увидит: ≈ ${approxRub} ₽ (ЦБ РФ 13.20)`}
          </Text>

          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{isZh ? '最小起订量 (MOQ)' : 'Мин. партия (MOQ)'}</Text>
              <TextInput style={styles.input} value={moq} onChangeText={setMoq} keyboardType="numeric" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{isZh ? '承诺交期（天）' : 'Срок поставки (дн.)'}</Text>
              <TextInput style={styles.input} value={leadDays} onChangeText={setLeadDays} keyboardType="numeric" />
            </View>
          </View>

          <Text style={styles.label}>{isZh ? '支持的跨境运输方式 *' : 'Вид транспорта *'}</Text>
          <View style={styles.modeRow}>
            {(['rail', 'truck', 'sea', 'air'] as TransportMode[]).map((m) => {
              const meta = TRANSPORT_META[m];
              const act = mode === m;
              return (
                <Pressable key={m} style={[styles.modeChip, act && styles.modeChipActive]} onPress={() => setMode(m)}>
                  <Text style={[styles.modeText, act && styles.modeTextActive]}>
                    {meta.icon} {isZh ? meta.zh : meta.ru}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>{isZh ? '报价有效期至' : 'Действителен до'}</Text>
          <TextInput style={styles.input} value={validUntil} onChangeText={setValidUntil} />

          <View style={styles.okBanner}>
            <Text style={styles.okText}>
              {isZh
                ? `✓ 提交后将自动翻译并绑定 ${TRANSPORT_META[mode].docCode} 出口单证模板`
                : `✓ Автоперевод RU↔ZH и привязка шаблона накладной ${TRANSPORT_META[mode].docCode}`}
            </Text>
          </View>
        </View>

        <Pressable style={styles.submitBtn} onPress={handleSubmit}>
          <Text style={styles.submitText}>
            {isZh ? `提交正式报价单 (¥ ${price}) →` : `Отправить оффер (¥ ${price}) →`}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  rfqBox: {
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  deadline: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.error },
  rfqTitle: { fontSize: 14.5, fontWeight: '800', color: THEME.colors.text },
  rfqMeta: { fontSize: 12, color: THEME.colors.textSecondary },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 8 },
  label: { fontSize: 12, fontWeight: '700', color: THEME.colors.text, marginTop: 4 },
  input: {
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 42,
    fontSize: 14,
    color: THEME.colors.text,
  },
  fxHint: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.primary },
  twoCol: { flexDirection: 'row', gap: 10 },
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  modeChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  modeChipActive: { backgroundColor: THEME.colors.rail, borderColor: THEME.colors.rail },
  modeText: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  modeTextActive: { color: '#FFFFFF' },
  okBanner: { backgroundColor: THEME.colors.successBg, borderRadius: 10, padding: 10, marginTop: 6 },
  okText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.success },
  submitBtn: {
    minHeight: 48,
    borderRadius: 13,
    backgroundColor: THEME.colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '700' },
});
