import { View, type ColorValue } from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';

/** SF Symbol name (iOS-first). Other platforms render an empty box of the same size. */
export type IconName = Extract<SymbolViewProps['name'], string>;

export function Icon({ name, size = 22, color, weight = 'medium' }: {
  name: IconName;
  size?: number;
  color: ColorValue;
  weight?: SymbolViewProps['weight'];
}) {
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color}
      weight={weight}
      accessible={false}
      importantForAccessibility="no"
      fallback={<View style={{ width: size, height: size }} />}
    />
  );
}
