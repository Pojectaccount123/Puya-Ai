import { StyleSheet } from 'react-native';

export const C = {
  red: '#B4232A',
  redSoft: '#F6E3E1',
  ink: '#141414',
  muted: '#6B6760',
  line: '#DDD7CB',
  paper: '#F4F1EA',
  card: '#FFFFFF',
};

// Noto Sans Meetei Mayek, bundled with the app (it also has Latin letters).
export const FONT = 'NotoSansMeeteiMayek-Regular';

export const base = StyleSheet.create({
  text: { fontFamily: FONT, color: C.ink, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: FONT, color: C.muted, fontSize: 13, lineHeight: 19 },
  card: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 16 },
  button: { backgroundColor: C.ink, borderRadius: 999, paddingVertical: 12, paddingHorizontal: 20, alignItems: 'center' },
  buttonText: { fontFamily: FONT, color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  chip: { borderWidth: 1, borderColor: C.line, backgroundColor: C.card, borderRadius: 999, paddingVertical: 8,
    paddingHorizontal: 14, marginRight: 8, marginBottom: 8 },
  chipText: { fontFamily: FONT, color: C.ink, fontSize: 14 },
});
