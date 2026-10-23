export const lightColors = {
  background: '#F4F8F3',
  surface: '#FFFFFF',
  text: '#17211A',
  muted: '#647268',
  primary: '#287A4D',
  primaryPressed: '#1E603C',
  accent: '#E6B93F',
  border: '#DCE5DD',
  danger: '#B53A3A',
  onPrimary: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.58)'
} as const;

export type ThemeColors = { [Key in keyof typeof lightColors]: string };
export const darkColors: ThemeColors = {
  background: '#101713', surface: '#1A251E', text: '#EDF5EF', muted: '#ADBCB0',
  primary: '#79D6A1', primaryPressed: '#58B980', accent: '#E6C45F',
  border: '#34483B', danger: '#FF9292', onPrimary: '#102619', overlay: 'rgba(0, 0, 0, 0.72)'
};
