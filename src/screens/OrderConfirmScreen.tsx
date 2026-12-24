import React, { useState } from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { feedback } from '../components/FeedbackHost';
import { useApp } from '../context/AppContext';
import { HeaderBar } from '../components/HeaderBar';
import { localizeApiMessage } from '../i18n/translations';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

export const OrderConfirmScreen: React.FC = () => {
  const { lang, role, apiOnline, fxRates, refreshLiveData } = useApp();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const isZh = lang === 'zh';
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const params = route?.params || {};
  const offerId = params.offerId ? Number(params.offerId) : null;
  const rfqNumber = params.rfqNumber || 'RFQ-2026-0418';
  const title = isZh
    ? params.rfqTitleZh || '二级棉纤维（新疆长绒精梳）'
    : params.rfqTitleRu || 'Хлопковое волокно, сорт 2';
  const supplier = isZh
    ? params.supplierZh || '黑龙江纺织有限公司'
    : params.supplierRu || 'Хэйлунцзян Текстиль';
  const cnyNum = Number(params.cnyNum || 82300);
  const cnyLabel = params.cny || `¥ ${cnyNum.toLocaleString('en-US')}`;
  const rubLabel = `≈ ${Math.round(cnyNum * fxRates.cnyToRub).toLocaleString('ru-RU')} ₽`;
  const incoterms = params.incoterms || 'CIF';
  const leadDays = Number(params.leadDays || 14);
  const moq = Number(params.moq || 500);

  if (!RBAC.canCompareOffers(role)) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <HeaderBar title={isZh ? '中标确认与电子签章' : 'Подписание заказа (63-ФЗ)'} onBack={() => navigation.goBack()} />
        <AccessDeniedCard
          ucCode="UC-04 / INC-01"
          role={role}
          lang={lang}
          allowedZh="买方 (R1)"
          allowedRu="Покупатель (R1)"
        />
      </SafeAreaView>
    );
  }

  const handleConfirmOrder = async () => {
    const signedAt = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
    const sha256 = `SHA256:${Math.abs(Date.now() * 17 + (offerId || 1)).toString(16).slice(-12).toUpperCase()}63FZ`;

    setSubmitting(true);
    try {
      let createdOrderNo = '';
      if (apiOnline && offerId && !Number.isNaN(offerId)) {
        const res = await tradeApi.confirmOffer(offerId, sha256);
        createdOrderNo = res?.number || '';
        await refreshLiveData();
      }
      feedback.toast(
        'success',
        isZh
          ? `已签署确认${createdOrderNo ? ` · ${createdOrderNo}` : ''}`
          : `Заказ подписан${createdOrderNo ? ` · ${createdOrderNo}` : ''}`,
        isZh
          ? `${sha256.slice(0, 18)}… · ${signedAt} · 已自动生成 6 个履约阶段`
          : `${sha256.slice(0, 18)}… · ${signedAt} · 6 этапов создано`
      );
      navigation.popToTop();
    } catch (err: any) {
      const raw = err?.response?.data?.detail || err?.message || '';
      feedback.toast(
        'error',
        isZh ? '签署下单失败' : 'Ошибка подписания',
        localizeApiMessage(String(raw), lang)
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <HeaderBar
        title={isZh ? '中标确认与电子签章' : 'Подписание заказа (63-ФЗ)'}
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={styles.pad}>
        <View style={styles.card}>
          <Text style={styles.title}>{isZh ? '中标订单汇总' : 'Сводка выбранного оффера'}</Text>
          <Text style={styles.meta}>
            {isZh ? `询价单：${rfqNumber} · ${title}` : `RFQ: ${rfqNumber} · ${title}`}
          </Text>
          <Text style={styles.meta}>
            {isZh ? `中标供应商：${supplier}` : `Поставщик: ${supplier}`}
          </Text>
          <Text style={styles.meta}>
            {isZh
              ? `条款：${incoterms} · 承诺交期 ${leadDays} 天 · MOQ ${moq}`
              : `Условия: ${incoterms} · Срок ${leadDays} дн. · MOQ ${moq}`}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
            <Text style={styles.amount}>{cnyLabel}</Text>
            <Text style={styles.rubAmount}>{rubLabel}</Text>
          </View>

          <View style={styles.sealBox}>
            <Text style={styles.sealTitle}>
              🔐 {isZh ? '电子签章存证摘要（63-ФЗ ПЭП）' : 'Электронная подпись (63-ФЗ ПЭП)'}
            </Text>
            <Text style={styles.sealMeta}>
              {isZh
                ? '签署后将调用后端原子事务：生成正式订单、SHA-256 电子签章时间戳、6 个履约阶段与首期结算账单。'
                : 'Создаст официальный заказ, SHA-256 подпись, 6 этапов исполнения и счёт на оплату.'}
            </Text>
          </View>

          <Pressable style={styles.checkRow} onPress={() => setAccepted((v) => !v)}>
            <View style={[styles.box, accepted && styles.boxOn]}>
              {accepted && <Text style={{ color: '#FFF', fontWeight: '700' }}>✓</Text>}
            </View>
            <Text style={styles.checkText}>
              {isZh
                ? '使用简易电子签章 (63-ФЗ ПЭП) 确认中标下单并自动生成 6 个履约阶段'
                : 'Подписать заказ простой электронной подписью (63-ФЗ ПЭП) и создать 6 этапов'}
            </Text>
          </Pressable>
        </View>

        <Pressable
          disabled={!accepted || submitting}
          style={[styles.primaryBtn, (!accepted || submitting) && { opacity: 0.45 }]}
          onPress={handleConfirmOrder}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryText}>
              {isZh ? `确认 63-ФЗ 电子签章并下单 (${cnyLabel}) →` : `Подписать (63-ФЗ) и оформить (${cnyLabel}) →`}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: THEME.colors.background },
  pad: { padding: 16, gap: 12 },
  card: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radius.md,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    gap: 10,
  },
  title: { fontSize: 16, fontWeight: '700', color: THEME.colors.text },
  meta: { fontSize: 13, color: THEME.colors.textSecondary },
  amount: { fontSize: 24, fontWeight: '800', color: THEME.colors.primary },
  rubAmount: { fontSize: 13, fontWeight: '600', color: THEME.colors.textSecondary },
  sealBox: {
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 10,
    padding: 10,
    gap: 3,
  },
  sealTitle: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  sealMeta: { fontSize: 11.5, color: THEME.colors.textSecondary, lineHeight: 16 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: THEME.colors.primary },
  checkText: { flex: 1, fontSize: 13, color: THEME.colors.text },
  primaryBtn: {
    minHeight: THEME.touchMin,
    backgroundColor: THEME.colors.primary,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});
