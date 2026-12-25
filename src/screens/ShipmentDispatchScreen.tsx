import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { useApp } from '../context/AppContext';
import { TRANSPORT_META } from '../data/mockData';
import { THEME } from '../theme/theme';
import { TransportMode } from '../types/models';
import { RBAC } from '../utils/rbac';

export const ShipmentDispatchScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role, addSyncOp } = useApp();
  const isZh = lang === 'zh';
  const [mode, setMode] = useState<TransportMode>('rail');
  const [qty, setQty] = useState('1250');
  const [vehicleNo, setVehicleNo] = useState('MSCU-482910-7 (40HQ)');
  const [docRef, setDocRef] = useState('SMGS-2026-1118-8841');
  const [freightCost, setFreightCost] = useState('12800');
  const [payer, setPayer] = useState<'supplier' | 'buyer'>('supplier');
  const [createInvoice, setCreateInvoice] = useState(true);

  if (!RBAC.canDispatchShipment(role)) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <HeaderBar title={isZh ? '批次发货配置 (UC-06)' : 'Отгрузка партии (UC-06)'} onBack={() => navigation.goBack()} />
        <AccessDeniedCard
          ucCode="UC-06"
          role={role}
          lang={lang}
          allowedZh="供应商 (R2)、物流运营商 (R3)"
          allowedRu="Поставщик (R2), Логист (R3)"
        />
      </SafeAreaView>
    );
  }

  const meta = TRANSPORT_META[mode];
  const qtyNum = parseFloat(qty) || 0;
  const isOver = qtyNum > 1250;

  const selectMode = (m: TransportMode) => {
    setMode(m);
    if (m === 'rail') {
      setVehicleNo('MSCU-482910-7 (40HQ)');
      setDocRef('SMGS-2026-1118-8841');
    } else if (m === 'truck') {
      setVehicleNo('A742KH33');
      setDocRef('CMR-2026-1118-0917');
    } else if (m === 'sea') {
      setVehicleNo('COSCO FAR EAST / V.2611');
      setDocRef('BL-DLCVVO-2026-4410');
    } else {
      setVehicleNo('SU-205 (PEK → SVO)');
      setDocRef('AWB-555-88291042');
    }
  };

  const handleConfirm = () => {
    addSyncOp({
      id: `s-${Date.now()}`,
      op: 'INSERT · shipments',
      orderNo: 'TR-2026-0418',
      time: isZh ? '刚刚' : 'Сейчас',
      status: 'pending',
      titleZh: `批次发运 (${meta.icon} ${meta.zh}) · ${docRef}`,
      titleRu: `Отгрузка (${meta.icon} ${meta.ru}) · ${docRef}`,
    });
    feedback.toast(
      'success',
      isZh ? '发运已登记' : 'Отгрузка зарегистрирована',
      isZh
        ? `${meta.icon} ${meta.zh} · 单据 ${docRef}${createInvoice ? '（已生成运费账单）' : ''}`
        : `${meta.icon} ${meta.ru} · Накладная ${docRef}`
    );
    navigation.navigate('Tracking');
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '登记批次发运' : 'Новая отгрузка'} onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
      >
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
        <View style={[styles.ledgerBox, isOver && styles.ledgerOver]}>
          <Text style={[styles.ledgerText, isOver && { color: THEME.colors.error }]}>
            {isOver
              ? isZh
                ? '⚠ 超发预警：本次填写超过剩余待发数量 1 250 件，请核对！'
                : '⚠ Переотгрузка: превышает остаток 1 250 шт.!'
              : isZh
              ? '📊 发运台账：已发 1 250 / 2 500 件 · 剩余待发 1 250 件（防超发校验）'
              : '📊 Учёт: отгружено 1 250 / 2 500 шт. · Остаток 1 250 шт.'}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>
          {isZh ? '1. 选择跨境运输方式 *（自动匹配运单）' : '1. Вид транспорта * (автоподбор накладной)'}
        </Text>
        <View style={styles.grid2}>
          {(['truck', 'rail', 'sea', 'air'] as TransportMode[]).map((m) => {
            const tm = TRANSPORT_META[m];
            const act = mode === m;
            return (
              <Pressable key={m} style={[styles.modeCard, act && styles.modeCardActive]} onPress={() => selectMode(m)}>
                <Text style={[styles.modeTitle, act && { color: THEME.colors.rail }]}>
                  {tm.icon} {isZh ? tm.zh : tm.ru}
                </Text>
                <Text style={styles.modeSub}>
                  {isZh ? `${tm.docLabelZh} · ${tm.daysZh}` : `${tm.docLabelRu} · ${tm.daysRu}`}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={[styles.sectionTitle, { color: THEME.colors.rail }]}>
            {isZh ? `2. ${meta.zh}发运信息（动态字段）` : `2. Параметры партии (${meta.ru})`}
          </Text>

          <Text style={styles.label}>{isZh ? '本次发运数量 *' : 'Количество в партии *'}</Text>
          <TextInput style={styles.input} value={qty} onChangeText={setQty} keyboardType="numeric" />

          <Text style={styles.label}>{isZh ? meta.vehicleZh : meta.vehicleRu}</Text>
          <TextInput style={styles.input} value={vehicleNo} onChangeText={setVehicleNo} />

          <Text style={styles.label}>
            {isZh ? `关联运输单据号（自动匹配 ${meta.docCode}）` : `Транспортная накладная (${meta.docCode})`}
          </Text>
          <TextInput style={styles.input} value={docRef} onChangeText={setDocRef} />

          <Text style={styles.label}>{isZh ? '跨境运费 (CNY) 与承担方' : 'Фрахт (CNY) и плательщик'}</Text>
          <View style={styles.rowGap}>
            <TextInput style={[styles.input, { flex: 1 }]} value={freightCost} onChangeText={setFreightCost} keyboardType="numeric" />
            <Pressable style={[styles.payerBtn, payer === 'supplier' && styles.payerBtnActive]} onPress={() => setPayer('supplier')}>
              <Text style={[styles.payerText, payer === 'supplier' && styles.payerTextActive]}>{isZh ? '卖方付' : 'Поставщик'}</Text>
            </Pressable>
            <Pressable style={[styles.payerBtn, payer === 'buyer' && styles.payerBtnActive]} onPress={() => setPayer('buyer')}>
              <Text style={[styles.payerText, payer === 'buyer' && styles.payerTextActive]}>{isZh ? '买方付' : 'Покупатель'}</Text>
            </Pressable>
          </View>

          <Pressable style={styles.checkRow} onPress={() => setCreateInvoice((v) => !v)}>
            <View style={[styles.checkbox, createInvoice && styles.checkboxOn]}>
              {createInvoice ? <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 12 }}>✓</Text> : null}
            </View>
            <Text style={styles.checkText}>
              {isZh ? '同步在结算中心生成跨境运费账单并通知 R5 财务' : 'Создать счёт на фрахт в «Оплатах» и уведомить R5'}
            </Text>
          </Pressable>
        </View>

        <Pressable style={styles.primaryBtn} onPress={handleConfirm}>
          <Text style={styles.primaryBtnText}>
            {isZh ? '确认批次发运并开启轨迹跟踪 →' : 'Подтвердить отгрузку и открыть трекинг →'}
          </Text>
        </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 140 },
  ledgerBox: {
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 10,
    padding: 10,
  },
  ledgerOver: { backgroundColor: THEME.colors.errorBg, borderColor: '#FECACA' },
  ledgerText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  sectionTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.text },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  modeCard: {
    width: '48%',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  modeCardActive: { backgroundColor: THEME.colors.railBg, borderColor: THEME.colors.rail, borderWidth: 1.6 },
  modeTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.text },
  modeSub: { fontSize: 11, color: THEME.colors.textSecondary },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 8 },
  label: { fontSize: 12, fontWeight: '700', color: THEME.colors.text, marginTop: 4 },
  input: {
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 42,
    fontSize: 13.5,
    color: THEME.colors.text,
  },
  rowGap: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  payerBtn: {
    paddingHorizontal: 12,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    justifyContent: 'center',
  },
  payerBtnActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  payerText: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  payerTextActive: { color: '#FFFFFF' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: THEME.colors.highlightBg, padding: 10, borderRadius: 10, marginTop: 6 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  checkboxOn: { backgroundColor: THEME.colors.primary },
  checkText: { flex: 1, fontSize: 12, fontWeight: '600', color: THEME.colors.text },
  primaryBtn: { minHeight: 48, borderRadius: 13, backgroundColor: THEME.colors.rail, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
