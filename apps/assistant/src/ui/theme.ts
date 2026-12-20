// Colours and type, after Apple's own apps: white and grouped grey backgrounds, hairline separators,
// one tint (MeiteiLon red). Interface text in Inter; Meitei Mayek in Noto Sans Meetei Mayek.

import { StyleSheet } from 'react-native';

export const C = {
  tint: '#B4232A',
  tintSoft: '#FBEDEC',
  bg: '#FFFFFF',
  grouped: '#F2F2F7',
  card: '#FFFFFF',
  label: '#000000',
  secondary: '#6D6D72',
  tertiary: '#8E8E93',
  faint: '#AEAEB2',
  chevron: '#C7C7CC',
  separator: '#C6C6C8',
  fill: '#E9E9EB',          // the other side's message bubble
  pressed: '#E5E5EA',
  field: '#D1D1D6',
};

export const F = {
  regular: 'Inter-Regular',
  medium: 'Inter-Medium',
  semibold: 'Inter-SemiBold',
  bold: 'Inter-Bold',
};
export const FONT = 'NotoSansMeeteiMayek-Regular';
export const HAIR = StyleSheet.hairlineWidth;

export const T = StyleSheet.create({
  body: { fontFamily: F.regular, fontSize: 16, lineHeight: 22, color: C.label },
  sub: { fontFamily: F.regular, fontSize: 14.5, lineHeight: 20, color: C.secondary },
  small: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: C.tertiary },
  mayek: { fontFamily: FONT, fontSize: 16.5, lineHeight: 26, color: C.label },
});
