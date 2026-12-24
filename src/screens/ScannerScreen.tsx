import React, { useState } from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { feedback } from '../components/FeedbackHost';
import { useApp } from '../context/AppContext';
import { HeaderBar } from '../components/HeaderBar';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

export const ScannerScreen: React.FC = () => {
  const { lang, role, addSyncOp } = useApp();
  const navigation = useNavigation<any>();
  const isZh = lang === 'zh';
  const [code, setCode] = useState('4607012345678');

  if (!RBAC.canScanBarcode(role)) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <HeaderBar
          title={isZh ? '标识编码扫描 (UC-07)' : 'Сканирование кода (UC-07)'}
          onBack={() => navigation.goBack()}
        />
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
      <HeaderBar
        title={isZh ? '标识编码扫描 (UC-07)' : 'Сканирование кода (UC-07)'}
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={styles.pad}>
        <View style={styles.cameraMock}>
          <Text style={styles.camLabel}>
            {isZh ? '相机取景框（实机可替换为 expo-camera CameraView）' : 'Видоискатель (expo-camera CameraView)'}
          </Text>
          <View style={styles.frame}>
            <Text style={styles.codeText}>{code}</Text>
          </View>
          <Pressable
            style={styles.simBtn}
            onPress={() => setCode(`4607012${Math.floor(100000 + Math.random() * 899999)}`)}
          >
            <Text style={{ color: '#90CAF9', fontWeight: '700' }}>
              {isZh ? '模拟扫描新条码' : 'Симулировать скан'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={{ color: THEME.colors.success, fontWeight: '700', fontSize: 13 }}>
            ✓ EAN-13 · {isZh ? '离线识别成功' : 'Код распознан офлайн'}
          </Text>
          <Text style={styles.title}>{code}</Text>
          <Text style={styles.meta}>
            {isZh ? '批次：PL-2026-0917 · 订单：TR-2026-0402' : 'Партия: PL-2026-0917 · Заказ: TR-2026-0402'}
          </Text>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => {
              addSyncOp({
                id: `scan_${Date.now()}`,
                op: 'INSERT · tracking_events',
                orderNo: 'TR-2026-0402',
                time: isZh ? '刚刚' : 'Сейчас',
                status: 'pending',
                titleZh: `扫码绑定批次 (${code})`,
                titleRu: `Привязка кода (${code})`,
              });
              feedback.toast(
                'success',
                isZh ? '已写入离线同步队列' : 'Добавлено в очередь',
                isZh ? '联网后将自动同步至服务端' : 'Будет отправлено при восстановлении сети'
              );
              navigation.navigate('OfflineSync');
            }}
          >
            <Text style={styles.primaryText}>
              {isZh ? '绑定到订单 →' : 'Привязать к заказу →'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: THEME.colors.background },
  pad: { padding: 16, gap: 12 },
  cameraMock: {
    backgroundColor: '#101820',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  camLabel: { color: '#90CAF9', fontSize: 12, fontWeight: '600', textAlign: 'center' },
  frame: {
    width: '100%',
    height: 100,
    borderWidth: 2,
    borderColor: '#42A5F5',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeText: { color: '#FFF', fontSize: 18, letterSpacing: 2, fontWeight: '700' },
  simBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderWidth: 1,
    borderColor: '#90CAF9',
    borderRadius: 8,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radius.md,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    gap: 8,
  },
  title: { fontSize: 18, fontWeight: '800', color: THEME.colors.text },
  meta: { fontSize: 13, color: THEME.colors.textSecondary },
  primaryBtn: {
    minHeight: THEME.touchMin,
    backgroundColor: THEME.colors.primary,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});
