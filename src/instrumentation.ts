/** Runs once when the server starts. */
export async function register() {
  // Written this way round so the edge build drops the import altogether.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    if (process.env.NEXT_PHASE === 'phase-production-build' || process.env.NODE_ENV === 'test') return;
    const { startDailyScheduler } = await import('./server/push/scheduler');
    startDailyScheduler();
  }
}
