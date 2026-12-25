import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { THEME } from '../theme/theme';

export const OfflineSyncScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, apiOnline, syncQueue, resolveConflict, syncNowWithServer, purgeAppliedOps, removeSyncOp } = useApp();
  const isZh = lang === 'zh';
  const [filter, setFilter] = useState<'all' | 'pending' | 'conflict' | 'applied'>('all');
  const [syncing, setSyncing] = useState(false);

  const items = syncQueue.filter((it) => filter === 'all' || it.status === filter);
  const pendingCount = syncQueue.filter((it) => it.status === 'pending').length;
  const conflictCount = syncQueue.filter((it) => it.status === 'conflict').length;
  const appliedCount = syncQueue.filter((it) => it.status === 'applied').length;
  const syncedPct = syncQueue.length === 0 ? 100 : Math.round((appliedCount / syncQueue.length) * 100);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '离线队列与冲突解决' : 'Офлайн-синхронизация'} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.body}>
        {/* Network & Offline Protection Banner (dynamic based on real apiOnline) */}
        <View style={[styles.banner, apiOnline && conflictCount === 0 && styles.bannerOnline]}>
          <Text style={[styles.bannerTitle, apiOnline && conflictCount === 0 && styles.bannerTitleOnline]}>
            {apiOnline && conflictCount === 0
              ? isZh ? '● 云端服务在线 · 本地队列随时可同步' : '● Сервер онлайн · Очередь готова к синхронизации'
              : conflictCount > 0
                ? isZh ? `⚠ 检测到 ${conflictCount} 条版本冲突 (HTTP 409)` : `⚠ Обнаружено конфликтов версий: ${conflictCount}`
                : isZh ? '⚠ 口岸/仓库弱网保护模式' : '⚠ Режим КПП / склада (офлайн)'}
          </Text>
          <Text style={[styles.bannerSub, apiOnline && conflictCount === 0 && styles.bannerSubOnline]}>
            {isZh
              ? '所有离线扫码与操作均带 UUID v4 幂等标识，安全持久化保存，联网后可一键批量提交。'
              : 'Все операции сохранены с UUID v4 для идемпотентной синхронизации при восстановлении сети.'}
          </Text>
        </View>

        {/* Queue Status Summary Card */}
        <View style={styles.storageCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.storageTitle}>
              {isZh
                ? `本地队列进度：已同步 ${appliedCount} / ${syncQueue.length} 条 (${syncedPct}%)`
                : `Синхронизация: ${appliedCount} / ${syncQueue.length} (${syncedPct}%)`}
            </Text>
            <StatusPill
              label={isZh ? `${pendingCount} 待发 · ${conflictCount} 冲突` : `${pendingCount} ждут · ${conflictCount} спор`}
              variant={conflictCount > 0 ? 'error' : pendingCount > 0 ? 'warning' : 'success'}
            />
          </View>
          <View style={styles.track}>
            <View
              style={[
                styles.fill,
                {
                  width: `${Math.max(4, syncedPct)}%`,
                  backgroundColor: conflictCount > 0 ? THEME.colors.error : THEME.colors.primary,
                },
              ]}
            />
          </View>
          {appliedCount > 0 && (
            <View style={styles.rowBetween}>
              <Text style={styles.cacheHint}>
                {isZh ? `历史已同步记录 ${appliedCount} 条，可随时清理释放列表` : `Синхронизированных записей: ${appliedCount}`}
              </Text>
              <Pressable
                style={styles.purgeBtn}
                onPress={() => {
                  purgeAppliedOps();
                  feedback.toast('success', isZh ? '已清理历史已同步记录' : 'История очищена');
                }}
              >
                <Text style={styles.purgeBtnText}>{isZh ? '🧹 清理已同步' : '🧹 Очистить'}</Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[
            { k: 'all', zh: `全部 (${syncQueue.length})`, ru: `Все (${syncQueue.length})` },
            { k: 'pending', zh: `待发送 (${pendingCount})`, ru: `Ждут (${pendingCount})` },
            { k: 'conflict', zh: `版本冲突 (${conflictCount})`, ru: `Конфликт (${conflictCount})` },
            { k: 'applied', zh: `已同步 (${appliedCount})`, ru: `Готово (${appliedCount})` },
          ].map((c) => (
            <Pressable key={c.k} style={[styles.chip, filter === c.k && styles.chipActive]} onPress={() => setFilter(c.k as any)}>
              <Text style={[styles.chipText, filter === c.k && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Queue Items or Clean Empty State */}
        {items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              {filter === 'pending'
                ? isZh ? '暂无待发送的离线操作' : 'Нет ожидающих операций'
                : filter === 'conflict'
                  ? isZh ? '当前无版本冲突' : 'Конфликтов версий нет'
                  : isZh ? '队列已清空' : 'Очередь пуста'}
            </Text>
            <Text style={styles.itemSub}>
              {isZh ? '弱网下扫码、登记发运或上报异常时会自动暂存至此。' : 'Офлайн-операции будут автоматически сохраняться здесь.'}
            </Text>
          </View>
        ) : (
          items.map((item) => (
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
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.opMeta}>{item.op}</Text>
                  {item.status === 'applied' && (
                    <Pressable onPress={() => removeSyncOp(item.id)}>
                      <Text style={styles.delTxt}>✕</Text>
                    </Pressable>
                  )}
                </View>
              </View>
              <Text style={styles.itemTitle} numberOfLines={3}>{isZh ? item.titleZh : item.titleRu}</Text>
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
                            ? `${item.orderNo} 已重新进入待发送队列，联网后将覆盖提交`
                            : `${item.orderNo} возвращён в очередь для повторной отправки`
                        );
                      }}
                    >
                      <Text style={styles.localBtnText}>{isZh ? '确认保留本地版本' : 'Оставить локальную'}</Text>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          ))
        )}

        <Pressable
          style={[styles.primaryBtn, (syncing || pendingCount === 0) && { opacity: 0.65 }]}
          disabled={syncing}
          onPress={async () => {
            if (pendingCount === 0) {
              feedback.toast('info', isZh ? '当前没有待发送记录' : 'Нет записей для отправки');
              return;
            }
            setSyncing(true);
            try {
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
            } finally {
              setSyncing(false);
            }
          }}
        >
          {syncing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>
              {pendingCount > 0
                ? isZh ? `立即检测网络并全量同步 (${pendingCount}) →` : `Синхронизировать очередь (${pendingCount}) →`
                : isZh ? '✓ 队列已全部同步完成' : '✓ Все записи синхронизированы'}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 10, paddingBottom: 32 },
  banner: { backgroundColor: THEME.colors.warningBg, borderWidth: 1, borderColor: '#FDE68A', borderRadius: 12, padding: 12, gap: 3 },
  bannerOnline: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.highlightBorder },
  bannerTitle: { fontSize: 13, fontWeight: '800', color: THEME.colors.warning },
  bannerTitleOnline: { color: THEME.colors.primary },
  bannerSub: { fontSize: 11.5, color: '#78350F', lineHeight: 16 },
  bannerSubOnline: { color: THEME.colors.textSecondary },
  storageCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 12, padding: 12, gap: 8 },
  storageTitle: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.text, flex: 1 },
  cacheHint: { fontSize: 11, color: THEME.colors.textSecondary, flex: 1 },
  purgeBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border },
  purgeBtnText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  track: { height: 6, borderRadius: 3, backgroundColor: THEME.colors.border, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: THEME.colors.primary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  chipRow: { gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  emptyCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 20, alignItems: 'center', gap: 5 },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: THEME.colors.text },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 13, gap: 5 },
  conflictCard: { backgroundColor: THEME.colors.errorBg, borderColor: THEME.colors.error, borderWidth: 1.4 },
  opMeta: { fontSize: 10.5, fontWeight: '600', color: THEME.colors.textSecondary },
  delTxt: { fontSize: 12, fontWeight: '800', color: THEME.colors.textSecondary, paddingHorizontal: 4 },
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
