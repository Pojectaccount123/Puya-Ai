// The building blocks of every screen: navigation bar, large title, grouped lists, buttons and the
// segmented control, in the style of Apple's own apps.

import { Children, Fragment, useEffect, useRef, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Modal, Platform, Pressable, StatusBar, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './icons';
import { C, F, FONT, HAIR } from './theme';

export function NavBar({ left, title, right, line }: { left?: ReactNode; title?: string; right?: ReactNode; line?: boolean }) {
  return (
    <View style={[s.nav, line && s.navLine]}>
      <View style={s.navSide}>{left}</View>
      <Text style={s.navTitle} numberOfLines={1}>{title ?? ''}</Text>
      <View style={[s.navSide, { justifyContent: 'flex-end' }]}>{right}</View>
    </View>
  );
}

export function NavIcon({ name, label, onPress }: { name: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [s.navIcon, pressed && { opacity: 0.4 }]}>
      <Icon name={name} size={25} color={C.tint} />
    </Pressable>
  );
}

export function NavText({ title, onPress, bold, disabled }: { title: string; onPress: () => void; bold?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} disabled={disabled} accessibilityRole="button"
      style={({ pressed }) => [{ paddingHorizontal: 4 }, (pressed || disabled) && { opacity: 0.35 }]}>
      <Text style={[s.navText, bold && { fontFamily: F.semibold }]}>{title}</Text>
    </Pressable>
  );
}

export function LargeTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={s.large}>
      <Text style={s.largeTitle} accessibilityRole="header">{title}</Text>
      {!!sub && <Text style={s.largeSub}>{sub}</Text>}
    </View>
  );
}

// A grouped, inset list: rows on a rounded card, hairlines between them, an optional header and footer.
export function Section({ header, footer, children, style }: { header?: string; footer?: ReactNode; children: ReactNode; style?: ViewStyle }) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={[{ marginBottom: 22 }, style]}>
      {!!header && <Text style={s.header}>{header.toUpperCase()}</Text>}
      <View style={s.group}>
        {rows.map((r, i) => (
          <Fragment key={i}>
            {i > 0 && <View style={s.sep} />}
            {r}
          </Fragment>
        ))}
      </View>
      {typeof footer === 'string' ? <Text style={s.footer}>{footer}</Text> : footer}
    </View>
  );
}

export function Row({ title, sub, value, mayek, icon, onPress, chevron, right, danger, disabled, a11y }: {
  title: string; sub?: string; value?: string; mayek?: boolean; icon?: IconName; onPress?: () => void; chevron?: boolean;
  right?: ReactNode; danger?: boolean; disabled?: boolean; a11y?: string;
}) {
  const body = (
    <>
      {!!icon && <View style={s.rowIcon}><Icon name={icon} size={22} color={C.tint} /></View>}
      <View style={{ flex: 1 }}>
        <Text style={[s.rowTitle, mayek && s.rowMayek, danger && { color: C.tint }, disabled && { color: C.faint }]}>{title}</Text>
        {!!sub && <Text style={s.rowSub}>{sub}</Text>}
      </View>
      {!!value && <Text style={s.rowValue} numberOfLines={1}>{value}</Text>}
      {right}
      {chevron && <Icon name="chevron" size={22} color={C.chevron} />}
    </>
  );
  if (!onPress) return <View style={s.row}>{body}</View>;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={a11y || title}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: C.pressed }]}>
      {body}
    </Pressable>
  );
}

export function Button({ title, icon, onPress, kind = 'filled', busy, disabled, style }: {
  title: string; icon?: IconName; onPress: () => void; kind?: 'filled' | 'plain'; busy?: boolean; disabled?: boolean; style?: ViewStyle;
}) {
  const filled = kind === 'filled';
  const color = filled ? '#FFFFFF' : C.tint;
  return (
    <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button" accessibilityLabel={title}
      style={({ pressed }) => [s.button, filled ? s.filled : s.plain, (pressed || disabled) && { opacity: disabled ? 0.4 : 0.75 }, style]}>
      {busy ? <ActivityIndicator color={color} /> : !!icon && <Icon name={icon} size={21} color={color} />}
      <Text style={[s.buttonText, { color }]}>{title}</Text>
    </Pressable>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={s.seg} accessibilityRole="radiogroup">
      {options.map(([v, label]) => (
        <Pressable key={v} onPress={() => onChange(v)} style={[s.segItem, value === v && s.segOn]}
          accessibilityRole="radio" accessibilityState={{ selected: value === v }}>
          <Text style={[s.segText, value === v && { fontFamily: F.semibold }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// Fades and lifts its content in when it first appears.
export function FadeIn({ children, style, delay = 0 }: { children: ReactNode; style?: ViewStyle; delay?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 260, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v, delay]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

// A screen that slides up over the app (Settings, the key steps, Report). On Android it fills the
// screen, status bar included, and does not always report that inset: keep the content below it either way.
export function Sheet({ open, onClose, children, grouped = true, fade }: {
  open: boolean; onClose: () => void; children: ReactNode; grouped?: boolean; fade?: boolean;
}) {
  return (
    <Modal visible={open} animationType={fade ? 'fade' : 'slide'} onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>
        <SheetBody grouped={grouped}>{children}</SheetBody>
      </SafeAreaProvider>
    </Modal>
  );
}

function SheetBody({ children, grouped }: { children: ReactNode; grouped: boolean }) {
  const insets = useSafeAreaInsets();
  const top = Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0);
  return <View style={{ flex: 1, backgroundColor: grouped ? C.grouped : C.bg, paddingTop: top, paddingBottom: insets.bottom }}>{children}</View>;
}

// A thin progress bar.
export function Bar({ value }: { value: number }) {
  return (
    <View style={s.bar}>
      <View style={[s.barFill, { width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }]} />
    </View>
  );
}

// The MeiteiLon mark: ꯃ in white on a red disc.
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.tint, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: FONT, color: '#fff', fontSize: size * 0.56, lineHeight: size * 0.9 }}>ꯃ</Text>
    </View>
  );
}

const s = StyleSheet.create({
  nav: { height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  navLine: { borderBottomWidth: HAIR, borderColor: C.separator },
  navSide: { width: 92, flexDirection: 'row', alignItems: 'center' },
  navTitle: { flex: 1, textAlign: 'center', fontFamily: F.semibold, fontSize: 17, color: C.label },
  navIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  navText: { fontFamily: F.regular, fontSize: 17, color: C.tint },
  large: { paddingHorizontal: 18, paddingTop: 2, paddingBottom: 14 },
  largeTitle: { fontFamily: F.bold, fontSize: 33, lineHeight: 40, letterSpacing: -0.6, color: C.label },
  largeSub: { fontFamily: F.regular, fontSize: 15.5, lineHeight: 22, color: C.secondary, marginTop: 4 },
  header: { fontFamily: F.regular, fontSize: 13, letterSpacing: 0.2, color: C.secondary, marginLeft: 34, marginBottom: 7 },
  footer: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: C.secondary, marginHorizontal: 34, marginTop: 7 },
  group: { marginHorizontal: 16, backgroundColor: C.card, borderRadius: 12, overflow: 'hidden' },
  sep: { height: HAIR, backgroundColor: C.separator, marginLeft: 16 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 16, gap: 12 },
  rowIcon: { width: 28, alignItems: 'center' },
  rowTitle: { fontFamily: F.regular, fontSize: 16.5, lineHeight: 22, color: C.label },
  rowMayek: { fontFamily: FONT, fontSize: 17, lineHeight: 27 },
  rowSub: { fontFamily: F.regular, fontSize: 13.5, lineHeight: 18, color: C.tertiary, marginTop: 2 },
  rowValue: { fontFamily: F.regular, fontSize: 16, color: C.tertiary, maxWidth: 160 },
  button: { height: 52, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  filled: { backgroundColor: C.tint },
  plain: { backgroundColor: C.card },
  buttonText: { fontFamily: F.semibold, fontSize: 17 },
  seg: { flexDirection: 'row', backgroundColor: '#E3E3E8', borderRadius: 9, padding: 2 },
  segItem: { flex: 1, height: 30, borderRadius: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  segOn: { backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  segText: { fontFamily: F.medium, fontSize: 14, color: C.label },
  bar: { height: 4, borderRadius: 2, backgroundColor: C.fill, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2, backgroundColor: C.tint },
});
