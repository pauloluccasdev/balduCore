import {
  Activity,
  Bike,
  Footprints,
  Waves,
  type LucideIcon,
} from 'lucide-react';
const sportIcons: Record<string, LucideIcon> = {
  running: Activity,
  cycling: Bike,
  walking: Footprints,
  swimming: Waves,
};

export function sportIcon(sport: string) {
  return sportIcons[sport] ?? Activity;
}
