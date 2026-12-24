import React, { useState } from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { useApp } from '../context/AppContext';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

function makeUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const OFFLINE_LABEL_SAMPLES = [
  { ru: 'Хрупкий груз · Не кантовать', zh: '易碎品 · 切勿倒置' },
  { ru: 'Вес брутто: 24,5 кг · Место 12/40', zh: '毛重：24.5 kg · 箱号 12/40' },
  { ru: 'Станция назначения: Москва-Товарная', zh: '目的站：莫斯科货运站' },
];

export const ScannerScreen: React.FC = () => {
  const { lang, role, orders, addSyncOp } = useApp();
  const navigation = useNavigation<any>();
  const isZh = lang === 'zh';
  const [code, setCode] = useState('4607012345678');
  const [selectedOrderNo, setSelectedOrderNo] = useState<string>(orders[0]?.number || 'TR-2026-0402');
  const [showOfflineTranslate, setShowOfflineTranslate] = useState(true);

  if (!RBAC.canScanBarcode(role)) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <HeaderBar title={isZh ? '扫码识别与核验' : 'Сканирование кодов'} onBack={() => navigation.goBack()} />
        <AccessDeniedCard
          ucCode="UC-07"
          role={role}
          lang={lang}
          allowedZh="供应商 (R2)、物流运营商 (R3)、报关代理 (R4)"
          allowedRu="Поставщик (R2), Логист (R3), Таможня (R4)"
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <HeaderBar title={isZh ? '扫码识别与核验' : 'Сканирование кодов'} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.pad}>
        <View style={styles.cameraMock}>
          <Text style={styles.camLabel}>
            {isZh ? '条码 / 二维码取景框（支持弱网离线识别）' : 'Видоискатель EAN-13 / QR (офлайн)'}
          </Text>
          <View style={styles.frame}>
            <Text style={styles.codeText}>{code}</Text>
          </View>
          <Pressable
            style={styles.simBtn}
            onPress={() => setCode(`4607012${Math.floor(100000 + Math.random() * 899999)}`)}
          >
            <Text style={{ color: '#90CAF9', fontWeight: '700' }}>
              {isZh ? '模拟扫描新箱码' : 'Симулировать скан'}
            </Text>
          </Pressable>
        </View>

        {/* Target Order Selector */}
        {orders.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {orders.slice(0, 6).map((o) => {
              const act = selectedOrderNo === o.number;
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
        )}

        {/* Scanned Result + Local Buffer Card */}
        <View style={styles.card}>
          <Text style={{ color: THEME.colors.success, fontWeight: '700', fontSize: 13 }}>
            ✓ EAN-13 / QR · {isZh ? '离线识别成功' : 'Код распознан офлайн'}
          </Text>
          <Text style={styles.title}>{code}</Text>
          <Text style={styles.meta}>
            {isZh ? `绑定订单：${selectedOrderNo} · 写入本地 sync_log (UUID v4)` : `Заказ: ${selectedOrderNo} · буфер sync_log (UUID v4)`}
          </Text>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => {
              addSyncOp({
                id: makeUuidV4(),
                op: 'INSERT · tracking_events',
                orderNo: selectedOrderNo,
                time: isZh ? '刚刚' : 'Сейчас',
                status: 'pending',
                titleZh: `扫码核验箱码 (${code})`,
                titleRu: `Сканирование кода (${code})`,
              });
              feedback.toast(
                'success',
                isZh ? '已写入本地离线缓冲队列' : 'Добавлено в офлайн-очередь',
                isZh ? `订单 ${selectedOrderNo} · 联网自动幂等同步` : `Заказ ${selectedOrderNo} · синк при подключении`
              );
              navigation.navigate('OfflineSync');
            }}
          >
            <Text style={styles.primaryText}>
              {isZh ? `绑定至 ${selectedOrderNo} 并入队 →` : `Привязать к ${selectedOrderNo} →`}
            </Text>
          </Pressable>
        </View>

        {/* EXT-01 Offline Label / Shipping Mark Translation */}
        <View style={styles.card}>
          <Pressable style={styles.rowBetween} onPress={() => setShowOfflineTranslate((v) => !v)}>
            <Text style={styles.subTitle}>🌐 {isZh ? '箱唛/标签离线中俄翻译' : 'Офлайн-перевод маркировки'}</Text>
            <Text style={styles.toggleTxt}>{showOfflineTranslate ? '▴' : '▾'}</Text>
          </Pressable>
          {showOfflineTranslate && (
            <View style={{ gap: 8, marginTop: 4 }}>
              {OFFLINE_LABEL_SAMPLES.map((row, idx) => (
                <View key={idx} style={styles.transRow}>
                  <Text style={styles.transOrig}>{isZh ? row.ru : row.zh}</Text>
                  <Text style={styles.transRes}>→ {isZh ? row.zh : row.ru}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: THEME.colors.background },
  pad: { padding: 16, gap: 12, paddingBottom: 32 },
  cameraMock: {
    backgroundColor: '#0D1B2A',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    gap: 14,
  },
  camLabel: { color: '#CBD5E1', fontSize: 12 },
  frame: {
    width: '100%',
    height: 110,
    borderWidth: 2,
    borderColor: '#38BDF8',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(56,189,248,0.08)',
  },
  codeText: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', letterSpacing: 2 },
  simBtn: { paddingVertical: 8, paddingHorizontal: 14, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.08)' },
  chipRow: { gap: 8 },
  orderChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  orderChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  orderChipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  card: {
    backgroundColor: THEME.colors.surface,
    borderRadius: 14,
    padding: 15,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: THEME.colors.text },
  subTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.primary },
  toggleTxt: { fontSize: 13, fontWeight: '700', color: THEME.colors.textSecondary },
  meta: { fontSize: 12.5, color: THEME.colors.textSecondary },
  primaryBtn: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  transRow: { backgroundColor: THEME.colors.background, borderRadius: 9, padding: 9, gap: 2 },
  transOrig: { fontSize: 12, color: THEME.colors.textSecondary },
  transRes: { fontSize: 13, fontWeight: '700', color: THEME.colors.text },
});
