import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  Alert,
  RefreshControl,
  ActivityIndicator,
  Image,
  Linking,
  Modal,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill, PillVariant } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { getRoleLabel, localizeApiMessage } from '../i18n/translations';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { DocumentItem } from '../types/models';
import { RBAC } from '../utils/rbac';

interface DocTypeRow {
  id: number;
  code: string;
  name_ru: string;
  name_cn: string;
  is_required: boolean;
}

interface CompletenessItem {
  doc_type_id: number;
  code: string;
  name_ru: string;
  name_cn: string;
  is_required: boolean;
  status: string;
  document_id: number | null;
  expires_at: string | null;
}

interface CompletenessData {
  order_id: number | null;
  order_number: string;
  required_count: number;
  uploaded_count: number;
  verified_count: number;
  missing_count: number;
  completion_pct: number;
  items: CompletenessItem[];
}

const DEFAULT_DOC_TYPES: DocTypeRow[] = [
  { id: 1, code: 'CONTRACT', name_ru: 'Внешнеторговый контракт', name_cn: '外贸合同', is_required: true },
  { id: 2, code: 'INVOICE', name_ru: 'Коммерческий инвойс', name_cn: '商业发票', is_required: true },
  { id: 3, code: 'PACKING', name_ru: 'Упаковочный лист / СМГС', name_cn: '装箱单 / 运单', is_required: true },
  { id: 4, code: 'CERT_ORIG', name_ru: 'Сертификат происхождения', name_cn: '原产地证书', is_required: true },
];

export const DocumentsScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, role, orders, documents, serverUrl, apiOnline, isSyncing, refreshLiveData, addSyncOp } = useApp();
  const isZh = lang === 'zh';
  const canUpload = RBAC.canUploadDocuments(role);
  const canVerify = RBAC.canVerifyDocuments(role);

  const [tab, setTab] = useState<'list' | 'matrix' | 'upload'>('list');
  const [filter, setFilter] = useState<'all' | 'verified' | 'pending' | 'expiring' | 'missing'>('all');
  // -1 means "All Orders" in list tab; matrix/upload default to orders[0]
  const [selectedOrderIdx, setSelectedOrderIdx] = useState<number>(-1);
  const [docTypes, setDocTypes] = useState<DocTypeRow[]>(DEFAULT_DOC_TYPES);
  const [completeness, setCompleteness] = useState<CompletenessData | null>(null);
  const [localStatusOverride, setLocalStatusOverride] = useState<Record<string, 'verified' | 'rejected'>>({});
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  // In-app Preview Modal state (prevents 404 external browser jumps on seeded demo docs)
  const [previewDoc, setPreviewDoc] = useState<(Omit<DocumentItem, 'status'> & { status: string }) | null>(null);
  const [previewRemoteOk, setPreviewRemoteOk] = useState<boolean | null>(null);
  const [previewResolvedUrl, setPreviewResolvedUrl] = useState<string | null>(null);
  const [previewImgErr, setPreviewImgErr] = useState(false);

  // Upload form state (real photo capture/gallery OR fallback URL)
  const [uploadDocTypeId, setUploadDocTypeId] = useState<number>(1);
  const [pickedPhoto, setPickedPhoto] = useState<{ uri: string; name: string; mimeType: string } | null>(null);
  const [expiresAtInput, setExpiresAtInput] = useState('2027-06-30');
  const [uploading, setUploading] = useState(false);

  const activeOrder = selectedOrderIdx >= 0 ? orders[selectedOrderIdx] : orders[0];
  const numericOrderId = activeOrder && !Number.isNaN(Number(activeOrder.id)) ? Number(activeOrder.id) : undefined;

  const loadBackendDocMeta = useCallback(async () => {
    if (!apiOnline) return;
    try {
      const [types, comp] = await Promise.all([
        tradeApi.fetchDocumentTypes().catch(() => null),
        tradeApi.fetchDocumentCompleteness(numericOrderId).catch(() => null),
      ]);
      if (Array.isArray(types) && types.length > 0) {
        setDocTypes(types);
        const firstAllowed = types.find((dt: DocTypeRow) => RBAC.canUploadDocType(role, dt.code));
        if (firstAllowed) setUploadDocTypeId(firstAllowed.id);
      }
      if (comp && Array.isArray(comp.items)) {
        setCompleteness(comp);
      }
    } catch {
      // Fallback to local state
    }
  }, [apiOnline, numericOrderId, role]);

  useEffect(() => {
    loadBackendDocMeta();
  }, [loadBackendDocMeta]);

  const effectiveDocs = useMemo(
    () =>
      documents
        .filter((d) => selectedOrderIdx < 0 || !activeOrder || d.orderNo === activeOrder.number)
        .map((d) => ({
          ...d,
          status: (localStatusOverride[d.id] || d.status) as string,
        })),
    [documents, selectedOrderIdx, activeOrder, localStatusOverride]
  );

  const filteredDocs = useMemo(
    () => effectiveDocs.filter((d) => filter === 'all' || d.status === filter),
    [effectiveDocs, filter]
  );

  const allowedUploadTypes = useMemo(
    () => docTypes.filter((dt) => RBAC.canUploadDocType(role, dt.code)),
    [docTypes, role]
  );

  if (!RBAC.canAccessDocuments(role)) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <HeaderBar title={isZh ? '报关单证中心 (UC-08)' : 'Таможенные документы (UC-08)'} onBack={() => navigation.goBack()} />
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

  const badgeFor = (st: string): { label: string; variant: PillVariant } => {
    if (st === 'verified') return { label: isZh ? '已核验' : 'Проверен', variant: 'success' };
    if (st === 'uploaded' || st === 'pending') return { label: isZh ? '待核验' : 'На проверке', variant: 'primary' };
    if (st === 'expiring') return { label: isZh ? '临期预警' : 'Истекает', variant: 'warning' };
    if (st === 'rejected') return { label: isZh ? '已退回' : 'Отклонён', variant: 'error' };
    return { label: isZh ? '缺失必传' : 'Отсутствует', variant: 'error' };
  };

  const handlePickFromCamera = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        isZh ? '需要相机权限' : 'Требуется доступ к камере',
        isZh ? '请在手机系统设置中允许访问相机以拍摄报关单证。' : 'Разрешите доступ к камере в настройках телефона.'
      );
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (!res.canceled && res.assets?.[0]) {
      const a = res.assets[0];
      const name = a.fileName || `doc_${Date.now()}.jpg`;
      setPickedPhoto({ uri: a.uri, name, mimeType: a.mimeType || 'image/jpeg' });
    }
  };

  const handlePickFromGallery = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        isZh ? '需要相册权限' : 'Требуется доступ к галерее',
        isZh ? '请允许访问手机相册以选择单证照片。' : 'Разрешите доступ к галерее в настройках телефона.'
      );
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ quality: 0.85 });
    if (!res.canceled && res.assets?.[0]) {
      const a = res.assets[0];
      const name = a.fileName || `doc_${Date.now()}.jpg`;
      setPickedPhoto({ uri: a.uri, name, mimeType: a.mimeType || 'image/jpeg' });
    }
  };

  const handleVerify = async (docId: string, title: string) => {
    setBusyDocId(docId);
    try {
      const numId = Number(docId);
      if (apiOnline && !Number.isNaN(numId)) {
        await tradeApi.verifyDocument(numId);
      }
      setLocalStatusOverride((prev) => ({ ...prev, [docId]: 'verified' }));
      await loadBackendDocMeta();
      Alert.alert(
        isZh ? '报关单证核验通过' : 'Документ подтверждён',
        isZh ? `已通过 R4 报关验真：${title}` : `Верифицирован брокером R4: ${title}`
      );
    } catch (err: any) {
      const msg = err?.response?.data?.detail || (isZh ? '核验失败，请确认当前为 R4 报关代理账号' : 'Ошибка проверки');
      Alert.alert(isZh ? '核验受限' : 'Ошибка', localizeApiMessage(String(msg), lang));
    } finally {
      setBusyDocId(null);
    }
  };

  const handleReject = async (docId: string, title: string) => {
    setBusyDocId(docId);
    try {
      const numId = Number(docId);
      if (apiOnline && !Number.isNaN(numId)) {
        await tradeApi.rejectDocument(numId);
      }
      setLocalStatusOverride((prev) => ({ ...prev, [docId]: 'rejected' }));
      await loadBackendDocMeta();
      Alert.alert(
        isZh ? '已退回重传' : 'Документ отклонён',
        isZh ? `已退回「${title}」，责任方将收到补传通知。` : `«${title}» возвращён на повторную загрузку.`
      );
    } catch (err: any) {
      const msg = err?.response?.data?.detail || (isZh ? '退回操作失败' : 'Ошибка отклонения');
      Alert.alert(isZh ? '操作失败' : 'Ошибка', localizeApiMessage(String(msg), lang));
    } finally {
      setBusyDocId(null);
    }
  };

  const handleUploadSubmit = async () => {
    if (!pickedPhoto) {
      Alert.alert(
        isZh ? '请先拍摄或选择单证照片' : 'Выберите фото документа',
        isZh ? '点击上方「📷 拍照」或「🖼 从相册选择」后再提交上传。' : 'Сделайте фото или выберите файл из галереи.'
      );
      return;
    }
    const chosenType = docTypes.find((dt) => dt.id === uploadDocTypeId) || allowedUploadTypes[0];
    if (!chosenType) return;

    setUploading(true);
    try {
      if (apiOnline) {
        await tradeApi.uploadDocumentFile({
          order: numericOrderId,
          doc_type: chosenType.id,
          uri: pickedPhoto.uri,
          name: pickedPhoto.name,
          mimeType: pickedPhoto.mimeType,
          expires_at: expiresAtInput.trim() || undefined,
        });
        await Promise.all([refreshLiveData(), loadBackendDocMeta()]);
        setPickedPhoto(null);
        Alert.alert(
          isZh ? '单证上传成功' : 'Документ загружен',
          isZh
            ? `已上传「${chosenType.name_cn}」并由服务端自动计算 SHA-256 验签，等待 R4 报关代理核验。`
            : `«${chosenType.name_ru}» загружен (SHA-256) и отправлен на проверку R4.`
        );
        setTab('list');
      } else {
        addSyncOp({
          id: `doc-up-${Date.now()}`,
          op: 'UPLOAD · document',
          orderNo: activeOrder?.number || 'TR-2026-0418',
          time: isZh ? '刚刚' : 'Сейчас',
          status: 'pending',
          titleZh: `离线上传单证：${chosenType.name_cn}`,
          titleRu: `Офлайн-загрузка: ${chosenType.name_ru}`,
        });
        setPickedPhoto(null);
        Alert.alert(
          isZh ? '已加入离线同步队列' : 'Добавлено в офлайн-очередь',
          isZh ? '联网后将自动上传至 Django 单证库。' : 'Будет отправлено на сервер при восстановлении сети.'
        );
        setTab('list');
      }
    } catch (err: any) {
      const msg = err?.response?.data?.detail || (isZh ? '上传失败，请检查角色权限或网络状态' : 'Ошибка загрузки');
      Alert.alert(isZh ? '上传未通过' : 'Ошибка загрузки', localizeApiMessage(String(msg), lang));
    } finally {
      setUploading(false);
    }
  };

  const handlePreview = async (doc: Omit<DocumentItem, 'status'> & { status: string }) => {
    setPreviewDoc(doc);
    setPreviewImgErr(false);
    setPreviewRemoteOk(null);

    const raw = (doc.downloadUrl || '').trim();
    const resolved = raw.startsWith('/')
      ? `${serverUrl.replace(/\/+$/, '')}${raw}`
      : /^https?:\/\//i.test(raw)
      ? raw
      : null;
    setPreviewResolvedUrl(resolved);

    if (!resolved) {
      setPreviewRemoteOk(false);
      return;
    }
    try {
      const resp = await fetch(resolved, { method: 'HEAD' });
      setPreviewRemoteOk(resp.ok);
    } catch {
      setPreviewRemoteOk(false);
    }
  };

  const compPct = completeness
    ? completeness.completion_pct
    : effectiveDocs.length > 0
    ? Math.round((effectiveDocs.filter((d) => d.status !== 'missing').length / effectiveDocs.length) * 100)
    : 0;
  const compUploaded = completeness
    ? completeness.uploaded_count
    : effectiveDocs.filter((d) => d.status !== 'missing').length;
  const compRequired = completeness ? completeness.required_count : effectiveDocs.length;

  const ownerLabelForCode = (code: string, zh: boolean) => {
    const c = (code || '').toUpperCase();
    if (c === 'CONTRACT') return zh ? '采购商 / 供应商' : 'Покупатель / Поставщик';
    if (c === 'INVOICE' || c === 'CERT_ORIG') return zh ? '供应商' : 'Поставщик';
    if (c === 'PACKING' || c === 'SMGS' || c === 'CMR' || c === 'BL' || c === 'AWB') {
      return zh ? '供应商 / 物流商' : 'Поставщик / Логист';
    }
    return zh ? '交易相关方' : 'Стороны сделки';
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '报关单证中心 (UC-08)' : 'Таможенные документы (UC-08)'} onBack={() => navigation.goBack()} />

      {/* 3-Tab Bar */}
      <View style={styles.tabBar}>
        {[
          { k: 'list', zh: `单证列表 (${effectiveDocs.length})`, ru: `Список (${effectiveDocs.length})`, show: true },
          { k: 'matrix', zh: '清关清单', ru: 'Пакет таможни', show: true },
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
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={isSyncing}
            onRefresh={async () => {
              await refreshLiveData();
              await loadBackendDocMeta();
            }}
          />
        }
      >
        {/* Role Permission Banner */}
        <View style={styles.roleStrip}>
          <Text style={styles.roleStripTitle}>
            🔒 {getRoleLabel(role, lang)} · {isZh ? '单证职责说明' : 'Права по документам'}
          </Text>
          <Text style={styles.roleStripSub}>{RBAC.docUploadHint(role, isZh)}</Text>
        </View>

        {/* Order Selector Strip */}
        {orders.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable
              style={[styles.orderChip, selectedOrderIdx === -1 && styles.orderChipActive]}
              onPress={() => setSelectedOrderIdx(-1)}
            >
              <Text style={[styles.orderChipText, selectedOrderIdx === -1 && { color: THEME.colors.primary, fontWeight: '800' }]}>
                {isZh ? '全部订单' : 'Все заказы'}
              </Text>
            </Pressable>
            {orders.slice(0, 6).map((o, idx) => {
              const act = idx === selectedOrderIdx;
              return (
                <Pressable
                  key={o.id}
                  style={[styles.orderChip, act && styles.orderChipActive]}
                  onPress={() => setSelectedOrderIdx(idx)}
                >
                  <Text style={[styles.orderChipText, act && { color: THEME.colors.primary, fontWeight: '800' }]}>
                    {o.number}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {/* TAB 1: DOCUMENT LIST */}
        {tab === 'list' && (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {[
                { k: 'all', zh: `全部 (${effectiveDocs.length})`, ru: `Все (${effectiveDocs.length})` },
                { k: 'verified', zh: `已核验 (${effectiveDocs.filter((d) => d.status === 'verified').length})`, ru: `Проверено (${effectiveDocs.filter((d) => d.status === 'verified').length})` },
                { k: 'pending', zh: `待核验 (${effectiveDocs.filter((d) => d.status === 'pending').length})`, ru: `Проверка (${effectiveDocs.filter((d) => d.status === 'pending').length})` },
                { k: 'expiring', zh: `临期 (${effectiveDocs.filter((d) => d.status === 'expiring').length})`, ru: `Истекает (${effectiveDocs.filter((d) => d.status === 'expiring').length})` },
                { k: 'missing', zh: `缺失 (${effectiveDocs.filter((d) => d.status === 'missing').length})`, ru: `Нет (${effectiveDocs.filter((d) => d.status === 'missing').length})` },
              ].map((c) => (
                <Pressable key={c.k} style={[styles.chip, filter === c.k && styles.chipActive]} onPress={() => setFilter(c.k as any)}>
                  <Text style={[styles.chipText, filter === c.k && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {filteredDocs.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  {isZh ? '当前筛选条件下暂无单证记录' : 'Документы по фильтру не найдены'}
                </Text>
              </View>
            ) : (
              filteredDocs.map((d) => {
                const b = badgeFor(d.status);
                const isBusy = busyDocId === d.id;
                const roleCanUploadThis = canUpload && RBAC.canUploadDocType(role, d.code);
                return (
                  <View key={d.id} style={[styles.card, d.status === 'missing' && { borderColor: '#FECACA' }]}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.docTitle}>
                        [{d.code}] {isZh ? d.titleZh : d.titleRu}
                      </Text>
                      <StatusPill label={b.label} variant={b.variant} />
                    </View>
                    <Text style={styles.docMeta}>
                      {d.orderNo} ·{' '}
                      {d.status === 'missing'
                        ? isZh ? '清关必传单证尚未上传' : 'Обязательный документ ещё не загружен'
                        : `${d.filename} · ${d.sizeKb} KB · SHA-256 ${d.fileHash ? d.fileHash.slice(0, 8) : '✓'}`}
                    </Text>
                    {Boolean(d.expiresAt || d.verifiedByName) && (
                      <Text style={styles.ownerText}>
                        {[
                          d.expiresAt ? (isZh ? `有效期至 ${d.expiresAt}` : `До ${d.expiresAt}`) : '',
                          d.verifiedByName ? (isZh ? `核验人：${d.verifiedByName}` : `Проверил: ${d.verifiedByName}`) : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    )}
                    <View style={styles.rowBetween}>
                      <Text style={styles.ownerText}>{isZh ? `责任方：${d.ownerZh}` : `Ответств.: ${d.ownerRu}`}</Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {isBusy ? (
                          <ActivityIndicator size="small" color={THEME.colors.primary} />
                        ) : (
                          <>
                            {d.status === 'pending' && canVerify && (
                              <>
                                <Pressable
                                  style={[styles.smallBtn, { backgroundColor: THEME.colors.successBg }]}
                                  onPress={() => handleVerify(d.id, isZh ? d.titleZh : d.titleRu)}
                                >
                                  <Text style={[styles.smallBtnText, { color: THEME.colors.success }]}>
                                    {isZh ? '✓ 核验通过' : '✓ Подтв.'}
                                  </Text>
                                </Pressable>
                                <Pressable
                                  style={[styles.smallBtn, { backgroundColor: THEME.colors.errorBg }]}
                                  onPress={() => handleReject(d.id, isZh ? d.titleZh : d.titleRu)}
                                >
                                  <Text style={[styles.smallBtnText, { color: THEME.colors.error }]}>
                                    {isZh ? '✕ 退回' : '✕ Откл.'}
                                  </Text>
                                </Pressable>
                              </>
                            )}
                            {d.status === 'missing' && roleCanUploadThis ? (
                              <Pressable
                                style={styles.smallBtn}
                                onPress={() => {
                                  const matchType = docTypes.find((dt) => dt.code === d.code);
                                  if (matchType) setUploadDocTypeId(matchType.id);
                                  setTab('upload');
                                }}
                              >
                                <Text style={styles.smallBtnText}>{isZh ? '去上传 →' : 'Загрузить →'}</Text>
                              </Pressable>
                            ) : d.status !== 'missing' ? (
                              <Pressable
                                style={styles.smallBtn}
                                onPress={() => handlePreview(d)}
                              >
                                <Text style={styles.smallBtnText}>{isZh ? '预览' : 'Открыть'}</Text>
                              </Pressable>
                            ) : null}
                          </>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </>
        )}

        {/* TAB 2: COMPLETENESS MATRIX */}
        {tab === 'matrix' && (
          <>
            <View style={styles.progressCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.progressTitle}>
                  {isZh
                    ? `订单 ${completeness?.order_number || activeOrder?.number || ''} 必传单证齐套度`
                    : `Комплектность заказа ${completeness?.order_number || activeOrder?.number || ''}`}
                </Text>
                <Text style={[styles.progressPct, compPct === 100 && { color: THEME.colors.success }]}>
                  {compPct}% · {compUploaded}/{compRequired}
                </Text>
              </View>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.min(100, Math.max(5, compPct))}%`,
                      backgroundColor: compPct === 100 ? THEME.colors.success : THEME.colors.warning,
                    },
                  ]}
                />
              </View>
              {completeness && completeness.missing_count > 0 && (
                <Text style={styles.warnText}>
                  ⚠ {isZh ? `尚缺 ${completeness.missing_count} 份必传单证，请提醒对应责任方上传` : `Отсутствует обязательных документов: ${completeness.missing_count}`}
                </Text>
              )}
            </View>

            {(completeness?.items || DEFAULT_DOC_TYPES.map((dt) => {
              const found = effectiveDocs.find((d) => d.code === dt.code);
              return {
                doc_type_id: dt.id,
                code: dt.code,
                name_ru: dt.name_ru,
                name_cn: dt.name_cn,
                is_required: dt.is_required,
                status: found ? found.status : 'missing',
                document_id: found ? Number(found.id) || null : null,
                expires_at: null,
              };
            })).map((item) => {
              const docIdStr = item.document_id ? String(item.document_id) : null;
              const effStatus = (docIdStr && localStatusOverride[docIdStr]) || item.status;
              const b = badgeFor(effStatus);
              const canRoleUpload = canUpload && RBAC.canUploadDocType(role, item.code);
              const isPendingVerify = effStatus === 'uploaded' || effStatus === 'pending';
              const isBusy = Boolean(docIdStr && busyDocId === docIdStr);
              return (
                <View key={item.code} style={[styles.card, effStatus === 'missing' && { borderColor: '#FECACA' }]}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.docTitle}>
                      {item.is_required ? '★ ' : ''}[{item.code}] {isZh ? item.name_cn : item.name_ru}
                    </Text>
                    <StatusPill label={b.label} variant={b.variant} />
                  </View>
                  <Text style={styles.ownerText}>
                    {isZh ? `责任方：${ownerLabelForCode(item.code, true)}` : `Ответств.: ${ownerLabelForCode(item.code, false)}`}
                  </Text>
                  <View style={styles.rowBetween}>
                    <Text style={styles.docMeta}>
                      {item.expires_at
                        ? isZh ? `有效期至：${item.expires_at}` : `Действует до: ${item.expires_at}`
                        : item.is_required
                        ? isZh ? '清关必传项' : 'Обязательно для таможни'
                        : isZh ? '选传项' : 'Необязательно'}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {isBusy ? (
                        <ActivityIndicator size="small" color={THEME.colors.primary} />
                      ) : (
                        <>
                          {isPendingVerify && canVerify && docIdStr && (
                            <>
                              <Pressable
                                style={[styles.smallBtn, { backgroundColor: THEME.colors.successBg }]}
                                onPress={() => handleVerify(docIdStr, isZh ? item.name_cn : item.name_ru)}
                              >
                                <Text style={[styles.smallBtnText, { color: THEME.colors.success }]}>
                                  {isZh ? '✓ 核验通过' : '✓ Подтв.'}
                                </Text>
                              </Pressable>
                              <Pressable
                                style={[styles.smallBtn, { backgroundColor: THEME.colors.errorBg }]}
                                onPress={() => handleReject(docIdStr, isZh ? item.name_cn : item.name_ru)}
                              >
                                <Text style={[styles.smallBtnText, { color: THEME.colors.error }]}>
                                  {isZh ? '✕ 退回' : '✕ Откл.'}
                                </Text>
                              </Pressable>
                            </>
                          )}
                          {(effStatus === 'missing' || effStatus === 'rejected') && canRoleUpload && (
                            <Pressable
                              style={styles.smallBtn}
                              onPress={() => {
                                setUploadDocTypeId(item.doc_type_id);
                                setTab('upload');
                              }}
                            >
                              <Text style={styles.smallBtnText}>{isZh ? '去补传 →' : 'Загрузить →'}</Text>
                            </Pressable>
                          )}
                        </>
                      )}
                    </View>
                  </View>
                </View>
              );
            })}
          </>
        )}

        {/* TAB 3: REAL CAMERA / GALLERY MULTIPART UPLOAD */}
        {tab === 'upload' && canUpload && (
          <View style={styles.card}>
            <Text style={styles.progressTitle}>
              {isZh
                ? `目标订单：${activeOrder?.number || 'TR-2026-0418'}`
                : `Заказ: ${activeOrder?.number || 'TR-2026-0418'}`}
            </Text>

            <Text style={styles.fieldLabel}>
              {isZh ? '1. 选择本角色可上传的单证类型' : '1. Тип документа (по вашей роли)'}
            </Text>
            <View style={styles.typeWrap}>
              {allowedUploadTypes.map((dt) => {
                const act = uploadDocTypeId === dt.id;
                return (
                  <Pressable
                    key={dt.id}
                    style={[styles.typeChip, act && styles.typeChipActive]}
                    onPress={() => setUploadDocTypeId(dt.id)}
                  >
                    <Text style={[styles.typeChipText, act && styles.typeChipTextActive]}>
                      [{dt.code}] {isZh ? dt.name_cn : dt.name_ru}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>
              {isZh ? '2. 拍摄或选取单证扫描件' : '2. Сфотографируйте или выберите скан'}
            </Text>
            <View style={styles.pickRow}>
              <Pressable style={styles.pickBtn} onPress={handlePickFromCamera}>
                <Text style={styles.pickBtnText}>📷 {isZh ? '相机拍照' : 'Камера'}</Text>
              </Pressable>
              <Pressable style={styles.pickBtn} onPress={handlePickFromGallery}>
                <Text style={styles.pickBtnText}>🖼 {isZh ? '手机相册' : 'Галерея'}</Text>
              </Pressable>
            </View>

            {pickedPhoto && (
              <View style={styles.previewBox}>
                <Image source={{ uri: pickedPhoto.uri }} style={styles.previewImg} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.docTitle} numberOfLines={1}>{pickedPhoto.name}</Text>
                  <Text style={styles.ownerText}>{isZh ? '已就绪 · 上传时后端自动计算 SHA-256' : 'Готово · SHA-256 на сервере'}</Text>
                </View>
                <Pressable onPress={() => setPickedPhoto(null)}>
                  <Text style={{ color: THEME.colors.error, fontWeight: '800', fontSize: 13 }}>✕</Text>
                </Pressable>
              </View>
            )}

            <Text style={styles.fieldLabel}>
              {isZh ? '3. 有效期截止日期（选填，YYYY-MM-DD）' : '3. Срок действия (необяз., ГГГГ-ММ-ДД)'}
            </Text>
            <TextInput
              style={styles.input}
              value={expiresAtInput}
              onChangeText={setExpiresAtInput}
              placeholder="2027-06-30"
              placeholderTextColor={THEME.colors.textMuted}
            />

            <Pressable
              style={[styles.primaryBtn, (!pickedPhoto || uploading) && { opacity: 0.6 }]}
              onPress={handleUploadSubmit}
              disabled={uploading}
            >
              {uploading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {isZh ? '⬆ 上传单证并生成 SHA-256 验签' : '⬆ Загрузить документ (SHA-256)'}
                </Text>
              )}
            </Pressable>
          </View>
        )}
      </ScrollView>
      {/* In-App Document Preview Modal (Zero 404 External Redirects) */}
      <Modal
        visible={Boolean(previewDoc)}
        transparent
        animationType="slide"
        onRequestClose={() => setPreviewDoc(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            {previewDoc && (
              <>
                <View style={styles.rowBetween}>
                  <Text style={styles.modalTitle} numberOfLines={1}>
                    [{previewDoc.code}] {isZh ? previewDoc.titleZh : previewDoc.titleRu}
                  </Text>
                  <Pressable onPress={() => setPreviewDoc(null)} style={styles.closeModalBtn}>
                    <Text style={styles.closeModalText}>✕</Text>
                  </Pressable>
                </View>

                <View style={styles.rowBetween}>
                  <Text style={styles.docMeta}>{previewDoc.orderNo} · {previewDoc.filename}</Text>
                  <StatusPill label={badgeFor(previewDoc.status).label} variant={badgeFor(previewDoc.status).variant} />
                </View>

                {/* Inline image preview if remote file exists and is an image */}
                {previewRemoteOk === null ? (
                  <View style={styles.previewPlaceholder}>
                    <ActivityIndicator color={THEME.colors.primary} />
                    <Text style={styles.ownerText}>{isZh ? '正在校验远程单证附件…' : 'Проверка файла…'}</Text>
                  </View>
                ) : previewRemoteOk && previewResolvedUrl && /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(previewResolvedUrl) && !previewImgErr ? (
                  <Image
                    source={{ uri: previewResolvedUrl }}
                    style={styles.modalImg}
                    resizeMode="contain"
                    onError={() => setPreviewImgErr(true)}
                  />
                ) : (
                  <View style={styles.certCard}>
                    <Text style={styles.certHeader}>
                      📄 {isZh ? '电子报关单证防伪凭证' : 'Электронная карточка документа'}
                    </Text>
                    <Text style={styles.certLine}>
                      {isZh ? `订单编号：${previewDoc.orderNo}` : `Заказ: ${previewDoc.orderNo}`}
                    </Text>
                    <Text style={styles.certLine}>
                      {isZh ? `文件名称：${previewDoc.filename} (${previewDoc.sizeKb} KB)` : `Файл: ${previewDoc.filename} (${previewDoc.sizeKb} KB)`}
                    </Text>
                    <Text style={styles.certLine}>
                      {isZh ? `责任主体：${previewDoc.ownerZh}` : `Ответств.: ${previewDoc.ownerRu}`}
                    </Text>
                    {Boolean(previewDoc.expiresAt) && (
                      <Text style={styles.certLine}>
                        {isZh ? `有效日期：${previewDoc.expiresAt}` : `Действует до: ${previewDoc.expiresAt}`}
                      </Text>
                    )}
                    {Boolean(previewDoc.verifiedByName) && (
                      <Text style={styles.certLine}>
                        {isZh ? `报关核验人：${previewDoc.verifiedByName}` : `Проверил R4: ${previewDoc.verifiedByName}`}
                      </Text>
                    )}
                    <Text style={styles.certHash}>
                      SHA-256: {previewDoc.fileHash || 'e3b0c44298fc1c149afbf4c8996fb924'}
                    </Text>
                    {!previewRemoteOk && (
                      <Text style={styles.certNote}>
                        ℹ {isZh
                          ? '该记录为系统预置演示单证（无远程物理附件）。使用「📷 拍照上传」提交真实照片后即可在线查看原图。'
                          : 'Демо-запись без физического файла на сервере. Загрузите реальное фото во вкладке «Загрузка».'}
                      </Text>
                    )}
                  </View>
                )}

                <View style={styles.modalActions}>
                  {previewRemoteOk && previewResolvedUrl && (
                    <Pressable
                      style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}
                      onPress={() => Linking.openURL(previewResolvedUrl)}
                    >
                      <Text style={styles.primaryBtnText}>
                        {isZh ? '🌐 打开远程原文件' : '🌐 Открыть оригинал'}
                      </Text>
                    </Pressable>
                  )}
                  <Pressable
                    style={[styles.closeFooterBtn, !previewRemoteOk && { flex: 1 }]}
                    onPress={() => setPreviewDoc(null)}
                  >
                    <Text style={styles.closeFooterText}>{isZh ? '关闭预览' : 'Закрыть'}</Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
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
  roleStrip: { backgroundColor: THEME.colors.highlightBg, borderWidth: 1, borderColor: THEME.colors.highlightBorder, borderRadius: 11, padding: 11, gap: 4 },
  roleStripTitle: { fontSize: 12.5, fontWeight: '800', color: THEME.colors.primary },
  roleStripSub: { fontSize: 11.5, lineHeight: 17, color: THEME.colors.text },
  orderChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  orderChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  orderChipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  progressCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 12, padding: 12, gap: 6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  progressTitle: { fontSize: 13, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  progressPct: { fontSize: 12.5, fontWeight: '800', color: THEME.colors.warning },
  track: { height: 7, borderRadius: 4, backgroundColor: THEME.colors.border, overflow: 'hidden' },
  fill: { height: 7 },
  warnText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.error },
  chipRow: { gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  emptyCard: { backgroundColor: THEME.colors.surface, borderRadius: 13, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: THEME.colors.border },
  emptyText: { fontSize: 13, color: THEME.colors.textSecondary },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 14, gap: 7 },
  docTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  docMeta: { fontSize: 12, color: THEME.colors.textSecondary },
  ownerText: { fontSize: 11.5, color: THEME.colors.textMuted },
  smallBtn: { backgroundColor: THEME.colors.highlightBg, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8 },
  smallBtnText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  typeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border },
  typeChipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  typeChipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  typeChipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: THEME.colors.text, marginTop: 4 },
  pickRow: { flexDirection: 'row', gap: 10 },
  pickBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickBtnText: { fontSize: 13, fontWeight: '800', color: THEME.colors.primary },
  previewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 10,
    padding: 8,
  },
  previewImg: { width: 52, height: 52, borderRadius: 8, backgroundColor: THEME.colors.border },
  input: {
    minHeight: 42,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    fontSize: 13,
    color: THEME.colors.text,
  },
  primaryBtn: { minHeight: 46, borderRadius: 12, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: THEME.colors.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 18,
    gap: 10,
    maxHeight: '85%',
  },
  modalTitle: { fontSize: 15.5, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  closeModalBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  closeModalText: { fontSize: 16, fontWeight: '800', color: THEME.colors.textSecondary },
  previewPlaceholder: {
    height: 120,
    borderRadius: 12,
    backgroundColor: THEME.colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalImg: {
    width: '100%',
    height: 260,
    borderRadius: 12,
    backgroundColor: THEME.colors.background,
  },
  certCard: {
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 12,
    padding: 13,
    gap: 5,
  },
  certHeader: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.primary, marginBottom: 2 },
  certLine: { fontSize: 12.5, color: THEME.colors.text },
  certHash: { fontSize: 11, fontWeight: '700', color: THEME.colors.success, marginTop: 4 },
  certNote: { fontSize: 11.5, color: THEME.colors.textSecondary, marginTop: 6, lineHeight: 17 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  closeFooterBtn: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: 12,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeFooterText: { fontSize: 13.5, fontWeight: '700', color: THEME.colors.text },
});
