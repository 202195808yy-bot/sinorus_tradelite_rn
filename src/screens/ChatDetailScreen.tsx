import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { useApp } from '../context/AppContext';
import { getRoleLabel } from '../i18n/translations';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';

interface Msg {
  id: string;
  mine: boolean;
  senderZh: string;
  senderRu: string;
  zh: string;
  ru: string;
  time: string;
  attachment?: string;
}

const INITIAL_MSGS: Msg[] = [
  {
    id: 'm1',
    mine: false,
    senderZh: '王丽（供应商 R2）',
    senderRu: 'Ван Ли (Поставщик R2)',
    zh: '您好，批次 PL-2026-0917 已装 40HQ 铁路柜 MSCU-482910-7，预计今晚发往满洲里。',
    ru: 'Добрый день! Партия PL-2026-0917 погружена в Ж/Д контейнер MSCU-482910-7.',
    time: '10:12',
  },
  {
    id: 'm2',
    mine: true,
    senderZh: '我（采购商 R1）',
    senderRu: 'Я (Закупщик R1)',
    zh: '收到！请在 18:00 前上传商业发票和 SMGS 国际铁路运单，方便俄方报关预审。',
    ru: 'Принято! Загрузите инвойс и накладную СМГС до 18:00 для таможенного брокера.',
    time: '10:15',
  },
  {
    id: 'm3',
    mine: false,
    senderZh: '王丽（供应商 R2）',
    senderRu: 'Ван Ли (Поставщик R2)',
    zh: '商业发票已上传，SMGS 运单正本扫描中：',
    ru: 'Инвойс загружен, скан СМГС добавим через час:',
    time: '10:18',
    attachment: '📄 INV-0418.pdf · 412 KB · SHA-256 ✓',
  },
];

export const ChatDetailScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { lang, role, userDisplayName, apiOnline } = useApp();
  const isZh = lang === 'zh';
  const orderNo = route?.params?.orderNo || 'TR-2026-0418';
  const [showTrans, setShowTrans] = useState(true);
  const [draft, setDraft] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>(INITIAL_MSGS);
  const [threadId, setThreadId] = useState<number | null>(null);
  const [sending, setSending] = useState(false);

  const loadLiveMessages = useCallback(async () => {
    if (!apiOnline) return;
    try {
      const threads = await tradeApi.fetchThreads();
      const match =
        threads.find((t: any) => String(t.order_number || '').toUpperCase() === orderNo.toUpperCase()) ||
        threads[0];
      if (match?.id) {
        setThreadId(Number(match.id));
        if (Array.isArray(match.messages) && match.messages.length > 0) {
          setMsgs(
            match.messages.map((m: any) => {
              const senderName = m.sender_name || 'Partner';
              const isMine = senderName.toLowerCase() === (userDisplayName || '').toLowerCase();
              const isOrigZh = /[\u4e00-\u9fff]/.test(m.body_original || '');
              return {
                id: String(m.id),
                mine: isMine,
                senderZh: isMine ? `${userDisplayName}（${getRoleLabel(role, 'zh')}）` : senderName,
                senderRu: isMine ? `${userDisplayName} (${getRoleLabel(role, 'ru')})` : senderName,
                zh: isOrigZh ? m.body_original : m.body_translated || m.body_original,
                ru: isOrigZh ? m.body_translated || m.body_original : m.body_original,
                time: (m.created_at || '').slice(11, 16) || '—',
              };
            })
          );
        }
      }
    } catch {
      // Keep fallback messages offline
    }
  }, [apiOnline, orderNo, userDisplayName, role]);

  useEffect(() => {
    loadLiveMessages();
  }, [loadLiveMessages]);

  const sendMsg = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;
    setDraft('');

    if (apiOnline && threadId) {
      setSending(true);
      try {
        const res = await tradeApi.sendMessage(
          threadId,
          clean,
          isZh ? 'zh-CN' : 'ru-RU',
          isZh ? 'ru-RU' : 'zh-CN'
        );
        const translated = res?.body_translated || `[${isZh ? 'RU' : 'ZH'}] ${clean}`;
        setMsgs((prev) => [
          ...prev,
          {
            id: String(res?.id || `m-${Date.now()}`),
            mine: true,
            senderZh: `${userDisplayName}（${getRoleLabel(role, 'zh')}）`,
            senderRu: `${userDisplayName} (${getRoleLabel(role, 'ru')})`,
            zh: isZh ? clean : translated,
            ru: isZh ? translated : clean,
            time: isZh ? '刚刚' : 'Сейчас',
          },
        ]);
      } catch {
        feedback.toast('error', isZh ? '消息发送失败' : 'Ошибка отправки', isZh ? '请检查网络连接' : 'Проверьте сеть');
      } finally {
        setSending(false);
      }
      return;
    }

    setMsgs((prev) => [
      ...prev,
      {
        id: `m-${Date.now()}`,
        mine: true,
        senderZh: `${userDisplayName}（${getRoleLabel(role, 'zh')}）`,
        senderRu: `${userDisplayName} (${getRoleLabel(role, 'ru')})`,
        zh: clean,
        ru: `[Автоперевод RU] ${clean}`,
        time: isZh ? '刚刚' : 'Сейчас',
      },
    ]);
  };

  const phrases = isZh
    ? ['已确认收到单证', '请补充 SMGS 运单', '已安排 CIPS 付款']
    : ['Документы получены', 'Нужен скан СМГС', 'Оплата CIPS отправлена'];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={`${isZh ? '双语会话' : 'Чат'} · ${orderNo}`} onBack={() => navigation.goBack()} />

      <Pressable style={styles.orderStrip} onPress={() => navigation.navigate('OrderDetail', { orderNo })}>
        <Text style={styles.orderStripText}>📦 {orderNo} · ¥ 82,300 · 🚂 {isZh ? '铁路 CIF' : 'Ж/Д CIF'}</Text>
        <Pressable onPress={() => setShowTrans((v) => !v)}>
          <Text style={styles.transToggle}>
            {isZh ? (showTrans ? '🌐 互译开' : '🌐 互译关') : showTrans ? '🌐 Перевод вкл.' : '🌐 Выкл.'}
          </Text>
        </Pressable>
      </Pressable>

      <ScrollView contentContainerStyle={styles.body}>
        {msgs.map((m) => (
          <View key={m.id} style={[styles.bubble, m.mine ? styles.bubbleMine : styles.bubbleOther]}>
            <Text style={[styles.sender, m.mine && { color: '#BFDBFE' }]}>
              {isZh ? m.senderZh : m.senderRu} · {m.time}
            </Text>
            <Text style={[styles.msgText, m.mine && { color: '#FFFFFF' }]}>{isZh ? m.zh : m.ru}</Text>
            {showTrans && (
              <View style={[styles.transBox, m.mine && { backgroundColor: '#1E40AF' }]}>
                <Text style={[styles.transText, m.mine && { color: '#DBEAFE' }]}>
                  {isZh ? `RU: ${m.ru}` : `ZH: ${m.zh}`}
                </Text>
              </View>
            )}
            {m.attachment && (
              <Pressable style={styles.attachBox} onPress={() => navigation.navigate('Documents')}>
                <Text style={styles.attachText}>{m.attachment} →</Text>
              </Pressable>
            )}
          </View>
        ))}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.phraseBar} contentContainerStyle={{ paddingHorizontal: 12, gap: 6, alignItems: 'center' }}>
        {phrases.map((ph) => (
          <Pressable key={ph} style={styles.phraseChip} onPress={() => sendMsg(ph)}>
            <Text style={styles.phraseText}>{ph}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder={isZh ? '输入中文或俄语消息（自动互译）…' : 'Сообщение на RU или ZH…'}
          placeholderTextColor={THEME.colors.textMuted}
        />
        <Pressable style={styles.sendBtn} onPress={() => sendMsg(draft)}>
          <Text style={styles.sendText}>➤</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  orderStrip: {
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderStripText: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.text },
  transToggle: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  body: { padding: 16, gap: 10 },
  bubble: { maxWidth: '86%', borderRadius: 14, padding: 12, gap: 5 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: THEME.colors.primary },
  sender: { fontSize: 10.5, fontWeight: '700', color: THEME.colors.primary },
  msgText: { fontSize: 13.5, color: THEME.colors.text, lineHeight: 19 },
  transBox: { backgroundColor: THEME.colors.background, borderRadius: 8, padding: 7 },
  transText: { fontSize: 11, color: THEME.colors.textSecondary },
  attachBox: { backgroundColor: THEME.colors.highlightBg, borderRadius: 8, padding: 8, marginTop: 2 },
  attachText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  phraseBar: { maxHeight: 44, backgroundColor: THEME.colors.background },
  phraseChip: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.highlightBorder, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  phraseText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.primary },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    backgroundColor: THEME.colors.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
  },
  input: { flex: 1, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 20, paddingHorizontal: 14, minHeight: 40, fontSize: 13 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
