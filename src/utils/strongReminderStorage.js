const DATABASE_NAME = 'xuxu-reminder-preferences'
const STORE_NAME = 'preferences'
const SETTINGS_KEY = 'strong-reminder'

export function saveStrongReminderSettingsForWorker(settings) {
  if (!('indexedDB' in window)) return Promise.resolve()

  return new Promise((resolve, reject) => {
    const openRequest = indexedDB.open(DATABASE_NAME, 1)
    openRequest.onupgradeneeded = () => {
      const database = openRequest.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME)
      }
    }
    openRequest.onerror = () => reject(openRequest.error)
    openRequest.onsuccess = () => {
      const database = openRequest.result
      const transaction = database.transaction(STORE_NAME, 'readwrite')
      transaction.objectStore(STORE_NAME).put(settings, SETTINGS_KEY)
      transaction.oncomplete = () => {
        database.close()
        resolve()
      }
      transaction.onerror = () => {
        database.close()
        reject(transaction.error)
      }
      transaction.onabort = () => {
        database.close()
        reject(transaction.error)
      }
    }
  })
}
