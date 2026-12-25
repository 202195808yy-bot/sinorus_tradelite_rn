import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Image,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { storage } from '../services/storage';
import { THEME } from '../theme/theme';
import { IncidentItem } from '../types/models';
import { RBAC } from '../utils/rbac';

function makeUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export const IncidentsScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const {
    lang,
    role,
    orders,
    incidents,
    serverUrl,
    apiOnline,
    isSyncing,
    refreshLiveData,
    reportIncident,
    updateIncidentStatus,
    addSyncOp,
  } = useApp();
  const isZh = lang === 'zh';
  const [activeTab, setActiveTab] = useState<'list' | 'report'>('list');
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderNo, setSelectedOrderNo] = useState<string>(
    route?.params?.orderNo || orders[0]?.number || 'TR-2026-0418'
  );

  useEffect(() => {
    const paramNo = route?.params?.orderNo;
    if (paramNo) {
      setSelectedOrderNo(paramNo);
    } else if (orders.length > 0 && !orders.some((o) => o.number === selectedOrderNo)) {
      setSelectedOrderNo(orders[0].number);
    }
  }, [route?.params?.orderNo, orders, selectedOrderNo]);
  const [incType, setIncType] = useState<IncidentItem['type']>('customs_hold');
  const [desc, setDesc] = useState('');
  const [evidencePhoto, setEvidencePhoto] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resolvingItem, setResolvingItem] = useState<IncidentItem | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ uri: string; title: string } | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [localPhotoMap, setLocalPhotoMap] = useState<Record<string, string>>({});

  useEffect(() => {
    storage.loadIncidentPhotos().then(setLocalPhotoMap);
  }, [incidents.length]);

  const canHandleIncident = role !== 'R5_FINANCE';
  const canReportIncident = RBAC.canReportIncident(role);
  const canResolveIncident = RBAC.canResolveIncident(role);
  const resolvePresets = isZh
    ? ['单证已补齐并核验通过，口岸已放行', '物流商已更新口岸节点与最新 ETA', '双方已确认补发/折让处理方案']
    : ['Документы проверены, груз выпущен таможней', 'Обновлён статус КПП и новый ETA', 'Согласована доотгрузка / корректировка'];

  const handleStartProgress = async (it: IncidentItem) => {
    setUpdatingId(it.id);
    try {
      await updateIncidentStatus(it.id, 'in_progress');
      feedback.toast(
        'info',
        isZh ? '已接单进入协商处理' : 'Инцидент принят в работу',
        isZh ? `${it.orderNo} 状态已更新为「协商中」` : `${it.orderNo}: статус «В работе»`
      );
    } catch (e: any) {
      feedback.toast('error', isZh ? '状态更新失败' : 'Ошибка обновления', String(e || ''));
    } finally {
      setUpdatingId(null);
    }
  };

  const handleConfirmResolve = async () => {
    if (!resolvingItem) return;
    const note = resolutionNote.trim() || resolvePresets[0];
    setUpdatingId(resolvingItem.id);
    try {
      await updateIncidentStatus(resolvingItem.id, 'resolved', note);
      feedback.toast(
        'success',
        isZh ? '异常已闭环解决' : 'Инцидент закрыт',
        `${resolvingItem.orderNo} · ${note}`
      );
      setResolvingItem(null);
      setResolutionNote('');
    } catch (e: any) {
      feedback.toast('error', isZh ? '结案失败' : 'Ошибка закрытия', String(e || ''));
    } finally {
      setUpdatingId(null);
    }
  };

  const items = incidents.filter((i) => {
    const stOk =
      filter === 'all'
        ? true
        : filter === 'resolved'
        ? i.status === 'resolved'
        : i.status !== 'resolved';
    const q = searchQuery.trim().toLowerCase();
    const qOk =
      !q ||
      i.orderNo.toLowerCase().includes(q) ||
      i.titleZh.toLowerCase().includes(q) ||
      i.titleRu.toLowerCase().includes(q) ||
      i.descZh.toLowerCase().includes(q) ||
      i.descRu.toLowerCase().includes(q);
    return stOk && qOk;
  });
  const openCount = incidents.filter((i) => i.status !== 'resolved').length;
  const resolvedCount = incidents.filter((i) => i.status === 'resolved').length;

  const types: { key: IncidentItem['type']; zh: string; ru: string }[] = [
    { key: 'customs_hold', zh: '海关滞留', ru: 'Таможня' },
    { key: 'delay', zh: '运输延误', ru: 'Задержка' },
    { key: 'damage', zh: '货损破损', ru: 'Повреждение' },
    { key: 'documents', zh: '单证异常', ru: 'Документы' },
  ];

  const quickTemplates = isZh
    ? ['口岸抽检滞留，需补充装箱单与发票', '口岸排队通关延误约 48 小时', '3 号托盘外箱受潮破损，已现场拍照']
    : ['Задержка на таможне, нужны инвойс и упак. лист', 'Очередь на КПП, задержка ~48 ч', 'Повреждена упаковка паллеты №3, фото приложено'];

  const pickPhoto = async (fromCamera: boolean) => {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      feedback.toast(
        'warning',
        isZh ? '需要相机/相册权限' : 'Требуется разрешение',
        isZh ? '请在系统设置中授权以拍摄现场留证照片' : 'Разрешите доступ для фотофиксации'
      );
      return;
    }
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.75 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });
    if (!res.canceled && res.assets?.[0]?.uri) {
      setEvidencePhoto(res.assets[0].uri);
    }
  };

  const handleReport = async () => {
    const clean = desc.trim() || (isZh ? '口岸查验异常待处理' : 'Инцидент на КПП');
    const matchedOrder = orders.find((o) => o.number === selectedOrderNo) || orders[0];
    const targetOrderNo = matchedOrder?.number || selectedOrderNo;
    const parsedOrderId = matchedOrder ? Number(matchedOrder.id) : undefined;
    const validOrderId = parsedOrderId && !Number.isNaN(parsedOrderId) ? parsedOrderId : undefined;
    // Django models.URLField requires an http(s):// scheme; local:// triggers HTTP 400
    const cleanBase = (serverUrl || 'https://sinorus-tradelite.local').replace(/\/+$/, '');
    const photoRef = evidencePhoto ? `${cleanBase}/media/evidence/inc_${Date.now()}.jpg` : undefined;

    setSubmitting(true);
    try {
      const res = await reportIncident(
        targetOrderNo,
        incType,
        clean,
        validOrderId,
        photoRef,
        evidencePhoto || undefined
      );

      if (res.mode === 'offline' || !apiOnline) {
        addSyncOp({
          id: makeUuidV4(),
          op: 'INSERT · incidents',
          orderNo: targetOrderNo,
          time: isZh ? '刚刚' : 'Сейчас',
          status: 'pending',
          titleZh: `离线异常上报${evidencePhoto ? '（含现场照）' : ''}：${clean.slice(0, 18)}`,
          titleRu: `Офлайн-инцидент${evidencePhoto ? ' (с фото)' : ''}: ${clean.slice(0, 18)}`,
        });
        feedback.toast(
          'warning',
          isZh ? '异常已写入本地缓冲队列' : 'Инцидент сохранён в офлайн-буфер',
          isZh ? '已生成 UUID v4 幂等记录，联网后自动同步' : 'UUID v4 создан, синхронизация при подключении'
        );
      } else {
        feedback.toast(
          'success',
          isZh ? '异常已上报并通知责任方' : 'Инцидент зарегистрирован',
          `${targetOrderNo}${evidencePhoto ? (isZh ? ' · 已附现场照片' : ' · с фото') : ''}`
        );
      }
      setDesc('');
      setEvidencePhoto(null);
      setActiveTab('list');
    } catch (err: any) {
      feedback.toast(
        'error',
        isZh ? '异常上报失败' : 'Ошибка отправки инцидента',
        String(err || (isZh ? '请检查网络或订单权限' : 'Проверьте сеть и права'))
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '异常与现场留证' : 'Инциденты и фотофиксация'} onBack={() => navigation.goBack()} />

      {/* Clean 2-Tab Bar (R2/R3/R4/R6 can report on-site incidents; R1 Buyer reviews & coordinates per Package 2 UML) */}
      {canReportIncident && (
        <View style={styles.tabBar}>
          <Pressable
            style={[styles.tabItem, activeTab === 'list' && styles.tabItemActive]}
            onPress={() => setActiveTab('list')}
          >
            <Text style={[styles.tabText, activeTab === 'list' && styles.tabTextActive]}>
              {isZh ? `异常记录 (${incidents.length})` : `Инциденты (${incidents.length})`}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tabItem, activeTab === 'report' && styles.tabItemActive]}
            onPress={() => setActiveTab('report')}
          >
            <Text style={[styles.tabText, activeTab === 'report' && styles.tabTextActive]}>
              📷 {isZh ? '登记上报' : 'Сообщить'}
            </Text>
          </Pressable>
        </View>
      )}

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}
      >
      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        {activeTab === 'list' || !canReportIncident ? (
          <>
            <View style={styles.searchWrap}>
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={isZh ? '🔍 搜索订单号、异常类型或描述…' : '🔍 Поиск по заказу или описанию…'}
                placeholderTextColor={THEME.colors.textMuted}
              />
              {searchQuery.length > 0 && (
                <Pressable style={styles.clearX} onPress={() => setSearchQuery('')}>
                  <Text style={styles.clearXText}>✕</Text>
                </Pressable>
              )}
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {[
                { k: 'all', zh: `全部 (${incidents.length})`, ru: `Все (${incidents.length})` },
                { k: 'open', zh: `待处理 (${openCount})`, ru: `Открыто (${openCount})` },
                { k: 'resolved', zh: `已解决 (${resolvedCount})`, ru: `Решено (${resolvedCount})` },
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

            {items.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTxt}>
                  {isZh ? '当前筛选下暂无异常记录' : 'Нет инцидентов по фильтру'}
                </Text>
              </View>
            ) : (
              items.map((it) => (
                <View key={it.id} style={styles.incCard}>
                  <View style={styles.rowBetween}>
                    <StatusPill
                      label={
                        it.status === 'resolved'
                          ? isZh ? '已解决' : 'Решено'
                          : isZh ? '待处理' : 'Открыт'
                      }
                      variant={it.status === 'resolved' ? 'success' : 'error'}
                    />
                    {RBAC.canUseChat(role) && (
                      <Pressable onPress={() => navigation.navigate('ChatDetail', { orderNo: it.orderNo })}>
                        <Text style={styles.chatLink}>{isZh ? '去沟通 →' : 'В чат →'}</Text>
                      </Pressable>
                    )}
                  </View>
                  <Text style={styles.incTitle}>{it.orderNo} · {isZh ? it.titleZh : it.titleRu}</Text>
                  <Text style={styles.incDesc}>{isZh ? it.descZh : it.descRu}</Text>
                  <Text style={styles.incMeta}>
                    {isZh
                      ? `上报：${it.reporterZh} · ${it.time} · 📷 ${it.photosCount} 张留证`
                      : `Автор: ${it.reporterRu} · ${it.time} · 📷 ${it.photosCount} фото`}
                  </Text>

                  {/* Clickable Evidence Photo Thumbnail Preview (prefers persisted local file URI, falls back to server URL) */}
                  {Boolean(localPhotoMap[it.id] || it.photoUrl) && (
                    <Pressable
                      style={styles.evidenceRow}
                      onPress={() => {
                        setPreviewFailed(false);
                        setPreviewPhoto({
                          uri: localPhotoMap[it.id] || it.photoUrl!,
                          title: `${it.orderNo} · ${isZh ? it.titleZh : it.titleRu}`,
                        });
                      }}
                    >
                      <Image
                        source={{ uri: localPhotoMap[it.id] || it.photoUrl }}
                        style={styles.evidenceThumb}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.evidenceTitle}>
                          📷 {isZh ? '现场留证照片（点击查看大图）' : 'Фотофиксация (нажмите для просмотра)'}
                        </Text>
                        <Text style={styles.evidenceSub} numberOfLines={1}>
                          {it.orderNo} · {it.time}
                        </Text>
                      </View>
                      <Text style={styles.chatLink}>{isZh ? '查看 →' : 'Откр. →'}</Text>
                    </Pressable>
                  )}

                  {/* Clean 2-state Action Bar: contextual remediation shortcut + Mark Resolved */}
                  {canHandleIncident && it.status !== 'resolved' && (
                    <View style={styles.actionBar}>
                      {(it.type === 'documents' || it.type === 'customs_hold') && RBAC.canAccessDocuments(role) && (
                        <Pressable
                          style={styles.remedyBtn}
                          onPress={() => navigation.navigate('Documents', { orderNo: it.orderNo, openChecklist: true })}
                        >
                          <Text style={styles.remedyBtnText}>
                            ▤{' '}
                            {role === 'R1_BUYER'
                              ? isZh ? '查单证/催办' : 'Проверить док.'
                              : role === 'R4_CUSTOMS'
                              ? isZh ? '核验单证' : 'Проверить'
                              : isZh ? '去补单证' : 'Загрузить док.'}
                          </Text>
                        </Pressable>
                      )}
                      {it.type === 'delay' && RBAC.canTrackLogistics(role) && (
                        <Pressable
                          style={styles.remedyBtn}
                          onPress={() => navigation.navigate('Tracking')}
                        >
                          <Text style={styles.remedyBtnText}>
                            🧭 {isZh ? '看轨迹' : 'Трекинг'}
                          </Text>
                        </Pressable>
                      )}
                      {canResolveIncident ? (
                        <Pressable
                          style={styles.resolveBtn}
                          disabled={updatingId === it.id}
                          onPress={() => {
                            setResolvingItem(it);
                            setResolutionNote('');
                          }}
                        >
                          <Text style={styles.resolveBtnText}>
                            ✓ {isZh ? '标记已解决' : 'Решено'}
                          </Text>
                        </Pressable>
                      ) : (
                        <View style={styles.waitBuyerPill}>
                          <Text style={styles.waitBuyerText}>
                            ⏳ {isZh ? '待买方 (R1) 确认结案' : 'Ждёт закрытия R1'}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}
                </View>
              ))
            )}
          </>
        ) : (
          /* Dedicated Incident Report Tab: Order -> Type -> Description + Quick Templates -> Photo -> Submit */
          <View style={styles.formCard}>
            <Text style={styles.fieldLabel}>{isZh ? '1. 选择关联订单 *' : '1. Связанный заказ *'}</Text>
            {orders.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {orders.slice(0, 8).map((o) => {
                  const act = selectedOrderNo === o.number;
                  return (
                    <Pressable
                      key={o.id}
                      style={[styles.orderChip, act && styles.orderChipActive]}
                      onPress={() => setSelectedOrderNo(o.number)}
                    >
                      <Text style={[styles.orderChipText, act && { color: THEME.colors.primary, fontWeight: '800' }]}>
                        {o.number}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            <Text style={styles.fieldLabel}>{isZh ? '2. 异常类型 *' : '2. Тип инцидента *'}</Text>
            <View style={styles.typeRow}>
              {types.map((tp) => (
                <Pressable key={tp.key} style={[styles.typeChip, incType === tp.key && styles.typeChipActive]} onPress={() => setIncType(tp.key)}>
                  <Text style={[styles.typeText, incType === tp.key && { color: '#FFF' }]}>{isZh ? tp.zh : tp.ru}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.fieldLabel}>{isZh ? '3. 异常情况说明（自动中俄互译）' : '3. Описание события (автоперевод)'}</Text>
            <TextInput
              style={styles.textArea}
              multiline
              value={desc}
              onChangeText={setDesc}
              placeholder={isZh ? '输入现场情况、口岸名称或所需单证…' : 'Опишите ситуацию, КПП или нужные документы…'}
              placeholderTextColor={THEME.colors.textSecondary}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {quickTemplates.map((tpl) => (
                <Pressable key={tpl} style={styles.tplChip} onPress={() => setDesc(tpl)}>
                  <Text style={styles.tplText} numberOfLines={1}>+ {tpl}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <Text style={styles.fieldLabel}>{isZh ? '4. 现场拍照留证（可选）' : '4. Фотофиксация (опц.)'}</Text>
            {evidencePhoto ? (
              <View style={styles.photoPreviewRow}>
                <Image source={{ uri: evidencePhoto }} style={styles.photoThumb} />
                <Text style={styles.photoOk}>{isZh ? '已附加 1 张现场留证照片' : 'Прикреплено 1 фото'}</Text>
                <Pressable onPress={() => setEvidencePhoto(null)}>
                  <Text style={{ color: THEME.colors.error, fontWeight: '800', fontSize: 12.5 }}>{isZh ? '移除' : 'Удал.'}</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.photoBtns}>
                <Pressable style={styles.photoBtn} onPress={() => pickPhoto(true)}>
                  <Text style={styles.photoBtnText}>📷 {isZh ? '现场拍照留证' : 'Сделать фото'}</Text>
                </Pressable>
                <Pressable style={styles.photoBtn} onPress={() => pickPhoto(false)}>
                  <Text style={styles.photoBtnText}>🖼 {isZh ? '相册选图' : 'Из галереи'}</Text>
                </Pressable>
              </View>
            )}

            <Pressable style={[styles.submitBtn, submitting && { opacity: 0.6 }]} disabled={submitting} onPress={handleReport}>
              <Text style={styles.submitText}>
                {submitting
                  ? isZh ? '正在提交…' : 'Отправка…'
                  : isZh ? '提交异常并推送责任方 →' : 'Зафиксировать инцидент →'}
              </Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
      </KeyboardAvoidingView>

      {/* Branded MD3 Resolution Conclusion Modal */}
      <Modal
        visible={Boolean(resolvingItem)}
        transparent
        animationType="fade"
        onRequestClose={() => setResolvingItem(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              ✓ {isZh ? '填写处理结论并结案' : 'Закрыть инцидент с решением'}
            </Text>
            <Text style={styles.modalSub}>
              {resolvingItem ? `${resolvingItem.orderNo} · ${isZh ? resolvingItem.titleZh : resolvingItem.titleRu}` : ''}
            </Text>

            <View style={{ gap: 6 }}>
              {resolvePresets.map((preset) => (
                <Pressable
                  key={preset}
                  style={[styles.presetBtn, resolutionNote === preset && styles.presetBtnActive]}
                  onPress={() => setResolutionNote(preset)}
                >
                  <Text style={[styles.presetTxt, resolutionNote === preset && { color: THEME.colors.primary, fontWeight: '700' }]}>
                    {preset}
                  </Text>
                </Pressable>
              ))}
            </View>

            <TextInput
              style={styles.textArea}
              multiline
              value={resolutionNote}
              onChangeText={setResolutionNote}
              placeholder={isZh ? '或输入自定义结案说明（将写入审计日志）…' : 'Или введите свой комментарий для аудита…'}
              placeholderTextColor={THEME.colors.textSecondary}
            />

            <View style={styles.modalActions}>
              <Pressable style={styles.modalCancel} onPress={() => setResolvingItem(null)}>
                <Text style={styles.modalCancelTxt}>{isZh ? '取消' : 'Отмена'}</Text>
              </Pressable>
              <Pressable style={styles.modalConfirm} onPress={handleConfirmResolve}>
                <Text style={styles.modalConfirmTxt}>{isZh ? '确认已解决' : 'Подтвердить'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      {/* Full-Screen Evidence Photo Preview Modal */}
      <Modal
        visible={Boolean(previewPhoto)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewPhoto(null)}
      >
        <View style={styles.photoModalBg}>
          <View style={styles.photoModalHeader}>
            <Text style={styles.photoModalTitle} numberOfLines={1}>
              {previewPhoto?.title || ''}
            </Text>
            <Pressable style={styles.photoModalClose} onPress={() => setPreviewPhoto(null)}>
              <Text style={styles.photoModalCloseTxt}>{isZh ? '关闭 ✕' : 'Закрыть ✕'}</Text>
            </Pressable>
          </View>
          {previewPhoto && !previewFailed ? (
            <Image
              source={{ uri: previewPhoto.uri }}
              style={styles.photoModalImg}
              resizeMode="contain"
              onError={() => setPreviewFailed(true)}
            />
          ) : (
            <View style={styles.photoErrBox}>
              <Text style={styles.photoErrIcon}>🖼</Text>
              <Text style={styles.photoErrTitle}>
                {isZh ? '该历史演示照片未上传至云端媒体库' : 'Демо-фото отсутствует на сервере'}
              </Text>
              <Text style={styles.photoErrSub}>
                {isZh ? '请通过「📷 登记上报」新拍/选图上报，即可随时高清预览' : 'Загрузите новое фото через вкладку «Сообщить»'}
              </Text>
            </View>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
  },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 2.5, borderBottomColor: 'transparent' },
  tabItemActive: { borderBottomColor: THEME.colors.error },
  tabText: { fontSize: 13.5, fontWeight: '700', color: THEME.colors.textSecondary },
  tabTextActive: { color: THEME.colors.error },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  searchWrap: { position: 'relative' },
  searchInput: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    paddingLeft: 12,
    paddingRight: 34,
    minHeight: 40,
    fontSize: 13,
    color: THEME.colors.text,
  },
  clearX: { position: 'absolute', right: 10, top: 10 },
  clearXText: { fontSize: 14, color: THEME.colors.textMuted, fontWeight: '700' },
  chipRow: { gap: 8 },
  fieldLabel: { fontSize: 12.5, fontWeight: '800', color: THEME.colors.text, marginTop: 2 },
  tplChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    maxWidth: 230,
  },
  tplText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.textSecondary },
  emptyBox: { paddingVertical: 36, alignItems: 'center' },
  emptyTxt: { fontSize: 13, color: THEME.colors.textSecondary },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.error, borderColor: THEME.colors.error },
  chipText: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  orderChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border },
  orderChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  orderChipText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.textSecondary },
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
  photoBtns: { flexDirection: 'row', gap: 8 },
  photoBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBtnText: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.primary },
  photoPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.background,
    borderRadius: 10,
    padding: 8,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  photoThumb: { width: 44, height: 44, borderRadius: 8 },
  photoOk: { flex: 1, fontSize: 12, fontWeight: '700', color: THEME.colors.success },
  submitBtn: { minHeight: 46, borderRadius: 12, backgroundColor: THEME.colors.error, alignItems: 'center', justifyContent: 'center' },
  submitText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },

  actionBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.divider,
  },
  progressBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: THEME.colors.warningBg,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  progressBtnText: { fontSize: 12, fontWeight: '700', color: THEME.colors.warning },
  remedyBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
  },
  remedyBtnText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  resolveBtn: {
    marginLeft: 'auto',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: THEME.colors.successBg,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  resolveBtnText: { fontSize: 12, fontWeight: '800', color: THEME.colors.success },
  waitBuyerPill: {
    marginLeft: 'auto',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  waitBuyerText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.textSecondary },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: THEME.colors.surface,
    borderRadius: 18,
    padding: 18,
    gap: 12,
  },
  modalTitle: { fontSize: 16, fontWeight: '800', color: THEME.colors.text },
  modalSub: { fontSize: 12.5, fontWeight: '600', color: THEME.colors.textSecondary },
  presetBtn: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  presetBtnActive: {
    backgroundColor: THEME.colors.highlightBg,
    borderColor: THEME.colors.primary,
  },
  presetTxt: { fontSize: 12, color: THEME.colors.text },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  modalCancel: {
    flex: 1,
    minHeight: 44,
    borderRadius: 11,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelTxt: { fontSize: 13.5, fontWeight: '700', color: THEME.colors.textSecondary },
  modalConfirm: {
    flex: 1,
    minHeight: 44,
    borderRadius: 11,
    backgroundColor: THEME.colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmTxt: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },

  evidenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 10,
    padding: 8,
    marginTop: 2,
  },
  evidenceThumb: { width: 46, height: 46, borderRadius: 8, backgroundColor: THEME.colors.border },
  evidenceTitle: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  evidenceSub: { fontSize: 11, color: THEME.colors.textSecondary, marginTop: 2 },
  photoModalBg: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    justifyContent: 'center',
    padding: 18,
    gap: 14,
  },
  photoModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  photoModalTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '700', flex: 1 },
  photoModalClose: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  photoModalCloseTxt: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  photoModalImg: { width: '100%', height: '72%', borderRadius: 12 },
  photoErrBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    gap: 8,
  },
  photoErrIcon: { fontSize: 36 },
  photoErrTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '700', textAlign: 'center' },
  photoErrSub: { color: '#CBD5E1', fontSize: 12.5, textAlign: 'center', lineHeight: 18 },
});
