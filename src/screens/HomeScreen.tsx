import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { FX_RATES, INITIAL_TASKS } from '../data/mockData';
import { getRoleLabel } from '../i18n/translations';
import { THEME } from '../theme/theme';

export const HomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const {
    lang,
    role,
    companyNameCn,
    companyNameRu,
    syncQueue,
    apiOnline,
    fxRates,
    orders,
    isSyncing,
    refreshLiveData,
  } = useApp();
  const isZh = lang === 'zh';
  const [taskFilter, setTaskFilter] = useState<'all' | 'overdue' | 'rfq' | 'order' | 'doc'>('all');

  const pendingSync = syncQueue.filter((s) => s.status !== 'applied').length;
  const tasks = INITIAL_TASKS.filter((t) => taskFilter === 'all' || t.category === taskFilter);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '工作台 · SinoRus TradeLite' : 'Задачи · SinoRus TradeLite'} />
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        {/* Org switcher + status */}
        <View style={styles.orgRow}>
          <Pressable style={styles.orgPill} onPress={() => navigation.navigate('MoreTab')}>
            <Text style={styles.orgText} numberOfLines={1}>
              🏢 {isZh ? companyNameCn : companyNameRu} · {getRoleLabel(role, lang)} ▾
            </Text>
          </Pressable>
          <Pressable onPress={refreshLiveData}>
            <StatusPill
              label={apiOnline ? (isZh ? '● Django API 在线' : '● API Онлайн') : isZh ? '● 离线演示' : '● Офлайн'}
              variant={apiOnline ? 'success' : 'warning'}
            />
          </Pressable>
        </View>

        {/* Live CBR FX Ticker Bar */}
        <Pressable style={styles.fxBar} onPress={() => navigation.navigate('FXCenter')}>
          <Text style={styles.fxText}>
            💱 {isZh ? `${fxRates.source} 实时：1 CNY = ${fxRates.cnyToRub.toFixed(2)} ₽ (${FX_RATES.cnyChange})` : `${fxRates.source}: 1 CNY = ${fxRates.cnyToRub.toFixed(2)} ₽ (${FX_RATES.cnyChange})`}
          </Text>
          <Text style={styles.fxLink}>{isZh ? '换算 →' : 'Курсы →'}</Text>
        </Pressable>

        {/* 4-Grid KPI Cards */}
        <View style={styles.kpiGrid}>
          <Pressable style={[styles.kpiCard, { borderColor: THEME.colors.highlightBorder }]} onPress={() => setTaskFilter('overdue')}>
            <Text style={[styles.kpiVal, { color: THEME.colors.primary }]}>18</Text>
            <Text style={styles.kpiLabel}>{isZh ? '待处理事项' : 'Задачи'}</Text>
            <Text style={[styles.kpiSub, { color: THEME.colors.error }]}>{isZh ? '3 逾期 · 5 今日' : '3 просроч. · 5 сег.'}</Text>
          </Pressable>
          <Pressable style={styles.kpiCard} onPress={() => navigation.navigate('OrdersTab')}>
            <Text style={[styles.kpiVal, { color: THEME.colors.success }]}>{orders.length}</Text>
            <Text style={styles.kpiLabel}>{isZh ? '进行中订单' : 'Заказы'}</Text>
            <Text style={styles.kpiSub}>{isZh ? '总额 ¥ 14.2M' : 'Сумма ¥ 14.2M'}</Text>
          </Pressable>
          <Pressable style={[styles.kpiCard, { borderColor: '#FDE68A' }]} onPress={() => navigation.navigate('Payments')}>
            <Text style={[styles.kpiVal, { color: THEME.colors.warning }]}>¥ 86.4K</Text>
            <Text style={styles.kpiLabel}>{isZh ? '待付款金额' : 'К оплате'}</Text>
            <Text style={[styles.kpiSub, { color: THEME.colors.warning }]}>{isZh ? '≈ 114 万 ₽' : '≈ 1,14 млн ₽'}</Text>
          </Pressable>
          <Pressable style={[styles.kpiCard, { borderColor: '#FECACA' }]} onPress={() => navigation.navigate('Incidents')}>
            <Text style={[styles.kpiVal, { color: THEME.colors.error }]}>5</Text>
            <Text style={styles.kpiLabel}>{isZh ? '临期/异常预警' : 'Риски и сроки'}</Text>
            <Text style={[styles.kpiSub, { color: THEME.colors.error }]}>{isZh ? '3 单证 · 2 物流' : '3 док. · 2 лог.'}</Text>
          </Pressable>
        </View>

        {/* 4 Quick Actions */}
        <View style={styles.quickRow}>
          {[
            { ic: '⊞', zh: '扫码绑定', ru: 'Сканер', route: 'Scanner', bg: THEME.colors.highlightBg },
            { ic: '+', zh: '选品询价', ru: 'Каталог', route: 'CatalogPicker', bg: THEME.colors.successBg },
            { ic: '💱', zh: '实时汇率', ru: 'Курсы', route: 'FXCenter', bg: THEME.colors.railBg },
            { ic: '⇅', zh: `离线(${pendingSync})`, ru: `Офл.(${pendingSync})`, route: 'OfflineSync', bg: THEME.colors.errorBg },
          ].map((q) => (
            <Pressable key={q.route} style={styles.quickTile} onPress={() => navigation.navigate(q.route)}>
              <View style={[styles.quickIconBox, { backgroundColor: q.bg }]}>
                <Text style={styles.quickIcon}>{q.ic}</Text>
              </View>
              <Text style={styles.quickLabel} numberOfLines={1}>{isZh ? q.zh : q.ru}</Text>
            </Pressable>
          ))}
        </View>

        {/* Categorized Tasks Header + FilterChips */}
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>{isZh ? '待办任务分类' : 'Задачи по категориям'}</Text>
          <Pressable onPress={() => navigation.navigate('Documents')}>
            <Text style={styles.moreLink}>{isZh ? '单证中心 →' : 'Документы →'}</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[
            { k: 'all', zh: '全部 (4)', ru: 'Все (4)' },
            { k: 'overdue', zh: '逾期 (1)', ru: 'Просроч. (1)' },
            { k: 'rfq', zh: '询报价 (1)', ru: 'RFQ (1)' },
            { k: 'order', zh: '订单 (1)', ru: 'Заказы (1)' },
            { k: 'doc', zh: '异常/单证 (1)', ru: 'Риски (1)' },
          ].map((c) => {
            const act = taskFilter === c.k;
            return (
              <Pressable key={c.k} style={[styles.chip, act && styles.chipActive]} onPress={() => setTaskFilter(c.k as any)}>
                <Text style={[styles.chipText, act && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {tasks.map((task) => (
          <Pressable
            key={task.id}
            style={[styles.taskCard, task.overdue && { borderLeftColor: THEME.colors.error, borderLeftWidth: 4 }]}
            onPress={() => navigation.navigate(task.targetRoute)}
          >
            <View style={styles.rowBetween}>
              <StatusPill label={isZh ? task.badgeZh : task.badgeRu} variant={task.overdue ? 'error' : 'primary'} />
              <Text style={styles.openText}>{isZh ? '立即处理 →' : 'Открыть →'}</Text>
            </View>
            <Text style={styles.taskTitle}>{isZh ? task.titleZh : task.titleRu}</Text>
            <Text style={styles.taskMeta}>{isZh ? task.metaZh : task.metaRu}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 28 },
  orgRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orgPill: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  orgText: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  fxBar: {
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fxText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  fxLink: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48%',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 13,
    padding: 12,
    gap: 2,
  },
  kpiVal: { fontSize: 20, fontWeight: '800' },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  kpiSub: { fontSize: 10.5, color: THEME.colors.textSecondary },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickTile: {
    flex: 1,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 5,
  },
  quickIconBox: { width: 34, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  quickIcon: { fontSize: 15, fontWeight: '800', color: THEME.colors.text },
  quickLabel: { fontSize: 11, fontWeight: '700', color: THEME.colors.text },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: THEME.colors.text },
  moreLink: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  chipRow: { gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  taskCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 13,
    padding: 13,
    gap: 5,
  },
  openText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  taskTitle: { fontSize: 14, fontWeight: '800', color: THEME.colors.text },
  taskMeta: { fontSize: 12, color: THEME.colors.textSecondary },
});
