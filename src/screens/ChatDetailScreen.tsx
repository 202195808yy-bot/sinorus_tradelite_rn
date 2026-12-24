import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { useApp } from '../context/AppContext';
import { TRANSPORT_META } from '../data/mockData';
import { getRoleLabel } from '../i18n/translations';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { UserRole } from '../types/models';
import { RBAC } from '../utils/rbac';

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
    attachment: '📄 商业发票电子单证 · 已防篡改验签',
  },
];

function getQuickPhrases(role: UserRole, isZh: boolean): string[] {
  switch (role) {
    case 'R2_SUPPLIER':
      return isZh
        ? ['货物已备齐，准备装运', '单证已上传，请核验', '预计明日发往口岸']
        : ['Товар готов к отгрузке', 'Документы загружены', 'Отправка завтра'];
    case 'R3_LOGISTICS':
      return isZh
        ? ['已提货发往满洲里口岸', '装箱单与运单已上传', '预计 48 小时抵达']
        : ['Груз в пути к границе', 'Накладная загружена', 'Прибытие через 48 ч.'];
    case 'R4_CUSTOMS':
      return isZh
        ? ['报关单证已核验通过', '请补传清晰印章扫描件', '口岸清关已放行']
        : ['Документы проверены', 'Нужен чёткий скан печати', 'Таможня пройдена'];
    case 'R5_FINANCE':
      return isZh
        ? ['银行水单已核验到账', '请补充 CIPS / SWIFT 流水号', '已确认尾款核销完毕']
        : ['Поступление средств подтверждено', 'Уточните номер CIPS / SWIFT', 'Окончательный расчёт закрыт'];
    default:
      return isZh
        ? ['已确认收到单证', '请尽快补充清关单证', '已安排 CIPS 跨境付款']
        : ['Документы получены', 'Просим загрузить документы', 'Оплата CIPS отправлена'];
  }
}

export const ChatDetailScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { lang, role, userDisplayName, orders, apiOnline } = useApp();
  const insets = useSafeAreaInsets();
  const isZh = lang === 'zh';
  const routeThreadId = route?.params?.threadId ? String(route.params.threadId) : null;
  const orderNo = route?.params?.orderNo || orders[0]?.number || 'TR-2026-0418';
  const order = useMemo(() => orders.find((o) => o.number === orderNo) || orders[0], [orders, orderNo]);
  const canCommercial = RBAC.canViewCommercial(role);

  const [showTrans, setShowTrans] = useState(true);
  const [draft, setDraft] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>(INITIAL_MSGS);
  const [threadId, setThreadId] = useState<number | null>(
    routeThreadId && !Number.isNaN(Number(routeThreadId)) ? Number(routeThreadId) : null
  );
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lastMsgCountRef = useRef<number>(0);

  const scrollToLatest = useCallback((animated = false) => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated });
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated }), 120);
    });
  }, []);

  const loadLiveMessages = useCallback(async (silent = false) => {
    if (!apiOnline) return;
    if (!silent) setRefreshing(true);
    try {
      const threads = await tradeApi.fetchThreads();
      const match =
        (routeThreadId ? threads.find((t: any) => String(t.id) === routeThreadId) : null) ||
        threads.find((t: any) => String(t.order_number || '').toUpperCase() === orderNo.toUpperCase()) ||
        threads[0];
      if (match?.id) {
        setThreadId(Number(match.id));
        if (Array.isArray(match.messages) && match.messages.length > 0) {
          setMsgs(
            match.messages.map((m: any) => {
              const senderName = m.sender_name || (isZh ? '协同方' : 'Партнёр');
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
    } finally {
      if (!silent) setRefreshing(false);
    }
  }, [apiOnline, routeThreadId, orderNo, userDisplayName, role, isZh]);

  useEffect(() => {
    if (msgs.length > lastMsgCountRef.current) {
      scrollToLatest(lastMsgCountRef.current > 0);
    }
    lastMsgCountRef.current = msgs.length;
  }, [msgs.length, scrollToLatest]);

  useEffect(() => {
    loadLiveMessages(false);
    if (!apiOnline) return;
    const poll = setInterval(() => loadLiveMessages(true), 6000);
    return () => clearInterval(poll);
  }, [loadLiveMessages, apiOnline]);

  if (!RBAC.canUseChat(role)) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <HeaderBar title={`${isZh ? '双语会话' : 'Чат'} · ${orderNo}`} onBack={() => navigation.goBack()} />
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
        setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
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
        ru: `[RU] ${clean}`,
        time: isZh ? '刚刚' : 'Сейчас',
      },
    ]);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const phrases = getQuickPhrases(role, isZh);
  const tm = order ? TRANSPORT_META[order.mode] : TRANSPORT_META.rail;
  const headerTitle = order
    ? isZh ? order.supplierZh : order.supplierRu
    : isZh ? '订单协同会话' : 'Чат по сделке';

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar
        title={headerTitle}
        onBack={() => navigation.goBack()}
        rightSlot={
          <Pressable
            style={[styles.transPill, showTrans && styles.transPillOn]}
            onPress={() => setShowTrans((v) => !v)}
          >
            <Text style={[styles.transToggle, showTrans && { color: THEME.colors.primary }]}>
              {isZh ? (showTrans ? '🌐 互译开' : '🌐 互译关') : showTrans ? '🌐 Вкл.' : '🌐 Выкл.'}
            </Text>
          </Pressable>
        }
      />

      {/* Full-width Order Context Strip (Zero title duplication, no truncation) */}
      <Pressable style={styles.orderStrip} onPress={() => navigation.navigate('OrderDetail', { orderNo })}>
        <Text style={styles.orderStripText} numberOfLines={1}>
          📦 {orderNo} · {tm.icon} {isZh ? tm.zh : tm.ru}
          {order?.incoterms ? ` · ${order.incoterms}` : ''}
          {order && canCommercial ? ` · ¥ ${order.amountCny.toLocaleString('en-US')}` : ''}
        </Text>
        <Text style={styles.orderStripArrow}>{isZh ? '详情 →' : 'Заказ →'}</Text>
      </Pressable>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.body}
          onLayout={() => scrollToLatest(false)}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadLiveMessages(false)} />}
        >
          {msgs.map((m) => {
            const body = isZh ? m.zh : m.ru;
            const isChase = body.includes('【单证催办】') || body.includes('[Напоминание]');
            return (
              <View
                key={m.id}
                style={[
                  styles.bubble,
                  m.mine ? styles.bubbleMine : styles.bubbleOther,
                  isChase && !m.mine && styles.bubbleChase,
                ]}
              >
                <Text style={[styles.sender, m.mine && { color: '#BFDBFE' }]}>
                  {isZh ? m.senderZh : m.senderRu} · {m.time}
                </Text>
                <Text style={[styles.msgText, m.mine && { color: '#FFFFFF' }]}>{body}</Text>
                {showTrans && (
                  <View style={[styles.transBox, m.mine && { backgroundColor: '#1E40AF' }]}>
                    <Text style={[styles.transText, m.mine && { color: '#DBEAFE' }]}>
                      {isZh ? `RU · ${m.ru}` : `ZH · ${m.zh}`}
                    </Text>
                  </View>
                )}
                {m.attachment && RBAC.canAccessDocuments(role) && (
                  <Pressable style={styles.attachBox} onPress={() => navigation.navigate('Documents')}>
                    <Text style={styles.attachText}>{m.attachment} →</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </ScrollView>

        {/* Role-Specific Quick Bilingual Phrases (fixed non-shrinking container) */}
        <View style={styles.phraseWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 14, gap: 8, alignItems: 'center' }}
          >
            {phrases.map((ph) => (
              <Pressable key={ph} style={styles.phraseChip} onPress={() => sendMsg(ph)} disabled={sending}>
                <Text style={styles.phraseText} numberOfLines={1}>{ph}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Composer Input Bar (respects Android/iOS bottom safe-area inset) */}
        <View style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder={isZh ? '输入中文或俄语消息（自动互译）…' : 'Сообщение на RU или ZH…'}
            placeholderTextColor={THEME.colors.textMuted}
            returnKeyType="send"
            onSubmitEditing={() => sendMsg(draft)}
          />
          <Pressable
            style={[styles.sendBtn, (!draft.trim() || sending) && { opacity: 0.55 }]}
            onPress={() => sendMsg(draft)}
            disabled={sending || !draft.trim()}
          >
            {sending ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.sendText}>➤</Text>}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  orderStrip: {
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  orderStripText: { flex: 1, fontSize: 12.5, fontWeight: '700', color: THEME.colors.text },
  orderStripArrow: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  transPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  transPillOn: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.highlightBorder },
  transToggle: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.textSecondary },
  body: { padding: 16, gap: 12, paddingBottom: 20 },
  bubble: { maxWidth: '86%', borderRadius: 15, padding: 12, gap: 6 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  bubbleChase: { borderColor: '#FDE68A', backgroundColor: '#FFFBEB' },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: THEME.colors.primary },
  sender: { fontSize: 10.5, fontWeight: '700', color: THEME.colors.primary },
  msgText: { fontSize: 14, color: THEME.colors.text, lineHeight: 20 },
  transBox: { backgroundColor: THEME.colors.background, borderRadius: 8, padding: 8 },
  transText: { fontSize: 11.5, color: THEME.colors.textSecondary, lineHeight: 16 },
  attachBox: { backgroundColor: THEME.colors.highlightBg, borderRadius: 8, padding: 8, marginTop: 2 },
  attachText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  phraseWrap: {
    height: 48,
    flexShrink: 0,
    justifyContent: 'center',
    backgroundColor: THEME.colors.background,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.divider,
  },
  phraseChip: {
    height: 32,
    justifyContent: 'center',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 999,
    paddingHorizontal: 12,
  },
  phraseText: { fontSize: 12, fontWeight: '600', color: THEME.colors.primary, includeFontPadding: false },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: THEME.colors.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
  },
  input: {
    flex: 1,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 21,
    paddingHorizontal: 14,
    minHeight: 42,
    fontSize: 13.5,
    color: THEME.colors.text,
  },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
