export default function WorkspaceLoading() {
  return (
    <div className="workspace-panel" role="status">
      <p className="text-muted-foreground">Loading your finance workspace…</p>
      <div className="mt-4 h-2 w-28 rounded-full bg-secondary motion-safe:animate-pulse" aria-hidden="true" />
    </div>
  );
}
