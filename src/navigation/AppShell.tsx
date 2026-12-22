import { View, Platform, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useRouter } from 'expo-router';

import { colors, space, PAGE_PADDING, themedStyles, pageGlow } from '@/theme/tokens';
import { haptic } from '@/lib/haptics';
import { useNavStore } from '@/stores/navStore';
import { useRefreshStore } from '@/stores/refreshStore';
import { useThemeStore } from '@/stores/themeStore';
import { useSessionStore } from '@/stores/sessionStore';
import { useRoutineStore } from '@/stores/routineStore';
import {
  FAB_ACTIONS,
  tabsFor,
  type SectionKey,
} from './config';
import { AppHeader } from './AppHeader';
import { BottomNav } from './BottomNav';
import { nextRoutineWorkout } from './quickActionNotes';
import { QuickActionsSheet } from './QuickActionsSheet';
import { BarbellRefresh } from '@/components/anim/BarbellRefresh';
import { ScreenTransition } from '@/components/anim/ScreenTransition';
import { FeatureTour } from '@/components/FeatureTour';
import { TourMenu } from '@/components/TourMenu';

import { Target } from 'lucide-react-native';
import { DashboardOverview } from '@/screens/DashboardOverview';
import { DashboardReports } from '@/screens/DashboardReports';
import { FoodToday } from '@/screens/FoodToday';
import { FoodRecipes } from '@/screens/FoodRecipes';
import { FoodTrends } from '@/screens/FoodTrends';
import { FoodSearch } from '@/screens/FoodSearch';
import { WorkoutLibrary } from '@/screens/WorkoutLibrary';
import { WorkoutHistory } from '@/screens/WorkoutHistory';
import { WorkoutExercises } from '@/screens/WorkoutExercises';
import { WorkoutStats } from '@/screens/WorkoutStats';
import { HealthWeight } from '@/screens/HealthWeight';
import { HealthTrends } from '@/screens/HealthTrends';
import { HealthBody } from '@/screens/HealthBody';
import { HealthMeasure } from '@/screens/HealthMeasure';
import { SettingsView } from '@/screens/SettingsView';
import { useEffect, useMemo, useRef, useState } from 'react';
import { registerMainScroll, emitMainScrollNearEnd } from '@/lib/appScroll';
import { useMotion } from '@/lib/useMotion';
import { workoutInProgress } from '@/lib/workoutInProgress';
import { todayLocal } from '@/lib/date';
import { useLayout, MAX_CONTENT } from '@/lib/useLayout';

const today = todayLocal;

// Section order (left→right) so a tab change can slide in the right direction.
const SECTION_ORDER: SectionKey[] = ['dashboard', 'food', 'workout', 'health', 'settings'];

/**
 * The app's main shell: section title + text tabs (AppHeader), one scroll area, and the section
 * bar with the "+" (BottomNav), which becomes a side rail on an unfolded or tablet-size screen.
 * Sub-views are plain content fragments rendered inside the scroll area.
 */
export function AppShell() {
  const router = useRouter();
  const { section, subTab, setSection, setSubTab } = useNavStore();
  const session = useSessionStore();
  // Remount the shell when the theme changes so every style/colour recomputes.
  const themeVersion = useThemeStore((s) => s.version);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Expose the main scroll so the feature tour can scroll a section into view.
  const scrollRef = useRef<ScrollView>(null);
  useEffect(() => {
    registerMainScroll((y, animated) => scrollRef.current?.scrollTo({ y, animated }));
    return () => registerMainScroll(null);
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    haptic.tap();
    useRefreshStore.getState().bump();
    // Reads are synchronous; a short spinner just gives the gesture a beat.
    setTimeout(() => setRefreshing(false), barbell ? 900 : 500);
  };

  // iPhones let the page be pulled past its top, so the bar can bend with it. Android can't, and
  // keeps its own spinner.
  const { animate } = useMotion();
  const pull = useSharedValue(0);
  const barbell = Platform.OS === 'ios' && animate;

  const { wide } = useLayout();
  const tabs = tabsFor(section);
  const activeSub = tabs.length ? subTab ?? tabs[0].key : section;
  // Where Settings' back arrow returns to.
  const cameFrom = useRef<SectionKey>('dashboard');
  if (section !== 'settings') cameFrom.current = section;
  const routines = useRoutineStore((s) => s.routines);
  const defaultRoutineId = useRoutineStore((s) => s.defaultRoutineId);
  const defaultRoutine = routines.find((r) => r.id === defaultRoutineId) ?? routines[0] ?? null;

  // Label the "Start routine" action with the default routine's name.
  const fabActions = useMemo(() => {
    const base = FAB_ACTIONS[section];
    if (base && section === 'workout' && defaultRoutine) {
      return base.map((a) => (a.key === 'start-routine' ? { ...a, label: `Start ${defaultRoutine.name}` } : a));
    }
    return base;
  }, [section, defaultRoutine]);
  const showFab = !!fabActions && fabActions.length > 0;
  const showNav = section !== 'settings' || wide;

  // Direction for the screen transition: compare the new section/sub-tab position
  // to the previous one so content slides in from the side you moved toward.
  const subIndex = Math.max(0, tabs.findIndex((t) => t.key === activeSub));
  const order = SECTION_ORDER.indexOf(section) * 100 + subIndex;
  const orderRef = useRef(order);
  const dirRef = useRef(0);
  if (order !== orderRef.current) {
    dirRef.current = order > orderRef.current ? 1 : -1;
    orderRef.current = order;
  }


  const openAddFood = () =>
    router.push({ pathname: '/add-food', params: { meal: 'SNACK', date: today() } });

  const handleFabAction = (key: string) => {
    setSheetOpen(false);
    switch (key) {
      case 'log-food':
      case 'search-food':
        openAddFood();
        break;
      case 'scan-barcode':
        router.push({ pathname: '/add-food', params: { meal: 'SNACK', date: today(), scan: '1' } });
        break;
      case 'quick-add':
        router.push({ pathname: '/quick-add', params: { meal: 'SNACK', date: today() } });
        break;
      case 'estimate-meal':
        router.push({ pathname: '/estimate-meal', params: { date: today() } });
        break;
      case 'log-weight':
        router.push('/log-weight');
        break;
      case 'log-measurement':
        router.push('/measurements');
        break;
      case 'log-skinfold':
        router.push('/log-skinfold');
        break;
      case 'proportions':
        router.push('/proportions');
        break;
      case 'start-workout':
      case 'start-empty':
        if (workoutInProgress()) break;
        session.startEmpty();
        router.push('/session');
        break;
      case 'start-template':
        setSection('workout', 'library');
        break;
      case 'start-routine': {
        if (workoutInProgress()) break;
        const next = nextRoutineWorkout();
        if (next) {
          useRoutineStore.getState().markDone(next.routine.id, next.template.id);
          session.startFromTemplate(next.template.id, next.template.name);
          router.push('/session');
        } else {
          // No routine (or its templates) yet — send them to the Library to set one up.
          setSection('workout', 'library');
        }
        break;
      }
    }
  };

  const nav = showNav ? (
    <BottomNav active={section} onSelect={(k) => setSection(k)} onFab={() => setSheetOpen(true)} showFab={showFab} fabOpen={sheetOpen} rail={wide} />
  ) : null;

  return (
    <View style={[styles.root, wide && { flexDirection: 'row' }]} key={themeVersion}>
      {wide && nav}
      <View style={{ flex: 1 }}>
      <AppHeader
        section={section}
        activeTab={activeSub}
        onTab={setSubTab}
        onOpenProfile={() => setSection('settings')}
        onBack={() => setSection(cameFrom.current)}
        rightAction={section !== 'settings' ? { icon: Target, onPress: () => router.push({ pathname: '/goals', params: { tab: section === 'food' ? 'food' : section === 'workout' ? 'training' : 'weight' } }), label: 'Goals' } : undefined}
      />

      <View style={{ flex: 1 }}>
      {barbell && <BarbellRefresh pull={pull} refreshing={refreshing} />}
      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={barbell ? 16 : 64}
        onScroll={(e) => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          if (barbell && (contentOffset.y < 0 || pull.value > 0)) pull.value = Math.max(0, -contentOffset.y);
          if (contentSize.height - contentOffset.y - layoutMeasurement.height < 600) emitMainScrollNearEnd();
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={barbell ? 'transparent' : colors.primary} colors={[colors.primary]} />
        }
      >
        <ScreenTransition transitionKey={`${section}:${activeSub}`} direction={dirRef.current}>
          <SectionContent section={section} activeSub={activeSub} />
        </ScreenTransition>
      </ScrollView>
      </View>

      </View>
      {!wide && nav}

      <QuickActionsSheet
        visible={sheetOpen}
        actions={fabActions ?? []}
        onAction={handleFabAction}
        onClose={() => setSheetOpen(false)}
      />

      <FeatureTour />
      <TourMenu />
    </View>
  );
}

function SectionContent({ section, activeSub }: { section: SectionKey; activeSub: string }) {
  switch (section) {
    case 'dashboard':
      if (activeSub === 'reports') return <DashboardReports />;
      return <DashboardOverview />;
    case 'settings':
      return <SettingsView />;
    case 'food':
      if (activeSub === 'recipes') return <FoodRecipes />;
      if (activeSub === 'trends') return <FoodTrends />;
      if (activeSub === 'search') return <FoodSearch />;
      return <FoodToday />;
    case 'workout':
      if (activeSub === 'history') return <WorkoutHistory />;
      if (activeSub === 'exercises') return <WorkoutExercises />;
      if (activeSub === 'stats') return <WorkoutStats />;
      return <WorkoutLibrary />;
    case 'health':
      if (activeSub === 'trends') return <HealthTrends />;
      if (activeSub === 'body') return <HealthBody />;
      if (activeSub === 'measure') return <HealthMeasure />;
      return <HealthWeight />;
    default:
      return null;
  }
}

const styles = themedStyles(() => StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, ...pageGlow() },
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: PAGE_PADDING,
    paddingTop: space[3],
    paddingBottom: space[8] * 2,
    width: '100%',
    maxWidth: MAX_CONTENT,
    alignSelf: 'center',
  },
}));
