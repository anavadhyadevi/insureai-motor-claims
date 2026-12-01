import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { Platform } from 'react-native';
import { Colors } from '../theme/colors';
import { useTheme } from '../data/themeStore';
import { AuthProvider, useAuth } from '../data/authStore';
import { useI18n } from '../data/i18n';

import WelcomeScreen from '../screens/WelcomeScreen';
import OnboardingScreen from '../screens/OnboardingScreen';
import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import RegisterVehicleScreen from '../screens/RegisterVehicleScreen';
import ChoosePolicyScreen from '../screens/ChoosePolicyScreen';
import HomeScreen from '../screens/HomeScreen';
import PoliciesScreen from '../screens/PoliciesScreen';
import PolicyDetailScreen from '../screens/PolicyDetailScreen';
import ChatScreen from '../screens/ChatScreen';
import ClaimScreen from '../screens/ClaimScreen';
import FileClaimScreen from '../screens/FileClaimScreen';
import ProfileScreen from '../screens/ProfileScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import MyVehiclesScreen from '../screens/MyVehiclesScreen';
import DamageScreen from '../screens/DamageScreen';
import DamageResultScreen from '../screens/DamageResultScreen';
import PolicyAdvisorScreen from '../screens/PolicyAdvisorScreen';
import PersonalDetailsScreen from '../screens/PersonalDetailsScreen';
import DocumentsScreen from '../screens/DocumentsScreen';
import PaymentMethodsScreen from '../screens/PaymentMethodsScreen';
import HelpCentreScreen from '../screens/HelpCentreScreen';
import AboutScreen from '../screens/AboutScreen';
import NotificationPrefsScreen from '../screens/NotificationPrefsScreen';
import LanguageScreen from '../screens/LanguageScreen';
import RateAppScreen from '../screens/RateAppScreen';
import ComparePoliciesScreen from '../screens/ComparePoliciesScreen';
import AddPolicyScreen from '../screens/AddPolicyScreen';
import ClaimDetailsScreen from '../screens/ClaimDetailsScreen';
import MyClaimsScreen from '../screens/MyClaimsScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator();
const PolicyStack = createNativeStackNavigator();
const ClaimStack = createNativeStackNavigator();
const ProfileStack = createNativeStackNavigator();

function HomeStackScreen() {
  return (
    <HomeStack.Navigator screenOptions={{ headerShown: false }}>
      <HomeStack.Screen name="HomeMain" component={HomeScreen} />
      <HomeStack.Screen name="Notifications" component={NotificationsScreen} />
      <HomeStack.Screen name="MyVehicles" component={MyVehiclesScreen} />
      <HomeStack.Screen name="FileClaimHome" component={FileClaimScreen} />
      <HomeStack.Screen name="AddPolicy" component={AddPolicyScreen} />
      <HomeStack.Screen name="MyClaims" component={MyClaimsScreen} />
      <HomeStack.Screen name="ClaimDetails" component={ClaimDetailsScreen} />
      <HomeStack.Screen name="AddVehicle" component={RegisterVehicleScreen} />
      <HomeStack.Screen name="ChoosePolicy" component={ChoosePolicyScreen} />
      <HomeStack.Screen name="Damage" component={DamageScreen} />
      <HomeStack.Screen name="DamageResult" component={DamageResultScreen} />
      <HomeStack.Screen name="PolicyAdvisor" component={PolicyAdvisorScreen} />
      <HomeStack.Screen name="Documents" component={DocumentsScreen} />
    </HomeStack.Navigator>
  );
}

function PolicyStackScreen() {
  return (
    <PolicyStack.Navigator screenOptions={{ headerShown: false }}>
      <PolicyStack.Screen name="PoliciesMain" component={PoliciesScreen} />
      <PolicyStack.Screen name="PolicyDetail" component={PolicyDetailScreen} />
      <PolicyStack.Screen name="PolicyTypeDetail" component={PolicyDetailScreen} />
      <PolicyStack.Screen name="PolicyAdvisor" component={PolicyAdvisorScreen} />
      <PolicyStack.Screen name="ComparePolicies" component={ComparePoliciesScreen} />
      <PolicyStack.Screen name="ChoosePolicy" component={ChoosePolicyScreen} />
    </PolicyStack.Navigator>
  );
}

function ClaimStackScreen() {
  return (
    <ClaimStack.Navigator screenOptions={{ headerShown: false }}>
      <ClaimStack.Screen name="ClaimGuide" component={ClaimScreen} />
      <ClaimStack.Screen name="FileClaim" component={FileClaimScreen} />
      <ClaimStack.Screen name="AddPolicy" component={AddPolicyScreen} />
      <ClaimStack.Screen name="ClaimDetails" component={ClaimDetailsScreen} />
    </ClaimStack.Navigator>
  );
}

function ProfileStackScreen() {
  return (
    <ProfileStack.Navigator screenOptions={{ headerShown: false }}>
      <ProfileStack.Screen name="ProfileMain" component={ProfileScreen} />
      <ProfileStack.Screen name="MyVehicles" component={MyVehiclesScreen} />
      <ProfileStack.Screen name="AddVehicle" component={RegisterVehicleScreen} />
      <ProfileStack.Screen name="ChoosePolicy" component={ChoosePolicyScreen} />
      <ProfileStack.Screen name="Damage" component={DamageScreen} />
      <ProfileStack.Screen name="DamageResult" component={DamageResultScreen} />
      <ProfileStack.Screen name="PersonalDetails" component={PersonalDetailsScreen} />
      <ProfileStack.Screen name="Documents" component={DocumentsScreen} />
      <ProfileStack.Screen name="PaymentMethods" component={PaymentMethodsScreen} />
      <ProfileStack.Screen name="HelpCentre" component={HelpCentreScreen} />
      <ProfileStack.Screen name="About" component={AboutScreen} />
      <ProfileStack.Screen name="NotificationPrefs" component={NotificationPrefsScreen} />
      <ProfileStack.Screen name="Language" component={LanguageScreen} />
      <ProfileStack.Screen name="RateApp" component={RateAppScreen} />
    </ProfileStack.Navigator>
  );
}

function MainTabs() {
  const { isDark, colors } = useTheme();
  const { t } = useI18n();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;
          if (route.name === 'Home') iconName = focused ? 'home' : 'home-outline';
          else if (route.name === 'Policies') iconName = focused ? 'shield-checkmark' : 'shield-checkmark-outline';
          else if (route.name === 'AI Chat') iconName = focused ? 'chatbubbles' : 'chatbubbles-outline';
          else if (route.name === 'Claims') iconName = focused ? 'document-text' : 'document-text-outline';
          else if (route.name === 'Profile') iconName = focused ? 'person' : 'person-outline';
          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: colors.textLight,
        tabBarStyle: {
          backgroundColor: isDark ? colors.card : Colors.white,
          borderTopWidth: isDark ? 1 : 0,
          borderTopColor: colors.borderLight,
          height: Platform.OS === 'ios' ? 88 : 64,
          paddingBottom: Platform.OS === 'ios' ? 28 : 8,
          paddingTop: 8,
          elevation: 20,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.06,
          shadowRadius: 12,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeStackScreen} options={{ tabBarLabel: t('home') }} />
      <Tab.Screen name="Policies" component={PolicyStackScreen} options={{ tabBarLabel: t('policies') }} />
      <Tab.Screen name="AI Chat" component={ChatScreen} options={{ tabBarLabel: t('aiChat') }} />
      <Tab.Screen name="Claims" component={ClaimStackScreen} options={{ tabBarLabel: t('claims') }} />
      <Tab.Screen name="Profile" component={ProfileStackScreen} options={{ tabBarLabel: t('profile') }} />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  const { user, loading, mustLogin } = useAuth();
  const authenticated = !!user;
  const initialRouteName = authenticated ? 'Main' : mustLogin ? 'Login' : 'Welcome';

  return (
    <NavigationContainer>
      <Stack.Navigator
        key={`${authenticated ? 'private' : mustLogin ? 'expired' : 'public'}-${loading ? 'loading' : 'ready'}`}
        screenOptions={{ headerShown: false }}
        initialRouteName={initialRouteName}
      >
        {authenticated ? (
          <Stack.Screen name="Main" component={MainTabs} />
        ) : (
          <>
            <Stack.Screen name="Welcome" component={WelcomeScreen} />
            <Stack.Screen name="Onboarding" component={OnboardingScreen} />
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function AppNavigator() {
  return <AuthProvider><RootNavigator /></AuthProvider>;
}
