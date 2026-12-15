import { getVideoGenerationStatus } from './api'

export type TrackedVideo = {
  taskId: string
  prompt: string
  settings: Record<string, unknown>
  characterIds: Array<string | number>
  mode: string
  status: string
  videoUrl?: string | null
  error?: string | null
  errorType?: string
  createdAt?: string
}

const STORAGE_KEY = 'triviai.video-recovery'
const terminal = new Set(['succeeded', 'success', 'completed', 'complete', 'finished', 'ready', 'done', 'failed', 'failure', 'error', 'cancelled', 'canceled', 'expired'])
const activePolls = new Set<string>()
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined

function read(): TrackedVideo[] {
  if (typeof window === 'undefined') return []
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as TrackedVideo[] } catch { return [] }
}
function notify() { listeners.forEach(listener => listener()) }
function write(rows: TrackedVideo[]) { localStorage.setItem(STORAGE_KEY, JSON.stringify(rows)); notify() }
export function subscribeVideoRecovery(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
export function getTrackedVideos() { return read() }
export function trackVideo(video: Omit<TrackedVideo, 'status' | 'createdAt'> & { status?: string }) {
  const rows = read().filter(row => row.taskId !== video.taskId)
  write([{ ...video, status: video.status || 'queued', createdAt: new Date().toISOString() }, ...rows])
  startVideoRecovery()
}
export function startVideoRecovery() {
  if (typeof window === 'undefined' || timer) return
  timer = setInterval(() => { void refreshTrackedVideos() }, 3000)
  void refreshTrackedVideos()
}
async function refreshTrackedVideos() {
  for (const row of read()) {
    if (terminal.has(row.status.toLowerCase()) || activePolls.has(row.taskId)) continue
    activePolls.add(row.taskId)
    void getVideoGenerationStatus(row.taskId).then(state => {
      const status = (state.status || row.status || 'processing').toLowerCase()
      const rows = read()
      const current = rows.find(item => item.taskId === row.taskId)
      if (!current) return
      write(rows.map(item => item.taskId === row.taskId ? { ...item, status, videoUrl: state.video_url ?? item.videoUrl, error: typeof state.error === 'string' ? state.error : state.error?.message ?? state.message ?? item.error, errorType: typeof state.error === 'object' ? state.error?.type as string | undefined ?? item.errorType : item.errorType } : item))
    }).catch(() => {/* Transient errors are retried on the next shared tick. */}).finally(() => activePolls.delete(row.taskId))
  }
}

export function mergeServerVideoGenerations(records: Array<Record<string, unknown>>) {
  const rows = read()
  for (const record of records) {
    const taskId = String(record.task_id ?? '')
    if (!taskId) continue
    const previous = rows.find(row => row.taskId === taskId)
    const settings = record.settings && typeof record.settings === 'object' ? record.settings as Record<string, unknown> : previous?.settings ?? {}
    const characterIds = Array.isArray(record.character_ids) ? record.character_ids as Array<string | number> : previous?.characterIds ?? []
    const status = String(record.status ?? previous?.status ?? 'processing').toLowerCase()
    const errorObject = record.error && typeof record.error === 'object' ? record.error as { message?: unknown; type?: unknown } : undefined
    const error = typeof record.error === 'string' ? record.error : typeof errorObject?.message === 'string' ? errorObject.message : previous?.error
    const errorType = typeof errorObject?.type === 'string' ? errorObject.type : previous?.errorType
    const videoUrl = typeof record.video_url === 'string' ? record.video_url : previous?.videoUrl
    const restored: TrackedVideo = { taskId, prompt: String(record.prompt ?? previous?.prompt ?? ''), settings, characterIds, mode: String(record.mode ?? previous?.mode ?? 'Reference to Video'), status, error, errorType, videoUrl, createdAt: String(record.created_at ?? previous?.createdAt ?? '') }
    const index = rows.findIndex(row => row.taskId === taskId)
    if (index >= 0) rows[index] = restored; else rows.unshift(restored)
  }
  write(rows)
  startVideoRecovery()
  return rows
}
