import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { feedback } from '../components/FeedbackHost';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { localizeNotificationText } from '../i18n/translations';
import { storage } from '../services/storage';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

interface SysNotification {
  id: number;
  orderNo?: string;
  ntype: string;
  title: string;
  body: string;
  isRead: boolean;
  time: string;
}

export const MessagesScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const {
    lang,
    role,
    userDisplayName,
    threads: liveThreads,
    apiOnline,
    isSyncing,
    refreshLiveData,
    setUnreadMessagesCount,
  } = useApp();
  const isZh = lang === 'zh';
  const canChat = RBAC.canUseChat(role);

  const [mainTab, setMainTab] = useState<'chats' | 'notifs'>(canChat ? 'chats' : 'notifs');
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState<'all' | 'unread' | 'order' | 'incident' | 'rfq' | 'finance'>('all');
  const [readWatermarks, setReadWatermarks] = useState<Record<string, string>>({});
  const [notifs, setNotifs] = useState<SysNotification[]>([]);

  useEffect(() => {
    storage.loadReadThreads().then(setReadWatermarks);
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!apiOnline) return;
    try {
      const raw = await tradeApi.fetchNotifications();
      if (Array.isArray(raw)) {
        setNotifs(
          raw.map((n: any) => {
            const titleRaw = String(n.title || '');
            const bodyRaw = String(n.body || '');
            const orderMatch = `${titleRaw} ${bodyRaw}`.match(/(ORD-\d{4}-\d+|TR-\d{4}-\d+)/i);
            return {
              id: Number(n.id),
              orderNo: n.order_number ? String(n.order_number) : orderMatch?.[1],
              ntype: String(n.ntype || 'system'),
              title: localizeNotificationText(titleRaw, lang),
              body: localizeNotificationText(bodyRaw, lang),
              isRead: Boolean(n.is_read),
              time: String(n.created_at || '').slice(5, 16).replace('T', ' '),
            };
          })
        );
      }
    } catch {
      // Ignore offline
    }
  }, [apiOnline, lang]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const effectiveThreads = useMemo(
    () =>
      liveThreads.map((t) => {
        const key = t.lastMsgKey || t.time || t.lastMsgZh;
        const me = (userDisplayName || '').trim().toLowerCase();
        const isMe = (name?: string) => Boolean(name && me && name.trim().toLowerCase() === me);

        if (Array.isArray(t.recentMsgs) && t.recentMsgs.length > 0) {
          const watermark = readWatermarks[t.id];
          if (watermark === key) {
            return { ...t, unread: 0 };
          }
          const idx = watermark ? t.recentMsgs.findIndex((m) => m.key === watermark) : -1;
          const after = idx >= 0 ? t.recentMsgs.slice(idx + 1) : t.recentMsgs;
          // Count all messages after last-read watermark sent by counterparty (trailing streak if never opened)
          let count = 0;
          if (idx >= 0) {
            count = after.filter((m) => !isMe(m.senderName)).length;
          } else {
            // Never opened on this device: count trailing consecutive messages from counterparty
            for (let i = after.length - 1; i >= 0; i--) {
              if (isMe(after[i].senderName)) break;
              count += 1;
            }
          }
          return { ...t, unread: count };
        }

        const isAlreadyRead = readWatermarks[t.id] === key;
        return {
          ...t,
          unread: isMe(t.lastSenderName) || isAlreadyRead ? 0 : t.unread,
        };
      }),
    [liveThreads, readWatermarks, userDisplayName]
  );

  const orderCatCount = effectiveThreads.filter((t) => t.category === 'order').length;
  const incidentCatCount = effectiveThreads.filter((t) => t.category === 'incident').length;
  const financeCatCount = effectiveThreads.filter((t) => t.category === 'finance').length;

  const filteredThreads = useMemo(() => {
    const q = query.trim().toLowerCase();
    return effectiveThreads.filter((t) => {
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
  }, [effectiveThreads, query, cat]);

  const totalUnreadChats = effectiveThreads.reduce((s, t) => s + (t.unread || 0), 0);
  const totalUnreadNotifs = notifs.filter((n) => !n.isRead).length;

  useEffect(() => {
    setUnreadMessagesCount((canChat ? totalUnreadChats : 0) + totalUnreadNotifs);
  }, [canChat, totalUnreadChats, totalUnreadNotifs, setUnreadMessagesCount]);

  const handleMarkNotifRead = async (n: SysNotification) => {
    if (!n.isRead) {
      setNotifs((prev) => prev.map((it) => (it.id === n.id ? { ...it, isRead: true } : it)));
      if (apiOnline) {
        tradeApi.markNotificationRead(n.id).catch(() => {});
      }
    }
    const textAll = `${n.title} ${n.body}`.toLowerCase();
    const isChaseOrDoc =
      textAll.includes('催办') ||
      textAll.includes('单证') ||
      textAll.includes('запрос документов') ||
      textAll.includes('документ');
    if (isChaseOrDoc && RBAC.canAccessDocuments(role)) {
      navigation.navigate('Documents', { orderNo: n.orderNo, openChecklist: true });
      return;
    }
    if (n.ntype === 'new_message' && canChat) {
      const matchedThread = n.orderNo ? effectiveThreads.find((t) => t.orderNo === n.orderNo) : undefined;
      navigation.navigate('ChatDetail', {
        threadId: matchedThread?.id,
        orderNo: n.orderNo,
      });
      return;
    }
    if (n.ntype === 'incident') {
      navigation.navigate('Incidents', { orderNo: n.orderNo });
      return;
    }
    if (n.orderNo) {
      navigation.navigate('OrderDetail', { orderNo: n.orderNo });
    }
  };

  const handleMarkAllRead = () => {
    const unreadIds = notifs.filter((it) => !it.isRead).map((it) => it.id);
    setNotifs((prev) => prev.map((it) => ({ ...it, isRead: true })));
    if (apiOnline) {
      unreadIds.forEach((id) => tradeApi.markNotificationRead(id).catch(() => {}));
    }
    feedback.toast('success', isZh ? '全部通知已标为已读' : 'Все уведомления прочитаны');
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isSyncing}
            onRefresh={async () => {
              await refreshLiveData();
              await loadNotifications();
            }}
          />
        }
      >
        {/* 1. Airy Borderless Header */}
        <View style={styles.heroRow}>
          <Text style={styles.heroTitle}>{isZh ? '交易消息' : 'Сообщения'}</Text>
          <View style={styles.transPill}>
            <Text style={styles.transPillText}>🌐 {isZh ? '中俄互译' : 'RU↔ZH'}</Text>
          </View>
        </View>

        {/* 2. Clean 2-Tab Switch: Order Chats (UC-11) vs System Notifications (UC-12) */}
        <View style={styles.tabSwitch}>
          <Pressable
            style={[styles.segBtn, mainTab === 'chats' && styles.segBtnActive]}
            onPress={() => setMainTab('chats')}
          >
            <Text style={[styles.segText, mainTab === 'chats' && styles.segTextActive]}>
              💬 {isZh ? `订单会话 (${effectiveThreads.length})` : `Чаты (${effectiveThreads.length})`}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.segBtn, mainTab === 'notifs' && styles.segBtnActive]}
            onPress={() => setMainTab('notifs')}
          >
            <Text style={[styles.segText, mainTab === 'notifs' && styles.segTextActive]}>
              🔔 {isZh ? `系统通知 (${totalUnreadNotifs})` : `Уведомл. (${totalUnreadNotifs})`}
            </Text>
          </Pressable>
        </View>

        {mainTab === 'chats' ? (
          !canChat ? (
            <AccessDeniedCard
              ucCode="UC-11"
              role={role}
              lang={lang}
              allowedZh="买方 (R1)、供应商 (R2)、物流运营商 (R3)、报关代理 (R4)"
              allowedRu="Покупатель (R1), Поставщик (R2), Логист (R3), Таможня (R4)"
            />
          ) : (
            <>
              {/* Search Box */}
              <View style={styles.searchWrap}>
                <TextInput
                  style={styles.searchInput}
                  value={query}
                  onChangeText={setQuery}
                  placeholder={isZh ? '🔍 搜索订单号、联系人或消息内容…' : '🔍 Поиск по заказу, контакту, тексту…'}
                  placeholderTextColor={THEME.colors.textMuted}
                />
                {query.length > 0 && (
                  <Pressable style={styles.clearX} onPress={() => setQuery('')}>
                    <Text style={styles.clearXText}>✕</Text>
                  </Pressable>
                )}
              </View>

              {/* Dynamic Category Chips with live counts on all 5 chips */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {[
                  { k: 'all', zh: `全部 ${effectiveThreads.length}`, ru: `Все ${effectiveThreads.length}` },
                  { k: 'unread', zh: `未读 ${totalUnreadChats}`, ru: `Новые ${totalUnreadChats}` },
                  { k: 'order', zh: `订单 ${orderCatCount}`, ru: `Заказы ${orderCatCount}` },
                  { k: 'incident', zh: `异常 ${incidentCatCount}`, ru: `Риски ${incidentCatCount}` },
                  { k: 'finance', zh: `催办/单证 ${financeCatCount}`, ru: `Док./Сроки ${financeCatCount}` },
                ].map((c) => (
                  <Pressable key={c.k} style={[styles.chip, cat === c.k && styles.chipActive]} onPress={() => setCat(c.k as any)}>
                    <Text style={[styles.chipText, cat === c.k && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
                  </Pressable>
                ))}
              </ScrollView>

              {/* Thread Cards */}
              {filteredThreads.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>
                    {isZh ? '当前筛选条件下暂无协同会话' : 'Диалоги по фильтру не найдены'}
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {filteredThreads.map((th) => {
                    const partner = isZh ? th.partnerZh : th.partnerRu;
                    const initial = (partner || 'SR').trim().slice(0, isZh ? 1 : 2).toUpperCase();
                    return (
                      <Pressable
                        key={th.id}
                        style={[styles.chatCard, th.unread > 0 && { borderColor: THEME.colors.highlightBorder }]}
                        onPress={() => {
                          const key = th.lastMsgKey || th.time || th.lastMsgZh;
                          setReadWatermarks((prev) => {
                            const next = { ...prev, [th.id]: key };
                            storage.saveReadThreads(next).catch(() => {});
                            return next;
                          });
                          navigation.navigate('ChatDetail', { threadId: th.id, orderNo: th.orderNo });
                        }}
                      >
                        <View style={styles.avatarWrap}>
                          <View style={styles.avatar}>
                            <Text style={styles.avatarText}>{initial}</Text>
                          </View>
                          {th.unread > 0 && (
                            <View style={styles.unreadDot}>
                              <Text style={styles.unreadText}>{th.unread}</Text>
                            </View>
                          )}
                        </View>

                        <View style={{ flex: 1, gap: 4 }}>
                          <View style={styles.rowBetween}>
                            <Text style={styles.partner} numberOfLines={1}>{partner}</Text>
                            <Text style={styles.time}>{th.time}</Text>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                            <StatusPill label={th.orderNo} variant="primary" />
                            <Pressable
                              style={styles.jumpOrderPill}
                              onPress={(e) => {
                                e.stopPropagation?.();
                                if (th.category === 'finance' && RBAC.canAccessDocuments(role)) {
                                  navigation.navigate('Documents', { orderNo: th.orderNo, openChecklist: true });
                                } else {
                                  navigation.navigate('OrderDetail', { orderNo: th.orderNo });
                                }
                              }}
                            >
                              <Text style={styles.jumpOrderText}>
                                {th.category === 'finance' && RBAC.canAccessDocuments(role)
                                  ? isZh ? '去清关清单 →' : 'К док. →'
                                  : isZh ? '查看订单 →' : 'К заказу →'}
                              </Text>
                            </Pressable>
                          </View>
                          <Text style={styles.preview} numberOfLines={2}>
                            {isZh ? th.lastMsgZh : th.lastMsgRu}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          )
        ) : (
          /* System Notifications Tab (UC-12 — All R1-R6 roles) */
          <>
            {totalUnreadNotifs > 0 && (
              <View style={styles.rowBetween}>
                <Text style={styles.notifSub}>
                  {isZh ? `未读通知 ${totalUnreadNotifs} 条` : `Непрочитанных: ${totalUnreadNotifs}`}
                </Text>
                <Pressable onPress={handleMarkAllRead}>
                  <Text style={styles.markAllLink}>{isZh ? '全部标为已读' : 'Прочитать все'}</Text>
                </Pressable>
              </View>
            )}

            {notifs.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  {isZh ? '暂无新的系统通知，下拉可刷新最新推送' : 'Новых уведомлений пока нет. Потяните вниз для обновления.'}
                </Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {notifs.map((n) => (
                  <Pressable
                    key={n.id}
                    style={[styles.notifCard, !n.isRead && { borderColor: THEME.colors.highlightBorder, backgroundColor: '#F8FAFF' }]}
                    onPress={() => handleMarkNotifRead(n)}
                  >
                    <View style={styles.rowBetween}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                        {!n.isRead && <View style={styles.blueDot} />}
                        <Text style={styles.partner} numberOfLines={1}>{n.title}</Text>
                      </View>
                      <Text style={styles.time}>{n.time}</Text>
                    </View>
                    <Text style={styles.preview} numberOfLines={3}>{n.body}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32, gap: 14 },

  heroRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroTitle: { fontSize: 21, fontWeight: '800', color: THEME.colors.text, letterSpacing: -0.3 },
  transPill: {
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  transPillText: { fontSize: 11.5, fontWeight: '800', color: THEME.colors.primary },

  tabSwitch: {
    flexDirection: 'row',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    padding: 3,
    gap: 4,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segBtnActive: { backgroundColor: THEME.colors.primary },
  segText: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.textSecondary },
  segTextActive: { color: '#FFFFFF' },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 12,
  },
  searchInput: { flex: 1, paddingHorizontal: 12, minHeight: 44, fontSize: 13.5, color: THEME.colors.text },
  clearX: { paddingHorizontal: 10, minHeight: 44, justifyContent: 'center' },
  clearXText: { fontSize: 13, fontWeight: '700', color: THEME.colors.textSecondary },

  chipRow: { gap: 7 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },

  chatCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 15,
    padding: 14,
  },
  avatarWrap: { position: 'relative', alignSelf: 'flex-start' },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 15, fontWeight: '800', color: THEME.colors.primary },
  unreadDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: THEME.colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  unreadText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },

  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  partner: { fontSize: 14.5, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  time: { fontSize: 11.5, color: THEME.colors.textMuted },
  preview: { fontSize: 12.5, color: THEME.colors.textSecondary, lineHeight: 18 },
  jumpOrderPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
  },
  jumpOrderText: { fontSize: 11, fontWeight: '700', color: THEME.colors.primary },

  emptyCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: { fontSize: 13, color: THEME.colors.textSecondary, textAlign: 'center' },

  notifSub: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  markAllLink: { fontSize: 12.5, fontWeight: '800', color: THEME.colors.primary },
  notifCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  blueDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: THEME.colors.primary },
});
