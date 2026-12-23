import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { CATALOG_SKUS, FX_RATES, MOCK_ORDERS } from '../../data/mockData';
import { LiveFxRates, tradeApi } from '../../services/tradeApi';
import { CatalogSku, OrderItem } from '../../types/models';

export interface TradeState {
  selectedSku: CatalogSku;
  orders: OrderItem[];
  fxRates: LiveFxRates;
  isLoading: boolean;
}

const initialState: TradeState = {
  selectedSku: CATALOG_SKUS[0],
  orders: MOCK_ORDERS,
  fxRates: {
    cnyToRub: FX_RATES.cnyToRub,
    usdToCny: FX_RATES.usdToCny,
    usdToRub: FX_RATES.usdToRub,
    source: 'CBR',
    isLive: false,
    updatedAt: FX_RATES.updatedAt,
  },
  isLoading: false,
};

export const refreshLiveDataThunk = createAsyncThunk('trade/refreshLiveData', async () => {
  const health = await tradeApi.checkHealth();
  if (!health.online) return { online: false, fx: null, orders: null };
  const [liveFx, rawOrders] = await Promise.all([
    tradeApi.fetchFxRates().catch(() => null),
    tradeApi.fetchOrders().catch(() => null),
  ]);

  let mappedOrders: OrderItem[] | null = null;
  if (Array.isArray(rawOrders) && rawOrders.length > 0) {
    mappedOrders = rawOrders.map((o: any, idx: number) => ({
      id: String(o.id ?? idx),
      number: o.number || `TR-2026-0${idx + 1}`,
      titleZh: o.request_title || o.number || '跨境采购订单',
      titleRu: o.request_title_translated || o.request_title || o.number || 'Заказ',
      qty: Number(o.request_qty || 1000),
      unitZh: o.request_unit || '件',
      unitRu: o.request_unit || 'шт.',
      supplierZh: o.supplier_company_cn || o.supplier_company_ru || '供应商',
      supplierRu: o.supplier_company_ru || o.supplier_company_cn || 'Поставщик',
      amountCny: Number(o.total_amount || 0),
      status:
        o.status === 'delivered' || o.status === 'completed'
          ? 'delivered'
          : o.status === 'customs'
          ? 'customs'
          : o.status === 'disputed'
          ? 'incident'
          : 'in_transit',
      mode: 'rail',
      incoterms: (o.incoterms as any) || 'CIF',
      categoryCode: 'CAT-01',
      progress: o.status === 'completed' ? 1 : 0.6,
      stageCurrent: 4,
      stageTotal: 7,
      incidentsCount: o.status === 'disputed' ? 1 : 0,
      eta: o.created_at?.slice(0, 10) || '2026-12-30',
    }));
  }

  return { online: true, fx: liveFx, orders: mappedOrders };
});

const tradeSlice = createSlice({
  name: 'trade',
  initialState,
  reducers: {
    setSelectedSku(state, action: PayloadAction<CatalogSku>) {
      state.selectedSku = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(refreshLiveDataThunk.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(refreshLiveDataThunk.fulfilled, (state, action) => {
        state.isLoading = false;
        if (action.payload.fx) state.fxRates = action.payload.fx;
        if (action.payload.orders) state.orders = action.payload.orders;
      })
      .addCase(refreshLiveDataThunk.rejected, (state) => {
        state.isLoading = false;
      });
  },
});

export const { setSelectedSku } = tradeSlice.actions;
export default tradeSlice.reducer;
