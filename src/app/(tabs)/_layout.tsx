import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SPRING_FLUID, SPRING_SNAPPY } from '@/constants/motion';
import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useCartStore } from '@/stores/cart-store';

function AnimatedTabIcon({
  name,
  focused,
  color,
}: {
  name: keyof typeof Ionicons.glyphMap;
  focused: boolean;
  color: string;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reduced) return;
    if (focused) {
      scale.set(
        withSequence(withSpring(1.18, SPRING_SNAPPY), withSpring(1, SPRING_FLUID))
      );
    } else {
      scale.set(withSpring(1, SPRING_FLUID));
    }
  }, [focused, reduced, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Animated.View style={animStyle}>
      <Ionicons name={name} size={22} color={color} />
    </Animated.View>
  );
}

function AnimatedCartBadge({
  count,
  bgColor,
  textColor,
}: {
  count: number;
  bgColor: string;
  textColor: string;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);

  useEffect(() => {
    if (reduced || count <= 0) return;
    scale.set(
      withSequence(withSpring(1.36, SPRING_SNAPPY), withSpring(1, SPRING_FLUID))
    );
  }, [count, reduced, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  if (count <= 0) return null;

  return (
    <Animated.View style={[styles.badge, { backgroundColor: bgColor }, animStyle]}>
      <Text style={[styles.badgeText, { color: textColor }]}>
        {count > 99 ? '99+' : String(count)}
      </Text>
    </Animated.View>
  );
}

export default function TabsLayout() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const cartCount = useCartStore((s) =>
    s.items.reduce((sum, item) => sum + item.quantity, 0)
  );

  const bottomPad = Math.max(insets.bottom, 8);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 58 + bottomPad,
          paddingTop: 6,
          paddingBottom: bottomPad,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'หน้าแรก',
          tabBarIcon: ({ focused }) => (
            <AnimatedTabIcon
              name={focused ? 'home' : 'home-outline'}
              focused={focused}
              color={focused ? colors.text : colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="catalog"
        options={{
          title: 'ค้นหา',
          tabBarIcon: ({ focused }) => (
            <AnimatedTabIcon
              name={focused ? 'search' : 'search-outline'}
              focused={focused}
              color={focused ? colors.text : colors.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: 'ตะกร้า',
          tabBarIcon: ({ focused }) => (
            <View style={styles.iconWrap}>
              <AnimatedTabIcon
                name={focused ? 'bag' : 'bag-outline'}
                focused={focused}
                color={focused ? colors.text : colors.textMuted}
              />
              <AnimatedCartBadge
                count={cartCount}
                bgColor={colors.warmAccent}
                textColor={colors.warmAccentText}
              />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'บัญชี',
          tabBarIcon: ({ focused }) => (
            <AnimatedTabIcon
              name={focused ? 'person' : 'person-outline'}
              focused={focused}
              color={focused ? colors.text : colors.textMuted}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconWrap: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
});
