# SinoRus TradeLite Mobile (React Native / Expo SDK 58)

中俄跨境贸易轻量化协同平台移动客户端项目框架（对应课程 **Задание №1–№4**，目标平台 Android 8.0+）。

## 快速启动

```bash
npm install
npx expo start
```

在手机上安装 **Expo Go (SDK 58)** 扫码即可运行，或按 `a` 启动 Android 模拟器。

## 项目结构

- `App.tsx` — 应用根入口（SafeAreaProvider + 全局上下文 + React Navigation）
- `src/theme/theme.ts` — Material Design 3 设计令牌（主色 `#1565C0`、背景 `#F5F7FA`、48 dp 触控热区）
- `src/types/models.ts` — 6 类角色（R1–R6）与业务实体类型定义
- `src/i18n/translations.ts` — 中文 / 俄语动态切换字典（FR-045）
- `src/data/mockData.ts` — 与第一阶段说明书一致的业务模拟数据
- `src/context/AppContext.tsx` — 全局状态上下文（认证、语言、离线同步队列）
- `src/navigation/RootNavigator.tsx` — React Navigation 7 双层导航（AuthStack + MainTabs + 业务详情页）
- `src/screens/` — 11 个模块化页面（覆盖登录、工作台、创建询价、报价对比、下单确认、扫码、运输跟踪、双语消息、离线同步与个人中心）
- `src/services/apiPlaceholder.ts` — 预留 **Задание №3**（接入 Django REST API）接口层骨架
- `src/store/storePlaceholder.ts` — 预留 **Задание №4**（Redux Toolkit）切片骨架
