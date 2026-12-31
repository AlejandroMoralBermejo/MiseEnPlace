function Icon({ path, size = 20 }: { path: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      <path d={path} />
    </svg>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="flex-none">
      <rect x="8" y="8" width="38" height="38" rx="8" fill="var(--line)" />
      <rect x="54" y="8" width="38" height="38" rx="8" fill="var(--line)" />
      <rect x="8" y="54" width="38" height="38" rx="8" fill="var(--line)" />
      <rect x="54" y="54" width="38" height="38" rx="8" fill="var(--primary)" />
    </svg>
  );
}

type IconProps = { size?: number };

export const MenuIcon = () => <Icon path="M4 6h16M4 12h16M4 18h16" size={24} />;
export const HomeIcon = ({ size = 22 }: IconProps) => <Icon path="M3 11l9-8 9 8M5 10v10h14V10" size={size} />;
export const ChevronLeftIcon = () => <Icon path="M15 19l-7-7 7-7" size={22} />;
export const ChevronRightIcon = ({ size = 22 }: IconProps) => <Icon path="M9 5l7 7-7 7" size={size} />;
export const CloseIcon = ({ size = 22 }: IconProps) => <Icon path="M6 6l12 12M18 6L6 18" size={size} />;
export const PlusIcon = ({ size = 20 }: IconProps) => <Icon path="M12 5v14M5 12h14" size={size} />;
export const MinusIcon = () => <Icon path="M5 12h14" size={18} />;
export const SearchIcon = () => <Icon path="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4" />;
export const CheckIcon = () => <Icon path="M5 12l5 5 9-10" />;
export const PencilIcon = () => <Icon path="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />;
export const CameraIcon = ({ size = 22 }: IconProps) => <Icon path="M4 8h3l2-3h6l2 3h3v12H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8" size={size} />;
export const TrashIcon = () => <Icon path="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />;
export const CalendarIcon = ({ size = 22 }: IconProps) => <Icon path="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" size={size} />;
export const BoxIcon = ({ size = 22 }: IconProps) => <Icon path="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8" size={size} />;
export const CartIcon = ({ size = 22 }: IconProps) => <Icon path="M3 4h2l2.5 12h10L20 8H6.5M9 20h.01M16 20h.01" size={size} />;
export const UserIcon = ({ size = 22 }: IconProps) => <Icon path="M20 21a8 8 0 0 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8" size={size} />;
export const UsersIcon = ({ size = 22 }: IconProps) => <Icon path="M16 21a7 7 0 0 0-14 0M9 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21a6 6 0 0 0-4-5.7M16 5.2a4 4 0 0 1 0 7.6" size={size} />;
export const TasksIcon = ({ size = 22 }: IconProps) => <Icon path="M4 6l2 2 3-4M4 16l2 2 3-4M13 7h8M13 17h8" size={size} />;
export const GiftIcon = ({ size = 22 }: IconProps) => <Icon path="M4 12v9h16v-9M2 7h20v5H2zM12 7v14M12 7c-2-4-7-3-5 0M12 7c2-4 7-3 5 0" size={size} />;
export const EyeOffIcon = () => <Icon path="M3 3l18 18M10.6 6.2A9.5 9.5 0 0 1 22 12a13 13 0 0 1-2.6 3.4M6.5 6.6A13 13 0 0 0 2 12a9.5 9.5 0 0 0 13 4.9M9.9 9.9a3 3 0 0 0 4.2 4.2" />;
export const PaletteIcon = () => <Icon path="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.4.2-2.8 2-2.8H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10M7.5 12h.01M9.5 7.8h.01M14.5 7.8h.01" size={22} />;
export const BellIcon = () => <Icon path="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" size={22} />;
export const LockIcon = () => <Icon path="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3" size={22} />;
export const DownloadIcon = () => <Icon path="M12 4v11M7 11l5 5 5-5M5 20h14" size={22} />;
export const SignOutIcon = () => <Icon path="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" size={22} />;
