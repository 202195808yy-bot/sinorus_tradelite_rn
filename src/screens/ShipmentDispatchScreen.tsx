import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { useApp } from '../context/AppContext';
import { TRANSPORT_META } from '../data/mockData';
import { localizeApiMessage } from '../i18n/translations';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { TransportMode } from '../types/models';
import { RBAC } from '../utils/rbac';

export const ShipmentDispatchScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { lang, role, orders, shipments, apiOnline, addSyncOp, refreshLiveData } = useApp();
  const isZh = lang === 'zh';
  const initialOrderNo = route?.params?.orderNo || orders[0]?.number || 'ORD-2026-0010';
  const [selectedOrderNo, setSelectedOrderNo] = useState<string>(initialOrderNo);
  const [mode, setMode] = useState<TransportMode>('rail');
  const [qty, setQty] = useState('500');
  const [vehicleNo, setVehicleNo] = useState('MSCU-482910-7 (40HQ)');
  const [docRef, setDocRef] = useState('SMGS-2026-1118-8841');
  const [freightCost, setFreightCost] = useState('12800');
  const [payer, setPayer] = useState<'supplier' | 'buyer'>('supplier');
  const [createInvoice, setCreateInvoice] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (route?.params?.orderNo) {
      setSelectedOrderNo(route.params.orderNo);
    }
  }, [route?.params?.orderNo]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.number === selectedOrderNo) || orders[0],
    [orders, selectedOrderNo]
  );

  const existingOrderShipments = useMemo(
    () => shipments.filter((s) => s.orderNo === (selectedOrder?.number || selectedOrderNo)),
    [shipments, selectedOrder?.number, selectedOrderNo]
  );

  const alreadyShippedQty = useMemo(
    () => existingOrderShipments.reduce((acc, s) => acc + (s.qty || 0), 0),
    [existingOrderShipments]
  );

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
  const orderLabel = selectedOrder?.number || selectedOrderNo;

  const selectMode = (m: TransportMode) => {
    setMode(m);
    if (m === 'rail') {
      setVehicleNo('MSCU-482910-7 (40HQ)');
      setDocRef(`SMGS-2026-${Math.floor(1000 + Math.random() * 8999)}`);
    } else if (m === 'truck') {
      setVehicleNo('A742KH33');
      setDocRef(`CMR-2026-${Math.floor(1000 + Math.random() * 8999)}`);
    } else if (m === 'sea') {
      setVehicleNo('COSCO FAR EAST / V.2611');
      setDocRef(`BL-DLCVVO-${Math.floor(1000 + Math.random() * 8999)}`);
    } else {
      setVehicleNo('SU-205 (PEK → SVO)');
      setDocRef(`AWB-555-${Math.floor(10000000 + Math.random() * 89999999)}`);
    }
  };

  const handleConfirm = async () => {
    if (qtyNum <= 0 || !vehicleNo.trim() || !docRef.trim()) {
      feedback.toast(
        'warning',
        isZh ? '请完善发运信息' : 'Заполните данные отгрузки',
        isZh ? '发运数量、车/柜号及运输单据号不能为空' : 'Укажите объём, транспорт и номер накладной'
      );
      return;
    }

    setSubmitting(true);
    try {
      const orderIdNum = Number(selectedOrder?.id);
      if (apiOnline && !Number.isNaN(orderIdNum) && orderIdNum > 0) {
        const created = await tradeApi.createShipment({
          order: orderIdNum,
          transport_mode: mode,
          shipped_qty: String(qtyNum),
          vehicle_no: vehicleNo.trim(),
          doc_ref: docRef.trim(),
          freight_cost: freightCost.trim() || undefined,
          freight_currency: 'CNY',
          freight_payer: payer,
          create_freight_invoice: createInvoice,
        });
        await refreshLiveData();
        feedback.toast(
          'success',
          isZh ? '发运批次已写入后端' : 'Отгрузка сохранена на сервере',
          isZh
            ? `${orderLabel} · ${meta.icon} ${meta.zh} · ${docRef.trim()}`
            : `${orderLabel} · ${meta.icon} ${meta.ru} · ${docRef.trim()}`
        );
        navigation.navigate('Tracking', {
          orderNo: orderLabel,
          shipmentId: created?.id ? String(created.id) : undefined,
        });
        return;
      }

      addSyncOp({
        id: `s-${Date.now()}`,
        op: 'INSERT · shipments',
        orderNo: orderLabel,
        time: isZh ? '刚刚' : 'Сейчас',
        status: 'pending',
        titleZh: `批次发运 (${meta.icon} ${meta.zh}) · ${docRef.trim()}`,
        titleRu: `Отгрузка (${meta.icon} ${meta.ru}) · ${docRef.trim()}`,
      });
      feedback.toast(
        'info',
        isZh ? '离线模式下已暂存发运队列' : 'Отгрузка добавлена в офлайн-очередь',
        `${orderLabel} · ${docRef.trim()}`
      );
      navigation.navigate('Tracking', { orderNo: orderLabel });
    } catch (err: any) {
      const detail = err?.response?.data?.detail || (isZh ? '提交发运失败，请检查订单状态与权限' : 'Ошибка сохранения отгрузки');
      feedback.toast('error', isZh ? '发运登记失败' : 'Ошибка отгрузки', localizeApiMessage(String(detail), lang));
    } finally {
      setSubmitting(false);
    }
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
        {/* Target Order Selector */}
        {orders.length > 0 && (
          <View style={{ gap: 6 }}>
            <Text style={styles.sectionTitle}>
              {isZh ? '0. 选择发运所属订单 *' : '0. Выберите заказ для отгрузки *'}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.orderChipRow}>
              {orders.slice(0, 8).map((o) => {
                const act = orderLabel === o.number;
                return (
                  <Pressable
                    key={o.id}
                    style={[styles.orderChip, act && styles.orderChipActive]}
                    onPress={() => setSelectedOrderNo(o.number)}
                  >
                    <Text style={[styles.orderChipText, act && { color: THEME.colors.primary, fontWeight: '800' }]}>
                      {o.number}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        <View style={styles.ledgerBox}>
          <Text style={styles.ledgerText}>
            {isZh
              ? `📊 ${orderLabel} 发运台账：已有 ${existingOrderShipments.length} 批（累计已发 ${alreadyShippedQty}）· 本次新增第 ${existingOrderShipments.length + 1} 批`
              : `📊 Учёт ${orderLabel}: партий — ${existingOrderShipments.length} (отгружено ${alreadyShippedQty}) · Новая партия #${existingOrderShipments.length + 1}`}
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

        <Pressable style={[styles.primaryBtn, submitting && { opacity: 0.65 }]} onPress={handleConfirm} disabled={submitting}>
          {submitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>
              {isZh ? `确认登记 ${orderLabel} 发运并追踪 →` : `Подтвердить отгрузку ${orderLabel} →`}
            </Text>
          )}
        </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 140 },
  orderChipRow: { gap: 8 },
  orderChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  orderChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  orderChipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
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
