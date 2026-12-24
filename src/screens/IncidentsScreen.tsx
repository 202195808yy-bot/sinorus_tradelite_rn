import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Image,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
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
  const { lang, role, orders, incidents, apiOnline, isSyncing, refreshLiveData, reportIncident, addSyncOp } = useApp();
  const isZh = lang === 'zh';
  const [activeTab, setActiveTab] = useState<'list' | 'report'>('list');
  const [filter, setFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved'>('all');
  const [selectedOrderNo, setSelectedOrderNo] = useState<string>(
    route?.params?.orderNo || orders[0]?.number || 'TR-2026-0418'
  );
  const [incType, setIncType] = useState<IncidentItem['type']>('customs_hold');
  const [desc, setDesc] = useState('');
  const [evidencePhoto, setEvidencePhoto] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const items = incidents.filter((i) => filter === 'all' || i.status === filter);
  const openCount = incidents.filter((i) => i.status === 'open').length;
  const inProgCount = incidents.filter((i) => i.status === 'in_progress').length;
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
    const matchedOrder = orders.find((o) => o.number === selectedOrderNo);
    const parsedOrderId = matchedOrder ? Number(matchedOrder.id) : undefined;
    const validOrderId = parsedOrderId && !Number.isNaN(parsedOrderId) ? parsedOrderId : undefined;
    const photoRef = evidencePhoto ? `local://evidence/${Date.now()}.jpg` : undefined;

    setSubmitting(true);
    try {
      await reportIncident(selectedOrderNo, incType, clean, validOrderId, photoRef);

      if (!apiOnline) {
        addSyncOp({
          id: makeUuidV4(),
          op: 'INSERT · incidents',
          orderNo: selectedOrderNo,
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
          `${selectedOrderNo}${evidencePhoto ? (isZh ? ' · 已附现场照片' : ' · с фото') : ''}`
        );
      }
      setDesc('');
      setEvidencePhoto(null);
      setActiveTab('list');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '异常与现场留证' : 'Инциденты и фотофиксация'} onBack={() => navigation.goBack()} />

      {/* Clean 2-Tab Bar (mirrors DocumentsScreen PM layout) */}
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

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        {activeTab === 'list' ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {[
                { k: 'all', zh: `全部 (${incidents.length})`, ru: `Все (${incidents.length})` },
                { k: 'open', zh: `待处理 (${openCount})`, ru: `Открыто (${openCount})` },
                { k: 'in_progress', zh: `协商中 (${inProgCount})`, ru: `В работе (${inProgCount})` },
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
                          : it.status === 'open'
                          ? isZh ? '待处理' : 'Открыт'
                          : isZh ? '协商中' : 'В работе'
                      }
                      variant={it.status === 'resolved' ? 'success' : it.status === 'open' ? 'error' : 'warning'}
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
});
