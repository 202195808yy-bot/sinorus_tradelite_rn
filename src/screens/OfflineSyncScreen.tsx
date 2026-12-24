import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { THEME } from '../theme/theme';

export const OfflineSyncScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, syncQueue, resolveConflict, syncNowWithServer } = useApp();
  const isZh = lang === 'zh';
  const [filter, setFilter] = useState<'all' | 'pending' | 'conflict' | 'applied'>('all');

  const items = syncQueue.filter((it) => filter === 'all' || it.status === filter);
  const pendingCount = syncQueue.filter((it) => it.status === 'pending').length;
  const conflictCount = syncQueue.filter((it) => it.status === 'conflict').length;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '离线队列与冲突解决' : 'Офлайн-синхронизация'} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>⚠ {isZh ? '口岸/仓库弱网保护模式' : 'Режим КПП / склада (офлайн)'}</Text>
          <Text style={styles.bannerSub}>
            {isZh ? '所有操作安全落盘 tradelite.db（UUID 幂等），联网自动重试' : 'Операции сохранены в tradelite.db (UUID) и уйдут при появлении сети'}
          </Text>
        </View>

        <View style={styles.storageCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.storageTitle}>{isZh ? '本地缓存：42 MB / 300 MB' : 'Локальный кэш: 42 / 300 МБ'}</Text>
            <StatusPill label={isZh ? `${pendingCount} 待发 · ${conflictCount} 冲突` : `${pendingCount} ждут · ${conflictCount} спор`} variant={conflictCount > 0 ? 'error' : 'warning'} />
          </View>
          <View style={styles.track}><View style={[styles.fill, { width: '16%' }]} /></View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[
            { k: 'all', zh: `全部 (${syncQueue.length})`, ru: `Все (${syncQueue.length})` },
            { k: 'pending', zh: `待发送 (${pendingCount})`, ru: `Ждут (${pendingCount})` },
            { k: 'conflict', zh: `版本冲突 (${conflictCount})`, ru: `Конфликт (${conflictCount})` },
            { k: 'applied', zh: '已同步', ru: 'Готово' },
          ].map((c) => (
            <Pressable key={c.k} style={[styles.chip, filter === c.k && styles.chipActive]} onPress={() => setFilter(c.k as any)}>
              <Text style={[styles.chipText, filter === c.k && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {items.map((item) => (
          <View key={item.id} style={[styles.card, item.status === 'conflict' && styles.conflictCard]}>
            <View style={styles.rowBetween}>
              <StatusPill
                label={
                  item.status === 'conflict'
                    ? isZh ? '⚠ 版本冲突 (HTTP 409)' : '⚠ Конфликт (HTTP 409)'
                    : item.status === 'applied'
                    ? isZh ? '已同步' : 'Готово'
                    : isZh ? '待发送' : 'Ждёт'
                }
                variant={item.status === 'conflict' ? 'error' : item.status === 'applied' ? 'success' : 'warning'}
              />
              <Text style={styles.opMeta}>{item.op}</Text>
            </View>
            <Text style={styles.itemTitle}>{isZh ? item.titleZh : item.titleRu}</Text>
            <Text style={styles.itemSub}>{item.orderNo} · {item.time}</Text>

            {item.status === 'conflict' && (
              <>
                <Text style={styles.diffText}>
                  {isZh ? `本地：${item.localVal}  |  服务端：${item.serverVal}` : `Локально: ${item.localVal} | Сервер: ${item.serverVal}`}
                </Text>
                <View style={styles.btnRow}>
                  <Pressable
                    style={styles.serverBtn}
                    onPress={() => {
                      resolveConflict(item.id, 'server');
                      feedback.toast(
                        'success',
                        isZh ? '已采用服务端版本' : 'Принята версия сервера',
                        isZh ? `${item.orderNo} 冲突已消解并标记已同步` : `Конфликт ${item.orderNo} разрешён`
                      );
                    }}
                  >
                    <Text style={styles.serverBtnText}>{isZh ? '采用服务端 (推荐)' : 'Принять с сервера'}</Text>
                  </Pressable>
                  <Pressable
                    style={styles.localBtn}
                    onPress={() => {
                      resolveConflict(item.id, 'local');
                      feedback.toast(
                        'warning',
                        isZh ? '已确认保留本地版本' : 'Локальная версия сохранена',
                        isZh
                          ? `${item.orderNo} 已重新进入离线待同步队列，联网后将覆盖提交`
                          : `${item.orderNo} возвращён в очередь sync_log для повторной отправки`
                      );
                    }}
                  >
                    <Text style={styles.localBtnText}>{isZh ? '确认保留本地版本' : 'Оставить локальную'}</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        ))}

        <Pressable
          style={styles.primaryBtn}
          onPress={async () => {
            const res = await syncNowWithServer();
            feedback.toast(
              res.mode === 'live' ? 'success' : 'warning',
              isZh ? '同步完成' : 'Синхронизация завершена',
              res.mode === 'live'
                ? isZh
                  ? `已同步 ${res.synced} 条记录至 Django 后端`
                  : `Синхронизировано ${res.synced} записей`
                : isZh
                ? `已在本地处理 ${res.synced} 条离线演练记录`
                : `Локально обработано ${res.synced} записей`
            );
          }}
        >
          <Text style={styles.primaryBtnText}>
            {isZh ? `立即检测网络并全量同步 (${pendingCount}) →` : `Синхронизировать очередь (${pendingCount}) →`}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 10, paddingBottom: 32 },
  banner: { backgroundColor: THEME.colors.warningBg, borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, padding: 12, gap: 3 },
  bannerTitle: { fontSize: 13, fontWeight: '800', color: THEME.colors.warning },
  bannerSub: { fontSize: 11.5, color: '#78350F' },
  storageCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 12, padding: 12, gap: 8 },
  storageTitle: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.text },
  track: { height: 6, borderRadius: 3, backgroundColor: THEME.colors.border, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: THEME.colors.primary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  chipRow: { gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 13, gap: 5 },
  conflictCard: { backgroundColor: THEME.colors.errorBg, borderColor: THEME.colors.error, borderWidth: 1.4 },
  opMeta: { fontSize: 10.5, fontWeight: '600', color: THEME.colors.textSecondary },
  itemTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.text },
  itemSub: { fontSize: 11.5, color: THEME.colors.textSecondary },
  diffText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.text, marginTop: 2 },
  btnRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  serverBtn: { flex: 1, minHeight: 36, borderRadius: 9, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  serverBtnText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  localBtn: { flex: 1, minHeight: 36, borderRadius: 9, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FECACA', alignItems: 'center', justifyContent: 'center' },
  localBtnText: { color: THEME.colors.error, fontSize: 11.5, fontWeight: '700' },
  primaryBtn: { minHeight: 48, borderRadius: 13, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
