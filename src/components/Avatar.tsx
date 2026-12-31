export function Avatar({ name, large = false }: { name: string; large?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center rounded-full bg-meal-3 font-display font-bold ${
        large ? 'h-16 w-16 text-[26px]' : 'h-11 w-11 text-lg'
      }`}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
