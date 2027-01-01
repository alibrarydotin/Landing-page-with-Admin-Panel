import {
  Award,
  CakeSlice,
  Clock,
  Crown,
  Gift,
  Heart,
  IceCreamCone,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Ticket,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import { FacilityIconKey } from '../types/companyProfile';

export const FACILITY_ICON_OPTIONS: Array<{
  key: FacilityIconKey;
  label: string;
  Icon: LucideIcon;
}> = [
  { key: 'ice-cream', label: 'Gelato & Waffles', Icon: IceCreamCone },
  { key: 'cake', label: 'Celebration Cakes', Icon: CakeSlice },
  { key: 'crown', label: 'Royal Weddings', Icon: Crown },
  { key: 'utensils', label: 'Grand Catering', Icon: UtensilsCrossed },
  { key: 'ticket', label: 'Exhibition Passes', Icon: Ticket },
  { key: 'gift', label: 'Hampers & Decor', Icon: Gift },
  { key: 'shopping-bag', label: '24×7 Pre-Order', Icon: ShoppingBag },
  { key: 'sparkles', label: 'Signature Luxury', Icon: Sparkles },
  { key: 'award', label: 'Awards & Quality', Icon: Award },
  { key: 'shield', label: 'FSSAI Certified', Icon: ShieldCheck },
  { key: 'heart', label: 'Hospitality Care', Icon: Heart },
  { key: 'clock', label: 'Always Open', Icon: Clock },
];

export function resolveFacilityIcon(key: FacilityIconKey): LucideIcon {
  return (
    FACILITY_ICON_OPTIONS.find((opt) => opt.key === key)?.Icon ?? Sparkles
  );
}
