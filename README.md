# SinoRus TradeLite Mobile (React Native / Expo SDK 58)

中俄跨境贸易轻量化协同平台移动客户端项目框架（对应课程 **Задание №1–№4**，目标平台 Android 8.0+）。

## 快速启动

```bash
npm install
npx expo start
```

在手机上安装 **Expo Go (SDK 58)** 扫码即可运行，或按 `a` 启动 Android 模拟器。

## 项目结构

- `App.tsx` — 应用根入口（SafeAreaProvider + Redux Provider + 会话恢复 + React Navigation）
- `src/theme/theme.ts` — Material Design 3 设计令牌（主色 `#1565C0`、背景 `#F5F7FA`、48 dp 触控热区）
- `src/types/models.ts` — 6 类角色（R1–R6）与业务实体类型定义
- `src/i18n/translations.ts` — 中文 / 俄语动态切换字典（FR-045）
- `src/data/mockData.ts` — 离线兜底与初始演示业务数据
- `src/context/AppContext.tsx` — `useApp()` 统一业务状态与操作封装层
- `src/navigation/RootNavigator.tsx` — React Navigation 7 双层导航（AuthStack + MainTabs + 业务详情页）
- `src/screens/` — 21 个模块化页面（覆盖登录、工作台、待办、商品目录、询价/报价对比、订单与确认、物流发运与跟踪、扫码、异常留证、单证核验、结算付款、汇率中心、双语消息、离线同步与个人中心）
- `src/services/` — **Задание №3** Django REST API 对接层（`apiClient.ts` Axios 与 JWT 自动续期拦截器、`tradeApi.ts` 业务接口、`storage.ts` 安全本地存储）
- `src/store/` — **Задание №4** Redux Toolkit 状态管理（`index.ts` 与 `authSlice` / `tradeSlice` / `syncSlice`）
