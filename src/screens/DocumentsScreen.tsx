import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, Alert, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { StatusPill, PillVariant } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { getRoleLabel } from '../i18n/translations';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

export const DocumentsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role, documents, isSyncing, refreshLiveData } = useApp();
  const isZh = lang === 'zh';
  const canUpload = RBAC.canUploadDocuments(role);
  const canVerify = RBAC.canVerifyDocuments(role);
  const [tab, setTab] = useState<'list' | 'matrix' | 'upload'>('list');
  const [filter, setFilter] = useState<'all' | 'missing' | 'expiring' | 'pending'>('all');
  const [verifiedIds, setVerifiedIds] = useState<string[]>([]);

  if (!RBAC.canAccessDocuments(role)) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <HeaderBar title={isZh ? '报关单证中心' : 'Таможенные документы'} onBack={() => navigation.goBack()} />
        <AccessDeniedCard
          ucCode="UC-08"
          role={role}
          lang={lang}
          allowedZh="买方 (R1)、供应商 (R2)、物流运营商 (R3)、报关代理 (R4)"
          allowedRu="Покупатель (R1), Поставщик (R2), Логист (R3), Таможня (R4)"
        />
      </SafeAreaView>
    );
  }

  const docs = documents.filter((d) => filter === 'all' || d.status === filter);

  const badgeFor = (st: string): { label: string; variant: PillVariant } => {
    if (st === 'verified') return { label: isZh ? '已核验' : 'Проверен', variant: 'success' };
    if (st === 'pending') return { label: isZh ? '待核验' : 'Проверка', variant: 'primary' };
    if (st === 'expiring') return { label: isZh ? '18天到期' : '18 дн.', variant: 'warning' };
    return { label: isZh ? '缺失必传' : 'Отсутств.', variant: 'error' };
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '报关单证中心' : 'Таможенные документы'} onBack={() => navigation.goBack()} />

      <View style={styles.tabBar}>
        {[
          { k: 'list', zh: `单证列表 (${documents.length})`, ru: `Список (${documents.length})`, show: true },
          { k: 'matrix', zh: '完整性矩阵', ru: 'Комплектность', show: true },
          { k: 'upload', zh: '📷 拍照上传', ru: '📷 Загрузка', show: canUpload },
        ]
          .filter((tb) => tb.show)
          .map((tb) => {
            const act = tab === tb.k;
            return (
              <Pressable key={tb.k} style={[styles.tabItem, act && styles.tabItemActive]} onPress={() => setTab(tb.k as any)}>
                <Text style={[styles.tabText, act && styles.tabTextActive]}>{isZh ? tb.zh : tb.ru}</Text>
              </Pressable>
            );
          })}
      </View>

      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        <View style={styles.orderStrip}>
          <Text style={styles.orderStripText}>
            🔒 {getRoleLabel(role, lang)} ·{' '}
            {canVerify
              ? isZh ? '权限：审核/验真/放行报关单证' : 'Права: проверка и верификация R4'
              : canUpload
              ? isZh ? '权限：上传本方责任单证（不可自审）' : 'Права: загрузка своих документов'
              : isZh ? '权限：只读查阅商业单证（不可上传/审核）' : 'Права: только просмотр документов'}
          </Text>
        </View>

        <View style={styles.progressCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.progressTitle}>{isZh ? '必传单证齐备度（铁路清关包）' : 'Комплектность пакета (Ж/Д)'}</Text>
            <Text style={styles.progressPct}>75% · 3/4</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: '75%' }]} />
          </View>
          <Text style={styles.warnText}>
            {isZh ? '⚠ 缺失：SMGS 国际铁路联运单（汽运为 CMR / 海运为 B/L）' : '⚠ Отсутствует: Ж/Д накладная СМГС'}
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[
            { k: 'all', zh: '全部 (4)', ru: 'Все (4)' },
            { k: 'missing', zh: '缺失 (1)', ru: 'Нет (1)' },
            { k: 'expiring', zh: '30天临期 (1)', ru: '≤30 дн. (1)' },
            { k: 'pending', zh: '待核验 (1)', ru: 'Проверка (1)' },
          ].map((c) => (
            <Pressable key={c.k} style={[styles.chip, filter === c.k && styles.chipActive]} onPress={() => setFilter(c.k as any)}>
              <Text style={[styles.chipText, filter === c.k && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {docs.map((d) => {
          const effStatus = verifiedIds.includes(d.id) ? 'verified' : d.status;
          const b = badgeFor(effStatus);
          return (
            <View key={d.id} style={[styles.card, effStatus === 'missing' && { borderColor: '#FECACA' }]}>
              <View style={styles.rowBetween}>
                <Text style={styles.docTitle}>{isZh ? d.titleZh : d.titleRu}</Text>
                <StatusPill label={b.label} variant={b.variant} />
              </View>
              <Text style={styles.docMeta}>
                {effStatus === 'missing'
                  ? isZh
                    ? '本单为 🚂 铁路运输，清关必传 SMGS 运单'
                    : 'Обязательно для 🚂 Ж/Д таможенной очистки'
                  : `${d.filename} · ${d.sizeKb} KB · SHA-256 ✓`}
              </Text>
              <View style={styles.rowBetween}>
                <Text style={styles.ownerText}>{isZh ? `责任方：${d.ownerZh}` : `Ответств.: ${d.ownerRu}`}</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {effStatus === 'pending' && canVerify && (
                    <Pressable
                      style={[styles.smallBtn, { backgroundColor: THEME.colors.successBg }]}
                      onPress={() => {
                        setVerifiedIds((prev) => [...prev, d.id]);
                        Alert.alert(
                          isZh ? '报关单证已核验通过' : 'Документ проверен',
                          isZh ? `已通过 R4 报关核验：${d.titleZh}` : `Верифицирован: ${d.titleRu}`
                        );
                      }}
                    >
                      <Text style={[styles.smallBtnText, { color: THEME.colors.success }]}>
                        {isZh ? '✓ 审核通过' : '✓ Проверить'}
                      </Text>
                    </Pressable>
                  )}
                  {effStatus === 'missing' && canUpload ? (
                    <Pressable
                      style={styles.smallBtn}
                      onPress={() =>
                        Alert.alert(isZh ? '上传单证' : 'Загрузка', isZh ? `正在上传 ${d.titleZh}` : `Загрузка: ${d.titleRu}`)
                      }
                    >
                      <Text style={styles.smallBtnText}>{isZh ? '立即上传' : 'Загрузить'}</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      style={styles.smallBtn}
                      onPress={() =>
                        Alert.alert(isZh ? '只读预览' : 'Просмотр', `${d.filename} · SHA-256 ✓`)
                      }
                    >
                      <Text style={styles.smallBtnText}>{isZh ? '预览' : 'Открыть'}</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </View>
          );
        })}

        {canUpload && (
          <Pressable
            style={styles.primaryBtn}
            onPress={() => Alert.alert(isZh ? '拍照上传单证' : 'Загрузка документа', isZh ? '将自动计算 SHA-256 校验值并缓存离线。' : 'SHA-256 расчёт и офлайн-кэширование.')}
          >
            <Text style={styles.primaryBtnText}>
              {isZh ? '📷 拍摄 / 上传单证（自动 SHA-256 验签）' : '📷 Сфотографировать / Загрузить (SHA-256)'}
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  tabBar: { flexDirection: 'row', backgroundColor: THEME.colors.surface, borderBottomWidth: 1, borderBottomColor: THEME.colors.border },
  tabItem: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 2.5, borderBottomColor: 'transparent' },
  tabItemActive: { borderBottomColor: THEME.colors.primary },
  tabText: { fontSize: 12.5, fontWeight: '600', color: THEME.colors.textSecondary },
  tabTextActive: { color: THEME.colors.primary, fontWeight: '800' },
  body: { padding: 16, gap: 10, paddingBottom: 32 },
  orderStrip: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.highlightBorder, borderRadius: 10, padding: 11 },
  orderStripText: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.text },
  progressCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 12, padding: 12, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  progressTitle: { fontSize: 13, fontWeight: '700', color: THEME.colors.text },
  progressPct: { fontSize: 12.5, fontWeight: '800', color: THEME.colors.warning },
  track: { height: 7, borderRadius: 4, backgroundColor: THEME.colors.border, overflow: 'hidden' },
  fill: { height: 7, backgroundColor: THEME.colors.success },
  warnText: { fontSize: 11, fontWeight: '600', color: THEME.colors.error },
  chipRow: { gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 14, gap: 6 },
  docTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  docMeta: { fontSize: 12, color: THEME.colors.textSecondary },
  ownerText: { fontSize: 11.5, color: THEME.colors.textMuted },
  smallBtn: { backgroundColor: THEME.colors.highlightBg, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  smallBtnText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  primaryBtn: { minHeight: 46, borderRadius: 12, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
});
