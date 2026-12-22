import {
  BriefcaseBusiness,
  Braces,
  CalendarDays,
  Calculator,
  Camera,
  Clapperboard,
  Clock,
  Coins,
  Cpu,
  Crop,
  Dices,
  Eraser,
  FileText,
  FlaskConical,
  Gamepad2,
  GraduationCap,
  Grid2x2,
  Grid3x3,
  Image as ImageIcon,
  ImageDown,
  KeyRound,
  Layers,
  LineChart,
  Monitor,
  Palette,
  QrCode,
  Ruler,
  ScanSearch,
  Sigma,
  Terminal,
  Timer,
  Type,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  Camera,
  ImageDown,
  Braces,
  Clapperboard,
  Calculator,
  Crop,
  Eraser,
  FileText,
  Grid3x3,
  Layers,
  Monitor,
  Palette,
  QrCode,
  GraduationCap,
  Cpu,
  Image: ImageIcon,
  Type,
  BriefcaseBusiness,
  ScanSearch,
  KeyRound,
  Ruler,
  Users,
  Coins,
  FlaskConical,
  Terminal,
  CalendarDays,
  LineChart,
  Sigma,
  Gamepad2,
  Grid2x2,
  Timer,
  Clock,
  Dices,
};

export interface ToolIconProps {
  name: string;
  size?: number;
  className?: string;
}

/** 以字符串安全地解析注册表中的 Lucide 图标名，未知名称回退到通用扳手。 */
export function ToolIcon({ name, size = 20, className = '' }: ToolIconProps) {
  const Icon = ICONS[name] ?? Wrench;
  return <Icon size={size} strokeWidth={1.7} className={className} aria-hidden="true" />;
}
