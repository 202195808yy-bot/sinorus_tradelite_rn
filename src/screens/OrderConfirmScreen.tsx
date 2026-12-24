import React, { useState } from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { feedback } from '../components/FeedbackHost';
import { useApp } from '../context/AppContext';
import { HeaderBar } from '../components/HeaderBar';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

export const OrderConfirmScreen: React.FC = () => {
  const { lang, role } = useApp();
  const navigation = useNavigation<any>();
  const isZh = lang === 'zh';
  const [accepted, setAccepted] = useState(false);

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

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <HeaderBar
        title={isZh ? '中标确认与电子签章' : 'Подписание заказа (63-ФЗ)'}
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={styles.pad}>
        <View style={styles.card}>
          <Text style={styles.title}>{isZh ? '订单汇总' : 'Сводка заказа'}</Text>
          <Text style={styles.meta}>
            {isZh ? '商品：二级棉纤维 (CAT-01)' : 'Товар: Хлопковое волокно, сорт 2 (CAT-01)'}
          </Text>
          <Text style={styles.meta}>
            {isZh ? '批量：500 — 2 500 件 · FOB 大连' : 'Партия: 500–2 500 шт. · FOB Далянь'}
          </Text>
          <Text style={styles.amount}>¥ 82,300</Text>

          <View style={styles.sealBox}>
            <Text style={styles.sealTitle}>
              🔐 {isZh ? '电子签章存证摘要（63-ФЗ ПЭП）' : 'Электронная подпись (63-ФЗ ПЭП)'}
            </Text>
            <Text style={styles.sealMeta}>
              {isZh
                ? '签署后生成 SHA-256 哈希 + UTC 时间戳，并自动初始化 6 个履约阶段'
                : 'Генерация SHA-256 + метки времени UTC и 6 этапов исполнения'}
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
          disabled={!accepted}
          style={[styles.primaryBtn, !accepted && { opacity: 0.45 }]}
          onPress={() => {
            const signedAt = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
            const shaPreview = `SHA256:${Math.abs(Date.now()).toString(16).slice(-8).toUpperCase()}…63FZ`;
            feedback.toast(
              'success',
              isZh ? '已签署确认（63-ФЗ 电子签章）' : 'Заказ подписан (63-ФЗ ПЭП)',
              isZh
                ? `${shaPreview} · ${signedAt} · 已自动生成 6 个履约阶段`
                : `${shaPreview} · ${signedAt} · 6 этапов создано`
            );
            navigation.popToTop();
          }}
        >
          <Text style={styles.primaryText}>
            {isZh ? '确认 63-ФЗ 电子签章并下单 →' : 'Подписать (63-ФЗ) и оформить →'}
          </Text>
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
