import React, { useEffect } from 'react';
import { View, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useApp } from '../context/AppContext';
import { useT } from '../i18n/translations';
import { storage } from '../services/storage';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';
import { LoginScreen } from '../screens/LoginScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { CatalogPickerScreen } from '../screens/CatalogPickerScreen';
import { CreateRFQScreen } from '../screens/CreateRFQScreen';
import { CompareOffersScreen } from '../screens/CompareOffersScreen';
import { SupplierQuoteScreen } from '../screens/SupplierQuoteScreen';
import { OrderConfirmScreen } from '../screens/OrderConfirmScreen';
import { OrdersScreen } from '../screens/OrdersScreen';
import { OrderDetailScreen } from '../screens/OrderDetailScreen';
import { ShipmentDispatchScreen } from '../screens/ShipmentDispatchScreen';
import { TrackingScreen } from '../screens/TrackingScreen';
import { IncidentsScreen } from '../screens/IncidentsScreen';
import { ScannerScreen } from '../screens/ScannerScreen';
import { DocumentsScreen } from '../screens/DocumentsScreen';
import { PaymentsScreen } from '../screens/PaymentsScreen';
import { MessagesScreen } from '../screens/MessagesScreen';
import { ChatDetailScreen } from '../screens/ChatDetailScreen';
import { OfflineSyncScreen } from '../screens/OfflineSyncScreen';
import { MoreScreen } from '../screens/MoreScreen';
import { FXCenterScreen } from '../screens/FXCenterScreen';
import { TodosScreen } from '../screens/TodosScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function TabIcon({
  name,
  color,
  hasUnread = false,
}: {
  name: 'tasks' | 'orders' | 'messages' | 'more';
  color: string;
  hasUnread?: boolean;
}) {
  if (name === 'tasks') {
    return (
      <View style={{ width: 20, height: 20, borderWidth: 2, borderColor: color, borderRadius: 4, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color, fontSize: 11, fontWeight: '800', lineHeight: 13 }}>✓</Text>
      </View>
    );
  }
  if (name === 'orders') {
    return (
      <View style={{ width: 20, height: 18, borderWidth: 2, borderColor: color, borderRadius: 3, justifyContent: 'center' }}>
        <View style={{ height: 2, backgroundColor: color, marginHorizontal: 2 }} />
      </View>
    );
  }
  if (name === 'messages') {
    return (
      <View style={{ width: 22, height: 20, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 20, height: 16, borderWidth: 2, borderColor: color, borderRadius: 5, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 8, height: 2, backgroundColor: color }} />
        </View>
        {hasUnread && (
          <View style={{ position: 'absolute', top: -2, right: -2, width: 8, height: 8, borderRadius: 4, backgroundColor: THEME.colors.error }} />
        )}
      </View>
    );
  }
  return (
    <View style={{ width: 18, height: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 6, height: 6, borderRadius: 1.5, backgroundColor: color }} />
      <View style={{ width: 6, height: 6, borderRadius: 1.5, backgroundColor: color }} />
      <View style={{ width: 6, height: 6, borderRadius: 1.5, backgroundColor: color }} />
      <View style={{ width: 6, height: 6, borderRadius: 1.5, backgroundColor: color }} />
    </View>
  );
}

function MainTabs() {
  const {
    lang,
    role,
    userDisplayName,
    threads,
    apiOnline,
    unreadMessagesCount,
    setUnreadMessagesCount,
  } = useApp();
  const t = useT(lang);
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 10);

  // Compute real unread chats + notifications on launch / live refresh so the tab dot is accurate before opening MessagesTab
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const canChat = RBAC.canUseChat(role);
      const watermarks = await storage.loadReadThreads();
      const me = (userDisplayName || '').trim().toLowerCase();
      const isMe = (name?: string) => Boolean(name && me && name.trim().toLowerCase() === me);
      let chatUnread = 0;
      if (canChat) {
        for (const th of threads) {
          const key = th.lastMsgKey || th.time || th.lastMsgZh;
          if (Array.isArray(th.recentMsgs) && th.recentMsgs.length > 0) {
            const wm = watermarks[th.id];
            if (wm === key) continue;
            const idx = wm ? th.recentMsgs.findIndex((m) => m.key === wm) : -1;
            const after = idx >= 0 ? th.recentMsgs.slice(idx + 1) : th.recentMsgs;
            if (idx >= 0) {
              chatUnread += after.filter((m) => !isMe(m.senderName)).length;
            } else {
              for (let i = after.length - 1; i >= 0; i--) {
                if (isMe(after[i].senderName)) break;
                chatUnread += 1;
              }
            }
          } else {
            const alreadyRead = watermarks[th.id] === key;
            if (!isMe(th.lastSenderName) && !alreadyRead) {
              chatUnread += th.unread || 0;
            }
          }
        }
      }
      let notifUnread = 0;
      if (apiOnline) {
        try {
          const raw = await tradeApi.fetchNotifications();
          if (Array.isArray(raw)) {
            notifUnread = raw.filter((n: any) => !n.is_read).length;
          }
        } catch {
          // Ignore offline
        }
      }
      if (!cancelled) {
        setUnreadMessagesCount(chatUnread + notifUnread);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [role, userDisplayName, threads, apiOnline, setUnreadMessagesCount]);

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: THEME.colors.primary,
        tabBarInactiveTintColor: THEME.colors.textSecondary,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600', marginTop: 2 },
        tabBarStyle: {
          height: 56 + bottomPad,
          paddingTop: 4,
          paddingBottom: bottomPad,
          backgroundColor: THEME.colors.surface,
          borderTopWidth: 1,
          borderTopColor: THEME.colors.border,
          elevation: 12,
        },
      }}
    >
      <Tab.Screen
        name="TasksTab"
        component={HomeScreen}
        options={{ title: t.tabs.tasks, tabBarIcon: ({ color }) => <TabIcon name="tasks" color={color} /> }}
      />
      <Tab.Screen
        name="OrdersTab"
        component={OrdersScreen}
        options={{ title: t.tabs.orders, tabBarIcon: ({ color }) => <TabIcon name="orders" color={color} /> }}
      />
      <Tab.Screen
        name="MessagesTab"
        component={MessagesScreen}
        options={{
          title: t.tabs.messages,
          tabBarIcon: ({ color }) => (
            <TabIcon name="messages" color={color} hasUnread={unreadMessagesCount > 0} />
          ),
        }}
      />
      <Tab.Screen
        name="MoreTab"
        component={MoreScreen}
        options={{ title: t.tabs.more, tabBarIcon: ({ color }) => <TabIcon name="more" color={color} /> }}
      />
    </Tab.Navigator>
  );
}

export const RootNavigator: React.FC = () => {
  const { isLoggedIn } = useApp();

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!isLoggedIn ? (
          <Stack.Screen name="Login" component={LoginScreen} />
        ) : (
          <>
            <Stack.Screen name="MainTabs" component={MainTabs} />
            <Stack.Screen name="CatalogPicker" component={CatalogPickerScreen} />
            <Stack.Screen name="CreateRFQ" component={CreateRFQScreen} />
            <Stack.Screen name="CompareOffers" component={CompareOffersScreen} />
            <Stack.Screen name="SupplierQuote" component={SupplierQuoteScreen} />
            <Stack.Screen name="OrderConfirm" component={OrderConfirmScreen} />
            <Stack.Screen name="OrderDetail" component={OrderDetailScreen} />
            <Stack.Screen name="ShipmentDispatch" component={ShipmentDispatchScreen} />
            <Stack.Screen name="Tracking" component={TrackingScreen} />
            <Stack.Screen name="Incidents" component={IncidentsScreen} />
            <Stack.Screen name="Scanner" component={ScannerScreen} />
            <Stack.Screen name="Documents" component={DocumentsScreen} />
            <Stack.Screen name="Payments" component={PaymentsScreen} />
            <Stack.Screen name="ChatDetail" component={ChatDetailScreen} />
            <Stack.Screen name="OfflineSync" component={OfflineSyncScreen} />
            <Stack.Screen name="FXCenter" component={FXCenterScreen} />
            <Stack.Screen name="Todos" component={TodosScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};
