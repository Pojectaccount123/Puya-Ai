import { StyleSheet } from 'react-native';

// The same palette as the web app.
export const C = {
  red: '#B4232A',
  redSoft: '#FBEDEC',
  redLine: '#F0C9C6',
  ink: '#141414',
  muted: '#77726B',
  faint: '#A7A199',
  line: '#E8E3D9',
  soft: '#F3F0EA',
  paper: '#FBFAF7',
  card: '#FFFFFF',
};

// Noto Sans Meetei Mayek, bundled with the app (it also has Latin letters).
export const FONT = 'NotoSansMeeteiMayek-Regular';

export const base = StyleSheet.create({
  text: { fontFamily: FONT, color: C.ink, fontSize: 16.5, lineHeight: 28 },
  small: { fontFamily: FONT, color: C.muted, fontSize: 13, lineHeight: 19 },
  ui: { color: C.ink, fontSize: 15 },
  card: { backgroundColor: C.card, borderRadius: 22, borderWidth: 1, borderColor: C.line, padding: 16 },
  shadow: { shadowColor: '#28200A', shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  button: { backgroundColor: C.ink, borderRadius: 999, height: 40, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '600' },
});
