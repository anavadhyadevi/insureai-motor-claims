import React from 'react';
import { Platform, View, StyleSheet, Text, TextInput, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Poppins_800ExtraBold,
} from '@expo-google-fonts/poppins';
import AppNavigator from './src/navigation/AppNavigator';
import { I18nProvider } from './src/data/i18n';
import { ThemeProvider, useTheme } from './src/data/themeStore';
import { Fonts } from './src/theme/colors';

function applyDefaultFont() {
  const defaultFont = { fontFamily: Fonts.regular };
  if (!Text.defaultProps) Text.defaultProps = {};
  Text.defaultProps.style = [defaultFont, Text.defaultProps.style];
  if (!TextInput.defaultProps) TextInput.defaultProps = {};
  TextInput.defaultProps.style = [defaultFont, TextInput.defaultProps.style];
}

function MobileFrame({ children }) {
  const { isDark, colors } = useTheme();
  if (Platform.OS !== 'web') return children;
  return (
    <View style={[webStyles.backdrop, { backgroundColor: isDark ? '#1a1a2e' : '#E5E7EB' }]}>
      <View style={[webStyles.phone, { backgroundColor: colors.background }]}>
        {children}
      </View>
    </View>
  );
}

const webStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  phone: {
    width: 390,
    height: '100%',
    maxHeight: 844,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 16,
  },
});

export default function App() {
  const [fontsLoaded] = useFonts({
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    Poppins_700Bold,
    Poppins_800ExtraBold,
  });

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC' }}>
        <ActivityIndicator size="large" color="#1B3A5C" />
      </View>
    );
  }

  applyDefaultFont();

  return (
    <ThemeProvider>
      <I18nProvider>
        <SafeAreaProvider>
          <StatusBar style="light" />
          <MobileFrame>
            <AppNavigator />
          </MobileFrame>
        </SafeAreaProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
