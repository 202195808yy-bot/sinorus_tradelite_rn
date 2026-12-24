import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { MOCK_INCIDENTS } from '../data/mockData';
import { THEME } from '../theme/theme';
import { IncidentItem } from '../types/models';

export const IncidentsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, incidents, isSyncing, refreshLiveData, reportIncident } = useApp();
  const isZh = lang === 'zh';
  const [filter, setFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all');
  const [incType, setIncType] = useState<IncidentItem['type']>('customs_hold');
  const [desc, setDesc] = useState('');

  const items = incidents.filter((i) => filter === 'all' || i.status === filter);

  const types: { key: IncidentItem['type']; zh: string; ru: string }[] = [
    { key: 'customs_hold', zh: '海关滞留', ru: 'Таможня' },
    { key: 'delay', zh: '运输延误', ru: 'Задержка' },
    { key: 'damage', zh: '货损破损', ru: 'Повреждение' },
    { key: 'documents', zh: '单证异常', ru: 'Документы' },
  ];

  const handleReport = async () => {
    const clean = desc.trim() || (isZh ? '口岸查验异常待处理' : 'Инцидент на КПП');
    await reportIncident('TR-2026-0418', incType, clean);
    feedback.toast(
      'success',
      isZh ? '异常已登记' : 'Инцидент зарегистрирован',
      isZh ? '已写入状态并同步至 Django 后端' : 'Сохранено и отправлено на сервер'
    );
    setDesc('');
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '异常与纠纷中心' : 'Инциденты и риски'} onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[
            { k: 'all', zh: '全部 (2)', ru: 'Все (2)' },
            { k: 'open', zh: '待处理 (1)', ru: 'Открыто (1)' },
            { k: 'in_progress', zh: '协商中 (1)', ru: 'В работе (1)' },
            { k: 'resolved', zh: '已解决 (0)', ru: 'Решено (0)' },
          ].map((c) => (
            <Pressable
              key={c.k}
              style={[styles.chip, filter === c.k && styles.chipActive]}
              onPress={() => setFilter(c.k as any)}
            >
              <Text style={[styles.chipText, filter === c.k && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {items.map((it) => (
          <View key={it.id} style={styles.incCard}>
            <View style={styles.rowBetween}>
              <StatusPill label={it.status === 'open' ? (isZh ? '待处理' : 'Открыт') : isZh ? '协商中' : 'В работе'} variant={it.status === 'open' ? 'error' : 'warning'} />
              <Pressable onPress={() => navigation.navigate('ChatDetail')}>
                <Text style={styles.chatLink}>{isZh ? '去沟通 →' : 'В чат →'}</Text>
              </Pressable>
            </View>
            <Text style={styles.incTitle}>{it.orderNo} · {isZh ? it.titleZh : it.titleRu}</Text>
            <Text style={styles.incDesc}>{isZh ? it.descZh : it.descRu}</Text>
            <Text style={styles.incMeta}>
              {isZh ? `上报：${it.reporterZh} · ${it.time} · 📷 ${it.photosCount} 张照` : `Автор: ${it.reporterRu} · ${it.time} · 📷 ${it.photosCount} фото`}
            </Text>
          </View>
        ))}

        <View style={styles.formCard}>
          <Text style={styles.formTitle}>{isZh ? '快速登记新异常 (FR-020)' : 'Регистрация инцидента (FR-020)'}</Text>
          <View style={styles.typeRow}>
            {types.map((tp) => (
              <Pressable key={tp.key} style={[styles.typeChip, incType === tp.key && styles.typeChipActive]} onPress={() => setIncType(tp.key)}>
                <Text style={[styles.typeText, incType === tp.key && { color: '#FFF' }]}>{isZh ? tp.zh : tp.ru}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            style={styles.textArea}
            multiline
            value={desc}
            onChangeText={setDesc}
            placeholder={isZh ? '输入异常详情（自动中俄互译通知责任方）…' : 'Описание события (автоперевод RU↔ZH)…'}
            placeholderTextColor={THEME.colors.textSecondary}
          />
          <Pressable style={styles.submitBtn} onPress={handleReport}>
            <Text style={styles.submitText}>{isZh ? '提交异常并推送责任方 →' : 'Зафиксировать инцидент →'}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  chipRow: { gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.error, borderColor: THEME.colors.error },
  chipText: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  incCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: '#FECACA', borderRadius: 14, padding: 14, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chatLink: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  incTitle: { fontSize: 14, fontWeight: '800', color: THEME.colors.text },
  incDesc: { fontSize: 12.5, color: THEME.colors.textSecondary },
  incMeta: { fontSize: 11, color: THEME.colors.textMuted },
  formCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 10 },
  formTitle: { fontSize: 14, fontWeight: '800', color: THEME.colors.text },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border },
  typeChipActive: { backgroundColor: THEME.colors.error, borderColor: THEME.colors.error },
  typeText: { fontSize: 12, fontWeight: '600', color: THEME.colors.text },
  textArea: {
    minHeight: 74,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 10,
    padding: 10,
    fontSize: 13,
    textAlignVertical: 'top',
    color: THEME.colors.text,
  },
  submitBtn: { minHeight: 46, borderRadius: 12, backgroundColor: THEME.colors.error, alignItems: 'center', justifyContent: 'center' },
  submitText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
