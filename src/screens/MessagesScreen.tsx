import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { MOCK_THREADS } from '../data/mockData';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

export const MessagesScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role } = useApp();
  const isZh = lang === 'zh';
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<'all' | 'unread' | 'order' | 'incident' | 'rfq' | 'finance'>('all');

  const threads = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MOCK_THREADS.filter((t) => {
      const okCat = cat === 'all' ? true : cat === 'unread' ? t.unread > 0 : t.category === cat;
      const okQ =
        !q ||
        t.orderNo.toLowerCase().includes(q) ||
        t.partnerZh.toLowerCase().includes(q) ||
        t.partnerRu.toLowerCase().includes(q) ||
        t.lastMsgZh.toLowerCase().includes(q) ||
        t.lastMsgRu.toLowerCase().includes(q);
      return okCat && okQ;
    });
  }, [query, cat]);

  if (!RBAC.canUseChat(role)) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <HeaderBar title={isZh ? '交易消息中心 (RU↔ZH)' : 'Сообщения по сделкам'} />
        <AccessDeniedCard
          ucCode="UC-11"
          role={role}
          lang={lang}
          allowedZh="买方 (R1)、供应商 (R2)、物流运营商 (R3)、报关代理 (R4)"
          allowedRu="Покупатель (R1), Поставщик (R2), Логист (R3), Таможня (R4)"
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '交易消息中心 (RU↔ZH)' : 'Сообщения по сделкам'} />
      <ScrollView contentContainerStyle={styles.body}>
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder={isZh ? '🔍 搜索订单号、联系人或消息内容…' : '🔍 Поиск по заказу, компании, тексту…'}
          placeholderTextColor={THEME.colors.textSecondary}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[
            { k: 'all', zh: '全部 (4)', ru: 'Все (4)' },
            { k: 'unread', zh: '未读 (5)', ru: 'Новые (5)' },
            { k: 'incident', zh: '物流异常', ru: 'Инциденты' },
            { k: 'rfq', zh: '询报价', ru: 'RFQ' },
            { k: 'finance', zh: '财务报关', ru: 'Финансы' },
          ].map((c) => (
            <Pressable key={c.k} style={[styles.chip, cat === c.k && styles.chipActive]} onPress={() => setCat(c.k as any)}>
              <Text style={[styles.chipText, cat === c.k && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {threads.map((th) => (
          <Pressable
            key={th.id}
            style={[styles.card, th.unread > 0 && { borderColor: THEME.colors.highlightBorder }]}
            onPress={() => navigation.navigate('ChatDetail', { orderNo: th.orderNo })}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.partner}>{isZh ? th.partnerZh : th.partnerRu}</Text>
              <Text style={styles.time}>{th.time}</Text>
            </View>
            <View style={styles.rowBetween}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <StatusPill label={th.orderNo} variant="primary" />
                <StatusPill label="RU↔ZH" variant="neutral" />
              </View>
              {th.unread > 0 && (
                <View style={styles.unreadDot}>
                  <Text style={styles.unreadText}>{th.unread}</Text>
                </View>
              )}
            </View>
            <Text style={styles.preview} numberOfLines={2}>
              {isZh ? th.lastMsgZh : th.lastMsgRu}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 10, paddingBottom: 28 },
  searchInput: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    minHeight: 42,
    fontSize: 13,
    color: THEME.colors.text,
  },
  chipRow: { gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  partner: { fontSize: 14, fontWeight: '800', color: THEME.colors.text },
  time: { fontSize: 11, color: THEME.colors.textSecondary },
  unreadDot: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: THEME.colors.error, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  unreadText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' },
  preview: { fontSize: 12.5, color: THEME.colors.textSecondary },
});
