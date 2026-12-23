import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { CATALOG_SKUS, CATEGORIES, TRANSPORT_META } from '../data/mockData';
import { THEME } from '../theme/theme';

export const CatalogPickerScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, selectedSku, setSelectedSku } = useApp();
  const isZh = lang === 'zh';
  const [query, setQuery] = useState('');
  const [parentCat, setParentCat] = useState<string>('ALL');
  const [subCat, setSubCat] = useState<string>('ALL');

  const activeParent = CATEGORIES.find((c) => c.code === parentCat);

  const filteredSkus = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATALOG_SKUS.filter((sku) => {
      const okParent = parentCat === 'ALL' || sku.parentCat === parentCat;
      const okSub = subCat === 'ALL' || sku.subCat === subCat;
      const okQuery =
        !q ||
        sku.titleZh.toLowerCase().includes(q) ||
        sku.titleRu.toLowerCase().includes(q) ||
        sku.hsCode.toLowerCase().includes(q) ||
        sku.code.toLowerCase().includes(q);
      return okParent && okSub && okQuery;
    });
  }, [query, parentCat, subCat]);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '中俄商品目录库' : 'Каталог товаров'} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.body}>
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder={isZh ? '🔍 搜索商品名、HS 编码、型号或产地…' : '🔍 Поиск по названию, ТН ВЭД, коду…'}
          placeholderTextColor={THEME.colors.textSecondary}
        />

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
              {isZh ? '全部 (246)' : 'Все (246)'}
            </Text>
          </Pressable>
          {CATEGORIES.map((c) => {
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
                <Text style={[styles.chipText, act && styles.chipTextActive]}>{isZh ? c.zh : c.ru}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {activeParent?.subCategories && (
          <>
            <Text style={styles.sectionLabel}>{isZh ? '二级细分类目' : 'Подкатегории (Уровень 2)'}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              <Pressable style={[styles.subChip, subCat === 'ALL' && styles.subChipActive]} onPress={() => setSubCat('ALL')}>
                <Text style={[styles.subChipText, subCat === 'ALL' && styles.subChipTextActive]}>
                  {isZh ? '全部子类' : 'Все'}
                </Text>
              </Pressable>
              {activeParent.subCategories.map((sc) => {
                const act = subCat === sc.code;
                return (
                  <Pressable key={sc.code} style={[styles.subChip, act && styles.subChipActive]} onPress={() => setSubCat(sc.code)}>
                    <Text style={[styles.subChipText, act && styles.subChipTextActive]}>{isZh ? sc.zh : sc.ru}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}

        {filteredSkus.map((sku) => {
          const isSelected = selectedSku.id === sku.id;
          const tm = TRANSPORT_META[sku.recommendedMode];
          return (
            <Pressable
              key={sku.id}
              style={[styles.card, isSelected && styles.cardSelected]}
              onPress={() => setSelectedSku(sku)}
            >
              <View style={styles.rowBetween}>
                <Text style={styles.codeText}>
                  {sku.code} · {isZh ? `HS ${sku.hsCode}` : `ТН ВЭД ${sku.hsCode}`}
                </Text>
                <StatusPill label={isZh ? `现货 ${sku.factoriesCount} 厂` : `${sku.factoriesCount} фабр.`} variant="success" />
              </View>
              <Text style={styles.title}>{isZh ? sku.titleZh : sku.titleRu}</Text>
              <Text style={styles.price}>
                {isZh
                  ? `参考价 ¥ ${sku.refPriceCny} / ${sku.unitZh} · MOQ ${sku.moq} ${sku.unitZh}`
                  : `Ориентир ¥ ${sku.refPriceCny} / ${sku.unitRu} · MOQ ${sku.moq} ${sku.unitRu}`}
              </Text>
              <Text style={styles.transportHint}>
                {tm.icon} {isZh ? `推荐运输：${tm.zh} · 起运：${sku.originZh}` : `Транспорт: ${tm.ru} · ${sku.originRu}`}
              </Text>
            </Pressable>
          );
        })}

        <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('CreateRFQ')}>
          <Text style={styles.primaryBtnText}>
            {isZh
              ? `使用所选模板创建询价单 (${selectedSku.titleZh.slice(0, 8)}) →`
              : `Создать RFQ по выбранному SKU →`}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 10, paddingBottom: 32 },
  searchInput: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    paddingHorizontal: 14,
    minHeight: 44,
    fontSize: 13.5,
    color: THEME.colors.text,
  },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary, marginTop: 4 },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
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
  card: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    padding: 14,
    gap: 5,
  },
  cardSelected: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary, borderWidth: 1.6 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  codeText: { fontSize: 11, fontWeight: '700', color: THEME.colors.primary },
  title: { fontSize: 14.5, fontWeight: '800', color: THEME.colors.text },
  price: { fontSize: 12.5, fontWeight: '600', color: THEME.colors.text },
  transportHint: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.rail },
  primaryBtn: {
    marginTop: 8,
    minHeight: 48,
    borderRadius: 13,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
