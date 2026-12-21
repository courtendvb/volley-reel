export type ReportSaveStatus = 'saved' | 'saving' | 'failed'

// Save complete report states in order. Only the newest request can report success/failure;
// a later complete state may recover from a failed earlier write.
export function reportPersistence<T>(write: (value: T) => Promise<void>, status: (s: ReportSaveStatus) => void) {
  let queue: Promise<void> = Promise.resolve(), version = 0
  return (value: T): Promise<void> => {
    const seq = ++version
    const mark = (s: ReportSaveStatus) => { if (seq === version) status(s) }
    mark('saving')
    queue = queue.then(() => write(value)).then(() => mark('saved'), () => mark('failed'))
    return queue
  }
}
