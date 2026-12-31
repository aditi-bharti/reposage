export default function PageHeader({ title, children }) {
  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-line bg-surface px-6">
      <h1 className="text-base font-semibold">{title}</h1>
      {children}
    </header>
  );
}