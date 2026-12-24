import React, { useState } from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { feedback } from '../components/FeedbackHost';
import { useApp } from '../context/AppContext';
import { HeaderBar } from '../components/HeaderBar';
import { THEME } from '../theme/theme';

export const OrderConfirmScreen: React.FC = () => {
  const { lang } = useApp();
  const navigation = useNavigation<any>();
  const isZh = lang === 'zh';
  const [accepted, setAccepted] = useState(false);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <HeaderBar
        title={isZh ? '下单确认 (UC-05)' : 'Оформление заказа (UC-05)'}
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

          <Pressable style={styles.checkRow} onPress={() => setAccepted((v) => !v)}>
            <View style={[styles.box, accepted && styles.boxOn]}>
              {accepted && <Text style={{ color: '#FFF', fontWeight: '700' }}>✓</Text>}
            </View>
            <Text style={styles.checkText}>
              {isZh
                ? '我已核实并确认供货条件（FOB 大连）与报关条款'
                : 'Подтверждаю условия поставки (FOB Далянь) и таможенного оформления'}
            </Text>
          </Pressable>
        </View>

        <Pressable
          disabled={!accepted}
          style={[styles.primaryBtn, !accepted && { opacity: 0.45 }]}
          onPress={() => {
            feedback.toast(
              'success',
              isZh ? '订单已提交' : 'Заявка отправлена',
              isZh ? '系统已自动生成 6 个履约阶段' : 'Создано 6 этапов исполнения заказа'
            );
            navigation.popToTop();
          }}
        >
          <Text style={styles.primaryText}>
            {isZh ? '提交订单申请 →' : 'Отправить заявку →'}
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
