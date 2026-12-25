import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { MOCK_SHIPMENTS, TRANSPORT_META } from '../data/mockData';
import { localizeApiMessage } from '../i18n/translations';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

interface LiveTrackEvent {
  id: string;
  location: string;
  statusCode: string;
  time: string;
  source: string;
}

const STATUS_LABELS: Record<string, { zh: string; ru: string }> = {
  DEPARTED: { zh: '已装车/发车', ru: 'Отправлено' },
  IN_TRANSIT: { zh: '干线在途', ru: 'В пути' },
  BORDER_ARRIVED: { zh: '抵达边境口岸', ru: 'Прибыл на КПП' },
  CUSTOMS_CLEARED: { zh: '口岸清关放行', ru: 'Таможня пройдена' },
  DELIVERED: { zh: '目的仓已签收', ru: 'Доставлено на склад' },
};

export const TrackingScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { lang, role, shipments, apiOnline, isSyncing, refreshLiveData } = useApp();
  const isZh = lang === 'zh';

  const canDispatch = RBAC.canDispatchShipment(role);
  const canReportIncident = RBAC.canReportIncident(role);
  const canUpdateMilestones = role === 'R3_LOGISTICS' || role === 'R4_CUSTOMS' || role === 'R6_ADMIN';

  const [batchId, setBatchId] = useState(
    route?.params?.shipmentId ||
      shipments.find((s) => route?.params?.orderNo && s.orderNo === route.params.orderNo)?.id ||
      shipments[0]?.id ||
      MOCK_SHIPMENTS[0].id
  );
  const [liveEventsByShipment, setLiveEventsByShipment] = useState<Record<string, LiveTrackEvent[]>>({});
  const [loadingEvents, setLoadingEvents] = useState(false);

  // R3 / R4 / R6 milestone reporting state
  const [milestoneLoc, setMilestoneLoc] = useState('');
  const [milestoneCode, setMilestoneCode] = useState<'IN_TRANSIT' | 'BORDER_ARRIVED' | 'CUSTOMS_CLEARED' | 'DELIVERED'>('BORDER_ARRIVED');
  const [savingEvent, setSavingEvent] = useState(false);

  // R3 / R4 / R6 carrier API sync state
  const [provider, setProvider] = useState<'17track' | 'cdek' | 'sf' | 'rzd'>('17track');
  const [trackInput, setTrackInput] = useState('');
  const [syncingCarrier, setSyncingCarrier] = useState(false);

  // R2 / R3 / R6 edit tracking_no & vehicle_no modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editDocRef, setEditDocRef] = useState('');
  const [editVehicleNo, setEditVehicleNo] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const shp = shipments.find((s) => s.id === batchId) || shipments[0] || MOCK_SHIPMENTS[0];
  const tm = TRANSPORT_META[shp.mode];

  useEffect(() => {
    if (route?.params?.shipmentId) {
      setBatchId(String(route.params.shipmentId));
    } else if (route?.params?.orderNo) {
      const matched = shipments.find((s) => s.orderNo === route.params.orderNo);
      if (matched) setBatchId(matched.id);
    }
  }, [route?.params?.shipmentId, route?.params?.orderNo, shipments]);

  const localizeTrackLoc = (loc: string) => {
    const parts = loc.split(' / ');
    if (parts.length === 2) {
      return isZh ? parts[1].trim() : parts[0].trim();
    }
    if (!isZh) return loc;
    return loc
      .replace(/^Отгрузка партии\s*/i, '批次发运 ')
      .replace(/шт\.?/gi, '件');
  };

  useEffect(() => {
    setTrackInput(shp.docRef || '');
  }, [shp.id, shp.docRef]);

  const loadLiveShipments = useCallback(async () => {
    if (!apiOnline) return;
    setLoadingEvents(true);
    try {
      const rows = await tradeApi.fetchShipments();
      if (Array.isArray(rows)) {
        const map: Record<string, LiveTrackEvent[]> = {};
        rows.forEach((r: any) => {
          const evs = Array.isArray(r.events) ? r.events : [];
          map[String(r.id)] = evs
            .map((e: any, idx: number) => ({
              id: String(e.id ?? idx),
              location: String(e.location || 'Checkpoint'),
              statusCode: String(e.status_code || 'IN_TRANSIT').toUpperCase(),
              time: String(e.event_at || '').slice(5, 16).replace('T', ' ') || '—',
              source: String(e.source || 'mobile'),
            }))
            .reverse();
        });
        setLiveEventsByShipment(map);
      }
    } catch {
      // Keep fallback timeline offline
    } finally {
      setLoadingEvents(false);
    }
  }, [apiOnline]);

  useEffect(() => {
    loadLiveShipments();
  }, [loadLiveShipments]);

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

  const realEvents = liveEventsByShipment[shp.id] || [];
  const fallbackEvents: LiveTrackEvent[] = [
    { id: 'f1', location: isZh ? '哈尔滨国际集装箱中心站' : 'Ж/Д терминал Харбин', statusCode: 'DEPARTED', time: '11-12 08:40', source: 'system' },
    { id: 'f2', location: isZh ? '满洲里 / 后贝加尔斯克口岸' : 'МАПП Маньчжурия / Забайкальск', statusCode: 'CUSTOMS_CLEARED', time: '11-14 21:15', source: 'system' },
    { id: 'f3', location: isZh ? '西伯利亚铁路新西伯利亚段' : 'Транссиб (Новосибирск)', statusCode: 'IN_TRANSIT', time: '11-17 09:20', source: 'system' },
  ];
  const timeline = realEvents.length > 0 ? realEvents : fallbackEvents;
  const isDelivered = shp.progressPct >= 100 || timeline.some((e) => e.statusCode === 'DELIVERED');
  const borderPassed =
    isDelivered ||
    shp.progressPct >= 50 ||
    timeline.some((e) => e.statusCode === 'BORDER_ARRIVED' || e.statusCode === 'CUSTOMS_CLEARED');

  const quickLocations = isZh
    ? ['满洲里铁路口岸', '后贝加尔斯克换装站', '新西伯利亚干线枢纽', '弗拉基米尔保税仓']
    : ['КПП Маньчжурия', 'Забайкальск (перегруз)', 'Новосибирск (Транссиб)', 'Склад Владимир'];

  const handleAddMilestone = async () => {
    const loc = milestoneLoc.trim() || quickLocations[0];
    const numId = Number(shp.id);
    setSavingEvent(true);
    try {
      if (apiOnline && !Number.isNaN(numId)) {
        await tradeApi.addTrackingEvent(numId, { location: loc, status_code: milestoneCode });
        await loadLiveShipments();
        await refreshLiveData();
      } else {
        setLiveEventsByShipment((prev) => ({
          ...prev,
          [shp.id]: [
            {
              id: `local-${Date.now()}`,
              location: loc,
              statusCode: milestoneCode,
              time: new Date().toISOString().slice(5, 16).replace('T', ' '),
              source: 'mobile',
            },
            ...(prev[shp.id] || fallbackEvents),
          ],
        }));
      }
      setMilestoneLoc('');
      feedback.toast(
        'success',
        isZh ? '轨迹节点已上报' : 'Событие трекинга добавлено',
        `${loc} · ${isZh ? STATUS_LABELS[milestoneCode]?.zh : STATUS_LABELS[milestoneCode]?.ru}`
      );
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || '';
      feedback.toast('error', isZh ? '上报失败' : 'Ошибка сохранения', localizeApiMessage(String(msg), lang));
    } finally {
      setSavingEvent(false);
    }
  };

  const handleCarrierSync = async () => {
    const code = trackInput.trim();
    if (!code) {
      feedback.toast('warning', isZh ? '请输入运单号' : 'Введите трек-номер');
      return;
    }
    const numId = Number(shp.id);
    setSyncingCarrier(true);
    try {
      if (apiOnline && !Number.isNaN(numId)) {
        const res = await tradeApi.syncCarrierTracking(numId, provider, code);
        await loadLiveShipments();
        feedback.toast(
          res?.synced ? 'success' : 'info',
          res?.synced ? (isZh ? '轨迹已同步' : 'Трекинг синхронизирован') : isZh ? '运单号已绑定' : 'Трек-номер привязан',
          localizeApiMessage(String(res?.detail || `${provider.toUpperCase()} · ${code}`), lang)
        );
      } else {
        feedback.toast('info', isZh ? '离线模式：运单号已暂存' : 'Офлайн: трек сохранён', `${provider.toUpperCase()} · ${code}`);
      }
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || '';
      feedback.toast('error', isZh ? '同步失败' : 'Ошибка синхронизации', localizeApiMessage(String(msg), lang));
    } finally {
      setSyncingCarrier(false);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '多式联运跟踪' : 'Отслеживание груза'} onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isSyncing || loadingEvents}
            onRefresh={async () => {
              await refreshLiveData();
              await loadLiveShipments();
            }}
          />
        }
      >
        {/* Batch Selector Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {shipments.map((s) => {
            const m = TRANSPORT_META[s.mode];
            const act = s.id === shp.id;
            return (
              <Pressable key={s.id} style={[styles.chip, act && styles.chipActive]} onPress={() => setBatchId(s.id)}>
                <Text style={[styles.chipText, act && styles.chipTextActive]}>
                  {isZh
                    ? `第 ${s.batchIndex} 批 · ${m.icon} ${m.zh} (${s.progressPct}%)`
                    : `Партия ${s.batchIndex} · ${m.icon} ${m.ru} (${s.progressPct}%)`}
                </Text>
              </Pressable>
            );
          })}
          {canDispatch && (
            <Pressable
              style={[styles.chip, { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.highlightBorder }]}
              onPress={() => navigation.navigate('ShipmentDispatch')}
            >
              <Text style={[styles.chipText, { color: THEME.colors.primary }]}>{isZh ? '+ 新增批次' : '+ Партия'}</Text>
            </Pressable>
          )}
        </ScrollView>

        {/* Route & Corridor Summary Card */}
        <View style={styles.routeCard}>
          <View style={styles.rowBetween}>
            <Pressable onPress={() => navigation.navigate('OrderDetail', { orderNo: shp.orderNo })}>
              <Text style={styles.orderLink}>📦 {shp.orderNo} →</Text>
            </Pressable>
            <Pressable
              style={[styles.docRefPill, canDispatch && !isDelivered && styles.docRefPillEditable]}
              onPress={() => {
                if (!canDispatch || isDelivered) return;
                setEditDocRef(shp.docRef || '');
                setEditVehicleNo(shp.vehicleOrContainer || '');
                setShowEditModal(true);
              }}
            >
              <Text style={styles.docRefText} numberOfLines={1}>
                {shp.docRef}{canDispatch && !isDelivered ? ' ✎' : ''}
              </Text>
            </Pressable>
          </View>

          <View style={styles.rowBetween}>
            <StatusPill label={`${tm.icon} ${isZh ? tm.zh : tm.ru} · ${shp.vehicleOrContainer}`} variant="rail" />
            <Text style={styles.qtyText}>
              {isZh ? `承运：${shp.carrierZh}` : shp.carrierRu}
            </Text>
          </View>

          <View style={styles.corridor}>
            <View style={styles.node}>
              <View style={[styles.dot, { backgroundColor: THEME.colors.success }]} />
              <Text style={styles.city}>{isZh ? '始发发运' : 'Отгрузка'}</Text>
            </View>
            <View style={[styles.line, { backgroundColor: borderPassed ? THEME.colors.success : THEME.colors.border }]} />
            <View style={styles.node}>
              <View style={[styles.dot, { backgroundColor: borderPassed ? THEME.colors.success : THEME.colors.border }]} />
              <Text style={styles.city}>{isZh ? '中俄口岸' : 'КПП РФ/КНР'}</Text>
            </View>
            <View style={[styles.line, { backgroundColor: isDelivered ? THEME.colors.success : THEME.colors.border }]} />
            <View style={styles.node}>
              <View style={[styles.dot, { backgroundColor: isDelivered ? THEME.colors.success : THEME.colors.border }]} />
              <Text style={styles.city}>{isZh ? '目的仓签收' : 'Склад РФ'}</Text>
            </View>
          </View>

          <View style={styles.rowBetween}>
            <Text style={styles.eta}>
              {isDelivered
                ? isZh ? '✓ 已送达签收 · 100%' : '✓ Доставлено · 100%'
                : `ETA: ${shp.eta} · ${shp.progressPct}%`}
            </Text>
            {canReportIncident && (
              <Pressable onPress={() => navigation.navigate('Incidents', { orderNo: shp.orderNo })}>
                <Text style={styles.incLink}>{isZh ? '上报异常 →' : 'Инцидент →'}</Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* Live Tracking Timeline */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>
              {isZh ? `干线与口岸清关时间线 (${timeline.length})` : `История перемещений (${timeline.length})`}
            </Text>
            {loadingEvents && <ActivityIndicator size="small" color={THEME.colors.primary} />}
          </View>
          {timeline.map((ev, i) => {
            const label = STATUS_LABELS[ev.statusCode];
            const titleStr = label ? (isZh ? label.zh : label.ru) : ev.statusCode;
            const isTop = i === 0;
            return (
              <View key={ev.id} style={styles.evRow}>
                <View
                  style={[
                    styles.evDot,
                    { backgroundColor: ev.statusCode === 'DELIVERED' || !isTop ? THEME.colors.success : THEME.colors.rail },
                  ]}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.evTitle}>{titleStr} · {localizeTrackLoc(ev.location)}</Text>
                  <Text style={styles.evTime}>{ev.time}</Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* Next-step bar for R2 Supplier / R3 Logistics after dispatching */}
        {canDispatch && (
          <View style={styles.nextStepRow}>
            <Pressable
              style={styles.nextStepSecondary}
              onPress={() => navigation.navigate('ShipmentDispatch', { orderNo: shp.orderNo })}
            >
              <Text style={styles.nextStepSecondaryText}>
                {isZh ? '+ 继续录入下一批' : '+ Новая партия'}
              </Text>
            </Pressable>
            <Pressable
              style={styles.nextStepPrimary}
              onPress={() => navigation.navigate('OrderDetail', { orderNo: shp.orderNo })}
            >
              <Text style={styles.nextStepPrimaryText}>
                {isZh ? '返回订单推进阶段 →' : 'К этапам заказа →'}
              </Text>
            </Pressable>
          </View>
        )}

        {/* R3 / R4 / R6 Only: Report New Checkpoint Milestone (real /add_event/ API) */}
        {canUpdateMilestones && (
          <View style={[styles.card, { borderColor: THEME.colors.highlightBorder }]}>
            <Text style={styles.cardTitle}>
              📍 {isZh ? '上报口岸与轨迹节点 (R3 / R4)' : 'Отметить точку маршрута (R3 / R4)'}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {(['IN_TRANSIT', 'BORDER_ARRIVED', 'CUSTOMS_CLEARED', 'DELIVERED'] as const).map((st) => (
                <Pressable
                  key={st}
                  style={[styles.chip, milestoneCode === st && styles.chipActive]}
                  onPress={() => setMilestoneCode(st)}
                >
                  <Text style={[styles.chipText, milestoneCode === st && styles.chipTextActive]}>
                    {isZh ? STATUS_LABELS[st].zh : STATUS_LABELS[st].ru}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {quickLocations.map((loc) => (
                <Pressable key={loc} style={styles.locChip} onPress={() => setMilestoneLoc(loc)}>
                  <Text style={styles.locChipText}>+ {loc}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.syncRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={milestoneLoc}
                onChangeText={setMilestoneLoc}
                placeholder={isZh ? '输入口岸、车站或仓库名称…' : 'Введите КПП, станцию или склад…'}
                placeholderTextColor={THEME.colors.textMuted}
              />
              <Pressable style={[styles.syncBtn, savingEvent && { opacity: 0.6 }]} disabled={savingEvent} onPress={handleAddMilestone}>
                <Text style={styles.syncBtnText}>{savingEvent ? '…' : isZh ? '上报节点' : 'Сохранить'}</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* R3 / R4 / R6 Only: Third-party Carrier API Sync (real /sync_carrier/ API) */}
        {canUpdateMilestones && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              🔄 {isZh ? '第三方运单接口同步 (R3 / R4)' : 'Синхронизация API перевозчиков (R3 / R4)'}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {[
                { k: '17track', zh: '17TRACK', ru: '17TRACK' },
                { k: 'cdek', zh: 'CDEK 俄境', ru: 'СДЭК' },
                { k: 'sf', zh: '顺丰国际', ru: 'SF Express' },
                { k: 'rzd', zh: '俄铁/班列', ru: 'РЖД / ЖД' },
              ].map((p) => (
                <Pressable key={p.k} style={[styles.chip, provider === p.k && styles.chipActive]} onPress={() => setProvider(p.k as any)}>
                  <Text style={[styles.chipText, provider === p.k && styles.chipTextActive]}>{isZh ? p.zh : p.ru}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.syncRow}>
              <TextInput style={[styles.input, { flex: 1 }]} value={trackInput} onChangeText={setTrackInput} />
              <Pressable style={[styles.syncBtn, syncingCarrier && { opacity: 0.6 }]} disabled={syncingCarrier} onPress={handleCarrierSync}>
                <Text style={styles.syncBtnText}>{syncingCarrier ? '…' : isZh ? '接口同步' : 'Синхр.'}</Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>

      {/* Edit Waybill / Vehicle Modal (R2 / R3 / R6 before delivery) */}
      <Modal
        visible={showEditModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>
                ✎ {isZh ? '修改运单号与车柜信息' : 'Изменить накладную и транспорт'}
              </Text>
              <Pressable onPress={() => setShowEditModal(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </Pressable>
            </View>
            <Text style={styles.modalSub}>
              {shp.orderNo} · {shp.number}（{isZh ? '适用于口岸换装、换车或补录正式运单号' : 'Смена авто, перегруз на КПП или уточнение номера'}）
            </Text>

            <Text style={styles.modalLabel}>
              {isZh ? `关联运输单据号 (${tm.docCode}) *` : `Номер накладной (${tm.docCode}) *`}
            </Text>
            <TextInput
              style={styles.input}
              value={editDocRef}
              onChangeText={setEditDocRef}
              placeholder={`${tm.docCode}-2026-8841`}
              placeholderTextColor={THEME.colors.textSecondary}
              autoCapitalize="characters"
            />

            <Text style={styles.modalLabel}>{isZh ? tm.vehicleZh : tm.vehicleRu}</Text>
            <TextInput
              style={styles.input}
              value={editVehicleNo}
              onChangeText={setEditVehicleNo}
              placeholder={isZh ? '如 MSCU-482910-7 (40HQ)' : 'Напр. MSCU-482910-7'}
              placeholderTextColor={THEME.colors.textSecondary}
            />

            <View style={styles.modalActions}>
              <Pressable style={styles.modalCancelBtn} onPress={() => setShowEditModal(false)}>
                <Text style={styles.modalCancelText}>{isZh ? '取消' : 'Отмена'}</Text>
              </Pressable>
              <Pressable
                style={[styles.modalSaveBtn, savingEdit && { opacity: 0.6 }]}
                disabled={savingEdit}
                onPress={async () => {
                  const cleanRef = editDocRef.trim();
                  if (!cleanRef) {
                    feedback.toast('warning', isZh ? '运单号不能为空' : 'Введите номер накладной');
                    return;
                  }
                  setSavingEdit(true);
                  try {
                    const numId = Number(shp.id);
                    if (apiOnline && !Number.isNaN(numId)) {
                      await tradeApi.updateShipment(numId, {
                        tracking_no: cleanRef,
                        vehicle_no: editVehicleNo.trim() || shp.vehicleOrContainer,
                      });
                      await Promise.all([refreshLiveData(), loadLiveShipments()]);
                    }
                    setShowEditModal(false);
                    feedback.toast(
                      'success',
                      isZh ? '运单信息已更新' : 'Данные отгрузки обновлены',
                      `${shp.orderNo} · ${cleanRef}`
                    );
                  } catch (err: any) {
                    const msg = err?.response?.data?.detail || (isZh ? '修改失败，请检查权限或网络' : 'Ошибка обновления');
                    feedback.toast('error', isZh ? '更新失败' : 'Ошибка', localizeApiMessage(String(msg), lang));
                  } finally {
                    setSavingEdit(false);
                  }
                }}
              >
                {savingEdit ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSaveText}>{isZh ? '保存修改' : 'Сохранить'}</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
  locChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border },
  locChipText: { fontSize: 11, fontWeight: '600', color: THEME.colors.textSecondary },
  routeCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.highlightBorder, borderRadius: 14, padding: 14, gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  orderLink: { fontSize: 13, fontWeight: '800', color: THEME.colors.primary },
  docRefPill: {
    maxWidth: '56%',
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  docRefPillEditable: {
    backgroundColor: THEME.colors.highlightBg,
    borderColor: THEME.colors.highlightBorder,
  },
  docRefText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  qtyText: { fontSize: 11.5, color: THEME.colors.textSecondary, flexShrink: 1, textAlign: 'right' },
  corridor: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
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
  nextStepRow: { flexDirection: 'row', gap: 10 },
  nextStepSecondary: {
    flex: 1,
    minHeight: 42,
    borderRadius: 11,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  nextStepSecondaryText: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.primary },
  nextStepPrimary: {
    flex: 1.2,
    minHeight: 42,
    borderRadius: 11,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  nextStepPrimaryText: { fontSize: 12.5, fontWeight: '700', color: '#FFFFFF' },
  syncRow: { flexDirection: 'row', gap: 8 },
  input: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, paddingHorizontal: 10, minHeight: 40, fontSize: 12.5, color: THEME.colors.text },
  syncBtn: { backgroundColor: THEME.colors.primary, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center' },
  syncBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.48)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: THEME.colors.surface, borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: THEME.colors.border },
  modalTitle: { fontSize: 15, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  modalClose: { fontSize: 16, fontWeight: '700', color: THEME.colors.textSecondary, paddingHorizontal: 6 },
  modalSub: { fontSize: 11.5, color: THEME.colors.textSecondary, lineHeight: 16 },
  modalLabel: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  modalCancelBtn: { flex: 1, minHeight: 42, borderRadius: 10, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, alignItems: 'center', justifyContent: 'center' },
  modalCancelText: { fontSize: 13, fontWeight: '700', color: THEME.colors.textSecondary },
  modalSaveBtn: { flex: 1.4, minHeight: 42, borderRadius: 10, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  modalSaveText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
});
