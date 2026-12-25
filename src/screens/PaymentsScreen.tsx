import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Share,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { FX_RATES } from '../data/mockData';
import { getRoleLabel, localizeApiMessage } from '../i18n/translations';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

export const PaymentsScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { lang, role, payments, fxRates, apiOnline, isSyncing, refreshLiveData, submitPaymentProof, confirmPayment } = useApp();
  const isZh = lang === 'zh';
  const [selectedOrderNo, setSelectedOrderNo] = useState<string>(route?.params?.orderNo || '');
  const [filter, setFilter] = useState<'all' | 'pending' | 'submitted' | 'freight'>('all');
  const [refMap, setRefMap] = useState<Record<string, string>>({});
  const getRefFor = (id: string, existing?: string) => refMap[id] ?? existing ?? 'CIPS-20261225-90421';

  useEffect(() => {
    if (route?.params?.orderNo) {
      setSelectedOrderNo(String(route.params.orderNo));
      setFilter('all');
    }
  }, [route?.params?.orderNo]);

  const basePayments = selectedOrderNo
    ? payments.filter((p) => p.orderNo === selectedOrderNo)
    : payments;

  const confirmedTotal = basePayments.filter((p) => p.status === 'confirmed').reduce((s, p) => s + p.amountCny, 0);
  const pendingTotal = basePayments
    .filter((p) => p.status === 'pending' || p.status === 'submitted')
    .reduce((s, p) => s + p.amountCny, 0);
  const pendingCount = basePayments.filter((p) => p.status === 'pending').length;
  const submittedCount = basePayments.filter((p) => p.status === 'submitted').length;
  const freightCount = basePayments.filter((p) => p.kind === 'freight').length;

  const fmtRub = (cny: number) => {
    const rub = cny * fxRates.cnyToRub;
    if (rub >= 1_000_000) {
      return isZh ? `≈ ${(rub / 10_000).toFixed(0)} 万 ₽` : `≈ ${(rub / 1_000_000).toFixed(2).replace('.', ',')} млн ₽`;
    }
    return `≈ ${Math.round(rub).toLocaleString('en-US')} ₽`;
  };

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

  const items = basePayments.filter((p) => {
    if (filter === 'all') return true;
    if (filter === 'freight') return p.kind === 'freight';
    return p.status === filter;
  });

  const handleExportCsv = async () => {
    const header = isZh
      ? '账单号,订单号,类型,金额(CNY),折算(RUB),状态,银行流水号,对手方'
      : 'Invoice,Order,Type,Amount_CNY,Approx_RUB,Status,BankRef,Counterparty';
    const rows = items.map((p) =>
      [
        p.number,
        p.orderNo,
        p.kind,
        p.amountCny,
        Math.round(p.amountCny * fxRates.cnyToRub),
        p.status,
        p.bankRef || '-',
        `"${isZh ? p.counterpartyZh : p.counterpartyRu}"`,
      ].join(',')
    );
    const csv = `\uFEFF${header}\n${rows.join('\n')}`;
    try {
      await Share.share({
        title: isZh ? 'SinoRus TradeLite 跨境对账单 (UTF-8 CSV)' : 'Сверка расчётов SinoRus TradeLite (UTF-8 CSV)',
        message: csv,
      });
      feedback.toast('success', isZh ? '对账单已导出 (UTF-8 CSV)' : 'Сверка экспортирована (UTF-8 CSV)');
    } catch {
      feedback.toast('error', isZh ? '导出取消或失败' : 'Экспорт отменён');
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar
        title={isZh ? '结算与跨境对账' : 'Расчёты и сверка'}
        onBack={() => navigation.goBack()}
        rightSlot={
          <Pressable style={styles.exportBtn} onPress={handleExportCsv}>
            <Text style={styles.exportBtnText}>📤 {isZh ? '导出 CSV' : 'Экспорт'}</Text>
          </Pressable>
        }
      />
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
            <Text style={styles.kpiLabel}>{isZh ? '累计已核销' : 'Подтверждено'}</Text>
            <Text style={[styles.kpiVal, { color: THEME.colors.success }]}>¥ {confirmedTotal.toLocaleString('en-US')}</Text>
            <Text style={styles.kpiSub}>{fmtRub(confirmedTotal)}</Text>
          </View>
          <View style={[styles.kpiCard, { borderColor: '#FDE68A' }]}>
            <Text style={[styles.kpiLabel, { color: THEME.colors.warning }]}>{isZh ? '待付款 / 待核销' : 'Ожидает сверки'}</Text>
            <Text style={[styles.kpiVal, { color: THEME.colors.warning }]}>¥ {pendingTotal.toLocaleString('en-US')}</Text>
            <Text style={[styles.kpiSub, { color: THEME.colors.error }]}>{fmtRub(pendingTotal)}</Text>
          </View>
        </View>

        {Boolean(selectedOrderNo) && (
          <View style={styles.orderFilterBanner}>
            <Text style={styles.orderFilterText}>
              📦 {isZh
                ? `当前仅看订单 ${selectedOrderNo} 结算清单 (${basePayments.length} 笔)`
                : `Фильтр по заказу ${selectedOrderNo} (${basePayments.length})`}
            </Text>
            <Pressable style={styles.clearOrderBtn} onPress={() => setSelectedOrderNo('')}>
              <Text style={styles.clearOrderText}>{isZh ? '查看全部 ✕' : 'Все ✕'}</Text>
            </Pressable>
          </View>
        )}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[
            { k: 'all', zh: `全部 (${basePayments.length})`, ru: `Все (${basePayments.length})` },
            { k: 'pending', zh: `待付款 (${pendingCount})`, ru: `К оплате (${pendingCount})` },
            { k: 'submitted', zh: `待核销 (${submittedCount})`, ru: `Сверка (${submittedCount})` },
            { k: 'freight', zh: `🚂 运费单 (${freightCount})`, ru: `🚂 Фрахт (${freightCount})` },
          ].map((c) => (
            <Pressable key={c.k} style={[styles.chip, filter === c.k && styles.chipActive]} onPress={() => setFilter(c.k as any)}>
              <Text style={[styles.chipText, filter === c.k && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {items.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.invTitle}>
              {selectedOrderNo
                ? isZh ? `订单 ${selectedOrderNo} 暂无匹配账单` : `По заказу ${selectedOrderNo} счетов не найдено`
                : isZh ? '当前筛选下暂无结算账单' : 'Нет счетов по фильтру'}
            </Text>
            {Boolean(selectedOrderNo) && (
              <Pressable style={styles.clearOrderFullBtn} onPress={() => setSelectedOrderNo('')}>
                <Text style={styles.clearOrderFullText}>{isZh ? '显示全部订单账单' : 'Показать все счета'}</Text>
              </Pressable>
            )}
          </View>
        ) : (
          items.map((p) => {
          const rub = Math.round(p.amountCny * fxRates.cnyToRub).toLocaleString('en-US');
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
                      : p.status === 'disputed'
                      ? isZh ? '⚠ 未到账争议' : '⚠ Спор (не поступило)'
                      : p.status === 'submitted'
                      ? isZh ? '买方已付 · 待核销' : 'Оплачен · ждёт R5'
                      : isZh ? '待买方付款' : 'К оплате'
                  }
                  variant={
                    p.status === 'confirmed'
                      ? 'success'
                      : p.status === 'disputed'
                      ? 'error'
                      : p.status === 'submitted'
                      ? 'primary'
                      : 'warning'
                  }
                />
              </View>
              <Text style={styles.invTitle}>{p.number} · {p.orderNo}</Text>
              <Text style={styles.amount}>¥ {p.amountCny.toLocaleString()}  <Text style={styles.rub}>≈ {rub} ₽</Text></Text>
              <Text style={styles.meta}>
                {isZh ? `${p.counterpartyZh} · ${p.noteZh}` : `${p.counterpartyRu} · ${p.noteRu}`}
              </Text>
              {p.bankRef ? <Text style={styles.refText}>{p.channel}: {p.bankRef}</Text> : null}

              {(() => {
                const allowConfirm =
                  typeof p.canConfirmReceipt === 'boolean' ? p.canConfirmReceipt : RBAC.canConfirmPayment(role);
                const allowSubmit =
                  typeof p.canSubmitProof === 'boolean' ? p.canSubmitProof : RBAC.canSubmitPayment(role);
                return (
                  <>
                    {p.status === 'submitted' && allowConfirm && (
                      <View style={styles.btnRow}>
                        <Pressable
                          style={[styles.actionBtn, { backgroundColor: THEME.colors.success, flex: 2 }]}
                          onPress={async () => {
                            try {
                              await confirmPayment(p.id);
                              feedback.toast('success', isZh ? '已核销到账' : 'Оплата подтверждена', `${p.number} (${p.bankRef})`);
                            } catch (err: any) {
                              feedback.toast('error', isZh ? '核销失败' : 'Ошибка', localizeApiMessage(String(err || ''), lang));
                            }
                          }}
                        >
                          <Text style={styles.actionBtnText}>{isZh ? '✓ 确认到账核销' : '✓ Подтвердить'}</Text>
                        </Pressable>
                        <Pressable
                          style={[styles.actionBtn, { backgroundColor: THEME.colors.errorBg, flex: 1 }]}
                          onPress={() => {
                            feedback.dialog({
                              tone: 'warning',
                              title: isZh ? '标记未到账争议？' : 'Открыть спор по оплате?',
                              message: isZh
                                ? `将把 ${p.number}（${p.orderNo}）标记为「未到账争议」，并退回买方重新核对或补传银行水单号。`
                                : `Счёт ${p.number} (${p.orderNo}) будет переведён в статус «Спор» для повторной проверки покупателем.`,
                              buttons: [
                                { text: isZh ? '取消' : 'Отмена', style: 'cancel' },
                                {
                                  text: isZh ? '确认标记未到账' : 'Подтвердить спор',
                                  style: 'danger',
                                  onPress: async () => {
                                    try {
                                      const numId = Number(p.id);
                                      if (apiOnline && !Number.isNaN(numId)) {
                                        await tradeApi.disputePayment(numId);
                                        await refreshLiveData();
                                      }
                                      feedback.toast(
                                        'warning',
                                        isZh ? '已标记未到账争议' : 'Спор открыт',
                                        isZh ? `${p.number} · 已通知买方重新核对水单` : `${p.number} · Уведомление отправлено`
                                      );
                                    } catch (err: any) {
                                      const msg = err?.response?.data?.detail || (isZh ? '仅卖方财务或管理员可标记争议' : 'Ошибка');
                                      feedback.toast('error', isZh ? '操作受限' : 'Ошибка', localizeApiMessage(String(msg), lang));
                                    }
                                  },
                                },
                              ],
                            });
                          }}
                        >
                          <Text style={[styles.actionBtnText, { color: THEME.colors.error }]}>{isZh ? '未到账' : 'Спор'}</Text>
                        </Pressable>
                      </View>
                    )}

                    {p.status === 'submitted' && !allowConfirm && (
                      <Text style={styles.meta}>
                        {isZh ? '⏳ 已提交水单，等待卖方财务 (R5) 确认到账' : '⏳ Платёж отправлен, ожидание подтверждения финансиста R5'}
                      </Text>
                    )}

                    {(p.status === 'pending' || p.status === 'disputed') && allowSubmit && (
                      <View style={styles.btnRow}>
                        <TextInput
                          style={[styles.input, { flex: 1 }]}
                          value={getRefFor(p.id, p.bankRef)}
                          onChangeText={(v) => setRefMap((prev) => ({ ...prev, [p.id]: v }))}
                          placeholder="CIPS / SWIFT"
                        />
                        <Pressable
                          style={[styles.actionBtn, { backgroundColor: THEME.colors.primary, paddingHorizontal: 14 }]}
                          onPress={async () => {
                            const val = getRefFor(p.id, p.bankRef).trim();
                            if (!val) {
                              feedback.toast('warning', isZh ? '请输入银行流水号' : 'Введите номер перевода');
                              return;
                            }
                            try {
                              await submitPaymentProof(p.id, val);
                              feedback.toast('success', isZh ? '付款凭证已提交至后端' : 'Платёж отправлен на сервер', val);
                            } catch (err: any) {
                              feedback.toast('error', isZh ? '提交未通过' : 'Ошибка отправки', localizeApiMessage(String(err || ''), lang));
                            }
                          }}
                        >
                          <Text style={styles.actionBtnText}>
                            {p.status === 'disputed' ? (isZh ? '重提凭证' : 'Повторить') : (isZh ? '提交凭证' : 'Отправить')}
                          </Text>
                        </Pressable>
                      </View>
                    )}
                  </>
                );
              })()}
            </View>
          );
          })
        )}
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 120 },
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
  exportBtn: {
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: 999,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportBtnText: { fontSize: 11.5, fontWeight: '800', color: THEME.colors.primary },
  actionBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  input: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, paddingHorizontal: 10, minHeight: 40, fontSize: 12.5 },
  orderFilterBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  orderFilterText: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary, flex: 1 },
  clearOrderBtn: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: THEME.colors.highlightBorder },
  clearOrderText: { fontSize: 11, fontWeight: '700', color: THEME.colors.primary },
  clearOrderFullBtn: { marginTop: 4, minHeight: 38, borderRadius: 9, backgroundColor: THEME.colors.highlightBg, borderWidth: 1, borderColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  clearOrderFullText: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.primary },
});
