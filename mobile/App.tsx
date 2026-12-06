import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

// Shared EverydayOS Design Tokens
const COLORS = {
  bgMain: '#090D18',
  bgSecondary: '#101827',
  card: '#151F30',
  primary: '#7777FF',
  secondary: '#28D7C5',
  textMain: '#F5F7FF',
  textMuted: '#98A4B8',
  border: '#263349',
};

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';

export default function EverydayOSMobileApp() {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [activeTab, setActiveTab] = useState<'home' | 'tasks' | 'finance' | 'ai'>('home');
  const [tasks, setTasks] = useState<Array<{ id: string; title: string; status: string }>>([]);
  const [error, setError] = useState<string | null>(null);

  const signIn = async (isDemo = false) => {
    setError(null);
    try {
      const endpoint = isDemo ? '/api/auth/demo' : '/api/auth/login';
      const res = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'EverydayOS' },
        body: isDemo ? undefined : JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Sign in failed');
      setToken(json.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to EverydayOS API');
    }
  };

  useEffect(() => {
    if (!token) return;
    fetch(`${API_BASE_URL}/api/workspace/bootstrap`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Requested-With': 'EverydayOS' },
    })
      .then((r) => r.json())
      .then((data) => setTasks(data.tasks || []))
      .catch(() => {});
  }, [token]);

  if (!token) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.authBox}>
          <Text style={styles.brand}>EverydayOS</Text>
          <Text style={styles.subtitle}>Your Entire Life. One Intelligent Platform.</Text>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <TextInput
            style={styles.input}
            placeholder="Email address"
            placeholderTextColor={COLORS.textMuted}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor={COLORS.textMuted}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={() => signIn(false)}>
            <Text style={styles.primaryBtnText}>Sign In</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryBtn} onPress={() => signIn(true)}>
            <Text style={styles.secondaryBtnText}>Explore Demo Workspace</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.brand}>EverydayOS Mobile</Text>
        <Text style={styles.subtitle}>Connected to unified EverydayOS API</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>My Tasks ({tasks.length})</Text>
          {tasks.map((t) => (
            <View key={t.id} style={styles.row}>
              <Text style={styles.rowTitle}>{t.title}</Text>
              <Text style={styles.rowMeta}>{t.status}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.bottomNav}>
        {(['home', 'tasks', 'finance', 'ai'] as const).map((tab) => (
          <TouchableOpacity key={tab} onPress={() => setActiveTab(tab)}>
            <Text style={{ color: activeTab === tab ? COLORS.secondary : COLORS.textMuted, fontSize: 12 }}>
              {tab.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgMain },
  authBox: { flex: 1, justifyContent: 'center', padding: 24, gap: 12 },
  content: { padding: 20, gap: 16 },
  brand: { color: COLORS.textMain, fontSize: 24, fontWeight: '700' },
  subtitle: { color: COLORS.textMuted, fontSize: 13, marginBottom: 8 },
  input: {
    backgroundColor: COLORS.bgSecondary,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    color: COLORS.textMain,
  },
  primaryBtn: { backgroundColor: COLORS.primary, padding: 14, borderRadius: 12, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '600' },
  secondaryBtn: { borderColor: COLORS.border, borderWidth: 1, padding: 14, borderRadius: 12, alignItems: 'center' },
  secondaryBtnText: { color: COLORS.secondary, fontWeight: '600' },
  errorText: { color: '#FB7185', fontSize: 12 },
  card: { backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: 14, padding: 16, gap: 10 },
  cardTitle: { color: COLORS.textMain, fontSize: 16, fontWeight: '600' },
  row: { borderTopColor: COLORS.border, borderTopWidth: 1, paddingTop: 8, flexDirection: 'row', justifyContent: 'space-between' },
  rowTitle: { color: COLORS.textMain, fontSize: 14, flex: 1 },
  rowMeta: { color: COLORS.secondary, fontSize: 12 },
  bottomNav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    backgroundColor: COLORS.bgSecondary,
    paddingVertical: 14,
  },
});
