export function ScrollFrame({ className = "" }: { className?: string }) {
  return (
    <div className={`scroll-frame ${className}`} aria-hidden="true">
      <span /><span /><span /><span />
    </div>
  );
}
