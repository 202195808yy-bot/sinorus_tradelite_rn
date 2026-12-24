import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { FX_RATES } from '../data/mockData';
import { getRoleLabel } from '../i18n/translations';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

export const PaymentsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role, payments, fxRates, isSyncing, refreshLiveData, submitPaymentProof, confirmPayment } = useApp();
  const isZh = lang === 'zh';
  const [filter, setFilter] = useState<'all' | 'pending' | 'submitted' | 'freight'>('all');
  const [refInput, setRefInput] = useState('CIPS-20261118-90421');

  if (!RBAC.canAccessPayments(role)) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <HeaderBar title={isZh ? '结算与跨境对账' : 'Расчёты и сверка'} onBack={() => navigation.goBack()} />
        <View style={{ padding: 24, gap: 12 }}>
          <View style={styles.card}>
            <Text style={styles.invTitle}>🔒 {isZh ? '无权访问跨境结算模块' : 'Доступ к расчётам ограничен'}</Text>
            <Text style={styles.meta}>
              {isZh
                ? `当前角色为「${getRoleLabel(role, lang)}」。根据企业 RBAC 分工：仅 R1 采购商（提交付款凭证）、R5 财务（核销确认）与 R6 管理员可访问商业结算数据。`
                : `Текущая роль: ${getRoleLabel(role, lang)}. По матрице RBAC доступ к расчётам разрешён только R1 (покупатель), R5 (финансы) и R6 (админ).`}
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const items = payments.filter((p) => {
    if (filter === 'all') return true;
    if (filter === 'freight') return p.kind === 'freight';
    return p.status === filter;
  });

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '结算与跨境对账' : 'Расчёты и сверка'} onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        <Pressable style={styles.fxBanner} onPress={() => navigation.navigate('FXCenter')}>
          <Text style={styles.fxText}>
            {isZh
              ? `💱 今日 ${fxRates.source} 牌价：1 CNY = ${fxRates.cnyToRub.toFixed(2)} ₽ (${FX_RATES.cnyChange}) · 点击换算 →`
              : `💱 ${fxRates.source}: 1 CNY = ${fxRates.cnyToRub.toFixed(2)} ₽ (${FX_RATES.cnyChange}) · Курсы →`}
          </Text>
          <Text style={styles.fxSub}>
            {isZh ? '两步核销：买方提交 CIPS/SWIFT 流水号 → 卖方财务确认到账' : '2 шага: покупатель вводит CIPS/SWIFT → финансист R5 подтверждает'}
          </Text>
        </Pressable>

        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>{isZh ? '2026 累计已结清' : 'Оплачено за 2026'}</Text>
            <Text style={[styles.kpiVal, { color: THEME.colors.success }]}>¥ 1 180 000</Text>
            <Text style={styles.kpiSub}>{isZh ? '≈ 1 557 万 ₽' : '≈ 15,57 млн ₽'}</Text>
          </View>
          <View style={[styles.kpiCard, { borderColor: '#FDE68A' }]}>
            <Text style={[styles.kpiLabel, { color: THEME.colors.warning }]}>{isZh ? '待付款 / 待核销' : 'Ожидает сверки'}</Text>
            <Text style={[styles.kpiVal, { color: THEME.colors.warning }]}>¥ 99 200</Text>
            <Text style={[styles.kpiSub, { color: THEME.colors.error }]}>{isZh ? '含 1 笔运费账单' : 'в т.ч. 1 фрахт'}</Text>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[
            { k: 'all', zh: '全部 (3)', ru: 'Все (3)' },
            { k: 'pending', zh: '待付款 (1)', ru: 'К оплате (1)' },
            { k: 'submitted', zh: '待核销 (1)', ru: 'Сверка (1)' },
            { k: 'freight', zh: '🚂 运费单 (1)', ru: '🚂 Фрахт (1)' },
          ].map((c) => (
            <Pressable key={c.k} style={[styles.chip, filter === c.k && styles.chipActive]} onPress={() => setFilter(c.k as any)}>
              <Text style={[styles.chipText, filter === c.k && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {items.map((p) => {
          const rub = Math.round(p.amountCny * FX_RATES.cnyToRub).toLocaleString('ru-RU');
          return (
            <View key={p.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <StatusPill
                  label={p.kind === 'freight' ? (isZh ? '🚂 运费账单' : '🚂 Фрахт') : isZh ? '货款账单' : 'Товар'}
                  variant={p.kind === 'freight' ? 'rail' : 'neutral'}
                />
                <StatusPill
                  label={
                    p.status === 'confirmed'
                      ? isZh ? '已核销' : 'Подтверждён'
                      : p.status === 'submitted'
                      ? isZh ? '买方已付 · 待核销' : 'Оплачен · ждёт R5'
                      : isZh ? '待买方付款' : 'К оплате'
                  }
                  variant={p.status === 'confirmed' ? 'success' : p.status === 'submitted' ? 'primary' : 'warning'}
                />
              </View>
              <Text style={styles.invTitle}>{p.number} · {p.orderNo}</Text>
              <Text style={styles.amount}>¥ {p.amountCny.toLocaleString()}  <Text style={styles.rub}>≈ {rub} ₽</Text></Text>
              <Text style={styles.meta}>
                {isZh ? `${p.counterpartyZh} · ${p.noteZh}` : `${p.counterpartyRu} · ${p.noteRu}`}
              </Text>
              {p.bankRef ? <Text style={styles.refText}>{p.channel}: {p.bankRef}</Text> : null}

              {p.status === 'submitted' && RBAC.canConfirmPayment(role) && (
                <View style={styles.btnRow}>
                  <Pressable
                    style={[styles.actionBtn, { backgroundColor: THEME.colors.success, flex: 2 }]}
                    onPress={async () => {
                      await confirmPayment(p.id);
                      feedback.toast('success', isZh ? '已核销到账' : 'Оплата подтверждена', `${p.number} (${p.bankRef})`);
                    }}
                  >
                    <Text style={styles.actionBtnText}>{isZh ? '✓ 确认到账核销' : '✓ Подтвердить'}</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.actionBtn, { backgroundColor: THEME.colors.errorBg, flex: 1 }]}
                    onPress={() => feedback.toast('error', isZh ? '已标记争议' : 'Спор открыт', p.number)}
                  >
                    <Text style={[styles.actionBtnText, { color: THEME.colors.error }]}>{isZh ? '未到账' : 'Спор'}</Text>
                  </Pressable>
                </View>
              )}

              {p.status === 'submitted' && !RBAC.canConfirmPayment(role) && (
                <Text style={styles.meta}>
                  {isZh ? '⏳ 已提交水单，等待卖方财务 (R5) 确认到账' : '⏳ Платёж отправлен, ожидание подтверждения финансиста R5'}
                </Text>
              )}

              {p.status === 'pending' && RBAC.canSubmitPayment(role) && (
                <View style={styles.btnRow}>
                  <TextInput style={[styles.input, { flex: 1 }]} value={refInput} onChangeText={setRefInput} placeholder="CIPS / SWIFT" />
                  <Pressable
                    style={[styles.actionBtn, { backgroundColor: THEME.colors.primary, paddingHorizontal: 14 }]}
                    onPress={async () => {
                      await submitPaymentProof(p.id, refInput);
                      feedback.toast('success', isZh ? '付款凭证已提交' : 'Платёж отправлен', refInput);
                    }}
                  >
                    <Text style={styles.actionBtnText}>{isZh ? '提交凭证' : 'Отправить'}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  fxBanner: { backgroundColor: THEME.colors.highlightBg, borderWidth: 1, borderColor: THEME.colors.highlightBorder, borderRadius: 12, padding: 12, gap: 3 },
  fxText: { fontSize: 12.5, fontWeight: '800', color: THEME.colors.primary },
  fxSub: { fontSize: 11, color: THEME.colors.textSecondary },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 12, padding: 12, gap: 3 },
  kpiLabel: { fontSize: 11, fontWeight: '600', color: THEME.colors.textSecondary },
  kpiVal: { fontSize: 18, fontWeight: '800' },
  kpiSub: { fontSize: 10.5, color: THEME.colors.textSecondary },
  chipRow: { gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  invTitle: { fontSize: 14, fontWeight: '800', color: THEME.colors.text },
  amount: { fontSize: 19, fontWeight: '800', color: THEME.colors.primary },
  rub: { fontSize: 12, fontWeight: '500', color: THEME.colors.textSecondary },
  meta: { fontSize: 12, color: THEME.colors.textSecondary },
  refText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.text },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  actionBtn: { minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actionBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  input: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, paddingHorizontal: 10, minHeight: 40, fontSize: 12.5 },
});
