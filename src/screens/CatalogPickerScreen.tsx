import React, { useMemo, useState } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { CATEGORIES, TRANSPORT_META } from '../data/mockData';
import { THEME } from '../theme/theme';
import { CatalogSku } from '../types/models';
import { RBAC } from '../utils/rbac';

type SortKey = 'default' | 'price_asc' | 'lead_asc' | 'moq_asc';

export const CatalogPickerScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const {
    lang,
    role,
    catalogSkus,
    selectedSku,
    setSelectedSku,
    fxRates,
    apiOnline,
    isSyncing,
    refreshLiveData,
  } = useApp();
  const isZh = lang === 'zh';
  const canCreateRfq = RBAC.canCreateRfq(role);
  const canSubmitOffer = RBAC.canSubmitOffer(role);

  const [query, setQuery] = useState('');
  const [parentCat, setParentCat] = useState<string>('ALL');
  const [subCat, setSubCat] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('default');
  const [detailSku, setDetailSku] = useState<CatalogSku | null>(null);

  const level1Cats = useMemo(() => {
    const map = new Map<string, { code: string; zh: string; ru: string; count: number }>();
    catalogSkus.forEach((sku) => {
      const code = sku.parentCat || 'OTHER';
      const fallback = CATEGORIES.find((c) => c.code === code);
      const prev = map.get(code);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(code, {
          code,
          zh: sku.parentCatZh || fallback?.zh || code,
          ru: sku.parentCatRu || fallback?.ru || code,
          count: 1,
        });
      }
    });
    return Array.from(map.values());
  }, [catalogSkus]);

  const level2Cats = useMemo(() => {
    if (parentCat === 'ALL') return [];
    const map = new Map<string, { code: string; zh: string; ru: string; count: number }>();
    const parentFallback = CATEGORIES.find((c) => c.code === parentCat);
    catalogSkus
      .filter((sku) => sku.parentCat === parentCat && sku.subCat && sku.subCat !== parentCat)
      .forEach((sku) => {
        const code = sku.subCat;
        const subFallback = parentFallback?.subCategories?.find((sc) => sc.code === code);
        const prev = map.get(code);
        if (prev) {
          prev.count += 1;
        } else {
          map.set(code, {
            code,
            zh: sku.subCatZh || subFallback?.zh || code,
            ru: sku.subCatRu || subFallback?.ru || code,
            count: 1,
          });
        }
      });
    return Array.from(map.values());
  }, [catalogSkus, parentCat]);

  const filteredSkus = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = catalogSkus.filter((sku) => {
      const okParent = parentCat === 'ALL' || sku.parentCat === parentCat;
      const okSub = subCat === 'ALL' || sku.subCat === subCat;
      const okQuery =
        !q ||
        sku.titleZh.toLowerCase().includes(q) ||
        sku.titleRu.toLowerCase().includes(q) ||
        sku.hsCode.toLowerCase().includes(q) ||
        sku.code.toLowerCase().includes(q) ||
        (sku.supplierZh || '').toLowerCase().includes(q) ||
        (sku.supplierRu || '').toLowerCase().includes(q) ||
        (sku.specsZh || '').toLowerCase().includes(q) ||
        (sku.specsRu || '').toLowerCase().includes(q);
      return okParent && okSub && okQuery;
    });

    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.refPriceCny - b.refPriceCny);
    if (sortBy === 'lead_asc') return [...list].sort((a, b) => (a.leadDays ?? 14) - (b.leadDays ?? 14));
    if (sortBy === 'moq_asc') return [...list].sort((a, b) => a.moq - b.moq);
    return list;
  }, [catalogSkus, query, parentCat, subCat, sortBy]);

  const sortOptions: { k: SortKey; zh: string; ru: string }[] = [
    { k: 'default', zh: '综合', ru: 'По умолч.' },
    { k: 'price_asc', zh: '价格 ↑', ru: 'Цена ↑' },
    { k: 'lead_asc', zh: '交期最快', ru: 'Срок ↑' },
    { k: 'moq_asc', zh: 'MOQ 最低', ru: 'MOQ ↑' },
  ];

  const openCustomRfq = () => {
    navigation.navigate('CreateRFQ', {
      customMode: true,
      initialTitle: query.trim(),
      initialCategory: parentCat !== 'ALL' ? parentCat : 'CUSTOM',
    });
  };

  const selectedMoqTotalCny = Math.round((selectedSku.refPriceCny || 0) * (selectedSku.moq || 1));
  const selectedMoqTotalRub = Math.round(selectedMoqTotalCny * fxRates.cnyToRub);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '中俄商品目录库' : 'Каталог товаров'} onBack={() => navigation.goBack()} />

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        {/* Compact Search + Custom RFQ Entry */}
        <View style={styles.searchRow}>
          <View style={styles.searchWrap}>
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder={isZh ? '🔍 搜商品名、HS 编码、供应商…' : '🔍 Товар, ТН ВЭД, поставщик…'}
              placeholderTextColor={THEME.colors.textSecondary}
            />
            {query.length > 0 && (
              <Pressable style={styles.clearBtn} onPress={() => setQuery('')}>
                <Text style={styles.clearBtnText}>✕</Text>
              </Pressable>
            )}
          </View>
          {canCreateRfq && (
            <Pressable style={styles.customTopBtn} onPress={openCustomRfq}>
              <Text style={styles.customTopBtnText}>{isZh ? '+ 非标' : '+ Свой'}</Text>
            </Pressable>
          )}
        </View>

        {/* Minimal Live Status + FX Strip */}
        <View style={styles.metaBar}>
          <Text style={styles.metaText}>
            {apiOnline
              ? isZh ? `● 已同步后端 (${catalogSkus.length} SKU)` : `● Django API (${catalogSkus.length} SKU)`
              : isZh ? `● 本地目录 (${catalogSkus.length} SKU)` : `● Локальный (${catalogSkus.length} SKU)`}
          </Text>
          <Pressable onPress={() => navigation.navigate('FXCenter')}>
            <Text style={styles.fxMini}>1 ¥ = {fxRates.cnyToRub.toFixed(2)} ₽ →</Text>
          </Pressable>
        </View>

        {/* Level 1 Categories (no redundant header line) */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Pressable
            style={[styles.chip, parentCat === 'ALL' && styles.chipActive]}
            onPress={() => {
              setParentCat('ALL');
              setSubCat('ALL');
            }}
          >
            <Text style={[styles.chipText, parentCat === 'ALL' && styles.chipTextActive]}>
              {isZh ? `全部 (${catalogSkus.length})` : `Все (${catalogSkus.length})`}
            </Text>
          </Pressable>
          {level1Cats.map((c) => {
            const act = parentCat === c.code;
            return (
              <Pressable
                key={c.code}
                style={[styles.chip, act && styles.chipActive]}
                onPress={() => {
                  setParentCat(c.code);
                  setSubCat('ALL');
                }}
              >
                <Text style={[styles.chipText, act && styles.chipTextActive]}>
                  {isZh ? `${c.zh} (${c.count})` : `${c.ru} (${c.count})`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Level 2 Subcategories (only when parent selected) */}
        {level2Cats.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            <Pressable style={[styles.subChip, subCat === 'ALL' && styles.subChipActive]} onPress={() => setSubCat('ALL')}>
              <Text style={[styles.subChipText, subCat === 'ALL' && styles.subChipTextActive]}>
                {isZh ? '全部子类' : 'Все подкатегории'}
              </Text>
            </Pressable>
            {level2Cats.map((sc) => {
              const act = subCat === sc.code;
              return (
                <Pressable key={sc.code} style={[styles.subChip, act && styles.subChipActive]} onPress={() => setSubCat(sc.code)}>
                  <Text style={[styles.subChipText, act && styles.subChipTextActive]}>
                    {isZh ? `${sc.zh} (${sc.count})` : `${sc.ru} (${sc.count})`}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {/* Compact Sort Bar */}
        <View style={styles.sortRow}>
          <Text style={styles.countText}>
            {isZh ? `${filteredSkus.length} 项` : `Найдено: ${filteredSkus.length}`}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {sortOptions.map((opt) => {
              const act = sortBy === opt.k;
              return (
                <Pressable
                  key={opt.k}
                  style={[styles.sortChip, act && styles.sortChipActive]}
                  onPress={() => setSortBy(opt.k)}
                >
                  <Text style={[styles.sortText, act && styles.sortTextActive]}>
                    {isZh ? opt.zh : opt.ru}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* SKU List */}
        {filteredSkus.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>📦</Text>
            <Text style={styles.emptyTitle}>
              {query.trim()
                ? isZh
                  ? `目录库暂无「${query.trim()}」`
                  : `«${query.trim()}» нет в каталоге`
                : isZh
                  ? '当前筛选条件下暂无标准商品'
                  : 'Нет товаров по выбранным фильтрам'}
            </Text>
            <Text style={styles.emptyText}>
              {canCreateRfq
                ? isZh
                  ? '中俄跨境支持非标品与 OEM 定制采购，可直接填写品名、单位与规格发起自定义询价，推送给平台供应商报价。'
                  : 'Поддерживается нестандартный и OEM-закуп: создайте свой запрос RFQ — поставщики рассчитают цену.'
                : canSubmitOffer
                  ? isZh
                    ? '若目录暂未收录该产品，可前往待报价池直接响应买方发布的非标自定义询价。'
                    : 'Если позиции нет в каталоге, перейдите к активным RFQ покупателей для подачи КП.'
                  : isZh
                    ? '请调整搜索关键词或重置类目筛选。'
                    : 'Измените запрос или сбросьте фильтры категорий.'}
            </Text>
            <View style={styles.emptyActions}>
              {canCreateRfq && (
                <Pressable style={styles.emptyPrimaryBtn} onPress={openCustomRfq}>
                  <Text style={styles.emptyPrimaryBtnText}>
                    {query.trim()
                      ? isZh
                        ? `✏️ 以「${query.trim()}」发起自定义询价 →`
                        : `✏️ Создать свой RFQ: «${query.trim()}» →`
                      : isZh
                        ? '✏️ 发起目录外自定义询价 →'
                        : '✏️ Создать нестандартный RFQ →'}
                  </Text>
                </Pressable>
              )}
              {!canCreateRfq && canSubmitOffer && (
                <Pressable
                  style={styles.emptyPrimaryBtn}
                  onPress={() => navigation.navigate('SupplierQuote')}
                >
                  <Text style={styles.emptyPrimaryBtnText}>
                    {isZh ? '去待报价池响应买方询价 →' : 'Перейти к запросам RFQ →'}
                  </Text>
                </Pressable>
              )}
              {(query.trim().length > 0 || parentCat !== 'ALL' || subCat !== 'ALL') && (
                <Pressable
                  style={styles.emptyResetBtn}
                  onPress={() => {
                    setQuery('');
                    setParentCat('ALL');
                    setSubCat('ALL');
                  }}
                >
                  <Text style={styles.emptyResetBtnText}>
                    {isZh ? '重置搜索与类目筛选' : 'Сбросить фильтры'}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        ) : (
          <>
            {filteredSkus.map((sku) => {
              const isSelected = selectedSku.id === sku.id;
              const tm = TRANSPORT_META[sku.recommendedMode];
              const rubPrice = Math.round(sku.refPriceCny * fxRates.cnyToRub);
              const moqBudgetCny = Math.round(sku.refPriceCny * (sku.moq || 1));
              const specs = isZh ? sku.specsZh : sku.specsRu;
              const supplier = isZh ? sku.supplierZh || sku.originZh : sku.supplierRu || sku.originRu;
              return (
                <Pressable
                  key={sku.id}
                  style={[styles.card, isSelected && styles.cardSelected]}
                  onPress={() => setSelectedSku(sku)}
                >
                  <View style={styles.cardTopRow}>
                    {sku.photoUrl ? (
                      <Image source={{ uri: sku.photoUrl }} style={styles.thumb} />
                    ) : (
                      <View style={styles.thumbPlaceholder}>
                        <Text style={{ fontSize: 22 }}>{tm.icon}</Text>
                      </View>
                    )}
                    <View style={{ flex: 1, gap: 3 }}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.codeText} numberOfLines={1}>
                          {sku.code} · {isZh ? `HS ${sku.hsCode}` : `ТН ВЭД ${sku.hsCode}`}
                        </Text>
                        <StatusPill
                          label={
                            sku.leadDays
                              ? isZh ? `交期 ${sku.leadDays} 天` : `${sku.leadDays} дн.`
                              : isZh ? `现货 ${sku.factoriesCount} 厂` : `${sku.factoriesCount} фабр.`
                          }
                          variant={isSelected ? 'primary' : 'success'}
                        />
                      </View>
                      <Text style={styles.title} numberOfLines={1}>
                        {isZh ? sku.titleZh : sku.titleRu}
                      </Text>
                      <Text style={styles.altTitle} numberOfLines={1}>
                        {isZh ? sku.titleRu : sku.titleZh}
                      </Text>
                      <Text style={styles.supplierText} numberOfLines={1}>
                        🏭 {supplier}
                        {sku.qualityGrade ? ` · ${sku.qualityGrade}` : ''}
                      </Text>
                    </View>
                  </View>

                  {Boolean(specs) && (
                    <Text style={styles.specsText} numberOfLines={2}>
                      {specs}
                    </Text>
                  )}

                  <View style={styles.priceRow}>
                    <Text style={styles.price}>
                      ¥ {sku.refPriceCny.toLocaleString('en-US')} / {isZh ? sku.unitZh : sku.unitRu}
                    </Text>
                    <Text style={styles.rubPrice}>≈ {rubPrice.toLocaleString('en-US')} ₽</Text>
                    <Text style={styles.moqText}>
                      MOQ {sku.moq} · {isZh ? `起订约 ¥${moqBudgetCny.toLocaleString('en-US')}` : `от ¥${moqBudgetCny.toLocaleString('en-US')}`}
                    </Text>
                  </View>

                  <View style={styles.cardFooter}>
                    <Text style={styles.transportHint} numberOfLines={1}>
                      {tm.icon} {isZh ? `推荐：${tm.zh} (${tm.daysZh})` : `${tm.ru} (${tm.daysRu})`}
                    </Text>
                    <Pressable
                      style={styles.detailPill}
                      onPress={(e) => {
                        e.stopPropagation();
                        setSelectedSku(sku);
                        setDetailSku(sku);
                      }}
                    >
                      <Text style={styles.detailPillText}>{isZh ? '双语详情 →' : 'Подробнее →'}</Text>
                    </Pressable>
                  </View>
                </Pressable>
              );
            })}

            {canCreateRfq && (
              <Pressable style={styles.customBanner} onPress={openCustomRfq}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.customBannerTitle}>
                    {isZh ? '没找到想要的商品或规格？' : 'Не нашли нужный товар или параметры?'}
                  </Text>
                  <Text style={styles.customBannerSub}>
                    {isZh
                      ? '支持目录外非标品 / OEM 定制，自由填写品名、自定义单位与 HS 编码发起询价'
                      : 'Создайте нестандартный RFQ: укажите название, единицу и ТН ВЭД'}
                  </Text>
                </View>
                <Text style={styles.customBannerAction}>{isZh ? '自定义询价 →' : 'Свой RFQ →'}</Text>
              </Pressable>
            )}
          </>
        )}
      </ScrollView>

      {/* Clean Uncluttered Sticky Bottom Action Bar */}
      <View style={styles.bottomBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.selectedTitle} numberOfLines={1}>
            {isZh ? selectedSku.titleZh : selectedSku.titleRu}
          </Text>
          <Text style={styles.selectedSub} numberOfLines={1}>
            {isZh
              ? `起订 ${selectedSku.moq} ${selectedSku.unitZh} · 约 ¥${selectedMoqTotalCny.toLocaleString('en-US')} (≈ ${selectedMoqTotalRub.toLocaleString('ru-RU')} ₽)`
              : `MOQ ${selectedSku.moq} ${selectedSku.unitRu} · ≈ ¥${selectedMoqTotalCny.toLocaleString('en-US')}`}
          </Text>
        </View>
        {canCreateRfq ? (
          <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('CreateRFQ', { customMode: false })}>
            <Text style={styles.primaryBtnText}>{isZh ? '发起询价 →' : 'Создать RFQ →'}</Text>
          </Pressable>
        ) : canSubmitOffer ? (
          <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('SupplierQuote')}>
            <Text style={styles.primaryBtnText}>{isZh ? '去提交报价 →' : 'Подать оффер →'}</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Bilingual SKU Detail Preview Modal */}
      <Modal
        visible={Boolean(detailSku)}
        transparent
        animationType="fade"
        onRequestClose={() => setDetailSku(null)}
      >
        <View style={styles.modalBackdrop}>
          {detailSku && (() => {
            const dTm = TRANSPORT_META[detailSku.recommendedMode];
            const unitRub = Math.round(detailSku.refPriceCny * fxRates.cnyToRub);
            const totalCny = Math.round(detailSku.refPriceCny * (detailSku.moq || 1));
            const totalRub = Math.round(totalCny * fxRates.cnyToRub);
            return (
              <View style={styles.modalCard}>
                <View style={styles.rowBetween}>
                  <Text style={styles.modalHeaderTitle}>
                    📦 {isZh ? '商品双语详情与起订测算' : 'Карточка товара (RU / ZH)'}
                  </Text>
                  <Pressable onPress={() => setDetailSku(null)}>
                    <Text style={styles.clearBtnText}>✕</Text>
                  </Pressable>
                </View>

                <View style={styles.modalHero}>
                  {detailSku.photoUrl ? (
                    <Image source={{ uri: detailSku.photoUrl }} style={styles.modalThumb} />
                  ) : (
                    <View style={[styles.thumbPlaceholder, { width: 68, height: 68 }]}>
                      <Text style={{ fontSize: 28 }}>{dTm.icon}</Text>
                    </View>
                  )}
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.codeText}>
                      {detailSku.code} · {isZh ? `HS ${detailSku.hsCode}` : `ТН ВЭД ${detailSku.hsCode}`}
                    </Text>
                    <Text style={styles.modalSkuZh}>{detailSku.titleZh}</Text>
                    <Text style={styles.modalSkuRu}>{detailSku.titleRu}</Text>
                  </View>
                </View>

                <View style={styles.detailGrid}>
                  <View style={styles.detailCell}>
                    <Text style={styles.detailCellLabel}>{isZh ? '参考单价' : 'Цена за ед.'}</Text>
                    <Text style={styles.detailCellVal}>
                      ¥ {detailSku.refPriceCny.toLocaleString('en-US')} / {isZh ? detailSku.unitZh : detailSku.unitRu}
                    </Text>
                    <Text style={styles.detailCellSub}>≈ {unitRub.toLocaleString('ru-RU')} ₽</Text>
                  </View>
                  <View style={styles.detailCell}>
                    <Text style={styles.detailCellLabel}>{isZh ? `起订预算 (MOQ ${detailSku.moq})` : `Бюджет MOQ (${detailSku.moq})`}</Text>
                    <Text style={[styles.detailCellVal, { color: THEME.colors.primary }]}>
                      ¥ {totalCny.toLocaleString('en-US')}
                    </Text>
                    <Text style={styles.detailCellSub}>≈ {totalRub.toLocaleString('ru-RU')} ₽</Text>
                  </View>
                </View>

                <View style={styles.infoList}>
                  <Text style={styles.infoRow}>
                    🏭 {isZh ? '推荐厂商：' : 'Поставщик: '}
                    {isZh ? detailSku.supplierZh || detailSku.originZh : detailSku.supplierRu || detailSku.originRu}
                    {detailSku.qualityGrade ? ` (${detailSku.qualityGrade})` : ''}
                  </Text>
                  <Text style={styles.infoRow}>
                    {dTm.icon} {isZh
                      ? `推荐物流：${dTm.zh} · ${dTm.daysZh} · 需 ${dTm.docLabelZh}`
                      : `Логистика: ${dTm.ru} · ${dTm.daysRu} · ${dTm.docLabelRu}`}
                  </Text>
                  {Boolean(isZh ? detailSku.specsZh : detailSku.specsRu) && (
                    <Text style={styles.infoRow}>
                      📋 {isZh ? detailSku.specsZh : detailSku.specsRu}
                    </Text>
                  )}
                </View>

                <View style={styles.modalActions}>
                  <Pressable style={styles.modalCancelBtn} onPress={() => setDetailSku(null)}>
                    <Text style={styles.modalCancelText}>{isZh ? '关闭' : 'Закрыть'}</Text>
                  </Pressable>
                  {canCreateRfq && (
                    <Pressable
                      style={styles.modalPrimaryBtn}
                      onPress={() => {
                        setSelectedSku(detailSku);
                        setDetailSku(null);
                        navigation.navigate('CreateRFQ', { customMode: false });
                      }}
                    >
                      <Text style={styles.primaryBtnText}>{isZh ? '以此商品发起询价 →' : 'Создать RFQ →'}</Text>
                    </Pressable>
                  )}
                  {!canCreateRfq && canSubmitOffer && (
                    <Pressable
                      style={styles.modalPrimaryBtn}
                      onPress={() => {
                        setSelectedSku(detailSku);
                        setDetailSku(null);
                        navigation.navigate('SupplierQuote');
                      }}
                    >
                      <Text style={styles.primaryBtnText}>{isZh ? '去报价池提交报价 →' : 'Подать оффер →'}</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })()}
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 14, gap: 9, paddingBottom: 24 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
  },
  searchInput: { flex: 1, paddingHorizontal: 12, minHeight: 42, fontSize: 13.5, color: THEME.colors.text },
  clearBtn: { paddingHorizontal: 10, minHeight: 42, justifyContent: 'center' },
  clearBtnText: { fontSize: 14, fontWeight: '700', color: THEME.colors.textSecondary },
  customTopBtn: {
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customTopBtnText: { fontSize: 12.5, fontWeight: '800', color: THEME.colors.primary },
  metaBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: THEME.colors.highlightBg,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  metaText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  fxMini: { fontSize: 11.5, fontWeight: '800', color: THEME.colors.primary },
  chipRow: { gap: 7, paddingVertical: 1 },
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
  chipTextActive: { color: THEME.colors.onPrimary },
  subChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  subChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  subChipText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.textSecondary },
  subChipTextActive: { color: THEME.colors.primary },
  sortRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  countText: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  sortChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  sortChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  sortText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.textSecondary },
  sortTextActive: { color: THEME.colors.primary, fontWeight: '800' },
  emptyCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyIcon: { fontSize: 28 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: THEME.colors.text, textAlign: 'center' },
  emptyText: { fontSize: 12.5, color: THEME.colors.textSecondary, textAlign: 'center', lineHeight: 18 },
  emptyActions: { width: '100%', gap: 8, marginTop: 6 },
  emptyPrimaryBtn: {
    minHeight: 44,
    borderRadius: 11,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  emptyPrimaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  emptyResetBtn: {
    minHeight: 38,
    borderRadius: 10,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyResetBtnText: { color: THEME.colors.textSecondary, fontSize: 12.5, fontWeight: '700' },
  customBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: THEME.colors.primary,
    borderRadius: 13,
    padding: 13,
    marginTop: 4,
  },
  customBannerTitle: { fontSize: 13, fontWeight: '800', color: THEME.colors.text },
  customBannerSub: { fontSize: 11, color: THEME.colors.textSecondary, lineHeight: 16 },
  customBannerAction: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  card: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  cardSelected: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary, borderWidth: 1.6 },
  cardTopRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  thumb: { width: 60, height: 60, borderRadius: 10, backgroundColor: THEME.colors.background },
  thumbPlaceholder: {
    width: 60,
    height: 60,
    borderRadius: 10,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  codeText: { fontSize: 11, fontWeight: '700', color: THEME.colors.primary, flex: 1 },
  title: { fontSize: 14, fontWeight: '800', color: THEME.colors.text },
  altTitle: { fontSize: 11, color: THEME.colors.textSecondary },
  supplierText: { fontSize: 11.5, color: THEME.colors.textSecondary },
  specsText: { fontSize: 11.5, color: THEME.colors.textSecondary, lineHeight: 16 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  price: { fontSize: 14, fontWeight: '800', color: THEME.colors.primary },
  rubPrice: { fontSize: 12, fontWeight: '700', color: THEME.colors.success },
  moqText: { fontSize: 11, fontWeight: '600', color: THEME.colors.textSecondary },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
  },
  transportHint: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.rail, flex: 1 },
  detailPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
  },
  detailPillText: { fontSize: 11, fontWeight: '700', color: THEME.colors.primary },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 11,
    backgroundColor: THEME.colors.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
  },
  selectedTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.text },
  selectedSub: { fontSize: 11, fontWeight: '600', color: THEME.colors.textSecondary, marginTop: 1 },
  primaryBtn: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.48)', justifyContent: 'center', padding: 18 },
  modalCard: { backgroundColor: THEME.colors.surface, borderRadius: 16, padding: 16, gap: 11, borderWidth: 1, borderColor: THEME.colors.border },
  modalHeaderTitle: { fontSize: 15, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  modalHero: { flexDirection: 'row', gap: 11, alignItems: 'center' },
  modalThumb: { width: 68, height: 68, borderRadius: 11, backgroundColor: THEME.colors.background },
  modalSkuZh: { fontSize: 14.5, fontWeight: '800', color: THEME.colors.text },
  modalSkuRu: { fontSize: 12, color: THEME.colors.textSecondary },
  detailGrid: { flexDirection: 'row', gap: 8 },
  detailCell: {
    flex: 1,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    padding: 10,
    gap: 2,
  },
  detailCellLabel: { fontSize: 10.5, fontWeight: '700', color: THEME.colors.textSecondary },
  detailCellVal: { fontSize: 14, fontWeight: '800', color: THEME.colors.text },
  detailCellSub: { fontSize: 11, fontWeight: '600', color: THEME.colors.success },
  infoList: { backgroundColor: THEME.colors.highlightBg, borderRadius: 11, padding: 10, gap: 5 },
  infoRow: { fontSize: 12, color: THEME.colors.text, lineHeight: 17 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 2 },
  modalCancelBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 11,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: { fontSize: 13, fontWeight: '700', color: THEME.colors.textSecondary },
  modalPrimaryBtn: {
    flex: 1.6,
    minHeight: 42,
    borderRadius: 11,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
});
