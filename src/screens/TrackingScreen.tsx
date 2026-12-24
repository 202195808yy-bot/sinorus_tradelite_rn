import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { MOCK_SHIPMENTS, TRANSPORT_META } from '../data/mockData';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

export const TrackingScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role, shipments, isSyncing, refreshLiveData } = useApp();
  const isZh = lang === 'zh';
  const [batchId, setBatchId] = useState(shipments[0]?.id || MOCK_SHIPMENTS[0].id);
  const [provider, setProvider] = useState<'rzd' | '17track' | 'cdek' | 'sf'>('rzd');
  const [trackInput, setTrackInput] = useState('SMGS-2026-1118-8841');

  if (!RBAC.canTrackLogistics(role)) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <HeaderBar title={isZh ? '物流运输追踪 (UC-09)' : 'Трекинг логистики (UC-09)'} onBack={() => navigation.goBack()} />
        <AccessDeniedCard
          ucCode="UC-09"
          role={role}
          lang={lang}
          allowedZh="买方 (R1)、供应商 (R2)、物流运营商 (R3)"
          allowedRu="Покупатель (R1), Поставщик (R2), Логист (R3)"
        />
      </SafeAreaView>
    );
  }

  const shp = shipments.find((s) => s.id === batchId) || shipments[0] || MOCK_SHIPMENTS[0];
  const tm = TRANSPORT_META[shp.mode];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '多式联运跟踪' : 'Отслеживание груза'} onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {shipments.map((s) => {
            const m = TRANSPORT_META[s.mode];
            const act = s.id === shp.id;
            return (
              <Pressable key={s.id} style={[styles.chip, act && styles.chipActive]} onPress={() => setBatchId(s.id)}>
                <Text style={[styles.chipText, act && styles.chipTextActive]}>
                  {isZh ? `第 ${s.batchIndex} 批 · ${m.icon} ${m.zh} (${s.progressPct}%)` : `Партия ${s.batchIndex} · ${m.icon} ${m.ru} (${s.progressPct}%)`}
                </Text>
              </Pressable>
            );
          })}
          <Pressable style={[styles.chip, { backgroundColor: THEME.colors.highlightBg }]} onPress={() => navigation.navigate('ShipmentDispatch')}>
            <Text style={[styles.chipText, { color: THEME.colors.primary }]}>{isZh ? '+ 新增批次' : '+ Партия'}</Text>
          </Pressable>
        </ScrollView>

        <View style={styles.routeCard}>
          <View style={styles.rowBetween}>
            <StatusPill label={`${tm.icon} ${isZh ? tm.zh : tm.ru} · ${shp.vehicleOrContainer}`} variant="rail" />
            <StatusPill label={shp.docRef} variant="neutral" />
          </View>
          <View style={styles.corridor}>
            <View style={styles.node}><View style={[styles.dot, { backgroundColor: THEME.colors.success }]} /><Text style={styles.city}>{isZh ? '哈尔滨' : 'Харбин'}</Text></View>
            <View style={[styles.line, { backgroundColor: THEME.colors.rail }]} />
            <View style={styles.node}><View style={[styles.dot, { backgroundColor: THEME.colors.success }]} /><Text style={styles.city}>{isZh ? '满洲里/后贝加尔' : 'Забайкальск'}</Text></View>
            <View style={[styles.line, { backgroundColor: THEME.colors.border }]} />
            <View style={styles.node}><View style={[styles.dot, { backgroundColor: THEME.colors.border }]} /><Text style={styles.city}>{isZh ? '弗拉基米尔' : 'Владимир'}</Text></View>
          </View>
          <View style={styles.rowBetween}>
            <Text style={styles.eta}>ETA: {shp.eta} · {shp.progressPct}%</Text>
            <Pressable onPress={() => navigation.navigate('Incidents')}>
              <Text style={styles.incLink}>{isZh ? '上报异常 →' : 'Инцидент →'}</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isZh ? '干线与口岸清关时间线' : 'История перемещений и таможни'}</Text>
          {[
            { done: true, zh: '已发车 · 哈尔滨国际集装箱中心站', ru: 'Отправлен · Ж/Д терминал Харбин', tm: '11-12 08:40' },
            { done: true, zh: '口岸换装放行 · 满洲里 / 后贝加尔斯克', ru: 'Граница пройдена · Маньчжурия / Забайкальск', tm: '11-14 21:15' },
            { cur: true, zh: '俄境内干线在途 · 西伯利亚铁路新西伯利亚段', ru: 'В пути по РФ · Транссиб (Новосибирск)', tm: '11-17 09:20' },
            { zh: '待送达 · 弗拉基米尔保税仓验货签收', ru: 'Приёмка на складе во Владимире', tm: `ETA ${shp.eta}` },
          ].map((ev, i) => (
            <View key={i} style={styles.evRow}>
              <View style={[styles.evDot, { backgroundColor: ev.done ? THEME.colors.success : ev.cur ? THEME.colors.rail : THEME.colors.border }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.evTitle}>{isZh ? ev.zh : ev.ru}</Text>
                <Text style={styles.evTime}>{ev.tm}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={[styles.card, { borderColor: THEME.colors.highlightBorder }]}>
          <Text style={styles.cardTitle}>{isZh ? '第三方运单接口同步 (R3 / R4)' : 'Синхронизация API перевозчиков (R3 / R4)'}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {[
              { k: 'rzd', zh: '俄铁/班列', ru: 'РЖД / ЖД' },
              { k: '17track', zh: '17TRACK', ru: '17TRACK' },
              { k: 'cdek', zh: 'CDEK 俄境', ru: 'СДЭК' },
              { k: 'sf', zh: '顺丰国际', ru: 'SF Express' },
            ].map((p) => (
              <Pressable key={p.k} style={[styles.chip, provider === p.k && styles.chipActive]} onPress={() => setProvider(p.k as any)}>
                <Text style={[styles.chipText, provider === p.k && styles.chipTextActive]}>{isZh ? p.zh : p.ru}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={styles.syncRow}>
            <TextInput style={[styles.input, { flex: 1 }]} value={trackInput} onChangeText={setTrackInput} />
            <Pressable
              style={styles.syncBtn}
              onPress={() => feedback.toast('info', isZh ? '接口同步已触发' : 'Синхронизация API', `${provider.toUpperCase()} · ${trackInput}`)}
            >
              <Text style={styles.syncBtnText}>{isZh ? '接口同步' : 'Синхр.'}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  chipRow: { gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.rail, borderColor: THEME.colors.rail },
  chipText: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  routeCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.highlightBorder, borderRadius: 14, padding: 14, gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  corridor: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  node: { alignItems: 'center', gap: 4 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  city: { fontSize: 10.5, fontWeight: '700', color: THEME.colors.text },
  line: { flex: 1, height: 3, marginHorizontal: 4, marginBottom: 14 },
  eta: { fontSize: 12.5, fontWeight: '800', color: THEME.colors.primary },
  incLink: { fontSize: 12, fontWeight: '700', color: THEME.colors.error },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 10 },
  cardTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.text },
  evRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  evDot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  evTitle: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.text },
  evTime: { fontSize: 11, color: THEME.colors.textSecondary },
  syncRow: { flexDirection: 'row', gap: 8 },
  input: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, paddingHorizontal: 10, minHeight: 40, fontSize: 12.5 },
  syncBtn: { backgroundColor: THEME.colors.primary, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center' },
  syncBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
});
