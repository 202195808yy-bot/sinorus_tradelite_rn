import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Switch,
  Vibration,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import { CameraView, useCameraPermissions, BarcodeScanningResult } from 'expo-camera';
import { AccessDeniedCard } from '../components/AccessDeniedCard';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { storage } from '../services/storage';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { UserRole } from '../types/models';
import { RBAC } from '../utils/rbac';

type ScanCheckpointKey = 'PACKAGING' | 'DISPATCH' | 'CUSTOMS' | 'WAREHOUSE';

const SCAN_CHECKPOINTS: { key: ScanCheckpointKey; icon: string; zh: string; ru: string }[] = [
  { key: 'PACKAGING', icon: '📦', zh: '出厂打包绑码', ru: 'Упаковка' },
  { key: 'DISPATCH', icon: '🚛', zh: '提货装柜核对', ru: 'Погрузка' },
  { key: 'CUSTOMS', icon: '🛃', zh: '口岸查验核对', ru: 'Досмотр КПП' },
  { key: 'WAREHOUSE', icon: '📍', zh: '目的仓点验', ru: 'Склад РФ' },
];

function checkpointsForRole(role: UserRole) {
  if (role === 'R2_SUPPLIER') {
    return SCAN_CHECKPOINTS.filter((c) => c.key === 'PACKAGING' || c.key === 'DISPATCH');
  }
  if (role === 'R3_LOGISTICS') {
    return SCAN_CHECKPOINTS.filter((c) => c.key === 'DISPATCH' || c.key === 'WAREHOUSE');
  }
  if (role === 'R4_CUSTOMS') {
    return SCAN_CHECKPOINTS.filter((c) => c.key === 'CUSTOMS');
  }
  return SCAN_CHECKPOINTS;
}

function defaultCheckpointForRole(role: UserRole): ScanCheckpointKey {
  if (role === 'R3_LOGISTICS') return 'DISPATCH';
  if (role === 'R4_CUSTOMS') return 'CUSTOMS';
  return 'PACKAGING';
}

function makeUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface ScannedCarton {
  id: string;
  code: string;
  displayLabel?: string;
  format: string;
  checkpointKey?: ScanCheckpointKey;
  checkpointLabel: string;
  orderNo: string;
  scannedAt: string;
  synced?: boolean;
}

function localizeCheckpointLabel(item: ScannedCarton, isZh: boolean): string {
  const byKey = item.checkpointKey ? SCAN_CHECKPOINTS.find((c) => c.key === item.checkpointKey) : undefined;
  if (byKey) return `${byKey.icon} ${isZh ? byKey.zh : byKey.ru}`;
  const raw = item.checkpointLabel || '';
  const inferred = SCAN_CHECKPOINTS.find((c) => raw.includes(c.zh) || raw.includes(c.ru));
  if (inferred) return `${inferred.icon} ${isZh ? inferred.zh : inferred.ru}`;
  return raw;
}

// Module-level session cache for 0ms instant restore on re-entry (backed by SecureStore via storage.ts)
let cachedBoundItems: ScannedCarton[] = [];
let cachedTargetBoxes: Record<string, number> = {};

interface ScanVerifyResult {
  matchedType: string;
  titleZh: string;
  titleRu: string;
  orderNumber?: string;
  targetRoute?: string;
}

/** Parse Russian 54-ФЗ fiscal receipt QR (t=...&s=...&fn=...) or clean long QR strings */
function parseScannedSummary(raw: string, isZh: boolean): { display: string; shortCode: string } {
  const mSum = raw.match(/(?:^|&)s=([\d.]+)/);
  const mTime = raw.match(/(?:^|&)t=(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})/);
  const mFn = raw.match(/(?:^|&)fn=(\d+)/);
  if (mSum && mFn) {
    const dt = mTime ? `${mTime[1]}-${mTime[2]}-${mTime[3]} ${mTime[4]}:${mTime[5]}` : '';
    const shortCode = `ФН-${mFn[1].slice(-6)}`;
    const display = isZh
      ? `🧾 俄方票据 QR · ${mSum[1]} ₽${dt ? ` · ${dt}` : ''} (${shortCode})`
      : `🧾 Чек 54-ФЗ · ${mSum[1]} ₽${dt ? ` · ${dt}` : ''} (${shortCode})`;
    return { display, shortCode };
  }
  const mUrl = raw.match(/^https?:\/\/(?:www\.)?([^/\s]+)(\/[^\s]*)?/i);
  if (mUrl) {
    const host = mUrl[1];
    const path = mUrl[2] ? (mUrl[2].length > 14 ? `${mUrl[2].slice(0, 14)}…` : mUrl[2]) : '';
    const display = `🔗 ${host}${path}`;
    return { display, shortCode: host };
  }
  const trimmed = raw.length > 32 ? `${raw.slice(0, 32)}…` : raw;
  return { display: trimmed, shortCode: trimmed };
}

const OFFLINE_LABEL_DICT = [
  { ru: 'Хрупкий груз · Осторожно', zh: '易碎品 · 小心轻放', tag: '警示' },
  { ru: 'Не кантовать', zh: '切勿倒置 / 禁止翻滚', tag: '警示' },
  { ru: 'Беречь от влаги', zh: '防潮 / 怕湿', tag: '防护' },
  { ru: 'Верх · Не переворачивать', zh: '此面向上 · 切勿倒放', tag: '方向' },
  { ru: 'Штабелировать не более 4 ярусов', zh: '堆码层数极限：不超过 4 层', tag: '堆码' },
  { ru: 'Беречь от нагрева / солнца', zh: '防晒 / 远离热源', tag: '防护' },
  { ru: 'Вес брутто / Вес нетто (кг)', zh: '毛重 / 净重（公斤）', tag: '计量' },
  { ru: 'Место № 12/40', zh: '箱号 / 件号：第 12 件（共 40 件）', tag: '计量' },
  { ru: 'Станция назначения: Москва-Товарная', zh: '目的站：莫斯科货运站', tag: '运输' },
  { ru: 'Знак обращения ЕАС', zh: '欧亚海关联盟 EAC 认证标识', tag: '清关' },
];

export const ScannerScreen: React.FC = () => {
  const { lang, role, orders, shipments, apiOnline, addSyncOp, removeSyncOp, syncNowWithServer } = useApp();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const isFocused = useIsFocused();
  const isZh = lang === 'zh';

  const initialOrderNo = route?.params?.orderNo || orders[0]?.number || 'ORD-2026-0010';
  const [selectedOrderNo, setSelectedOrderNo] = useState<string>(initialOrderNo);
  const [checkpoint, setCheckpoint] = useState<ScanCheckpointKey>(defaultCheckpointForRole(role));
  const [targetBoxesMap, setTargetBoxesMap] = useState<Record<string, number>>(cachedTargetBoxes);
  const [scanMode, setScanMode] = useState<'camera' | 'manual'>('camera');
  const [permission, requestPermission] = useCameraPermissions();
  const [torchOn, setTorchOn] = useState(false);
  const [autoBind, setAutoBind] = useState(false);
  const [scanPaused, setScanPaused] = useState(false);
  const [code, setCode] = useState('');
  const [codeFormat, setCodeFormat] = useState('EAN-13 / QR');
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [verifyResult, setVerifyResult] = useState<ScanVerifyResult | null>(null);
  const [boundItems, setBoundItems] = useState<ScannedCarton[]>(cachedBoundItems);
  const [showOfflineTranslate, setShowOfflineTranslate] = useState(false);
  const [dictQuery, setDictQuery] = useState('');

  const updateBoundItems = (updater: (prev: ScannedCarton[]) => ScannedCarton[]) => {
    setBoundItems((prev) => {
      const next = updater(prev);
      cachedBoundItems = next;
      storage.saveScannedCartons(next).catch(() => {});
      return next;
    });
  };

  const targetBoxes = targetBoxesMap[selectedOrderNo] || 10;
  const setTargetBoxes = (n: number) => {
    setTargetBoxesMap((prev) => {
      const next = { ...prev, [selectedOrderNo]: n };
      cachedTargetBoxes = next;
      storage.saveTargetBoxes(next).catch(() => {});
      return next;
    });
  };

  // Hydrate from SecureStore on cold app launch
  useEffect(() => {
    let alive = true;
    (async () => {
      const [savedCartons, savedTargets] = await Promise.all([
        storage.loadScannedCartons(),
        storage.loadTargetBoxes(),
      ]);
      if (!alive) return;
      if (savedCartons.length > 0 && cachedBoundItems.length === 0) {
        cachedBoundItems = savedCartons as ScannedCarton[];
        setBoundItems(cachedBoundItems);
      }
      if (Object.keys(savedTargets).length > 0 && Object.keys(cachedTargetBoxes).length === 0) {
        cachedTargetBoxes = savedTargets;
        setTargetBoxesMap(cachedTargetBoxes);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const roleCheckpoints = useMemo(() => checkpointsForRole(role), [role]);
  const activeCheckpoint = roleCheckpoints.find((c) => c.key === checkpoint) || roleCheckpoints[0];

  // Multi-frame stability consensus + global cooldown to prevent noisy 1D barcode spam (e.g. creased CODE39)
  const lastAcceptedRef = useRef<{ value: string; ts: number }>({ value: '', ts: 0 });
  const stabilityRef = useRef<{ value: string; count: number; ts: number }>({ value: '', count: 0, ts: 0 });

  const runCodeVerification = async (rawVal: string) => {
    const clean = rawVal.trim();
    if (!clean) {
      setVerifyResult(null);
      return;
    }
    setVerifyingCode(true);
    try {
      const selectedOrderObj = orders.find((o) => o.number === selectedOrderNo);
      const orderIdNum = selectedOrderObj ? Number(selectedOrderObj.id) : undefined;
      if (apiOnline) {
        const res = await tradeApi.scanResolveBarcode(
          clean,
          orderIdNum && !Number.isNaN(orderIdNum) ? orderIdNum : undefined
        );
        setVerifyResult({
          matchedType: res?.matched_type || 'batch_barcode',
          titleZh: res?.title_zh || `核验为有效货箱码，可绑定至 ${selectedOrderNo}`,
          titleRu: res?.title_ru || `Код короба проверен для ${selectedOrderNo}`,
          orderNumber: res?.order_number,
          targetRoute: res?.target_route,
        });
        return;
      }
      // Offline local resolution against orders & shipments
      const hitOrder = orders.find((o) => o.number.toLowerCase() === clean.toLowerCase());
      const hitShip = shipments.find(
        (s) => s.number.toLowerCase() === clean.toLowerCase() || s.docRef.toLowerCase() === clean.toLowerCase()
      );
      if (hitOrder) {
        setVerifyResult({
          matchedType: 'order',
          titleZh: `本地匹配订单：${hitOrder.number}（${hitOrder.titleZh}）`,
          titleRu: `Найден заказ: ${hitOrder.number}`,
          orderNumber: hitOrder.number,
          targetRoute: 'orders',
        });
      } else if (hitShip) {
        setVerifyResult({
          matchedType: 'shipment',
          titleZh: `本地匹配运单/批次：${hitShip.number}（${hitShip.orderNo}）`,
          titleRu: `Найдена партия: ${hitShip.number} (${hitShip.orderNo})`,
          orderNumber: hitShip.orderNo,
          targetRoute: 'logistics',
        });
      } else {
        setVerifyResult({
          matchedType: 'batch_barcode',
          titleZh: `离线已识别新箱码，可绑定至 ${selectedOrderNo}（待联网复核）`,
          titleRu: `Код короба распознан офлайн для ${selectedOrderNo}`,
        });
      }
    } catch {
      setVerifyResult({
        matchedType: 'batch_barcode',
        titleZh: `已识别有效箱码，可绑定至 ${selectedOrderNo}`,
        titleRu: `Код готов к привязке к ${selectedOrderNo}`,
      });
    } finally {
      setVerifyingCode(false);
    }
  };

  useEffect(() => {
    if (route?.params?.orderNo) {
      setSelectedOrderNo(route.params.orderNo);
    }
  }, [route?.params?.orderNo]);

  const orderBoundItems = useMemo(
    () => boundItems.filter((item) => item.orderNo === selectedOrderNo),
    [boundItems, selectedOrderNo]
  );

  const filteredDict = useMemo(() => {
    const q = dictQuery.trim().toLowerCase();
    if (!q) return OFFLINE_LABEL_DICT;
    return OFFLINE_LABEL_DICT.filter(
      (row) =>
        row.ru.toLowerCase().includes(q) ||
        row.zh.toLowerCase().includes(q) ||
        row.tag.toLowerCase().includes(q)
    );
  }, [dictQuery]);

  if (!RBAC.canScanBarcode(role)) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <HeaderBar title={isZh ? '扫码识别与核验' : 'Сканирование кодов'} onBack={() => navigation.goBack()} />
        <AccessDeniedCard
          ucCode="UC-07"
          role={role}
          lang={lang}
          allowedZh="供应商 (R2)、物流运营商 (R3)、报关代理 (R4)"
          allowedRu="Поставщик (R2), Логист (R3), Таможня (R4)"
        />
      </SafeAreaView>
    );
  }

  const bindCodeToOrder = (rawValue: string, formatLabel: string) => {
    const clean = rawValue.trim();
    if (!clean) {
      feedback.toast(
        'warning',
        isZh ? '请先扫码或输入箱码' : 'Введите или отсканируйте код',
        isZh ? '箱码内容不能为空' : 'Поле кода не может быть пустым'
      );
      return;
    }

    const exists = boundItems.some((item) => item.orderNo === selectedOrderNo && item.code === clean);
    if (exists) {
      Vibration.vibrate([0, 60, 80, 60]);
      feedback.toast(
        'warning',
        isZh ? '重复箱码已拦截' : 'Дубликат кода отклонён',
        isZh ? `${clean} 已绑定至 ${selectedOrderNo}` : `${clean} уже привязан к ${selectedOrderNo}`
      );
      return;
    }

    Vibration.vibrate(45);
    const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const parsedZh = parseScannedSummary(clean, true);
    const parsedRu = parseScannedSummary(clean, false);
    const cpLabel = isZh ? `${activeCheckpoint.icon} ${activeCheckpoint.zh}` : `${activeCheckpoint.icon} ${activeCheckpoint.ru}`;
    const entry: ScannedCarton = {
      id: makeUuidV4(),
      code: clean,
      displayLabel: isZh ? parsedZh.display : parsedRu.display,
      format: formatLabel,
      checkpointKey: activeCheckpoint.key,
      checkpointLabel: cpLabel,
      orderNo: selectedOrderNo,
      scannedAt: nowStr,
    };

    const nextCount = orderBoundItems.length + 1;
    updateBoundItems((prev) => [entry, ...prev]);
    addSyncOp({
      id: entry.id,
      op: 'INSERT · tracking_events',
      orderNo: selectedOrderNo,
      time: nowStr,
      status: 'pending',
      titleZh: `[${activeCheckpoint.zh}] ${parsedZh.display}`,
      titleRu: `[${activeCheckpoint.ru}] ${parsedRu.display}`,
    });

    if (nextCount === targetBoxes) {
      feedback.toast(
        'success',
        isZh ? `🎉 本批 ${targetBoxes} 箱全部点验齐套！` : `🎉 Все ${targetBoxes} мест проверены!`,
        isZh ? `${selectedOrderNo} · 可一键同步并推进订单阶段` : `${selectedOrderNo} · Готово к синхронизации`
      );
    } else {
      feedback.toast(
        'success',
        isZh ? `已点验 ${nextCount} / ${targetBoxes} 箱` : `Проверено ${nextCount} / ${targetBoxes}`,
        `${activeCheckpoint.zh} · ${isZh ? parsedZh.shortCode : parsedRu.shortCode}`
      );
    }
  };

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    if (scanPaused) return;
    const raw = String(result.data || '').trim();
    if (!raw) return;

    const now = Date.now();
    const fmt = String(result.type || 'QR').toUpperCase();

    // 1) Global 1.8s cooldown after any accepted scan so creased barcodes can't spam
    if (now - lastAcceptedRef.current.ts < 1800) {
      return;
    }

    // 2) For 1D barcodes (especially CODE39 without checksum), require 2 identical frames within 1.2s
    const isQr = fmt.includes('QR');
    if (!isQr) {
      const prev = stabilityRef.current;
      if (prev.value === raw && now - prev.ts < 1200) {
        stabilityRef.current = { value: raw, count: prev.count + 1, ts: now };
      } else {
        stabilityRef.current = { value: raw, count: 1, ts: now };
        return;
      }
      if (stabilityRef.current.count < 2) {
        return;
      }
    }

    // Accepted stable scan
    lastAcceptedRef.current = { value: raw, ts: now };
    stabilityRef.current = { value: '', count: 0, ts: 0 };

    setCode(raw);
    setCodeFormat(fmt);

    if (autoBind) {
      bindCodeToOrder(raw, fmt);
    } else {
      Vibration.vibrate(40);
      setScanPaused(true);
      runCodeVerification(raw);
      const parsed = parseScannedSummary(raw, isZh);
      feedback.toast(
        'info',
        isZh ? `识别成功 (${fmt})` : `Распознан (${fmt})`,
        isZh ? `正在核验并等待绑定：${parsed.shortCode}` : `Проверка кода: ${parsed.shortCode}`
      );
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <HeaderBar title={isZh ? '扫码识别与核验' : 'Сканирование кодов'} onBack={() => navigation.goBack()} />

      <ScrollView contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled">
        {/* Mode Switch: Real Camera vs Manual/Demo Input */}
        <View style={styles.modeSwitch}>
          <Pressable
            style={[styles.modeTab, scanMode === 'camera' && styles.modeTabActive]}
            onPress={() => {
              setScanMode('camera');
              setScanPaused(false);
            }}
          >
            <Text style={[styles.modeTabText, scanMode === 'camera' && styles.modeTabTextActive]}>
              📷 {isZh ? '真机摄像头扫码' : 'Камера (EAN/QR)'}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.modeTab, scanMode === 'manual' && styles.modeTabActive]}
            onPress={() => setScanMode('manual')}
          >
            <Text style={[styles.modeTabText, scanMode === 'manual' && styles.modeTabTextActive]}>
              ⌨️ {isZh ? '手工补录 / 演示' : 'Вручную / Демо'}
            </Text>
          </Pressable>
        </View>

        {/* Target Order Selector */}
        {orders.length > 0 && (
          <View style={{ gap: 6 }}>
            <Text style={styles.sectionLabel}>
              {isZh ? `当前绑定目标订单（已扫 ${orderBoundItems.length} 箱）` : `Целевой заказ (отсканировано: ${orderBoundItems.length})`}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {orders.slice(0, 8).map((o) => {
                const act = selectedOrderNo === o.number;
                const count = boundItems.filter((b) => b.orderNo === o.number).length;
                return (
                  <Pressable
                    key={o.id}
                    style={[styles.orderChip, act && styles.orderChipActive]}
                    onPress={() => setSelectedOrderNo(o.number)}
                  >
                    <Text style={[styles.orderChipText, act && { color: THEME.colors.primary, fontWeight: '800' }]}>
                      {o.number}{count > 0 ? ` (${count})` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Role-Aware Scan Checkpoint Selector (scoped strictly to current role's duties) */}
        <View style={styles.cpRow}>
          <Text style={styles.sectionLabel}>
            {isZh ? '业务环节：' : 'Этап:'}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {roleCheckpoints.map((cp) => {
              const act = activeCheckpoint.key === cp.key;
              return (
                <Pressable
                  key={cp.key}
                  style={[styles.orderChip, act && styles.cpChipActive]}
                  onPress={() => setCheckpoint(cp.key)}
                >
                  <Text style={[styles.orderChipText, act && { color: '#FFFFFF', fontWeight: '800' }]}>
                    {cp.icon} {isZh ? cp.zh : cp.ru}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Camera Viewfinder OR Manual Input Card */}
        {scanMode === 'camera' ? (
          <View style={styles.cameraBox}>
            {!permission?.granted ? (
              <View style={styles.permCard}>
                <Text style={styles.permIcon}>📷</Text>
                <Text style={styles.permTitle}>
                  {isZh ? '需要摄像头权限扫描货箱条码 / 二维码' : 'Нужен доступ к камере для сканирования'}
                </Text>
                <Text style={styles.permSub}>
                  {isZh
                    ? '支持 EAN-13、Code128、QR 码实时识别，弱网环境自动写入离线缓冲队列。'
                    : 'Поддержка EAN-13, Code128 и QR в офлайн-режиме.'}
                </Text>
                <Pressable style={styles.permBtn} onPress={requestPermission}>
                  <Text style={styles.permBtnText}>
                    {isZh ? '授权并开启摄像头' : 'Разрешить камеру'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.cameraWrap}>
                {isFocused && (
                  <CameraView
                    style={StyleSheet.absoluteFill}
                    facing="back"
                    enableTorch={torchOn}
                    barcodeScannerSettings={{
                      barcodeTypes: ['ean13', 'ean8', 'qr', 'code128', 'code39', 'upc_a', 'upc_e'],
                    }}
                    onBarcodeScanned={scanPaused ? undefined : handleBarcodeScanned}
                  />
                )}
                <View style={styles.overlayTop}>
                  <Text style={styles.overlayHint}>
                    {scanPaused
                      ? isZh ? '已暂停识别 · 点击继续扫下一箱' : 'Пауза · Нажмите для продолжения'
                      : isZh ? '将货箱条码 / 二维码对准取景框' : 'Наведите камеру на штрихкод / QR'}
                  </Text>
                </View>
                <View style={styles.reticle} pointerEvents="none" />
                <View style={styles.overlayBottom}>
                  <Pressable
                    style={[styles.camToolBtn, torchOn && styles.camToolBtnActive]}
                    onPress={() => setTorchOn((v) => !v)}
                  >
                    <Text style={styles.camToolText}>
                      {torchOn ? (isZh ? '🔦 关补光' : '🔦 Выкл') : (isZh ? '🔦 补光灯' : '🔦 Свет')}
                    </Text>
                  </Pressable>
                  <Pressable
                    style={styles.camToolBtn}
                    onPress={() => setScanPaused((v) => !v)}
                  >
                    <Text style={styles.camToolText}>
                      {scanPaused ? (isZh ? '▶ 继续扫' : '▶ Скан') : (isZh ? '⏸ 暂停' : '⏸ Пауза')}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Continuous Scan Toggle */}
            <View style={styles.autoBindRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.autoBindTitle}>
                  {isZh ? '连续扫箱自动绑定' : 'Непрерывное сканирование'}
                </Text>
                <Text style={styles.autoBindSub}>
                  {isZh ? '开启后扫到新码自动入列并防重，适合批量装柜' : 'Авто-привязка с защитой от дубликатов'}
                </Text>
              </View>
              <Switch
                value={autoBind}
                onValueChange={(v) => {
                  setAutoBind(v);
                  if (v) setScanPaused(false);
                }}
                trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                thumbColor={autoBind ? THEME.colors.primary : '#F8FAFC'}
              />
            </View>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.subTitle}>
              ⌨️ {isZh ? '箱码手工补录（条码破损/受潮兜底）' : 'Ручной ввод кода (если этикетка повреждена)'}
            </Text>
            <View style={styles.manualRow}>
              <TextInput
                style={styles.manualInput}
                value={code}
                onChangeText={(v) => {
                  setCode(v);
                  setCodeFormat('MANUAL');
                }}
                placeholder={isZh ? '输入 EAN-13 / 箱号 / 封条号…' : 'Введите EAN-13 / номер короба…'}
                placeholderTextColor={THEME.colors.textSecondary}
                autoCapitalize="characters"
              />
              <Pressable
                style={styles.demoBtn}
                onPress={() => {
                  const gen = `4607012${Math.floor(100000 + Math.random() * 899999)}`;
                  setCode(gen);
                  setCodeFormat('EAN-13');
                }}
              >
                <Text style={styles.demoBtnText}>{isZh ? '🎲 演示码' : '🎲 Демо'}</Text>
              </Pressable>
            </View>
            <Pressable
              style={styles.primaryBtn}
              onPress={() => {
                bindCodeToOrder(code, codeFormat);
                setCode('');
              }}
            >
              <Text style={styles.primaryText}>
                {isZh ? `确认绑定至 ${selectedOrderNo}` : `Привязать к ${selectedOrderNo}`}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Current Scanned Preview + Real Backend Verification */}
        {scanMode === 'camera' && !autoBind && Boolean(code) && (
          <View style={[styles.card, { borderColor: THEME.colors.primary, borderWidth: 1.5 }]}>
            <View style={styles.rowBetween}>
              <Text
                style={{ color: THEME.colors.success, fontWeight: '700', fontSize: 12.5, flex: 1 }}
                numberOfLines={1}
              >
                ✓ {codeFormat} · {isZh ? '已稳定识别' : 'Распознан'}
              </Text>
              <StatusPill label={selectedOrderNo} variant="primary" />
            </View>
            <Text style={styles.title}>{parseScannedSummary(code, isZh).display}</Text>

            {/* Real scan_resolve verification result box */}
            <View style={styles.verifyBox}>
              {verifyingCode ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator size="small" color={THEME.colors.primary} />
                  <Text style={styles.verifyText}>
                    {isZh ? '正在调用后端核验单据/订单归属…' : 'Проверка кода на сервере…'}
                  </Text>
                </View>
              ) : verifyResult ? (
                <View style={styles.rowBetween}>
                  <Text style={styles.verifyText} numberOfLines={2}>
                    🛡 {isZh ? verifyResult.titleZh : verifyResult.titleRu}
                  </Text>
                  {verifyResult.orderNumber &&
                    (verifyResult.matchedType === 'order' ||
                      verifyResult.matchedType === 'document' ||
                      verifyResult.matchedType === 'shipment') && (
                      <Pressable
                        style={styles.verifyJumpBtn}
                        onPress={() => {
                          if (verifyResult.matchedType === 'document') {
                            navigation.navigate('Documents', { orderNo: verifyResult.orderNumber });
                          } else if (verifyResult.matchedType === 'shipment') {
                            navigation.navigate('Tracking', { orderNo: verifyResult.orderNumber });
                          } else {
                            navigation.navigate('OrderDetail', { orderNo: verifyResult.orderNumber });
                          }
                        }}
                      >
                        <Text style={styles.verifyJumpText}>{isZh ? '查看 →' : 'Открыть →'}</Text>
                      </Pressable>
                    )}
                </View>
              ) : null}
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable
                style={[styles.demoBtn, { flex: 1 }]}
                onPress={() => {
                  setCode('');
                  setVerifyResult(null);
                  setScanPaused(false);
                }}
              >
                <Text style={styles.demoBtnText}>{isZh ? '重新扫描' : 'Перескан'}</Text>
              </Pressable>
              <Pressable
                style={[styles.primaryBtn, { flex: 2, marginTop: 0 }]}
                onPress={() => {
                  bindCodeToOrder(code, codeFormat);
                  setCode('');
                  setVerifyResult(null);
                  setScanPaused(false);
                }}
              >
                <Text style={styles.primaryText}>
                  {isZh ? `确认绑定 (${activeCheckpoint.zh}) →` : `Привязать (${activeCheckpoint.ru}) →`}
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Bound Carton List + Target Box Count Progress Bar */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.subTitle}>
              📦 {isZh ? `本单点验清单 (${orderBoundItems.length}/${targetBoxes} 箱)` : `Проверено (${orderBoundItems.length}/${targetBoxes})`}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {orderBoundItems.length > 0 && (
                <Pressable
                  style={styles.undoBtn}
                  onPress={() => {
                    orderBoundItems.forEach((it) => removeSyncOp(it.id));
                    updateBoundItems((prev) => prev.filter((x) => x.orderNo !== selectedOrderNo));
                    feedback.toast('info', isZh ? '已清空本单扫码清单' : 'Список очищен');
                  }}
                >
                  <Text style={styles.undoBtnText}>{isZh ? '清空' : 'Очистить'}</Text>
                </Pressable>
              )}
              <StatusPill
                label={
                  orderBoundItems.length >= targetBoxes
                    ? isZh ? '✓ 已点验齐套' : '✓ Полный комплект'
                    : apiOnline
                      ? isZh ? '可即时同步' : 'Онлайн'
                      : isZh ? '离线缓冲' : 'Офлайн'
                }
                variant={orderBoundItems.length >= targetBoxes ? 'success' : apiOnline ? 'primary' : 'warning'}
              />
            </View>
          </View>

          {/* Target Box Count Presets & Progress */}
          <View style={styles.progressBox}>
            <View style={styles.rowBetween}>
              <Text style={styles.progressLabel}>
                {orderBoundItems.length >= targetBoxes
                  ? isZh ? `✓ 本批 ${targetBoxes} 箱已全部点验完毕，防漏装校验通过` : `✓ Все ${targetBoxes} мест проверены`
                  : isZh
                    ? `目标箱数：${targetBoxes} 箱 · 剩余 ${Math.max(0, targetBoxes - orderBoundItems.length)} 箱待扫`
                    : `План: ${targetBoxes} · Осталось: ${Math.max(0, targetBoxes - orderBoundItems.length)}`}
              </Text>
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {[5, 10, 20, 40].map((n) => (
                  <Pressable
                    key={n}
                    style={[styles.targetChip, targetBoxes === n && styles.targetChipActive]}
                    onPress={() => setTargetBoxes(n)}
                  >
                    <Text style={[styles.targetChipText, targetBoxes === n && { color: '#FFFFFF' }]}>{n}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.min(100, Math.round((orderBoundItems.length / Math.max(1, targetBoxes)) * 100))}%`,
                    backgroundColor: orderBoundItems.length >= targetBoxes ? THEME.colors.success : THEME.colors.primary,
                  },
                ]}
              />
            </View>
          </View>

          {orderBoundItems.length === 0 ? (
            <Text style={styles.meta}>
              {isZh
                ? `尚未绑定箱码。对准货箱条码即可连续扫入 ${selectedOrderNo}，支持自动防重。`
                : `Пока нет привязанных кодов для ${selectedOrderNo}.`}
            </Text>
          ) : (
            <View style={{ gap: 7 }}>
              {orderBoundItems.map((item, idx) => (
                <View key={item.id} style={styles.boundRow}>
                  <View style={styles.boundIdx}>
                    <Text style={styles.boundIdxText}>
                      {String(orderBoundItems.length - idx).padStart(2, '0')}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.boundCode} numberOfLines={1}>
                      {parseScannedSummary(item.code, isZh).display}
                    </Text>
                    <Text style={styles.boundMeta} numberOfLines={1}>
                      {localizeCheckpointLabel(item, isZh)} · {item.format} · {item.scannedAt}
                    </Text>
                  </View>
                  {item.synced ? (
                    <View style={styles.syncedTag}>
                      <Text style={styles.syncedTagText}>✓ {isZh ? '已同步' : 'Синхр.'}</Text>
                    </View>
                  ) : (
                    <Pressable
                      style={styles.undoBtn}
                      onPress={() => {
                        updateBoundItems((prev) => prev.filter((x) => x.id !== item.id));
                        removeSyncOp(item.id);
                        feedback.toast('info', isZh ? '已撤销该条扫码记录' : 'Запись удалена', item.orderNo);
                      }}
                    >
                      <Text style={styles.undoBtnText}>{isZh ? '撤销' : 'Удалить'}</Text>
                    </Pressable>
                  )}
                </View>
              ))}
            </View>
          )}

          {orderBoundItems.length > 0 && (
            <View style={styles.syncActions}>
              <Pressable
                style={[styles.demoBtn, { flex: 1 }]}
                onPress={async () => {
                  if (apiOnline) {
                    await syncNowWithServer();
                    updateBoundItems((prev) =>
                      prev.map((it) => (it.orderNo === selectedOrderNo ? { ...it, synced: true } : it))
                    );
                  }
                  navigation.navigate('OfflineSync');
                }}
              >
                <Text style={styles.demoBtnText}>
                  {isZh ? `同步队列 (${orderBoundItems.length})` : `Очередь (${orderBoundItems.length})`}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.primaryBtn, { flex: 1.5, marginTop: 0 }]}
                onPress={async () => {
                  if (apiOnline) {
                    await syncNowWithServer();
                    updateBoundItems((prev) =>
                      prev.map((it) => (it.orderNo === selectedOrderNo ? { ...it, synced: true } : it))
                    );
                  }
                  feedback.toast(
                    'success',
                    isZh ? '点验记录已同步并留存台账' : 'Данные синхронизированы',
                    isZh ? `返回 ${selectedOrderNo} 推进履约阶段` : `Переход к заказу ${selectedOrderNo}`
                  );
                  navigation.navigate('OrderDetail', { orderNo: selectedOrderNo });
                }}
              >
                <Text style={styles.primaryText}>
                  {isZh ? '提交并返回订单推进 →' : 'Сохранить и к заказу →'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* EXT-01 Interactive Offline Label / Shipping Mark Translator */}
        <View style={styles.card}>
          <Pressable style={styles.rowBetween} onPress={() => setShowOfflineTranslate((v) => !v)}>
            <Text style={styles.subTitle}>
              🌐 {isZh ? '箱唛/标签离线中俄查译词典' : 'Офлайн-словарь маркировки RU ↔ ZH'}
            </Text>
            <Text style={styles.toggleTxt}>{showOfflineTranslate ? '▴' : '▾'}</Text>
          </Pressable>
          {showOfflineTranslate && (
            <View style={{ gap: 8, marginTop: 4 }}>
              <TextInput
                style={styles.dictSearch}
                value={dictQuery}
                onChangeText={setDictQuery}
                placeholder={isZh ? '🔍 搜俄文或中文箱唛，如 Хрупкий / 防潮 / 堆码 / EAC…' : '🔍 Поиск: Хрупкий, влага, вес, EAC…'}
                placeholderTextColor={THEME.colors.textSecondary}
              />
              {filteredDict.length === 0 ? (
                <Text style={styles.meta}>
                  {isZh ? '离线词典未命中，建议拍照后通过双语消息发送给俄方核对。' : 'Не найдено в офлайн-словаре.'}
                </Text>
              ) : (
                filteredDict.map((row, idx) => (
                  <View key={idx} style={styles.transRow}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.transOrig}>{isZh ? row.ru : row.zh}</Text>
                      <Text style={styles.dictTag}>{row.tag}</Text>
                    </View>
                    <Text style={styles.transRes}>→ {isZh ? row.zh : row.ru}</Text>
                  </View>
                ))
              )}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: THEME.colors.background },
  pad: { padding: 16, gap: 12, paddingBottom: 32 },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  modeTab: { flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  modeTabActive: { backgroundColor: THEME.colors.primary },
  modeTabText: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.textSecondary },
  modeTabTextActive: { color: '#FFFFFF' },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  cpRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipRow: { gap: 8 },
  orderChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  orderChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  cpChipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  verifyBox: {
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 10,
    padding: 9,
  },
  verifyText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary, flex: 1 },
  verifyJumpBtn: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: THEME.colors.primary,
  },
  verifyJumpText: { fontSize: 11.5, fontWeight: '800', color: THEME.colors.primary },
  progressBox: {
    backgroundColor: THEME.colors.background,
    borderRadius: 10,
    padding: 9,
    gap: 6,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  progressLabel: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.text, flex: 1 },
  targetChip: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  targetChipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  targetChipText: { fontSize: 11, fontWeight: '700', color: THEME.colors.textSecondary },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: THEME.colors.border, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
  orderChipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  cameraBox: {
    backgroundColor: THEME.colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    overflow: 'hidden',
  },
  permCard: { backgroundColor: '#0D1B2A', padding: 22, alignItems: 'center', gap: 10 },
  permIcon: { fontSize: 30 },
  permTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  permSub: { color: '#CBD5E1', fontSize: 12, textAlign: 'center', lineHeight: 17 },
  permBtn: {
    marginTop: 4,
    backgroundColor: THEME.colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  permBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  cameraWrap: { height: 196, backgroundColor: '#000', position: 'relative', justifyContent: 'center', alignItems: 'center' },
  overlayTop: {
    position: 'absolute',
    top: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  overlayHint: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  reticle: {
    width: '76%',
    height: 108,
    borderWidth: 2,
    borderColor: '#38BDF8',
    borderRadius: 12,
    backgroundColor: 'rgba(56, 189, 248, 0.06)',
  },
  overlayBottom: {
    position: 'absolute',
    bottom: 10,
    flexDirection: 'row',
    gap: 10,
  },
  camToolBtn: {
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  camToolBtnActive: { backgroundColor: '#D97706', borderColor: '#FDE68A' },
  camToolText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  autoBindRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: THEME.colors.surface,
  },
  autoBindTitle: { fontSize: 13, fontWeight: '700', color: THEME.colors.text },
  autoBindSub: { fontSize: 11, color: THEME.colors.textSecondary },
  card: {
    backgroundColor: THEME.colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 20, fontWeight: '800', color: THEME.colors.text },
  subTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.primary, flex: 1 },
  toggleTxt: { fontSize: 13, fontWeight: '700', color: THEME.colors.textSecondary },
  meta: { fontSize: 12, color: THEME.colors.textSecondary, lineHeight: 17 },
  manualRow: { flexDirection: 'row', gap: 8 },
  manualInput: {
    flex: 1,
    minHeight: 42,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 13.5,
    color: THEME.colors.text,
  },
  demoBtn: {
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoBtnText: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  primaryBtn: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    marginTop: 2,
  },
  primaryText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
  boundRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.background,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  boundIdx: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boundIdxText: { fontSize: 11.5, fontWeight: '800', color: THEME.colors.primary },
  boundCode: { fontSize: 14, fontWeight: '800', color: THEME.colors.text },
  boundMeta: { fontSize: 11, color: THEME.colors.textSecondary, marginTop: 1 },
  undoBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  undoBtnText: { fontSize: 11, fontWeight: '700', color: THEME.colors.error },
  syncedTag: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: THEME.colors.successBg,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  syncedTagText: { fontSize: 11, fontWeight: '700', color: THEME.colors.success },
  syncActions: { flexDirection: 'row', gap: 8 },
  dictSearch: {
    minHeight: 38,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 9,
    paddingHorizontal: 11,
    fontSize: 12.5,
    color: THEME.colors.text,
  },
  transRow: { backgroundColor: THEME.colors.background, borderRadius: 9, padding: 9, gap: 2 },
  transOrig: { fontSize: 12, color: THEME.colors.textSecondary, flex: 1 },
  dictTag: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.colors.primary,
    backgroundColor: THEME.colors.highlightBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  transRes: { fontSize: 13, fontWeight: '700', color: THEME.colors.text },
});
