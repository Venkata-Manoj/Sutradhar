"use client";

export function NavHowItsBuiltLink({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href="#how-its-built"
      onClick={(e) => {
        e.preventDefault();
        window.history.replaceState(null, "", "#how-its-built");
        window.dispatchEvent(new CustomEvent("sutradhar:open-how-its-built"));
      }}
      className={className}
    >
      {children}
    </a>
  );
}
