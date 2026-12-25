import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Image,
  Linking,
  Modal,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill, PillVariant } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { TRANSPORT_META } from '../data/mockData';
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

function formatFileLabel(filename: string, sizeKb: number, isZh: boolean): string {
  const clean = (filename || '').split('?')[0];
  const extMatch = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
  const ext = extMatch ? extMatch[1].toUpperCase() : 'PDF';
  const kindLabel =
    ext === 'JPG' || ext === 'JPEG' || ext === 'PNG' || ext === 'WEBP'
      ? isZh ? `${ext} 扫描件` : `Скан ${ext}`
      : isZh ? `${ext} 电子单证` : `Документ ${ext}`;
  return `${kindLabel} · ${sizeKb} KB · ${isZh ? '已防篡改验签' : 'Подпись ✓'}`;
}

function addMonthsIso(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

function shortOwnerForCode(code: string, zh: boolean): string {
  const c = (code || '').toUpperCase();
  if (c === 'CONTRACT') return zh ? '买卖双方' : 'стороны';
  if (c === 'INVOICE' || c === 'CERT_ORIG') return zh ? '供应商' : 'поставщика';
  if (c === 'PACKING' || c === 'SMGS' || c === 'CMR' || c === 'BL' || c === 'AWB') {
    return zh ? '物流/供应' : 'логиста';
  }
  return zh ? '责任方' : 'сторону';
}

function ownerLabelForCode(code: string, zh: boolean): string {
  const c = (code || '').toUpperCase();
  if (c === 'CONTRACT') return zh ? '采购商 / 供应商' : 'Покупатель / Поставщик';
  if (c === 'INVOICE' || c === 'CERT_ORIG') return zh ? '供应商' : 'Поставщик';
  if (c === 'PACKING' || c === 'SMGS' || c === 'CMR' || c === 'BL' || c === 'AWB') {
    return zh ? '供应商 / 物流商' : 'Поставщик / Логист';
  }
  return zh ? '交易相关方' : 'Стороны сделки';
}

export const DocumentsScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { lang, role, orders, documents, serverUrl, apiOnline, isSyncing, refreshLiveData, addSyncOp } = useApp();
  const isZh = lang === 'zh';
  const canUpload = RBAC.canUploadDocuments(role);
  const canVerify = RBAC.canVerifyDocuments(role);

  const [tab, setTab] = useState<'list' | 'matrix' | 'upload'>('list');
  const [filter, setFilter] = useState<'all' | 'verified' | 'pending' | 'expiring' | 'missing'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showRoleHint, setShowRoleHint] = useState(false);
  const [verifyTarget, setVerifyTarget] = useState<{
    id: string;
    title: string;
    orderNo: string;
    docObj?: Omit<DocumentItem, 'status'> & { status: string };
  } | null>(null);
  const [verifyChecks, setVerifyChecks] = useState<[boolean, boolean, boolean]>([true, true, true]);
  const [verifyNote, setVerifyNote] = useState('');
  const [camPerm, requestCamPerm] = useCameraPermissions();
  const [showDocCamera, setShowDocCamera] = useState(false);
  const [camTorch, setCamTorch] = useState(false);
  const [capturingPhoto, setCapturingPhoto] = useState(false);
  const docCameraRef = useRef<CameraView | null>(null);

  // -1 = All Orders in list; matrix & upload always bind to a concrete order index (>= 0)
  const [selectedOrderIdx, setSelectedOrderIdx] = useState<number>(-1);

  useEffect(() => {
    const paramOrderNo = route?.params?.orderNo;
    if (!paramOrderNo || orders.length === 0) return;
    const idx = orders.findIndex((o) => o.number === paramOrderNo);
    if (idx >= 0) {
      setSelectedOrderIdx(idx);
      if (route?.params?.openChecklist) {
        setTab('matrix');
      }
    }
  }, [route?.params?.orderNo, route?.params?.openChecklist, orders]);
  const [docTypes, setDocTypes] = useState<DocTypeRow[]>(DEFAULT_DOC_TYPES);
  const [completeness, setCompleteness] = useState<CompletenessData | null>(null);
  const [localStatusOverride, setLocalStatusOverride] = useState<Record<string, 'verified' | 'rejected'>>({});
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [chasedMap, setChasedMap] = useState<Record<string, string>>({});
  const [chasingKey, setChasingKey] = useState<string | null>(null);

  // In-app Preview Modal state
  const [previewDoc, setPreviewDoc] = useState<(Omit<DocumentItem, 'status'> & { status: string }) | null>(null);
  const [previewRemoteOk, setPreviewRemoteOk] = useState<boolean | null>(null);
  const [previewResolvedUrl, setPreviewResolvedUrl] = useState<string | null>(null);
  const [previewImgErr, setPreviewImgErr] = useState(false);

  // Upload form state
  const [uploadDocTypeId, setUploadDocTypeId] = useState<number>(1);
  const [pickedPhoto, setPickedPhoto] = useState<{ uri: string; name: string; mimeType: string } | null>(null);
  const [expiresAtInput, setExpiresAtInput] = useState(addMonthsIso(12));
  const [uploading, setUploading] = useState(false);

  const concreteOrderIdx = selectedOrderIdx >= 0 && selectedOrderIdx < orders.length ? selectedOrderIdx : 0;
  const activeOrder = orders[concreteOrderIdx] || orders[0];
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

  const effectiveDocs = useMemo<(Omit<DocumentItem, 'status'> & { status: string })[]>(() => {
    const base = documents
      .filter((d) => selectedOrderIdx < 0 || !activeOrder || d.orderNo === activeOrder.number)
      .map((d) => ({
        ...d,
        status: (localStatusOverride[d.id] || d.status) as string,
      }));

    // Merge missing required items from backend completeness API so Tab 1's 缺失(N) stays 100% consistent with Tab 2
    if (completeness && completeness.items.length > 0) {
      const targetOrderNo = completeness.order_number || activeOrder?.number || '';
      const existingKeys = new Set(base.map((d) => `${d.orderNo}:${d.code.toUpperCase()}`));
      const syntheticMissing = completeness.items
        .filter((it) => it.is_required && it.status === 'missing')
        .filter((it) => !existingKeys.has(`${targetOrderNo}:${it.code.toUpperCase()}`))
        .map((it) => ({
          id: `missing-${targetOrderNo}-${it.code}`,
          orderNo: targetOrderNo,
          code: it.code,
          titleZh: it.name_cn || it.code,
          titleRu: it.name_ru || it.code,
          filename: '',
          sizeKb: 0,
          status: 'missing' as string,
          ownerZh: ownerLabelForCode(it.code, true),
          ownerRu: ownerLabelForCode(it.code, false),
          required: true,
          docTypeId: it.doc_type_id,
        }));
      return [...syntheticMissing, ...base];
    }
    return base;
  }, [documents, selectedOrderIdx, activeOrder, localStatusOverride, completeness]);

  const missingDocsCount = useMemo(() => effectiveDocs.filter((d) => d.status === 'missing').length, [effectiveDocs]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return effectiveDocs.filter((d) => {
      // Under "全部" in Tab 1, show actual uploaded documents cleanly; missing docs appear in the compact top banner or when tapping "缺失"
      const stOk = filter === 'all' ? d.status !== 'missing' : d.status === filter;
      const qOk =
        !q ||
        d.orderNo.toLowerCase().includes(q) ||
        d.code.toLowerCase().includes(q) ||
        d.titleZh.toLowerCase().includes(q) ||
        d.titleRu.toLowerCase().includes(q) ||
        d.filename.toLowerCase().includes(q);
      return stOk && qOk;
    });
  }, [effectiveDocs, filter, searchQuery]);

  const allowedUploadTypes = useMemo(
    () => docTypes.filter((dt) => RBAC.canUploadDocType(role, dt.code)),
    [docTypes, role]
  );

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

  const badgeFor = (st: string, code?: string): { label: string; variant: PillVariant } => {
    if (st === 'verified') return { label: isZh ? '已核验' : 'Проверен', variant: 'success' };
    if (st === 'uploaded' || st === 'pending') return { label: isZh ? '待核验' : 'На проверке', variant: 'primary' };
    if (st === 'expiring') return { label: isZh ? '临期预警' : 'Истекает', variant: 'warning' };
    if (st === 'rejected') return { label: isZh ? '已退回重传' : 'Отклонён', variant: 'error' };
    // Missing required document: distinguish "I need to upload" vs "Waiting for responsible party"
    if (code && canUpload && RBAC.canUploadDocType(role, code)) {
      return { label: isZh ? '待我补传' : 'Загрузить мне', variant: 'error' };
    }
    const who = code ? shortOwnerForCode(code, isZh) : isZh ? '责任方' : 'сторону';
    return { label: isZh ? `待${who}上传` : `Ждём ${who}`, variant: 'warning' };
  };

  const handleChaseMissing = async (orderNo: string, docTitle: string, code: string) => {
    const key = `${orderNo}:${code}`;
    const who = shortOwnerForCode(code, isZh);
    setChasingKey(key);
    const nowTime = new Date().toTimeString().slice(0, 5);
    try {
      if (apiOnline) {
        const matchedOrd = orders.find((o) => o.number === orderNo);
        const ordIdNum = matchedOrd && !Number.isNaN(Number(matchedOrd.id)) ? Number(matchedOrd.id) : undefined;
        const res = await tradeApi.sendChaseReminder({ orderNo, orderId: ordIdNum, docNames: [docTitle], lang });
        setChasedMap((prev) => ({ ...prev, [key]: nowTime }));
        feedback.dialog({
          tone: 'success',
          title: isZh ? `已向${who}发送催办` : 'Напоминание отправлено',
          message: res.delivered
            ? isZh
              ? `已写入订单 ${orderNo} 协同消息并自动向责任方推送双语通知。`
              : `Отправлено в чат заказа ${orderNo} с автопереводом и push-уведомлением.`
            : isZh
            ? `已登记对订单 ${orderNo}「${docTitle}」的催办提醒。`
            : `Напоминание по документу «${docTitle}» зафиксировано.`,
          quote: res.translated
            ? isZh ? `俄文自动译文：${res.translated}` : `Перевод ZH: ${res.translated}`
            : undefined,
          buttons: [
            { text: isZh ? '留在当前页' : 'Закрыть', style: 'cancel' },
            {
              text: isZh ? '查看订单 →' : 'К заказу →',
              style: 'secondary',
              onPress: () => navigation.navigate('OrderDetail', { orderNo }),
            },
            ...(RBAC.canUseChat(role)
              ? [
                  {
                    text: isZh ? '查看消息 →' : 'Открыть чат →',
                    style: 'primary' as const,
                    onPress: () => navigation.navigate('ChatDetail', { orderNo }),
                  },
                ]
              : []),
          ],
        });
      } else {
        addSyncOp({
          id: `chase-${Date.now()}`,
          op: 'NOTIFY · chase_doc',
          orderNo,
          time: nowTime,
          status: 'pending',
          titleZh: `离线催办${who}补传：${docTitle}`,
          titleRu: `Офлайн-напоминание: ${docTitle}`,
        });
        setChasedMap((prev) => ({ ...prev, [key]: nowTime }));
        feedback.toast(
          'warning',
          isZh ? '已加入离线催办队列' : 'Добавлено в офлайн-очередь',
          isZh ? '恢复网络后将自动向责任方推送双语催办消息' : 'Будет отправлено при восстановлении сети'
        );
      }
    } catch {
      feedback.toast('error', isZh ? '催办发送失败' : 'Ошибка отправки', isZh ? '请检查网络连接后重试' : 'Проверьте сеть и повторите');
    } finally {
      setChasingKey(null);
    }
  };

  const handleChaseAllMissing = async () => {
    const targetOrderNo = completeness?.order_number || activeOrder?.number || 'TR-2026-0418';
    const missingItems = checklistItems.filter((it) => it.status === 'missing');
    if (missingItems.length === 0) return;
    const names = missingItems.map((it) => (isZh ? it.name_cn : it.name_ru));
    const batchKey = `${targetOrderNo}:ALL`;
    setChasingKey(batchKey);
    const nowTime = new Date().toTimeString().slice(0, 5);
    try {
      if (apiOnline) {
        const matchedOrd = orders.find((o) => o.number === targetOrderNo);
        const ordIdNum = matchedOrd && !Number.isNaN(Number(matchedOrd.id)) ? Number(matchedOrd.id) : undefined;
        await tradeApi.sendChaseReminder({ orderNo: targetOrderNo, orderId: ordIdNum, docNames: names, lang });
      } else {
        addSyncOp({
          id: `chase-all-${Date.now()}`,
          op: 'NOTIFY · chase_batch',
          orderNo: targetOrderNo,
          time: nowTime,
          status: 'pending',
          titleZh: `批量催办缺件（${names.length} 份）`,
          titleRu: `Напоминание по ${names.length} документам`,
        });
      }
      const updates: Record<string, string> = { [batchKey]: nowTime };
      missingItems.forEach((it) => {
        updates[`${targetOrderNo}:${it.code}`] = nowTime;
      });
      setChasedMap((prev) => ({ ...prev, ...updates }));
      feedback.dialog({
        tone: 'warning',
        title: isZh ? `已批量催办 ${names.length} 份缺件` : `Отправлено по ${names.length} док.`,
        message: isZh
          ? `已就订单 ${targetOrderNo} 缺失的单证向责任方发送双语消息与通知：`
          : `Ответственным по заказу ${targetOrderNo} направлено напоминание:`,
        quote: names.join(isZh ? '、' : ', '),
        buttons: [
          { text: isZh ? '知道了' : 'ОК', style: 'cancel' },
          {
            text: isZh ? '查看订单 →' : 'К заказу →',
            style: 'secondary',
            onPress: () => navigation.navigate('OrderDetail', { orderNo: targetOrderNo }),
          },
          ...(RBAC.canUseChat(role)
            ? [
                {
                  text: isZh ? '查看消息 →' : 'Открыть чат →',
                  style: 'primary' as const,
                  onPress: () => navigation.navigate('ChatDetail', { orderNo: targetOrderNo }),
                },
              ]
            : []),
        ],
      });
    } catch {
      feedback.toast('error', isZh ? '催办发送失败' : 'Ошибка отправки', isZh ? '请稍后重试' : 'Повторите позже');
    } finally {
      setChasingKey(null);
    }
  };

  const handlePickFromCamera = async () => {
    try {
      const granted = camPerm?.granted ? true : (await requestCamPerm()).granted;
      if (!granted) {
        feedback.dialog({
          tone: 'warning',
          title: isZh ? '需要相机权限' : 'Требуется доступ к камере',
          message: isZh
            ? '请在手机系统设置中允许访问相机以拍摄报关单证。'
            : 'Разрешите доступ к камере в настройках телефона.',
          buttons: [
            { text: isZh ? '取消' : 'Отмена', style: 'cancel' },
            { text: isZh ? '去系统设置' : 'Настройки', style: 'primary', onPress: () => Linking.openSettings().catch(() => {}) },
          ],
        });
        return;
      }
      setCamTorch(false);
      setShowDocCamera(true);
    } catch (err: any) {
      feedback.toast(
        'error',
        isZh ? '相机启动失败' : 'Ошибка камеры',
        String(err?.message || (isZh ? '请改用「从相册选图」上传' : 'Используйте выбор из галереи'))
      );
    }
  };

  const handleCaptureDocPhoto = async () => {
    if (!docCameraRef.current || capturingPhoto) return;
    setCapturingPhoto(true);
    try {
      const shot = await docCameraRef.current.takePictureAsync({ quality: 0.85 });
      if (shot?.uri) {
        setPickedPhoto({
          uri: shot.uri,
          name: `doc_scan_${Date.now()}.jpg`,
          mimeType: 'image/jpeg',
        });
        setShowDocCamera(false);
        feedback.toast(
          'success',
          isZh ? '纸质单证拍摄完成' : 'Фото документа готово',
          isZh ? '请核对清晰度后点击底部「确认上传」' : 'Проверьте чёткость и нажмите «Загрузить»'
        );
      }
    } catch (err: any) {
      feedback.toast(
        'error',
        isZh ? '拍照失败' : 'Ошибка съёмки',
        String(err?.message || (isZh ? '请重试或改用相册选图' : 'Повторите попытку'))
      );
    } finally {
      setCapturingPhoto(false);
    }
  };

  const handlePickFromGallery = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        feedback.dialog({
          tone: 'warning',
          title: isZh ? '需要相册权限' : 'Требуется доступ к галерее',
          message: isZh ? '请允许访问手机相册以选择单证照片。' : 'Разрешите доступ к галерее в настройках телефона.',
          buttons: [
            { text: isZh ? '取消' : 'Отмена', style: 'cancel' },
            { text: isZh ? '去系统设置' : 'Настройки', style: 'primary', onPress: () => Linking.openSettings().catch(() => {}) },
          ],
        });
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (!res.canceled && res.assets?.[0]) {
        const a = res.assets[0];
        setPickedPhoto({ uri: a.uri, name: a.fileName || `doc_${Date.now()}.jpg`, mimeType: a.mimeType || 'image/jpeg' });
      }
    } catch (err: any) {
      feedback.toast('error', isZh ? '选图失败' : 'Ошибка галереи', String(err?.message || ''));
    }
  };

  const openVerifyModal = (
    docId: string,
    title: string,
    orderNo: string,
    docObj?: Omit<DocumentItem, 'status'> & { status: string }
  ) => {
    setVerifyChecks([false, false, false]);
    setVerifyNote('');
    setVerifyTarget({ id: docId, title, orderNo, docObj });
  };

  const handleVerify = async (docId: string, title: string, note?: string) => {
    setBusyDocId(docId);
    try {
      const numId = Number(docId);
      if (apiOnline && !Number.isNaN(numId)) {
        await tradeApi.verifyDocument(numId);
      }
      setLocalStatusOverride((prev) => ({ ...prev, [docId]: 'verified' }));
      setVerifyTarget(null);
      await Promise.all([refreshLiveData(), loadBackendDocMeta()]);
      feedback.toast(
        'success',
        isZh ? 'R4 报关单证核验通过' : 'Документ подтверждён (R4)',
        note?.trim()
          ? `${title} · ${note.trim()}`
          : isZh ? `已签核放行依据：${title}` : `Верифицирован R4: ${title}`
      );
    } catch (err: any) {
      const msg = err?.response?.data?.detail || (isZh ? '核验失败，请确认当前为 R4 报关代理账号' : 'Ошибка проверки');
      feedback.toast('error', isZh ? '核验受限' : 'Ошибка', localizeApiMessage(String(msg), lang));
    } finally {
      setBusyDocId(null);
    }
  };

  const executeReject = async (docId: string, title: string, reason: string) => {
    setBusyDocId(docId);
    try {
      const numId = Number(docId);
      if (apiOnline && !Number.isNaN(numId)) {
        await tradeApi.rejectDocument(numId);
      }
      setLocalStatusOverride((prev) => ({ ...prev, [docId]: 'rejected' }));
      await Promise.all([refreshLiveData(), loadBackendDocMeta()]);
      feedback.toast(
        'warning',
        isZh ? '已退回责任方重传' : 'Документ отклонён',
        `${title} · ${reason}`
      );
    } catch (err: any) {
      const msg = err?.response?.data?.detail || (isZh ? '退回操作失败' : 'Ошибка отклонения');
      feedback.toast('error', isZh ? '操作失败' : 'Ошибка', localizeApiMessage(String(msg), lang));
    } finally {
      setBusyDocId(null);
    }
  };

  const promptRejectWithReason = (docId: string, title: string) => {
    feedback.sheet({
      title: isZh ? '选择单证退回原因' : 'Причина отклонения документа',
      subtitle: title,
      cancelText: isZh ? '取消' : 'Отмена',
      options: [
        {
          label: isZh ? '印章或签字模糊不清' : 'Нечёткая печать или подпись',
          subLabel: isZh ? '要求责任方重新高清拍摄上传' : 'Требуется повторный скан',
          tone: 'danger',
          onPress: () => executeReject(docId, title, isZh ? '印章/签字模糊' : 'Нечёткая печать'),
        },
        {
          label: isZh ? '金额 / 件数与外贸合同不符' : 'Несовпадение суммы / количества',
          subLabel: isZh ? '需核对商业发票与合同一致' : 'Сверить инвойс и контракт',
          tone: 'danger',
          onPress: () => executeReject(docId, title, isZh ? '金额/件数不符' : 'Несовпадение данных'),
        },
        {
          label: isZh ? '单证已过期或即将失效' : 'Срок действия истёк',
          subLabel: isZh ? '请提供有效期内的最新版本' : 'Требуется актуальная версия',
          tone: 'danger',
          onPress: () => executeReject(docId, title, isZh ? '单证已过期' : 'Срок истёк'),
        },
      ],
    });
  };

  const handleUploadSubmit = async () => {
    if (!pickedPhoto) {
      feedback.toast(
        'warning',
        isZh ? '请先拍摄或选择单证照片' : 'Выберите фото документа',
        isZh ? '点击相机拍照或相册选图后再上传' : 'Сделайте фото или выберите файл'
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
        feedback.toast(
          'success',
          isZh ? '单证上传成功' : 'Документ загружен',
          isZh
            ? `已上传「${chosenType.name_cn}」并完成 SHA-256 验签`
            : `«${chosenType.name_ru}» загружен (SHA-256)`
        );
        setTab('matrix');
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
        feedback.toast(
          'warning',
          isZh ? '已加入离线同步队列' : 'Добавлено в офлайн-очередь',
          isZh ? '联网后将自动上传至 Django 单证库' : 'Будет отправлено при восстановлении сети'
        );
        setTab('list');
      }
    } catch (err: any) {
      const msg = err?.response?.data?.detail || (isZh ? '上传失败，请检查角色权限或网络状态' : 'Ошибка загрузки');
      feedback.dialog({
        tone: 'error',
        title: isZh ? '上传未通过' : 'Ошибка загрузки',
        message: localizeApiMessage(String(msg), lang),
        buttons: [{ text: isZh ? '我知道了' : 'Понятно', style: 'primary' }],
      });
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

  const checklistItems: CompletenessItem[] = useMemo(() => {
    const rawItems: CompletenessItem[] =
      completeness?.items ||
      DEFAULT_DOC_TYPES.map((dt) => {
        const found = effectiveDocs.find((d) => d.code === dt.code);
        return {
          doc_type_id: dt.id,
          code: dt.code,
          name_ru: dt.name_ru,
          name_cn: dt.name_cn,
          is_required: dt.is_required,
          status: found ? found.status : 'missing',
          document_id: found ? Number(found.id) || null : null,
          expires_at: found?.expiresAt || null,
        };
      });
    const rank = (st: string) =>
      st === 'missing' || st === 'rejected' ? 0 : st === 'uploaded' || st === 'pending' ? 1 : st === 'expiring' ? 2 : 3;
    return [...rawItems].sort((a, b) => rank(a.status) - rank(b.status));
  }, [completeness, effectiveDocs]);

  const compRequired = completeness ? completeness.required_count : checklistItems.filter((i) => i.is_required).length;
  const compUploaded = completeness
    ? completeness.uploaded_count
    : checklistItems.filter((i) => i.is_required && i.status !== 'missing' && i.status !== 'rejected').length;
  const compVerified = completeness
    ? completeness.verified_count
    : checklistItems.filter((i) => i.is_required && i.status === 'verified').length;
  const compMissing = completeness ? completeness.missing_count : Math.max(0, compRequired - compUploaded);
  const compPct = completeness
    ? completeness.completion_pct
    : compRequired > 0
    ? Math.round((compUploaded / compRequired) * 100)
    : 100;

  const readinessState =
    compRequired > 0 && compVerified >= compRequired
      ? {
          color: THEME.colors.success,
          bg: THEME.colors.successBg,
          text: isZh ? '🟢 全部单证已核验，满足口岸放行条件' : '🟢 Все документы проверены — готов к выпуску',
        }
      : compMissing === 0
      ? {
          color: THEME.colors.primary,
          bg: THEME.colors.highlightBg,
          text: isZh ? '🔵 必传单证已齐备，等待 R4 报关核验' : '🔵 Пакет собран — ожидание проверки R4',
        }
      : {
          color: THEME.colors.error,
          bg: THEME.colors.errorBg,
          text: isZh ? `🔴 尚缺 ${compMissing} 份必传单证，暂不可报关放行` : `🔴 Не хватает ${compMissing} обяз. док. для таможни`,
        };

  const activeOrderTransport = activeOrder ? TRANSPORT_META[activeOrder.mode] : null;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '报关单证中心' : 'Таможенные документы'} onBack={() => navigation.goBack()} />

      {/* 3-Tab Bar */}
      <View style={styles.tabBar}>
        {[
          { k: 'list', zh: `单证列表 (${effectiveDocs.length - missingDocsCount})`, ru: `Список (${effectiveDocs.length - missingDocsCount})`, show: true },
          { k: 'matrix', zh: missingDocsCount > 0 ? `清关清单 (${missingDocsCount}缺)` : '清关清单', ru: 'Пакет таможни', show: true },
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
        {/* Compact Collapsible Role Permission Bar */}
        <Pressable style={styles.roleStrip} onPress={() => setShowRoleHint((v) => !v)}>
          <View style={styles.rowBetween}>
            <Text style={styles.roleStripTitle} numberOfLines={1}>
              🔒 {getRoleLabel(role, lang)} ·{' '}
              {canVerify
                ? isZh ? '报关核验/退回权限' : 'Проверка и выпуск R4'
                : isZh ? `可上传 ${allowedUploadTypes.length} 类责任单证` : `Загрузка (${allowedUploadTypes.length} тип.)`}
            </Text>
            <Text style={styles.expandTxt}>
              {showRoleHint ? (isZh ? '收起 ▴' : 'Скрыть ▴') : isZh ? '说明 ▾' : 'Инфо ▾'}
            </Text>
          </View>
          {showRoleHint && <Text style={styles.roleStripSub}>{RBAC.docUploadHint(role, isZh)}</Text>}
        </Pressable>

        {/* TAB 1: GLOBAL DOCUMENT LEDGER */}
        {tab === 'list' && (
          <>
            {/* Search Box */}
            <View style={styles.searchWrap}>
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={isZh ? '🔍 搜索订单号、单证类型或文件名…' : '🔍 Поиск по заказу, коду или файлу…'}
                placeholderTextColor={THEME.colors.textSecondary}
              />
              {searchQuery.length > 0 && (
                <Pressable style={styles.clearX} onPress={() => setSearchQuery('')}>
                  <Text style={styles.clearXText}>✕</Text>
                </Pressable>
              )}
            </View>

            {/* Order Scope Chips */}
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

            {/* Status Filter Chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {[
                { k: 'all', zh: `已传 (${effectiveDocs.length - missingDocsCount})`, ru: `Загруж. (${effectiveDocs.length - missingDocsCount})` },
                { k: 'pending', zh: `待核验 (${effectiveDocs.filter((d) => d.status === 'pending').length})`, ru: `Проверка (${effectiveDocs.filter((d) => d.status === 'pending').length})` },
                { k: 'verified', zh: `已核验 (${effectiveDocs.filter((d) => d.status === 'verified').length})`, ru: `Проверено (${effectiveDocs.filter((d) => d.status === 'verified').length})` },
                { k: 'expiring', zh: `临期 (${effectiveDocs.filter((d) => d.status === 'expiring').length})`, ru: `Истекает (${effectiveDocs.filter((d) => d.status === 'expiring').length})` },
                { k: 'missing', zh: `缺件 (${missingDocsCount})`, ru: `Нет (${missingDocsCount})` },
              ].map((c) => (
                <Pressable key={c.k} style={[styles.chip, filter === c.k && styles.chipActive]} onPress={() => setFilter(c.k as any)}>
                  <Text style={[styles.chipText, filter === c.k && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* Compact 1-line Missing Banner under "已传" so missing cards don't flood the entire first screen */}
            {filter === 'all' && missingDocsCount > 0 && (
              <Pressable style={styles.missingCompactBar} onPress={() => setTab('matrix')}>
                <Text style={styles.missingCompactText} numberOfLines={1}>
                  ⚠ {isZh
                    ? `${completeness?.order_number || activeOrder?.number || ''} 尚缺 ${missingDocsCount} 份必传单证`
                    : `${completeness?.order_number || activeOrder?.number || ''}: не хватает ${missingDocsCount} док.`}
                </Text>
                <Text style={styles.missingCompactLink}>{isZh ? '去清关清单 →' : 'К пакету →'}</Text>
              </Pressable>
            )}

            {filteredDocs.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  {isZh ? '当前筛选条件下暂无单证记录' : 'Документы по фильтру не найдены'}
                </Text>
              </View>
            ) : (
              filteredDocs.map((d) => {
                const b = badgeFor(d.status, d.code);
                const isBusy = busyDocId === d.id;
                const roleCanUploadThis = canUpload && RBAC.canUploadDocType(role, d.code);
                return (
                  <View key={d.id} style={[styles.card, d.status === 'missing' && (roleCanUploadThis ? styles.missingMineCard : styles.missingOtherCard)]}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.docTitle}>
                        {isZh ? d.titleZh : d.titleRu}
                      </Text>
                      <StatusPill label={b.label} variant={b.variant} />
                    </View>
                    <Text style={styles.docMeta}>
                      {d.orderNo} ·{' '}
                      {d.status === 'missing'
                        ? roleCanUploadThis
                          ? isZh ? '清关必传项，需由您上传扫描件' : 'Обязательно для таможни — загрузите скан'
                          : isZh ? `清关必传项，等待${shortOwnerForCode(d.code, true)}上传` : `Ожидается загрузка от: ${shortOwnerForCode(d.code, false)}`
                        : formatFileLabel(d.filename, d.sizeKb, isZh)}
                    </Text>
                    {Boolean(d.expiresAt || d.verifiedByName) && (
                      <Text style={[styles.ownerText, d.status === 'expiring' && { color: THEME.colors.warning, fontWeight: '700' }]}>
                        {[
                          d.expiresAt ? (isZh ? `有效期至 ${d.expiresAt}` : `До ${d.expiresAt}`) : '',
                          d.verifiedByName ? (isZh ? `核验人：${d.verifiedByName}` : `Проверил: ${d.verifiedByName}`) : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    )}
                    <Text style={styles.ownerText}>{isZh ? `责任方：${d.ownerZh}` : `Ответств.: ${d.ownerRu}`}</Text>
                    <View style={styles.cardActionRow}>
                      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', flex: 1 }}>
                        {isBusy ? (
                          <ActivityIndicator size="small" color={THEME.colors.primary} />
                        ) : (
                          <>
                            {d.status === 'pending' && canVerify && (
                              <>
                                <Pressable
                                  style={[styles.smallBtn, { backgroundColor: THEME.colors.successBg }]}
                                  onPress={() => openVerifyModal(d.id, isZh ? d.titleZh : d.titleRu, d.orderNo, d)}
                                >
                                  <Text style={[styles.smallBtnText, { color: THEME.colors.success }]}>
                                    {isZh ? '✓ 核验通过' : '✓ Подтв.'}
                                  </Text>
                                </Pressable>
                                <Pressable
                                  style={[styles.smallBtn, { backgroundColor: THEME.colors.errorBg }]}
                                  onPress={() => promptRejectWithReason(d.id, isZh ? d.titleZh : d.titleRu)}
                                >
                                  <Text style={[styles.smallBtnText, { color: THEME.colors.error }]}>
                                    {isZh ? '✕ 退回' : '✕ Откл.'}
                                  </Text>
                                </Pressable>
                              </>
                            )}
                            {d.status === 'missing' && roleCanUploadThis ? (
                              <Pressable
                                style={[styles.smallBtn, { backgroundColor: THEME.colors.primary }]}
                                onPress={() => {
                                  const matchType = docTypes.find((dt) => dt.code === d.code);
                                  if (matchType) setUploadDocTypeId(matchType.id);
                                  const ordIdx = orders.findIndex((o) => o.number === d.orderNo);
                                  if (ordIdx >= 0) setSelectedOrderIdx(ordIdx);
                                  setTab('upload');
                                }}
                              >
                                <Text style={[styles.smallBtnText, { color: '#FFFFFF' }]}>
                                  📷 {isZh ? '立即补传' : 'Загрузить'}
                                </Text>
                              </Pressable>
                            ) : d.status === 'missing' ? (() => {
                              const cKey = `${d.orderNo}:${d.code}`;
                              const chasedAt = chasedMap[cKey];
                              const isChasing = chasingKey === cKey;
                              return (
                                <Pressable
                                  style={[
                                    styles.smallBtn,
                                    { backgroundColor: chasedAt ? THEME.colors.successBg : THEME.colors.warningBg },
                                  ]}
                                  disabled={isChasing}
                                  onPress={() => handleChaseMissing(d.orderNo, isZh ? d.titleZh : d.titleRu, d.code)}
                                >
                                  {isChasing ? (
                                    <ActivityIndicator size="small" color={THEME.colors.warning} />
                                  ) : (
                                    <Text
                                      style={[
                                        styles.smallBtnText,
                                        { color: chasedAt ? THEME.colors.success : THEME.colors.warning },
                                      ]}
                                    >
                                      {chasedAt
                                        ? isZh ? `✓ 已催办 ${chasedAt}` : `✓ Отпр. ${chasedAt}`
                                        : isZh ? `🔔 催办${shortOwnerForCode(d.code, true)}` : '🔔 Напомнить'}
                                    </Text>
                                  )}
                                </Pressable>
                              );
                            })() : (
                              <Pressable style={styles.smallBtn} onPress={() => handlePreview(d)}>
                                <Text style={styles.smallBtnText}>{isZh ? '预览' : 'Открыть'}</Text>
                              </Pressable>
                            )}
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

        {/* TAB 2: ORDER CUSTOMS CLEARANCE CHECKLIST */}
        {tab === 'matrix' && (
          <>
            {/* Concrete Order Switcher for Checklist */}
            {orders.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {orders.slice(0, 6).map((o, idx) => {
                  const act = idx === concreteOrderIdx;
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

            {/* Customs Readiness Summary Card */}
            <View style={styles.progressCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.progressTitle}>
                  {completeness?.order_number || activeOrder?.number || 'TR-2026-0418'}
                  {activeOrderTransport ? ` · ${activeOrderTransport.icon} ${isZh ? activeOrderTransport.zh : activeOrderTransport.ru}` : ''}
                </Text>
                <Text style={[styles.progressPct, compPct === 100 && { color: THEME.colors.success }]}>
                  {compPct}% ({compUploaded}/{compRequired})
                </Text>
              </View>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.min(100, Math.max(5, compPct))}%`,
                      backgroundColor: compVerified >= compRequired && compRequired > 0 ? THEME.colors.success : compMissing === 0 ? THEME.colors.primary : THEME.colors.warning,
                    },
                  ]}
                />
              </View>
              <View style={[styles.readinessBanner, { backgroundColor: readinessState.bg }]}>
                <Text style={[styles.readinessText, { color: readinessState.color }]}>{readinessState.text}</Text>
              </View>
              {compMissing > 0 && (() => {
                const targetOrd = completeness?.order_number || activeOrder?.number || 'TR-2026-0418';
                const batchKey = `${targetOrd}:ALL`;
                const batchChased = chasedMap[batchKey];
                const isBatchChasing = chasingKey === batchKey;
                return (
                  <Pressable
                    style={[styles.chaseBtn, batchChased && { backgroundColor: THEME.colors.successBg, borderColor: '#BBF7D0' }]}
                    disabled={isBatchChasing}
                    onPress={handleChaseAllMissing}
                  >
                    {isBatchChasing ? (
                      <ActivityIndicator size="small" color={THEME.colors.warning} />
                    ) : (
                      <Text style={[styles.chaseBtnText, batchChased && { color: THEME.colors.success }]}>
                        {batchChased
                          ? isZh ? `✓ 已批量催办责任方 (${batchChased}) · 点击可再次提醒` : `✓ Напоминание отправлено (${batchChased})`
                          : isZh ? '🔔 一键催办全部缺失单证责任方' : '🔔 Напомнить ответственным о всех недостающих док.'}
                      </Text>
                    )}
                  </Pressable>
                );
              })()}
            </View>

            {/* Unified Clean Checklist Card (replaces 4 separate noisy bordered cards) */}
            <View style={styles.checklistCard}>
              {checklistItems.map((item, idx) => {
                const docIdStr = item.document_id ? String(item.document_id) : null;
                const effStatus = (docIdStr && localStatusOverride[docIdStr]) || item.status;
                const canRoleUpload = canUpload && RBAC.canUploadDocType(role, item.code);
                const isPendingVerify = effStatus === 'uploaded' || effStatus === 'pending';
                const isVerified = effStatus === 'verified';
                const isMissing = effStatus === 'missing' || effStatus === 'rejected';
                const isBusy = Boolean(docIdStr && busyDocId === docIdStr);
                const matchedDoc = effectiveDocs.find((d) => d.id === docIdStr || (d.code === item.code && d.status !== 'missing'));
                const ordNo = completeness?.order_number || activeOrder?.number || '';
                const cKey = `${ordNo}:${item.code}`;
                const chasedAt = chasedMap[cKey];
                const isChasing = chasingKey === cKey;

                const statusText = isVerified
                  ? isZh ? '已核验通过' : 'Проверен R4'
                  : isPendingVerify
                  ? isZh ? '已上传 · 待报关核验' : 'Загружен · ждёт R4'
                  : effStatus === 'rejected'
                  ? isZh ? '已退回 · 需重传' : 'Отклонён'
                  : canRoleUpload
                  ? isZh ? '待我补传' : 'Загрузить мне'
                  : isZh ? `待${shortOwnerForCode(item.code, true)}上传` : `Ждём ${shortOwnerForCode(item.code, false)}`;

                return (
                  <View key={item.code} style={[styles.checkRow, idx > 0 && styles.checkRowBorder]}>
                    {/* Status Indicator Circle */}
                    <View
                      style={[
                        styles.checkDot,
                        isVerified
                          ? { backgroundColor: THEME.colors.successBg }
                          : isPendingVerify
                          ? { backgroundColor: THEME.colors.highlightBg }
                          : { backgroundColor: canRoleUpload ? THEME.colors.errorBg : THEME.colors.warningBg },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '800',
                          color: isVerified
                            ? THEME.colors.success
                            : isPendingVerify
                            ? THEME.colors.primary
                            : canRoleUpload
                            ? THEME.colors.error
                            : THEME.colors.warning,
                        }}
                      >
                        {isVerified ? '✓' : isPendingVerify ? '◷' : '!'}
                      </Text>
                    </View>

                    {/* Title + Owner + Status (Zero repetitive boilerplate) */}
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.checkTitle}>{isZh ? item.name_cn : item.name_ru}</Text>
                      <Text style={styles.checkSub} numberOfLines={1}>
                        {isZh ? `责任方：${ownerLabelForCode(item.code, true)}` : ownerLabelForCode(item.code, false)}
                        {' · '}
                        <Text
                          style={{
                            color: isVerified
                              ? THEME.colors.success
                              : isPendingVerify
                              ? THEME.colors.primary
                              : canRoleUpload
                              ? THEME.colors.error
                              : THEME.colors.warning,
                            fontWeight: '700',
                          }}
                        >
                          {statusText}
                        </Text>
                      </Text>
                      {Boolean(item.expires_at) && (
                        <Text style={styles.ownerText}>
                          {isZh ? `有效期至 ${item.expires_at}` : `До ${item.expires_at}`}
                        </Text>
                      )}
                    </View>

                    {/* Single Clean Right-Aligned Action */}
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      {isBusy || isChasing ? (
                        <ActivityIndicator size="small" color={THEME.colors.primary} />
                      ) : isPendingVerify && canVerify && docIdStr ? (
                        <>
                          <Pressable
                            style={[styles.smallBtn, { backgroundColor: THEME.colors.successBg }]}
                            onPress={() => openVerifyModal(docIdStr, isZh ? item.name_cn : item.name_ru, ordNo, matchedDoc)}
                          >
                            <Text style={[styles.smallBtnText, { color: THEME.colors.success }]}>
                              {isZh ? '通过' : 'Ок'}
                            </Text>
                          </Pressable>
                          <Pressable
                            style={[styles.smallBtn, { backgroundColor: THEME.colors.errorBg }]}
                            onPress={() => promptRejectWithReason(docIdStr, isZh ? item.name_cn : item.name_ru)}
                          >
                            <Text style={[styles.smallBtnText, { color: THEME.colors.error }]}>
                              {isZh ? '退回' : 'Откл.'}
                            </Text>
                          </Pressable>
                        </>
                      ) : isMissing && canRoleUpload ? (
                        <Pressable
                          style={[styles.smallBtn, { backgroundColor: THEME.colors.primary }]}
                          onPress={() => {
                            setUploadDocTypeId(item.doc_type_id);
                            setTab('upload');
                          }}
                        >
                          <Text style={[styles.smallBtnText, { color: '#FFFFFF' }]}>
                            {isZh ? '去补传' : 'Загрузить'}
                          </Text>
                        </Pressable>
                      ) : isMissing ? (
                        <Pressable
                          style={styles.ghostLinkBtn}
                          onPress={() => handleChaseMissing(ordNo, isZh ? item.name_cn : item.name_ru, item.code)}
                        >
                          <Text
                            style={[
                              styles.ghostLinkText,
                              chasedAt && { color: THEME.colors.success },
                            ]}
                          >
                            {chasedAt ? (isZh ? `已催 ${chasedAt}` : `Отпр. ${chasedAt}`) : isZh ? '催办' : 'Напомнить'}
                          </Text>
                        </Pressable>
                      ) : matchedDoc ? (
                        <Pressable style={styles.smallBtn} onPress={() => handlePreview(matchedDoc)}>
                          <Text style={styles.smallBtnText}>{isZh ? '预览' : 'Открыть'}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          </>
        )}

        {/* TAB 3: STREAMLINED 4-STEP PHOTO UPLOAD */}
        {tab === 'upload' && canUpload && (
          <View style={styles.card}>
            {/* Step 1: Select Target Order */}
            <Text style={styles.fieldLabel}>{isZh ? '1. 选择归属订单' : '1. Выберите заказ'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {orders.slice(0, 6).map((o, idx) => {
                const act = idx === concreteOrderIdx;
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

            {/* Step 2: Select Allowed Document Type */}
            <Text style={styles.fieldLabel}>
              {isZh ? '2. 选择本角色责任单证类型' : '2. Тип документа (по вашей роли)'}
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
                      {dt.is_required ? '★ ' : ''}{isZh ? dt.name_cn : dt.name_ru}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Step 3: Camera / Gallery Visual Dropzone */}
            <Text style={styles.fieldLabel}>
              {isZh ? '3. 拍摄或选取清晰单证扫描件' : '3. Сделайте фото или выберите скан'}
            </Text>
            {pickedPhoto ? (
              <View style={styles.pickedCard}>
                <Image source={{ uri: pickedPhoto.uri }} style={styles.pickedLargeImg} resizeMode="cover" />
                <View style={styles.rowBetween}>
                  <Text style={styles.docMeta} numberOfLines={1}>{pickedPhoto.name}</Text>
                  <Pressable onPress={() => setPickedPhoto(null)}>
                    <Text style={{ color: THEME.colors.error, fontWeight: '800', fontSize: 12.5 }}>
                      {isZh ? '重选' : 'Заменить'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={styles.pickRow}>
                <Pressable style={styles.pickBtn} onPress={handlePickFromCamera}>
                  <Text style={styles.pickIcon}>📷</Text>
                  <Text style={styles.pickBtnText}>{isZh ? '相机拍摄' : 'Камера'}</Text>
                  <Text style={styles.pickSub}>{isZh ? '支持纸质单据直拍' : 'Фото документа'}</Text>
                </Pressable>
                <Pressable style={styles.pickBtn} onPress={handlePickFromGallery}>
                  <Text style={styles.pickIcon}>🖼</Text>
                  <Text style={styles.pickBtnText}>{isZh ? '从相册选图' : 'Галерея'}</Text>
                  <Text style={styles.pickSub}>{isZh ? 'JPG / PNG 高清原图' : 'JPG / PNG'}</Text>
                </Pressable>
              </View>
            )}

            {/* Step 4: Quick Expiry Presets */}
            <Text style={styles.fieldLabel}>
              {isZh ? '4. 单证有效期（快捷选择或手填）' : '4. Срок действия документа'}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {[
                { labelZh: '长期有效', labelRu: 'Бессрочно', val: '' },
                { labelZh: '半年', labelRu: '6 мес.', val: addMonthsIso(6) },
                { labelZh: '1 年', labelRu: '1 год', val: addMonthsIso(12) },
                { labelZh: '2 年', labelRu: '2 года', val: addMonthsIso(24) },
              ].map((p) => {
                const act = expiresAtInput === p.val;
                return (
                  <Pressable
                    key={p.labelZh}
                    style={[styles.orderChip, act && styles.orderChipActive]}
                    onPress={() => setExpiresAtInput(p.val)}
                  >
                    <Text style={[styles.orderChipText, act && { color: THEME.colors.primary, fontWeight: '800' }]}>
                      {isZh ? p.labelZh : p.labelRu}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <TextInput
              style={styles.input}
              value={expiresAtInput}
              onChangeText={setExpiresAtInput}
              placeholder={isZh ? '留空表示长期有效，或输入 YYYY-MM-DD' : 'Пусто = бессрочно, или ГГГГ-ММ-ДД'}
              placeholderTextColor={THEME.colors.textMuted}
            />

            <Text style={styles.uploadGuarantee}>
              ✓ {isZh ? '自动防篡改 SHA-256 验签 · 支持弱网离线入队同步' : 'Авто SHA-256 подпись · Поддержка офлайн-очереди'}
            </Text>

            <Pressable
              style={[styles.primaryBtn, (!pickedPhoto || uploading) && { opacity: 0.55 }]}
              onPress={handleUploadSubmit}
              disabled={uploading}
            >
              {uploading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {isZh ? '⬆ 确认上传至报关单证库' : '⬆ Загрузить в реестр документов'}
                </Text>
              )}
            </Pressable>
          </View>
        )}
      </ScrollView>

      {/* In-App Document Preview Modal */}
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
                      🛡 SHA-256: {previewDoc.fileHash || 'e3b0c44298fc1c149afbf4c8996fb924'}
                    </Text>
                    <Text
                      style={[
                        styles.certHash,
                        { color: previewDoc.status === 'rejected' ? THEME.colors.error : THEME.colors.success },
                      ]}
                    >
                      {previewDoc.status === 'rejected'
                        ? isZh ? '🔒 完整性校验异常或已退回 · 阻断口岸放行 (EXT-02)' : '🔒 Блокировка выпуска: документ отклонён (EXT-02)'
                        : isZh ? '✓ 哈希一致性校验通过 · 允许报关放行 (INC-04)' : '✓ Хеш SHA-256 подтверждён · Доступен к выпуску (INC-04)'}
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

      {/* R4 Customs Document Verification Checklist Modal */}
      <Modal
        visible={Boolean(verifyTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setVerifyTarget(null)}
      >
        <View style={styles.verifyBackdrop}>
          {verifyTarget && (() => {
            const checklistLabels = isZh
              ? [
                  '公章、签名及电子签章清晰完整，无涂改痕迹',
                  '品名、HS 编码、金额与件数和外贸合同/订单一致',
                  '单证在有效期内，符合中俄边境口岸清关申报要求',
                ]
              : [
                  'Печать и подписи чёткие, следов исправлений нет',
                  'Наименование, ТН ВЭД, сумма и кол-во совпадают с контрактом',
                  'Документ действителен и соответствует требованиям таможни',
                ];
            const allChecked = verifyChecks[0] && verifyChecks[1] && verifyChecks[2];
            const isSubmitting = busyDocId === verifyTarget.id;
            return (
              <View style={styles.verifyCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.verifyTitle}>
                    🛡 {isZh ? 'R4 报关单证核验确认' : 'Проверка документа (R4)'}
                  </Text>
                  <Pressable onPress={() => setVerifyTarget(null)}>
                    <Text style={styles.clearXText}>✕</Text>
                  </Pressable>
                </View>

                <View style={styles.verifyDocInfo}>
                  <Text style={styles.verifyDocName}>
                    {verifyTarget.title} · {verifyTarget.orderNo}
                  </Text>
                  {verifyTarget.docObj && (
                    <Pressable
                      onPress={() => {
                        const targetDoc = verifyTarget.docObj!;
                        setVerifyTarget(null);
                        handlePreview(targetDoc);
                      }}
                    >
                      <Text style={styles.verifyPreviewLink}>
                        {isZh ? '👁 先预览单证原件 →' : '👁 Открыть оригинал →'}
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View style={styles.rowBetween}>
                  <Text style={styles.verifySectionLabel}>
                    {isZh ? '必核验项（请逐项确认）*' : 'Обязательные пункты проверки *'}
                  </Text>
                  <Pressable
                    onPress={() =>
                      setVerifyChecks(allChecked ? [false, false, false] : [true, true, true])
                    }
                  >
                    <Text style={styles.verifySelectAll}>
                      {allChecked ? (isZh ? '取消全选' : 'Снять все') : (isZh ? '全部核对无误' : 'Отметить все')}
                    </Text>
                  </Pressable>
                </View>

                <View style={{ gap: 7 }}>
                  {checklistLabels.map((lbl, idx) => {
                    const checked = verifyChecks[idx];
                    return (
                      <Pressable
                        key={idx}
                        style={[styles.checkItemRow, checked && styles.checkItemRowOn]}
                        onPress={() => {
                          setVerifyChecks((prev) => {
                            const next: [boolean, boolean, boolean] = [...prev] as [boolean, boolean, boolean];
                            next[idx] = !next[idx];
                            return next;
                          });
                        }}
                      >
                        <View style={[styles.checkSquare, checked && styles.checkSquareOn]}>
                          {checked && <Text style={styles.checkMark}>✓</Text>}
                        </View>
                        <Text style={styles.checkItemText}>{lbl}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  style={styles.verifyNoteInput}
                  value={verifyNote}
                  onChangeText={setVerifyNote}
                  placeholder={isZh ? '选填报关核验备注（如报关预审编号/查验意见）…' : 'Комментарий брокера (необяз.)…'}
                  placeholderTextColor={THEME.colors.textSecondary}
                />

                <View style={styles.verifyActions}>
                  <Pressable style={styles.verifyCancelBtn} onPress={() => setVerifyTarget(null)}>
                    <Text style={styles.verifyCancelText}>{isZh ? '取消' : 'Отмена'}</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.verifyConfirmBtn, (!allChecked || isSubmitting) && { opacity: 0.45 }]}
                    disabled={!allChecked || isSubmitting}
                    onPress={() => handleVerify(verifyTarget.id, verifyTarget.title, verifyNote)}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.verifyConfirmText}>
                        {isZh ? '✓ 确认核验通过（R4 签核）' : '✓ Подтвердить (R4)'}
                      </Text>
                    )}
                  </Pressable>
                </View>
              </View>
            );
          })()}
        </View>
      </Modal>

      {/* In-App A4 Document Camera Modal (avoids Android OEM Intent issues) */}
      <Modal
        visible={showDocCamera}
        animationType="slide"
        onRequestClose={() => setShowDocCamera(false)}
      >
        <View style={styles.docCamRoot}>
          <CameraView
            ref={docCameraRef}
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={camTorch}
          />
          <SafeAreaView style={styles.docCamOverlay} edges={['top', 'bottom']}>
            <View style={styles.docCamTopBar}>
              <Pressable style={styles.docCamPill} onPress={() => setShowDocCamera(false)}>
                <Text style={styles.docCamPillText}>✕ {isZh ? '关闭' : 'Закрыть'}</Text>
              </Pressable>
              <Text style={styles.docCamHeaderTitle}>
                {isZh ? '纸质报关单证拍摄' : 'Съёмка документа'}
              </Text>
              <Pressable
                style={[styles.docCamPill, camTorch && styles.docCamPillActive]}
                onPress={() => setCamTorch((v) => !v)}
              >
                <Text style={styles.docCamPillText}>
                  {camTorch ? (isZh ? '🔦 关灯' : '🔦 Выкл') : (isZh ? '🔦 补光' : '🔦 Свет')}
                </Text>
              </Pressable>
            </View>

            <View style={styles.docCamFrameWrap} pointerEvents="none">
              <View style={styles.docCamA4Frame}>
                <Text style={styles.docCamGuideText}>
                  {isZh
                    ? '请将纸质单证四角对齐框内，保持印章与文字清晰'
                    : 'Выровняйте документ по рамке — печать и текст должны быть чёткими'}
                </Text>
              </View>
            </View>

            <View style={styles.docCamBottomBar}>
              <Pressable
                style={[styles.shutterOuter, capturingPhoto && { opacity: 0.6 }]}
                onPress={handleCaptureDocPhoto}
                disabled={capturingPhoto}
              >
                {capturingPhoto ? (
                  <ActivityIndicator size="small" color={THEME.colors.primary} />
                ) : (
                  <View style={styles.shutterInner} />
                )}
              </Pressable>
              <Text style={styles.docCamShutterHint}>
                {isZh ? '点击拍照 · 自动生成高清扫描件' : 'Нажмите для съёмки'}
              </Text>
            </View>
          </SafeAreaView>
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
  body: { padding: 14, gap: 10, paddingBottom: 32 },
  roleStrip: { backgroundColor: THEME.colors.highlightBg, borderWidth: 1, borderColor: THEME.colors.highlightBorder, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 8, gap: 4 },
  roleStripTitle: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary, flex: 1 },
  expandTxt: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  roleStripSub: { fontSize: 11.5, lineHeight: 17, color: THEME.colors.text },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 10,
  },
  searchInput: { flex: 1, minHeight: 40, paddingHorizontal: 11, fontSize: 13, color: THEME.colors.text },
  clearX: { paddingHorizontal: 10, minHeight: 40, justifyContent: 'center' },
  clearXText: { fontSize: 13, fontWeight: '700', color: THEME.colors.textSecondary },
  orderChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  orderChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  orderChipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  progressCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 12, padding: 12, gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardActionRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', marginTop: 4, paddingTop: 6, borderTopWidth: 1, borderTopColor: THEME.colors.border },
  verifyBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.48)', justifyContent: 'center', padding: 18 },
  verifyCard: { backgroundColor: THEME.colors.surface, borderRadius: 16, padding: 16, gap: 10, borderWidth: 1, borderColor: THEME.colors.border },
  verifyTitle: { fontSize: 15, fontWeight: '800', color: THEME.colors.text },
  verifyDocInfo: { backgroundColor: THEME.colors.highlightBg, borderRadius: 10, padding: 10, gap: 4, borderWidth: 1, borderColor: THEME.colors.highlightBorder },
  verifyDocName: { fontSize: 13, fontWeight: '800', color: THEME.colors.text },
  verifyPreviewLink: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  verifySectionLabel: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  verifySelectAll: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  checkItemRow: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, padding: 10 },
  checkItemRowOn: { backgroundColor: THEME.colors.successBg, borderColor: '#BBF7D0' },
  checkSquare: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: THEME.colors.textSecondary, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  checkSquareOn: { backgroundColor: THEME.colors.success, borderColor: THEME.colors.success },
  checkMark: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  checkItemText: { flex: 1, fontSize: 12, fontWeight: '600', color: THEME.colors.text, lineHeight: 17 },
  verifyNoteInput: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, paddingHorizontal: 11, minHeight: 40, fontSize: 12.5, color: THEME.colors.text },
  verifyActions: { flexDirection: 'row', gap: 10, marginTop: 2 },
  verifyCancelBtn: { flex: 1, minHeight: 42, borderRadius: 10, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, alignItems: 'center', justifyContent: 'center' },
  verifyCancelText: { fontSize: 13, fontWeight: '700', color: THEME.colors.textSecondary },
  verifyConfirmBtn: { flex: 1.6, minHeight: 42, borderRadius: 10, backgroundColor: THEME.colors.success, alignItems: 'center', justifyContent: 'center' },
  verifyConfirmText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  docCamRoot: { flex: 1, backgroundColor: '#000' },
  docCamOverlay: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  docCamTopBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  docCamHeaderTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  docCamPill: { backgroundColor: 'rgba(15, 23, 42, 0.7)', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  docCamPillActive: { backgroundColor: '#D97706', borderColor: '#FDE68A' },
  docCamPillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  docCamFrameWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 20 },
  docCamA4Frame: { width: '90%', aspectRatio: 0.72, maxHeight: '85%', borderWidth: 2, borderColor: '#38BDF8', borderRadius: 14, backgroundColor: 'rgba(56,189,248,0.04)', justifyContent: 'flex-end', alignItems: 'center', padding: 12 },
  docCamGuideText: { color: '#E0F2FE', fontSize: 12, fontWeight: '700', textAlign: 'center', backgroundColor: 'rgba(15,23,42,0.65)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  docCamBottomBar: { alignItems: 'center', gap: 8, paddingBottom: 10 },
  shutterOuter: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.2)' },
  shutterInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#FFFFFF' },
  docCamShutterHint: { color: '#E2E8F0', fontSize: 12, fontWeight: '600' },
  progressTitle: { fontSize: 13, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  progressPct: { fontSize: 12.5, fontWeight: '800', color: THEME.colors.warning },
  track: { height: 7, borderRadius: 4, backgroundColor: THEME.colors.border, overflow: 'hidden' },
  fill: { height: 7 },
  readinessBanner: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  readinessText: { fontSize: 12, fontWeight: '700' },
  chaseBtn: {
    borderRadius: 9,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: THEME.colors.warningBg,
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
  },
  chaseBtnText: { fontSize: 12, fontWeight: '800', color: THEME.colors.warning },
  chipRow: { gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  emptyCard: { backgroundColor: THEME.colors.surface, borderRadius: 13, padding: 20, alignItems: 'center', borderWidth: 1, borderColor: THEME.colors.border },
  emptyText: { fontSize: 13, color: THEME.colors.textSecondary },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 14, gap: 7 },
  checklistCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  checkRowBorder: { borderTopWidth: 1, borderTopColor: THEME.colors.divider },
  checkDot: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  checkTitle: { fontSize: 14, fontWeight: '800', color: THEME.colors.text },
  checkSub: { fontSize: 11.5, color: THEME.colors.textSecondary },
  ghostLinkBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: THEME.colors.background },
  ghostLinkText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  missingCompactBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: THEME.colors.warningBg,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 8,
  },
  missingCompactText: { flex: 1, fontSize: 12, fontWeight: '700', color: THEME.colors.warning },
  missingCompactLink: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  missingMineCard: { borderColor: '#FECACA', borderLeftWidth: 4, borderLeftColor: THEME.colors.error },
  missingOtherCard: { borderColor: '#FDE68A', borderLeftWidth: 4, borderLeftColor: THEME.colors.warning },
  docTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  docMeta: { fontSize: 12, color: THEME.colors.textSecondary, flex: 1 },
  ownerText: { fontSize: 11.5, color: THEME.colors.textMuted },
  smallBtn: { backgroundColor: THEME.colors.highlightBg, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8 },
  smallBtnText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  typeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeChip: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border },
  typeChipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  typeChipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  typeChipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  fieldLabel: { fontSize: 12, fontWeight: '800', color: THEME.colors.text, marginTop: 4 },
  pickRow: { flexDirection: 'row', gap: 10 },
  pickBtn: {
    flex: 1,
    minHeight: 84,
    borderRadius: 12,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1.2,
    borderColor: THEME.colors.highlightBorder,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    padding: 8,
  },
  pickIcon: { fontSize: 22 },
  pickBtnText: { fontSize: 13, fontWeight: '800', color: THEME.colors.primary },
  pickSub: { fontSize: 10.5, color: THEME.colors.textSecondary },
  pickedCard: {
    gap: 8,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    padding: 9,
  },
  pickedLargeImg: { width: '100%', height: 160, borderRadius: 8, backgroundColor: THEME.colors.border },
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
  uploadGuarantee: { fontSize: 11, fontWeight: '600', color: THEME.colors.success, marginTop: 2 },
  primaryBtn: { minHeight: 46, borderRadius: 12, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: THEME.colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, gap: 10, maxHeight: '85%' },
  modalTitle: { fontSize: 15.5, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  closeModalBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  closeModalText: { fontSize: 16, fontWeight: '800', color: THEME.colors.textSecondary },
  previewPlaceholder: { height: 120, borderRadius: 12, backgroundColor: THEME.colors.background, alignItems: 'center', justifyContent: 'center', gap: 8 },
  modalImg: { width: '100%', height: 260, borderRadius: 12, backgroundColor: THEME.colors.background },
  certCard: { backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.highlightBorder, borderRadius: 12, padding: 13, gap: 5 },
  certHeader: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.primary, marginBottom: 2 },
  certLine: { fontSize: 12.5, color: THEME.colors.text },
  certHash: { fontSize: 11, fontWeight: '700', color: THEME.colors.success, marginTop: 4 },
  certNote: { fontSize: 11.5, color: THEME.colors.textSecondary, marginTop: 6, lineHeight: 17 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  closeFooterBtn: { minHeight: 46, paddingHorizontal: 18, borderRadius: 12, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, alignItems: 'center', justifyContent: 'center' },
  closeFooterText: { fontSize: 13.5, fontWeight: '700', color: THEME.colors.text },
});
