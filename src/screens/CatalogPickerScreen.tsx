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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { CATEGORIES, TRANSPORT_META } from '../data/mockData';
import { THEME } from '../theme/theme';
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

  // Dynamically build 2-level categories from live catalogSkus (with fallback names from CATEGORIES)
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

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => a.refPriceCny - b.refPriceCny);
    }
    if (sortBy === 'lead_asc') {
      return [...list].sort((a, b) => (a.leadDays ?? 14) - (b.leadDays ?? 14));
    }
    if (sortBy === 'moq_asc') {
      return [...list].sort((a, b) => a.moq - b.moq);
    }
    return list;
  }, [catalogSkus, query, parentCat, subCat, sortBy]);

  const sortOptions: { k: SortKey; zh: string; ru: string }[] = [
    { k: 'default', zh: '综合', ru: 'По умолч.' },
    { k: 'price_asc', zh: '价格 ↑', ru: 'Цена ↑' },
    { k: 'lead_asc', zh: '交期最快', ru: 'Срок ↑' },
    { k: 'moq_asc', zh: 'MOQ 最低', ru: 'MOQ ↑' },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '中俄商品目录库' : 'Каталог товаров'} onBack={() => navigation.goBack()} />

      <ScrollView
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        {/* Search Bar */}
        <View style={styles.searchRow}>
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={isZh ? '🔍 搜索商品名、HS 编码、供应商或规格…' : '🔍 Название, ТН ВЭД, поставщик…'}
            placeholderTextColor={THEME.colors.textSecondary}
          />
          {query.length > 0 && (
            <Pressable style={styles.clearBtn} onPress={() => setQuery('')}>
              <Text style={styles.clearBtnText}>✕</Text>
            </Pressable>
          )}
        </View>

        {/* Live Catalog Status + FX Reference */}
        <View style={styles.metaBar}>
          <Text style={styles.metaText}>
            {apiOnline
              ? isZh ? `● 已同步后端商品库 (${catalogSkus.length} SKU)` : `● Каталог Django API (${catalogSkus.length} SKU)`
              : isZh ? `● 本地目录模板 (${catalogSkus.length} SKU)` : `● Локальный каталог (${catalogSkus.length} SKU)`}
          </Text>
          <Text style={styles.fxMini}>1 ¥ = {fxRates.cnyToRub.toFixed(2)} ₽</Text>
        </View>

        {/* Level 1 Categories */}
        <Text style={styles.sectionLabel}>{isZh ? '一级商品大类' : 'Категории (Уровень 1)'}</Text>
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

        {/* Level 2 Subcategories */}
        {level2Cats.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>{isZh ? '二级细分类目' : 'Подкатегории (Уровень 2)'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              <Pressable style={[styles.subChip, subCat === 'ALL' && styles.subChipActive]} onPress={() => setSubCat('ALL')}>
                <Text style={[styles.subChipText, subCat === 'ALL' && styles.subChipTextActive]}>
                  {isZh ? '全部子类' : 'Все'}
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
          </>
        )}

        {/* Sort Bar */}
        <View style={styles.sortRow}>
          <Text style={styles.countText}>
            {isZh ? `匹配 ${filteredSkus.length} 项` : `Найдено: ${filteredSkus.length}`}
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
                  ? '中俄跨境支持非标品与 OEM 定制采购，可直接填写品名与规格发起自定义询价，推送给平台供应商报价。'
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
                <Pressable
                  style={styles.emptyPrimaryBtn}
                  onPress={() =>
                    navigation.navigate('CreateRFQ', {
                      customMode: true,
                      initialTitle: query.trim(),
                      initialCategory: parentCat !== 'ALL' ? parentCat : 'CUSTOM',
                    })
                  }
                >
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
                      <Text style={{ fontSize: 20 }}>{tm.icon}</Text>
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
                    <Text style={styles.title} numberOfLines={2}>
                      {isZh ? sku.titleZh : sku.titleRu}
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
                  <Text style={styles.rubPrice}>
                    ≈ {rubPrice.toLocaleString('en-US')} ₽
                  </Text>
                  <Text style={styles.moqText}>
                    MOQ {sku.moq} {isZh ? sku.unitZh : sku.unitRu}
                  </Text>
                </View>

                <Text style={styles.transportHint}>
                  {tm.icon} {isZh ? `推荐运输：${tm.zh}` : `Реком. транспорт: ${tm.ru}`}
                </Text>
              </Pressable>
            );
          })}

            {canCreateRfq && (
              <Pressable
                style={styles.customBanner}
                onPress={() =>
                  navigation.navigate('CreateRFQ', {
                    customMode: true,
                    initialTitle: query.trim(),
                    initialCategory: parentCat !== 'ALL' ? parentCat : 'CUSTOM',
                  })
                }
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.customBannerTitle}>
                    {isZh ? '没找到想要的商品或规格？' : 'Не нашли нужный товар или параметры?'}
                  </Text>
                  <Text style={styles.customBannerSub}>
                    {isZh
                      ? '支持目录外非标品 / OEM 定制，自由填写品名、单位与 HS 编码发起询价'
                      : 'Создайте нестандартный RFQ: укажите название, единицу и ТН ВЭД'}
                  </Text>
                </View>
                <Text style={styles.customBannerAction}>{isZh ? '自定义询价 →' : 'Свой RFQ →'}</Text>
              </Pressable>
            )}
          </>
        )}
      </ScrollView>

      {/* Sticky Bottom Action Bar (Role-Aware: R1 -> CreateRFQ, R2 -> SupplierQuote) */}
      <View style={styles.bottomBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.selectedLabel}>
            {canCreateRfq
              ? isZh ? '已选询价商品' : 'Выбранный SKU'
              : isZh ? '当前目录商品 (HS / ТН ВЭД)' : 'Товар каталога (ТН ВЭД)'}
          </Text>
          <Text style={styles.selectedTitle} numberOfLines={1}>
            {isZh ? selectedSku.titleZh : selectedSku.titleRu}
          </Text>
        </View>
        {canCreateRfq ? (
          <View style={styles.bottomActions}>
            <Pressable
              style={styles.secondaryBtn}
              onPress={() =>
                navigation.navigate('CreateRFQ', {
                  customMode: true,
                  initialTitle: query.trim(),
                  initialCategory: parentCat !== 'ALL' ? parentCat : 'CUSTOM',
                })
              }
            >
              <Text style={styles.secondaryBtnText}>{isZh ? '+ 自定义' : '+ Свой'}</Text>
            </Pressable>
            <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('CreateRFQ', { customMode: false })}>
              <Text style={styles.primaryBtnText}>{isZh ? '发起询价 →' : 'Создать RFQ →'}</Text>
            </Pressable>
          </View>
        ) : canSubmitOffer ? (
          <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('SupplierQuote')}>
            <Text style={styles.primaryBtnText}>{isZh ? '去提交报价 →' : 'Подать оффер →'}</Text>
          </Pressable>
        ) : null}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 10, paddingBottom: 24 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  searchInput: {
    flex: 1,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    paddingHorizontal: 14,
    minHeight: 44,
    fontSize: 13.5,
    color: THEME.colors.text,
  },
  clearBtn: {
    width: 36,
    height: 44,
    borderRadius: 10,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBtnText: { fontSize: 14, fontWeight: '700', color: THEME.colors.textSecondary },
  metaBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: THEME.colors.highlightBg,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  metaText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  fxMini: { fontSize: 11.5, fontWeight: '800', color: THEME.colors.primary },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary, marginTop: 2 },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12.5, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: THEME.colors.onPrimary },
  subChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  subChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  subChipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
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
    padding: 13,
    gap: 6,
  },
  cardSelected: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary, borderWidth: 1.6 },
  cardTopRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  thumb: { width: 58, height: 58, borderRadius: 10, backgroundColor: THEME.colors.background },
  thumbPlaceholder: {
    width: 58,
    height: 58,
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
  supplierText: { fontSize: 11.5, color: THEME.colors.textSecondary },
  specsText: { fontSize: 11.5, color: THEME.colors.textSecondary, lineHeight: 16 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  price: { fontSize: 14, fontWeight: '800', color: THEME.colors.primary },
  rubPrice: { fontSize: 12, fontWeight: '700', color: THEME.colors.success },
  moqText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.textSecondary },
  transportHint: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.rail },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: THEME.colors.surface,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.border,
  },
  selectedLabel: { fontSize: 10.5, fontWeight: '700', color: THEME.colors.textSecondary },
  selectedTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.text, marginTop: 1 },
  bottomActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  secondaryBtn: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  secondaryBtnText: { color: THEME.colors.primary, fontSize: 12.5, fontWeight: '800' },
  primaryBtn: {
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
});
